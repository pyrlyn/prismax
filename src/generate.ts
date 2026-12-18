import type { SchemaAst } from './ast.js';
import { buildIr } from './core/build.js';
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
  return { ok: true, value: adapter.generate(buildIr(parsed.value), options), warnings: parsed.warnings };
}
