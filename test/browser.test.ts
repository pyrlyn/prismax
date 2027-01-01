import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adapters } from '../src/adapters/index.js';
import * as browser from '../src/browser.js';
import * as node from '../src/index.js';
import { stripControlSequences } from '../src/internal/terminal.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
const fixtures = join(root, 'test/fixtures');
const schemas = readdirSync(fixtures)
  .filter((name) => name.endsWith('.prisma'))
  .map((name) => readFileSync(join(fixtures, name), 'utf8'));
const engineUrl = 'https://example.test/engine.wasm';
const valid = 'model A {\n  id Int @id\n}';
const invalid = 'model A {\n  id Nope @id\n}';
// The engine panics on a name that starts with a non-ASCII character.
const panicking = 'model Ärger {\n  id Int @id\n}';

interface PageResults {
  readonly nodeGlobals: readonly string[];
  readonly beforeInit: string;
  readonly missingFile: string;
  readonly wrongFile: string;
  readonly generated: unknown;
  readonly dmmf: unknown;
  readonly invalid: unknown;
  readonly panic: string;
  readonly afterPanic: boolean;
}

/** What survives the trip through JSON, which is how the page returns its results. */
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

describe('the browser build, run without Node.js', () => {
  let build: string;
  let page: PageResults;

  beforeAll(() => {
    build = mkdtempSync(join(tmpdir(), 'prismax-browser-'));
    const tsc = join(dirname(require.resolve('typescript/package.json')), 'bin/tsc');
    execFileSync(process.execPath, [tsc, '-p', 'tsconfig.build.json', '--outDir', build], { cwd: root });
    const engine = join(dirname(require.resolve('@prisma/prisma-schema-wasm')), 'prisma_schema_build_bg.wasm');
    // Beside the build, as a page's script is.
    const script = join(build, 'page.mjs');
    copyFileSync(join(root, 'test/browser/page.mjs'), script);
    const host = pathToFileURL(join(root, 'test/browser/host.mjs')).href;
    const output = execFileSync(
      process.execPath,
      ['--import', host, script, engine],
      { input: JSON.stringify({ engineUrl, schemas, valid, invalid, panicking }), encoding: 'utf8', maxBuffer: 1 << 28 },
    );
    page = JSON.parse(output) as PageResults;
  }, 120_000);

  afterAll(() => rmSync(build, { recursive: true, force: true }));

  it('has no globals of Node.js', () => {
    expect(page.nodeGlobals).toEqual([]);
  });

  it('generates what the Node.js build generates, with every adapter', () => {
    expect(schemas.length).toBeGreaterThan(5);
    expect(page.generated).toEqual(
      plain(schemas.map((schema) => Object.values(adapters).map((adapter) => node.generate(schema, adapter)))),
    );
  }, 60_000);

  it('returns the full DMMF', () => {
    const result = node.getDmmf(valid);
    expect(result.ok).toBe(true);
    expect(page.dmmf).toEqual(plain(result));
  });

  it('reports schema errors and engine panics as the Node.js build does', () => {
    const result = node.validate(invalid);
    if (result.ok) throw new Error('expected a failure');
    const { code, message, spans } = result.error;
    expect(page.invalid).toEqual(plain({ code, message, spans }));
    expect(page.panic).toBe('ENGINE_PANIC');
    expect(page.afterPanic).toBe(true);
  });

  it('says what is wrong with the engine', () => {
    expect(page.beforeInit).toMatch(/wait for `init`/);
    expect(page.missingFile).toMatch(/HTTP 404/);
    expect(page.wrongFile).toMatch(/Not the Prisma schema engine .* imports b$/);
  });
});

it('the browser entry point has the Node.js API and init', () => {
  expect(Object.keys(browser).sort()).toEqual([...Object.keys(node), 'init'].sort());
});

it('strips the control sequences that Node.js strips', () => {
  for (const text of [
    'plain [0m text',
    '\u001b[1;91merror\u001b[0m: \u001b[1mnot known\u001b[0m',
    'move \u001b[2J\u001b[10;5H here',
    'link \u001b]8;;https://example.test\u0007text\u001b]8;;\u0007 end',
    'Ärger \u009b31mred\u009b0m',
    'title \u001b]0;name\u001b\\ and \u001b]0;name\u009c end',
  ]) {
    expect(stripControlSequences(text)).toBe(stripVTControlCharacters(text));
  }
});
