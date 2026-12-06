import { encodeMaiaInput, pickMaiaMove } from "@/lib/maia/maiaEncoding";

/**
 * Maia on the server, for the tournament bots.
 *
 * Uses the very ONNX Runtime Web files the browser loads (public/ort, wasm
 * backend, one thread), so there is no native module to build for the alpine
 * image: Node runs the wasm build as it is. The bundle is a plain script that
 * defines `ort`, so it is evaluated rather than imported, which also keeps the
 * bundler from trying to pack it. A 6-block net answers in ~20 ms.
 *
 * Node built-ins are loaded lazily: this file is reachable from
 * instrumentation.ts, which is also compiled for Edge.
 */
const nodeRequire = (name: string) => eval("require")(name);

type MaiaServerState = { ort?: Promise<any>; sessions: Map<string, Promise<any>> };

declare global {
  // eslint-disable-next-line no-var
  var _maiaServer: MaiaServerState | undefined;
}

function state(): MaiaServerState {
  return (globalThis._maiaServer ??= { sessions: new Map() });
}

function publicDir() {
  const path = nodeRequire("path");
  return process.env.MAIA_PUBLIC_DIR || path.join(process.cwd(), "public");
}

/**
 * The ORT bundle loads its wasm glue (an ES module) with a dynamic import().
 * Inside evaluated code that import only works in a plain Node process; under
 * vitest's sandbox, and possibly under the server bundle, it fails with
 * ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING. So no import() is left in either
 * file: the glue is rewritten into a function body (its two imports of Node
 * built-ins become requires) and handed to the bundle in place of its import.
 */
const ORT_GLUE_IMPORT = "import(/*webpackIgnore:true*/ /*@vite-ignore*/e)";

async function loadGlueFactory(dir: string) {
  const fs = nodeRequire("fs");
  const path = nodeRequire("path");
  const { pathToFileURL } = nodeRequire("url");
  const file = path.join(dir, "ort-wasm-simd-threaded.mjs");
  const source = String(fs.readFileSync(file, "utf8"))
    .replace(/await import\("module"\)/g, '__nodeImport("module")')
    .replace(/await import\("worker_threads"\)/g, '__nodeImport("worker_threads")')
    .replace(/import\.meta\.url/g, "__metaUrl")
    .replace(/export default (\w+);/, "__exports.default = $1;");
  if (/import\s*\(/.test(source) || /export\s/.test(source)) throw new Error("Unexpected ONNX Runtime glue file: re-check maiaServer.ts");
  const nodeImport = (name: string) => nodeRequire(name);
  // The glue ends with a top-level await, so it runs as an async function body.
  const run = new Function("__nodeImport", "__metaUrl", "__exports", `return (async () => {
${source}
})();`);
  const exported: { default?: unknown } = {};
  await run(nodeImport, pathToFileURL(file).href, exported);
  if (typeof exported.default !== "function") throw new Error("ONNX Runtime glue exported no factory");
  return exported.default;
}

function loadOrt() {
  const store = state();
  if (!store.ort) {
    store.ort = (async () => {
      const fs = nodeRequire("fs");
      const path = nodeRequire("path");
      const dir = path.join(publicDir(), "ort");
      const code = String(fs.readFileSync(path.join(dir, "ort.wasm.min.js"), "utf8"));
      if (!code.includes(ORT_GLUE_IMPORT)) throw new Error("Unexpected ONNX Runtime bundle: re-check maiaServer.ts");
      const factory = await loadGlueFactory(dir);
      const glueImport = async () => ({ default: factory });
      const ort = new Function("__ortImport", `${code.replace(ORT_GLUE_IMPORT, "__ortImport(e)")}
;return ort;`)(glueImport);
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = { mjs: "ort-wasm-simd-threaded.mjs" };
      ort.env.wasm.wasmBinary = fs.readFileSync(path.join(dir, "ort-wasm-simd-threaded.wasm"));
      return ort;
    })();
    store.ort.catch(() => {
      // Let a later move try again rather than caching the failure.
      state().ort = undefined;
    });
  }
  return store.ort;
}

function loadSession(model: string) {
  const store = state();
  let session = store.sessions.get(model);
  if (!session) {
    session = (async () => {
      const ort = await loadOrt();
      const fs = nodeRequire("fs");
      const path = nodeRequire("path");
      const bytes = fs.readFileSync(path.join(publicDir(), "maia", `${model}.onnx`));
      return ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
    })();
    session.catch(() => state().sessions.delete(model));
    store.sessions.set(model, session);
  }
  return session;
}

export async function maiaServerMove<T extends { from: string; to: string; promotion?: string; piece?: string }>(input: {
  model: string;
  /** The last positions, oldest first, ending with the one to move from (up to 8 are used). */
  fens: string[];
  legalMoves: T[];
  turn: "w" | "b";
  temperature?: number;
}) {
  const [ort, session] = await Promise.all([loadOrt(), loadSession(input.model)]);
  const tensor = new ort.Tensor("float32", encodeMaiaInput(input.fens), [1, 112, 8, 8]);
  const output = await session.run({ [session.inputNames[0]]: tensor });
  const policyName = session.outputNames.find((name: string) => name.includes("policy")) || session.outputNames[0];
  return pickMaiaMove(output[policyName].data, input.legalMoves, input.turn, input.temperature ?? 0);
}
