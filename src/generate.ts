import type { SchemaAst } from './ast.js';
import { buildIr } from './core/build.js';
import { skipViews } from './core/views.js';
import type { Adapter, AdapterOptions, AdapterOutput } from './core/adapter.js';
import { parseSchema, parseSchemaFiles, type ParseResult, type SchemaFile } from './parser.js';

/**
 * Parses a schema, builds the IR and runs an adapter on it.
 *
 * Schema errors come back as a failed result; unsupported features come back
 * as adapter diagnostics on a successful one.
 */
export function generate<Options extends AdapterOptions>(
  source: string,
  adapter: Adapter<Options>,
  options?: Options,
): ParseResult<AdapterOutput> {
  return generateParsed(parseSchema(source), adapter, options);
}

/** Generates output from multiple named files that make up one schema. */
export function generateFromFiles<Options extends AdapterOptions>(
  files: readonly SchemaFile[],
  adapter: Adapter<Options>,
  options?: Options,
): ParseResult<AdapterOutput> {
  return generateParsed(parseSchemaFiles(files), adapter, options);
}

function generateParsed<Options extends AdapterOptions>(
  parsed: ParseResult<SchemaAst>,
  adapter: Adapter<Options>,
  options?: Options,
): ParseResult<AdapterOutput> {
  if (!parsed.ok) return parsed;
  const ir = buildIr(parsed.value);
  if (adapter.supportsViews) return { ok: true, value: adapter.generate(ir, options), warnings: parsed.warnings };
  const withoutViews = skipViews(ir, `The ${adapter.name} adapter does not generate views`);
  const { files, diagnostics } = adapter.generate(withoutViews.ir, options);
  return { ok: true, value: { files, diagnostics: [...withoutViews.diagnostics, ...diagnostics] }, warnings: parsed.warnings };
}
