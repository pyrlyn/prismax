/**
 * Lets Node.js load the engine: `@prisma/prisma-schema-wasm` is the wasm-bindgen `nodejs` target,
 * which reads its `.wasm` file synchronously. Imported for its side effect.
 */
import { createRequire } from 'node:module';
import { setEngineLoader, type Engine } from './internal/wasm.js';

setEngineLoader(() => createRequire(import.meta.url)('@prisma/prisma-schema-wasm') as Engine);
