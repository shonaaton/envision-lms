"use client";

import { encodeMaiaInput, pickMaiaMove } from "./maiaEncoding";

// Maia-1 runs in the browser: ONNX Runtime Web (public/ort, MIT) + the lc0-exported nets in
// public/maia (GPL-3, CSSLab/maia-chess via huggingface.co/cstr/maia-chess-onnx-opset15).
// The runtime is a ~15 MB download, loaded only when someone picks a Maia bot.

type OrtModule = {
  env: { wasm: { wasmPaths?: string; numThreads?: number; proxy?: boolean } };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown;
  InferenceSession: { create: (url: string, options?: Record<string, unknown>) => Promise<OrtSession> };
};
type OrtSession = {
  inputNames: string[];
  outputNames: string[];
  run: (feeds: Record<string, unknown>) => Promise<Record<string, { data: ArrayLike<number> }>>;
};

let ortPromise: Promise<OrtModule> | null = null;
const sessions = new Map<string, Promise<OrtSession>>();

function loadOrt() {
  if (ortPromise) return ortPromise;
  ortPromise = new Promise<OrtModule>((resolve, reject) => {
    const existing = (window as any).ort as OrtModule | undefined;
    const ready = (ort: OrtModule) => {
      ort.env.wasm.wasmPaths = "/ort/";
      // Threads need cross-origin isolation, which the LMS does not set; one thread is plenty
      // for a 6-block net (a few ms a move).
      ort.env.wasm.numThreads = 1;
      resolve(ort);
    };
    if (existing) return ready(existing);
    const script = document.createElement("script");
    script.src = "/ort/ort.wasm.min.js";
    script.async = true;
    script.onload = () => {
      const ort = (window as any).ort as OrtModule | undefined;
      if (ort) ready(ort);
      else reject(new Error("ONNX Runtime did not load"));
    };
    script.onerror = () => reject(new Error("ONNX Runtime did not load"));
    document.head.appendChild(script);
  }).catch((error) => {
    ortPromise = null;
    throw error;
  });
  return ortPromise;
}

/** Download the runtime and one net ahead of the first move. Safe to call repeatedly. */
export function preloadMaia(model: string) {
  let session = sessions.get(model);
  if (!session) {
    session = loadOrt()
      .then((ort) => ort.InferenceSession.create(`/maia/${model}.onnx`, { executionProviders: ["wasm"] }))
      .catch((error) => {
        sessions.delete(model);
        throw error;
      });
    sessions.set(model, session);
  }
  return session;
}

export async function maiaBestMove<T extends { from: string; to: string; promotion?: string; piece?: string }>(input: {
  model: string;
  fens: string[];
  legalMoves: T[];
  turn: "w" | "b";
  temperature?: number;
}) {
  const [ort, session] = await Promise.all([loadOrt(), preloadMaia(input.model)]);
  const tensor = new ort.Tensor("float32", encodeMaiaInput(input.fens), [1, 112, 8, 8]);
  const output = await session.run({ [session.inputNames[0]]: tensor });
  const policyName = session.outputNames.find((name) => name.includes("policy")) || session.outputNames[0];
  return pickMaiaMove(output[policyName].data, input.legalMoves, input.turn, input.temperature ?? 0);
}
