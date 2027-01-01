/** Entry point for browsers: the public API, plus `init`, which loads the engine first. */
export * from './api.js';
export { init } from './engine-web.js';
export type { EngineSource } from './engine-web.js';
