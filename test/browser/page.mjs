/** The script of a page that uses the build. `host.mjs` gives it `input`, `fetch` and `report`. */
import { adapters } from './adapters/index.js';
import { generate, getDmmf, init, parseSchema, validate } from './browser.js';

const outcome = async (run) => {
  try {
    return String(await run());
  } catch (error) {
    return error.message;
  }
};
/** A WebAssembly module that imports `b` of a module `a`, which the engine does not. */
const otherModule = Uint8Array.of(
  0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 2, 7, 1, 1, 97, 1, 98, 0, 0,
);
const { engineUrl, schemas, valid, invalid, panicking } = globalThis.input;
const results = {
  nodeGlobals: ['process', 'Buffer', 'global'].filter((name) => name in globalThis),
  beforeInit: await outcome(() => parseSchema('').ok),
  missingFile: await outcome(() => init(new URL('other.wasm', engineUrl))),
  wrongFile: await outcome(() => init(otherModule)),
};
await init(new URL(engineUrl));
results.generated = schemas.map((schema) =>
  Object.values(adapters).map((adapter) => generate(schema, adapter)));
results.dmmf = getDmmf(valid);
const { error } = validate(invalid);
results.invalid = { code: error.code, message: error.message, spans: error.spans };
// The engine must still work after a panic.
results.panic = getDmmf(panicking).error.code;
results.afterPanic = parseSchema(valid).ok;
globalThis.report(results);
