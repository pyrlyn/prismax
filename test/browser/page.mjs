/**
 * Runs the built `browser.js` the way a browser page does, without Node.js: in a context that has
 * only the globals of a page, where a module can import only other files of the build.
 *
 *   node --experimental-vm-modules page.mjs <build dir> <engine .wasm> < input.json > results.json
 */
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { text } from 'node:stream/consumers';
import vm from 'node:vm';

const [build, engine] = process.argv.slice(2);
const ENGINE_URL = 'https://example.test/engine.wasm';

const context = vm.createContext({
  TextDecoder,
  TextEncoder,
  URL,
  fetch: async (url) => {
    if (String(url) !== ENGINE_URL) return new Response('no such file', { status: 404 });
    // Without `application/wasm`, as a plain file server may send it.
    return new Response(await readFile(engine));
  },
  Response,
  ENGINE_URL,
  input: await text(process.stdin),
});

const modules = new Map();
/** One module per file, also when several modules ask for it at the same time. */
function load(file) {
  if (!modules.has(file)) {
    modules.set(file, readFile(file, 'utf8')
      .then((source) => new vm.SourceTextModule(source, { context, identifier: file })));
  }
  return modules.get(file);
}

async function link(specifier, referrer) {
  if (!/^\.{1,2}\//.test(specifier)) {
    throw new Error(`${referrer.identifier} imports ${specifier}, which a browser cannot load`);
  }
  return load(resolve(dirname(referrer.identifier), specifier));
}

const page = new vm.SourceTextModule(
  `import { generate, getDmmf, init, parseSchema, validate } from './browser.js';
   import { adapters } from './adapters/index.js';

   const outcome = async (run) => {
     try {
       return String(await run());
     } catch (error) {
       return error.message;
     }
   };
   const results = {
     beforeInit: await outcome(() => parseSchema('').ok),
     missingFile: await outcome(() => init('https://example.test/other.wasm')),
     wrongFile: await outcome(() => init(Uint8Array.of(
       0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 2, 7, 1, 1, 97, 1, 98, 0, 0,
     ))),
   };
   await init(new URL(ENGINE_URL));
   const { schemas, valid, invalid, panicking } = JSON.parse(input);
   results.generated = schemas.map((schema) =>
     Object.values(adapters).map((adapter) => generate(schema, adapter)));
   results.dmmf = getDmmf(valid);
   const { error } = validate(invalid);
   results.invalid = { code: error.code, message: error.message, spans: error.spans };
   // The engine must still work after a panic.
   results.panic = getDmmf(panicking).error.code;
   results.afterPanic = parseSchema(valid).ok;
   globalThis.output = JSON.stringify(results);`,
  { context, identifier: join(resolve(build), 'page.js') },
);
await page.link(link);
await page.evaluate();
process.stdout.write(context.output);
