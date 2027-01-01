/**
 * Loads the engine in a browser.
 *
 * `@prisma/prisma-schema-wasm` publishes only the wasm-bindgen `nodejs` target. Its `.wasm` file
 * runs anywhere; only the JavaScript around it needs Node.js. This module is that JavaScript for
 * the five functions this library calls, all of which take and return one string.
 */
/// <reference lib="dom" />
import { setEngineLoader, type Engine } from './internal/wasm.js';

/** Where the engine's `.wasm` file comes from: its URL, a response, its bytes or a compiled module. */
export type EngineSource = string | URL | Response | BufferSource | WebAssembly.Module;

interface EngineExports {
  readonly memory: WebAssembly.Memory;
  readonly __wbindgen_externrefs: WebAssembly.Table;
  readonly __wbindgen_malloc: (size: number, align: number) => number;
  readonly __wbindgen_free: (pointer: number, size: number, align: number) => void;
  readonly __externref_table_dealloc: (index: number) => void;
  readonly __wbindgen_start: () => void;
  // Pointer and length, then for the fallible ones the index of the error and whether it is set.
  readonly get_config: (pointer: number, length: number) => [number, number];
  readonly lint: (pointer: number, length: number) => [number, number];
  readonly get_datamodel: (pointer: number, length: number) => [number, number, number, number];
  readonly get_dmmf: (pointer: number, length: number) => [number, number, number, number];
  readonly validate: (pointer: number, length: number) => [number, number];
}

/** The functions the engine imports. wasm-bindgen adds a hash to most names, which changes with the version. */
const IMPORTS: readonly (readonly [pattern: RegExp, name: keyof EngineImports])[] = [
  [/^__wbg_Error_[0-9a-f]+$/, 'error'],
  [/^__wbg___wbindgen_throw_[0-9a-f]+$/, 'throw'],
  [/^__wbg_set_message_[0-9a-f]+$/, 'setMessage'],
  [/^__wbindgen_init_externref_table$/, 'initExternrefTable'],
];

interface EngineImports {
  error(pointer: number, length: number): Error;
  throw(pointer: number, length: number): never;
  setMessage(pointer: number, length: number): void;
  initExternrefTable(): void;
}

async function compile(source: EngineSource): Promise<WebAssembly.Module> {
  if (source instanceof WebAssembly.Module) return source;
  if (typeof source === 'string' || source instanceof URL) return compile(await fetch(source));
  if ('arrayBuffer' in source) {
    if (!source.ok) throw new Error(`Cannot load the Prisma schema engine: HTTP ${source.status} for ${source.url}`);
    // Not `compileStreaming`, which fails when the server does not send `application/wasm`.
    return WebAssembly.compile(await source.arrayBuffer());
  }
  return WebAssembly.compile(source);
}

async function instantiate(module: WebAssembly.Module): Promise<Engine> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
  let wasm: EngineExports;

  // A new view each time, because the memory's buffer is replaced when it grows.
  const read = (pointer: number, length: number): string =>
    decoder.decode(new Uint8Array(wasm.memory.buffer, pointer >>> 0, length));
  const write = (text: string): [pointer: number, length: number] => {
    const bytes = encoder.encode(text);
    const pointer = wasm.__wbindgen_malloc(bytes.length, 1) >>> 0;
    new Uint8Array(wasm.memory.buffer, pointer, bytes.length).set(bytes);
    return [pointer, bytes.length];
  };
  const take = (pointer: number, length: number): string => {
    try {
      return read(pointer, length);
    } finally {
      wasm.__wbindgen_free(pointer, length, 1);
    }
  };
  const failure = (index: number): unknown => {
    const thrown: unknown = wasm.__wbindgen_externrefs.get(index);
    wasm.__externref_table_dealloc(index);
    return thrown;
  };

  const provided: EngineImports = {
    error: (pointer, length) => new Error(read(pointer, length)),
    throw: (pointer, length) => {
      throw new Error(read(pointer, length));
    },
    setMessage: (pointer, length) => {
      (globalThis as PanicHost).PRISMA_WASM_PANIC_REGISTRY?.set_message(read(pointer, length));
    },
    initExternrefTable: () => {
      const table = wasm.__wbindgen_externrefs;
      const offset = table.grow(4);
      table.set(0, undefined);
      [undefined, null, true, false].forEach((value, at) => table.set(offset + at, value));
    },
  };

  const imports: WebAssembly.Imports = {};
  for (const { module: from, name } of WebAssembly.Module.imports(module)) {
    const known = IMPORTS.find(([pattern]) => pattern.test(name));
    if (known === undefined) {
      throw new Error(`Not the Prisma schema engine this version of prisma-x supports: it imports ${name}`);
    }
    (imports[from] ??= {})[name] = provided[known[1]];
  }
  wasm = (await WebAssembly.instantiate(module, imports)).exports as unknown as EngineExports;
  wasm.__wbindgen_start();

  const fallible = (call: (pointer: number, length: number) => [number, number, number, number]) => (params: string) => {
    const [pointer, length, error, failed] = call(...write(params));
    if (failed) throw failure(error);
    return take(pointer, length);
  };
  return {
    get_config: (params) => take(...wasm.get_config(...write(params))),
    lint: (input) => take(...wasm.lint(...write(input))),
    get_datamodel: fallible(wasm.get_datamodel),
    get_dmmf: fallible(wasm.get_dmmf),
    validate: (params) => {
      const [error, failed] = wasm.validate(...write(params));
      if (failed) throw failure(error);
    },
  };
}

type PanicHost = { PRISMA_WASM_PANIC_REGISTRY?: { set_message(message: string): void } };

/**
 * Loads the engine. Wait for it once, before the first call to a function that reads a schema.
 *
 * `source` is `src/prisma_schema_build_bg.wasm` of the `@prisma/prisma-schema-wasm` version this
 * package depends on.
 */
export async function init(source: EngineSource): Promise<void> {
  const engine = await instantiate(await compile(source));
  setEngineLoader(() => engine);
}
