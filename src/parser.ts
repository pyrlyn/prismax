import { buildAst, type Datasource, type SchemaAst } from './ast.js';
import type { Dmmf, DmmfDatamodel } from './dmmf.js';
import { SchemaError, type Diagnostic } from './errors.js';
import { stripControlSequences } from './internal/terminal.js';
import {
  EngineNotLoadedError,
  wasmGetConfig,
  wasmGetDatamodel,
  wasmGetDmmf,
  wasmLint,
  wasmValidate,
  type WasmCallResult,
  type WasmSchema,
} from './internal/wasm.js';
import { createSpanMapper } from './spans.js';

export type ParseSuccess<T> = {
  readonly ok: true;
  readonly value: T;
  /** Non-fatal engine diagnostics (e.g. deprecated preview features). */
  readonly warnings: readonly Diagnostic[];
};

export type ParseFailure = {
  readonly ok: false;
  readonly error: SchemaError;
};

export type ParseResult<T> = ParseSuccess<T> | ParseFailure;

/** One document in a Prisma schema. `path` is a unique, relative, slash-separated name. */
export interface SchemaFile {
  readonly path: string;
  readonly source: string;
}

/** Thrown internally to short-circuit a pipeline; always converted to a `ParseFailure`. */
class Abort {
  constructor(readonly error: SchemaError) {}
}

interface RawLintDiagnostic {
  readonly file_name: string;
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly is_warning: boolean;
}

function isRawLintDiagnostic(value: unknown): value is RawLintDiagnostic {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v['file_name'] === 'string' &&
    typeof v['start'] === 'number' &&
    typeof v['end'] === 'number' &&
    typeof v['text'] === 'string' &&
    typeof v['is_warning'] === 'boolean'
  );
}

function parseJson(output: string, what: string): unknown {
  try {
    return JSON.parse(output) as unknown;
  } catch (cause) {
    throw new Abort(new SchemaError('MALFORMED_OUTPUT', `Engine returned invalid JSON for ${what}`, { cause }));
  }
}

function unwrap(result: WasmCallResult, what: string, spans: () => readonly Diagnostic[]): string {
  if (result.ok) return result.output;
  if (result.kind === 'panic') {
    throw new Abort(new SchemaError('ENGINE_PANIC', `Prisma schema engine panicked during ${what}: ${result.message}`));
  }
  // Engine errors are JSON: { error_code, message }.
  let engineCode: string | undefined;
  let message = result.payload;
  try {
    const parsed = JSON.parse(result.payload) as { error_code?: unknown; message?: unknown };
    if (typeof parsed.error_code === 'string') engineCode = parsed.error_code;
    if (typeof parsed.message === 'string') message = parsed.message;
  } catch {
    // Not JSON; keep the raw text as the message.
  }
  throw new Abort(
    new SchemaError('VALIDATION_FAILED', stripControlSequences(message), { engineCode, spans: spans() }),
  );
}

function lint(source: WasmSchema): Diagnostic[] {
  const raw = parseJson(unwrap(wasmLint(source), 'lint', () => []), 'lint');
  if (!Array.isArray(raw) || !raw.every(isRawLintDiagnostic)) {
    throw new Abort(new SchemaError('MALFORMED_OUTPUT', 'Engine returned an unexpected lint result'));
  }
  if (raw.length === 0) return [];
  const single = typeof source === 'string' ? createSpanMapper(source) : undefined;
  const files = typeof source === 'string' ? new Map<string, string>() : new Map(source);
  const mappers = new Map<string, ReturnType<typeof createSpanMapper>>();
  return raw.map((d) => {
    let toSpan = single ?? mappers.get(d.file_name);
    if (toSpan === undefined) {
      const text = files.get(d.file_name);
      if (text === undefined) {
        throw new Abort(new SchemaError('MALFORMED_OUTPUT', 'Engine returned a diagnostic for an unknown schema file'));
      }
      toSpan = createSpanMapper(text);
      mappers.set(d.file_name, toSpan);
    }
    return {
      ...toSpan(d.file_name, d.start, d.end),
      severity: d.is_warning ? 'warning' : 'error',
      message: d.text,
    };
  });
}

function singleSource(source: unknown): string {
  if (typeof source !== 'string') {
    throw new Abort(new SchemaError('INVALID_INPUT', `Expected schema source to be a string, got ${typeof source}`));
  }
  return source;
}

function fileSources(input: unknown): WasmSchema {
  if (!Array.isArray(input) || input.length === 0) {
    throw new Abort(new SchemaError('INVALID_INPUT', 'Expected at least one schema file'));
  }
  const files: [string, string][] = [];
  const names = new Set<string>();
  for (const file of input) {
    const { path, source } = (file ?? {}) as Partial<SchemaFile>;
    if (typeof path !== 'string' || typeof source !== 'string') {
      throw new Abort(new SchemaError('INVALID_INPUT', 'Each schema file needs a path and a source string'));
    }
    if (/[\\:\u0000-\u001f\u007f]/u.test(path) || path.split('/').some((part) => part === '' || part === '.' || part === '..')) {
      throw new Abort(new SchemaError('INVALID_INPUT', 'Schema file paths must be relative, slash-separated names'));
    }
    if (names.has(path)) {
      throw new Abort(new SchemaError('INVALID_INPUT', `Duplicate schema file: ${path}`));
    }
    names.add(path);
    files.push([path, source]);
  }
  return files;
}

/**
 * Shared pipeline: checks the input, validates it and collects diagnostics,
 * then runs `step` on a valid schema.
 */
function run<T>(input: () => WasmSchema, step: (source: WasmSchema) => T): ParseResult<T> {
  try {
    const source = input();
    const diagnostics = lint(source);
    const errors = diagnostics.filter((d) => d.severity === 'error');
    unwrap(wasmValidate(source), 'validation', () => errors);
    // The engine treats some lint errors as non-fatal; never drop them silently.
    if (errors.length > 0) {
      throw new Abort(
        new SchemaError('VALIDATION_FAILED', errors.map((e) => e.message).join('\n'), { spans: errors }),
      );
    }
    const value = step(source);
    return { ok: true, value, warnings: diagnostics.filter((d) => d.severity === 'warning') };
  } catch (thrown) {
    if (thrown instanceof Abort) return { ok: false, error: thrown.error };
    if (thrown instanceof EngineNotLoadedError) throw thrown;
    const message = thrown instanceof Error ? thrown.message : String(thrown);
    return { ok: false, error: new SchemaError('MALFORMED_OUTPUT', message, { cause: thrown }) };
  }
}

function readDatamodel(value: unknown): DmmfDatamodel {
  const dm = value as Partial<DmmfDatamodel> | null;
  if (typeof dm !== 'object' || dm === null || !Array.isArray(dm.models) || !Array.isArray(dm.enums)) {
    throw new Abort(new SchemaError('MALFORMED_OUTPUT', 'Engine returned an unexpected datamodel'));
  }
  return dm as DmmfDatamodel;
}

function readDatasources(source: WasmSchema): Datasource[] {
  const config = parseJson(unwrap(wasmGetConfig(source), 'get_config', () => []), 'get_config') as {
    config?: { datasources?: unknown };
    errors?: unknown;
  };
  if (Array.isArray(config.errors) && config.errors.length > 0) {
    const messages = config.errors.map((e: { message?: unknown }) => String(e.message ?? e));
    throw new Abort(new SchemaError('VALIDATION_FAILED', stripControlSequences(messages.join('\n'))));
  }
  const datasources = config.config?.datasources;
  if (!Array.isArray(datasources)) {
    throw new Abort(new SchemaError('MALFORMED_OUTPUT', 'Engine returned an unexpected config'));
  }
  return datasources.map((d: Datasource) => ({
    name: d.name,
    provider: d.provider,
    activeProvider: d.activeProvider,
    schemas: d.schemas,
  }));
}

function readDmmf(valid: WasmSchema): Dmmf {
  const dmmf = parseJson(unwrap(wasmGetDmmf(valid), 'get_dmmf', () => []), 'get_dmmf') as Partial<Dmmf>;
  return { datamodel: readDatamodel(dmmf.datamodel), schema: dmmf.schema ?? null, mappings: dmmf.mappings ?? null };
}

function readAst(valid: WasmSchema): SchemaAst {
  const datamodel = readDatamodel(parseJson(unwrap(wasmGetDatamodel(valid), 'get_datamodel', () => []), 'get_datamodel'));
  const sources = typeof valid === 'string' ? [valid] : valid.map(([, source]) => source);
  return buildAst(datamodel, readDatasources(valid), sources);
}

/** Validates a schema. Succeeds with `undefined` and any warnings. */
export function validate(source: string): ParseResult<undefined> {
  return run(() => singleSource(source), () => undefined);
}

/** Validates multiple named files together, preserving file-local diagnostics. */
export function validateSchemaFiles(files: readonly SchemaFile[]): ParseResult<undefined> {
  return run(() => fileSources(files), () => undefined);
}

/**
 * Returns the full DMMF document (datamodel, query schema, mappings).
 *
 * This is large (tens of MB for hundreds of models). Prefer `parseSchema` when
 * only the datamodel is needed.
 */
export function getDmmf(source: string): ParseResult<Dmmf> {
  return run(() => singleSource(source), readDmmf);
}

/** Returns the full DMMF for a schema spread across several documents. */
export function getDmmfFromFiles(files: readonly SchemaFile[]): ParseResult<Dmmf> {
  return run(() => fileSources(files), readDmmf);
}

/** Parses a schema into a typed AST of datasources, models, enums and relations. */
export function parseSchema(source: string): ParseResult<SchemaAst> {
  return run(() => singleSource(source), readAst);
}

/** Parses several named files as one schema, in the supplied declaration order. */
export function parseSchemaFiles(files: readonly SchemaFile[]): ParseResult<SchemaAst> {
  return run(() => fileSources(files), readAst);
}
