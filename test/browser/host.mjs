/**
 * Makes a Node.js process look like a browser page to the modules it runs: no globals of Node.js,
 * and a module can import only other files of the build. Loaded before the page.
 *
 *   node --import host.mjs <build dir>/page.mjs < input.json > results.json
 */
import { readFile } from 'node:fs/promises';
import { createRequire, registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { text } from 'node:stream/consumers';

const enginePackage = createRequire(import.meta.url).resolve('@prisma/prisma-schema-wasm');
const engine = join(dirname(enginePackage), 'prisma_schema_build_bg.wasm');
const { stdin, stdout } = process;

globalThis.input = JSON.parse(await text(stdin));
globalThis.report = (results) => stdout.write(JSON.stringify(results));
// The part of `Response` that the build reads; the one of Node.js needs its `Buffer`.
const { buffer } = new Uint8Array(await readFile(engine));
globalThis.fetch = async (url) => {
  const found = String(url) === globalThis.input.engineUrl;
  return { ok: found, status: found ? 200 : 404, url, arrayBuffer: async () => buffer };
};

for (const name of ['process', 'Buffer', 'global', 'setImmediate', 'clearImmediate']) {
  delete globalThis[name];
}

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL && !/^\.{1,2}\//.test(specifier)) {
      throw new Error(`${context.parentURL} imports ${specifier}, which a browser cannot load`);
    }
    return next(specifier, context);
  },
});
