#!/usr/bin/env node
/**
 * `prismax` command line.
 *
 *   prismax generate --adapter <name> --schema <file|dir> --out <dir> [--provider <p>] [--dry-run]
 *
 * Exit codes: 0 success, 1 schema/adapter errors or I/O failure, 2 usage error.
 */
import { mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Command, CommanderError } from 'commander';
import './engine-node.js';
import { adapters } from './adapters/index.js';
import { formatDiagnostic } from './core/adapter.js';
import type { Diagnostic } from './errors.js';
import { generate, generateFromFiles } from './generate.js';
import type { SchemaFile } from './parser.js';
import { loadPrisma8Schema } from './prisma8.js';

export interface CliIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly cwd: string;
}

const USAGE = `Usage: prismax generate --adapter <${Object.keys(adapters).join('|')}> (--schema <file|dir> | --config <file>) --out <dir> [options]

Options:
  --adapter <name>     output target
  --generator <name>   alias for --adapter
  --config <file>      emit and read a Prisma 8 contract using this config
  --schema <file|dir>  Prisma schema file or a directory of .prisma files
  --out <dir>          output directory (created if missing)
  --provider <name>    override the datasource provider (postgresql, mysql, sqlite, ...)
  --dry-run            print the generated files to stdout instead of writing them
  -h, --help           show this help
`;

class UsageError extends Error {}

function formatSpan(path: string, d: Diagnostic): string {
  return `${path}:${d.startPosition.line}:${d.startPosition.column}: ${d.severity}: ${d.message}`;
}

class SchemaDirectoryError extends Error {}

function readSchemaDirectory(root: string): SchemaFile[] {
  const names: string[] = [];
  const toVisit = [''];
  for (let directory = toVisit.pop(); directory !== undefined; directory = toVisit.pop()) {
    for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
      // Do not follow symlinks into another tree, or read non-regular files.
      const path = directory === '' ? entry.name : `${directory}/${entry.name}`;
      if (entry.isDirectory()) toVisit.push(path);
      else if (entry.isFile() && entry.name.endsWith('.prisma')) names.push(path);
    }
  }
  if (names.length === 0) throw new SchemaDirectoryError('no .prisma files found');
  return names.sort().map((path) => ({ path, source: readFileSync(join(root, path), 'utf8') }));
}

function runGenerate(args: string[], io: CliIo): number {
  // Preserve the legacy exit status for ambiguous separated values. An
  // intentional leading hyphen is still accepted using --option=value.
  const valueFlags = new Set(['--adapter', '--generator', '--schema', '--config', '--out', '--provider']);
  for (const [index, arg] of args.entries()) {
    if (arg === '--') break;
    if (valueFlags.has(arg) && args[index + 1]?.startsWith('-')) {
      throw new UsageError("Option '" + arg + "' has an ambiguous argument; use " + arg + "=VALUE.");
    }
  }
  const command = new Command('prismax generate')
    .exitOverride()
    .configureOutput({ writeErr: () => {} })
    .helpOption(false)
    .allowExcessArguments(false)
    .option('--adapter <name>')
    .option('--generator <name>')
    .option('--schema <path>')
    .option('--config <path>')
    .option('--out <path>')
    .option('--provider <name>')
    .option('--dry-run');
  command.parse(args, { from: 'user' });
  const values = command.opts<{
    adapter?: string;
    generator?: string;
    schema?: string;
    config?: string;
    out?: string;
    provider?: string;
    dryRun?: boolean;
  }>();
  if (values.adapter !== undefined && values.generator !== undefined && values.adapter !== values.generator) {
    throw new UsageError('--adapter and --generator must select the same adapter');
  }
  const name = values.adapter ?? values.generator;
  if (name === undefined) throw new UsageError('missing --adapter (or --generator)');
  const adapter = Object.hasOwn(adapters, name) ? adapters[name] : undefined;
  if (adapter === undefined) {
    throw new UsageError(`unknown adapter "${name}" (available: ${Object.keys(adapters).join(', ')})`);
  }
  if (values.schema === undefined && values.config === undefined) throw new UsageError('missing --schema or --config');
  if (values.schema !== undefined && values.config !== undefined) throw new UsageError('use --schema or --config, not both');
  if (values.config !== undefined && values.provider !== undefined) throw new UsageError('--provider cannot override a Prisma 8 contract');
  const dryRun = values.dryRun === true;
  if (values.out === undefined && !dryRun) throw new UsageError('missing --out (or pass --dry-run)');

  const schemaArg = values.schema ?? values.config ?? '';
  const schemaPath = resolve(io.cwd, schemaArg);
  let source: string | readonly SchemaFile[];
  let isDirectory = false;
  try {
    if (values.config !== undefined) {
      source = loadPrisma8Schema(schemaPath, io.cwd, name);
    } else {
      isDirectory = statSync(schemaPath).isDirectory();
      source = isDirectory ? readSchemaDirectory(schemaPath) : readFileSync(schemaPath, 'utf8');
    }
  } catch (error) {
    // Only show the supplied root, not the resolved paths of failures during directory traversal.
    const message = isDirectory && !(error instanceof SchemaDirectoryError)
      ? 'could not read the schema directory or one of its files'
      : (error as Error).message;
    io.stderr(`error: cannot read schema ${schemaArg}: ${message}\n`);
    return 1;
  }

  const options = values.provider === undefined ? {} : { provider: values.provider };
  const result = typeof source === 'string' ? generate(source, adapter, options) : generateFromFiles(source, adapter, options);
  const spanPath = (span: Diagnostic) => !isDirectory
    ? schemaArg
    : isAbsolute(schemaArg) ? span.fileName : join(schemaArg, span.fileName);
  if (!result.ok) {
    const { error } = result;
    const code = error.engineCode === undefined ? error.code : `${error.code} ${error.engineCode}`;
    if (error.spans.length > 0) {
      for (const span of error.spans) io.stderr(`${formatSpan(spanPath(span), span)}\n`);
      io.stderr(`error[${code}]: schema is invalid\n`);
    } else {
      io.stderr(`error[${code}]: ${error.message}\n`);
    }
    return 1;
  }

  for (const warning of result.warnings) io.stderr(`${formatSpan(spanPath(warning), warning)}\n`);
  for (const diagnostic of result.value.diagnostics) io.stderr(`${formatDiagnostic(diagnostic)}\n`);

  if (dryRun) {
    for (const file of result.value.files) io.stdout(`==> ${file.path} <==\n${file.contents}\n`);
  } else {
    const outDir = resolve(io.cwd, values.out ?? '.');
    for (const file of result.value.files) {
      const target = resolve(outDir, file.path);
      const rel = relative(outDir, target);
      if (rel.startsWith('..') || isAbsolute(rel)) {
        io.stderr(`error: adapter produced a path outside the output directory: ${file.path}\n`);
        return 1;
      }
      try {
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, file.contents);
      } catch (error) {
        io.stderr(`error: cannot write ${target}: ${(error as Error).message}\n`);
        return 1;
      }
      io.stdout(`wrote ${relative(io.cwd, target) || target}\n`);
    }
  }
  return result.value.diagnostics.some((d) => d.severity === 'error') ? 1 : 0;
}

/** Runs the CLI with `args` (without `node` and the script path). Returns the exit code. */
export function runCli(args: readonly string[], io: CliIo): number {
  const [command, ...rest] = args;
  try {
    if (command === undefined || command === '-h' || command === '--help' || command === 'help') {
      (command === undefined ? io.stderr : io.stdout)(USAGE);
      return command === undefined ? 2 : 0;
    }
    if (command !== 'generate') throw new UsageError(`unknown command "${command}"`);
    if (rest.includes('-h') || rest.includes('--help')) {
      io.stdout(USAGE);
      return 0;
    }
    return runGenerate(rest, io);
  } catch (error) {
    // Commander throws instead of exiting so programmatic callers receive the same exit code.
    if (error instanceof UsageError || error instanceof CommanderError) {
      let message = error.message.replace(/^error: /, '');
      if (error instanceof CommanderError && error.code === 'commander.unknownOption') {
        message = message.replace(/^unknown option/, 'Unknown option');
      }
      io.stderr(`error: ${message}\n\n${USAGE}`);
      return 2;
    }
    throw error;
  }
}

function isMain(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) {
  process.exitCode = runCli(process.argv.slice(2), {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    cwd: process.cwd(),
  });
}
