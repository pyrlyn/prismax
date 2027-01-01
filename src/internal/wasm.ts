/**
 * Internal bridge to `@prisma/prisma-schema-wasm`.
 *
 * This is the only module that calls the wasm package; `engine-node.ts` and `engine-web.ts` load
 * it. Nothing here is part of the public API: callers get plain strings back, or a classified
 * failure.
 */

/** The engine functions this library uses. */
export type Engine = Pick<
  typeof import('@prisma/prisma-schema-wasm'),
  'get_config' | 'get_datamodel' | 'get_dmmf' | 'lint' | 'validate'
>;

/** Shape of the global hook the wasm panic handler writes into. */
interface PanicRegistry {
  set_message(message: string): void;
}

type RegistryHost = { PRISMA_WASM_PANIC_REGISTRY?: PanicRegistry };

/** Outcome of a single wasm call, before it is mapped to a public error. */
export type WasmCallResult =
  | { readonly ok: true; readonly output: string }
  /** The engine rejected the input and threw its JSON error payload. */
  | { readonly ok: false; readonly kind: 'engine-error'; readonly payload: string }
  /** The wasm module trapped (Rust panic). `message` is the panic text if captured. */
  | { readonly ok: false; readonly kind: 'panic'; readonly message: string };

let loader: (() => Engine) | undefined;
let wasm: Engine | undefined;
let lastPanicMessage: string | undefined;

/**
 * The wasm panic hook calls `globalThis.PRISMA_WASM_PANIC_REGISTRY.set_message`
 * and crashes with a TypeError if it is missing. Install ours, chaining to any
 * registry another library (e.g. Prisma itself) has already set up.
 */
function installPanicRegistry(): void {
  const host = globalThis as RegistryHost;
  const previous = host.PRISMA_WASM_PANIC_REGISTRY;
  host.PRISMA_WASM_PANIC_REGISTRY = {
    set_message(message: string) {
      lastPanicMessage = message;
      previous?.set_message(message);
    },
  };
}

/** Says how to get the engine. It is called on first use, so importing this library is free. */
export function setEngineLoader(load: () => Engine): void {
  loader = load;
  wasm = undefined;
}

/** Thrown, not returned as a failure: it is a mistake in the calling code, not in a schema. */
export class EngineNotLoadedError extends Error {
  constructor() {
    super('The Prisma schema engine is not loaded: wait for `init` of `prisma-x/browser` first');
    this.name = 'EngineNotLoadedError';
  }
}

function load(): Engine {
  if (wasm === undefined) {
    if (loader === undefined) throw new EngineNotLoadedError();
    installPanicRegistry();
    wasm = loader();
  }
  return wasm;
}

/** Whether the wasm module has been instantiated in this process. */
export function isWasmLoaded(): boolean {
  return wasm !== undefined;
}

function call(fn: (mod: Engine) => string): WasmCallResult {
  const mod = load();
  lastPanicMessage = undefined;
  try {
    return { ok: true, output: fn(mod) };
  } catch (thrown) {
    // A trap surfaces as WebAssembly.RuntimeError; engine errors are plain Errors.
    if (thrown instanceof Error && thrown.name === 'RuntimeError') {
      return { ok: false, kind: 'panic', message: lastPanicMessage ?? thrown.message };
    }
    const payload = thrown instanceof Error ? thrown.message : String(thrown);
    return { ok: false, kind: 'engine-error', payload };
  }
}

/** Prisma's native schema input: a legacy string or file-name/document pairs. */
export type WasmSchema = string | readonly (readonly [fileName: string, source: string])[];

function schemaParams(schema: WasmSchema): string {
  return JSON.stringify({ prismaSchema: schema, noColor: true });
}

export function wasmValidate(schema: WasmSchema): WasmCallResult {
  return call((mod) => {
    mod.validate(schemaParams(schema));
    return '';
  });
}

export function wasmLint(schema: WasmSchema): WasmCallResult {
  return call((mod) => mod.lint(JSON.stringify(schema)));
}

export function wasmGetDatamodel(schema: WasmSchema): WasmCallResult {
  return call((mod) => mod.get_datamodel(schemaParams(schema)));
}

export function wasmGetDmmf(schema: WasmSchema): WasmCallResult {
  return call((mod) => mod.get_dmmf(schemaParams(schema)));
}

export function wasmGetConfig(schema: WasmSchema): WasmCallResult {
  return call((mod) =>
    mod.get_config(
      JSON.stringify({ prismaSchema: schema, datasourceOverrides: {}, ignoreEnvVarErrors: true, env: {} }),
    ),
  );
}
