import type { Landmark } from "./movementAnalyzer";

export type Model = "pose" | "hand";
export type Engine = { worker: boolean; delegate: "GPU" | "CPU" };
export interface Detector {
  detect: (video: HTMLVideoElement, t: number) => Promise<Landmark[] | null>;
  close: () => void;
}

const root = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export async function loadModel(model: Model, signal: AbortSignal) {
  const name = model === "pose" ? "pose_landmarker_lite.task" : "hand_landmarker.task";
  const response = await fetch(root + "/mediapipe/" + name, { signal, cache: "no-cache" });
  if (!response.ok) throw Error(name + " HTTP " + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  // A static host may return its HTML fallback with HTTP 200.
  if (bytes.length < 1024 || bytes[2] !== 0x50 || bytes[3] !== 0x4b) throw Error("Invalid " + name);
  return bytes;
}

function options(model: Model, modelAssetBuffer: Uint8Array, delegate: "GPU" | "CPU") {
  const baseOptions = { delegate, modelAssetBuffer };
  const runningMode = "VIDEO" as const;
  return model === "pose"
    ? { baseOptions, runningMode, numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 }
    : { baseOptions, runningMode, numHands: 2, minHandDetectionConfidence: .55, minHandPresenceConfidence: .55, minTrackingConfidence: .5 };
}

// No queue. The caller waits for the previous frame before acquiring another one.
async function startWorker(model: Model, bytes: Uint8Array, delegate: Engine["delegate"], signal: AbortSignal): Promise<Detector> {
  const worker = new Worker(root + "/vision.worker.js");
  let timer = 0;
  let rejectPending: ((reason: Error) => void) | undefined;
  const close = () => {
    clearTimeout(timer);
    worker.terminate();
    rejectPending?.(new Error("Worker stopped"));
    signal.removeEventListener("abort", close);
  };
  signal.addEventListener("abort", close);
  function send(data: object, transfer: Transferable[] = []) {
    return new Promise<Landmark[] | null>((resolve, reject) => {
      signal.throwIfAborted();
      rejectPending = reject;
      timer = window.setTimeout(() => reject(new Error("Worker timeout")), transfer.length ? 2500 : delegate === "GPU" ? 25000 : 8000);
      worker.onerror = e => { e.preventDefault(); reject(new Error(e.message)); };
      worker.onmessageerror = () => reject(new Error("Worker message failed"));
      worker.onmessage = ({ data }) => {
        if (data.error) reject(new Error(data.error));
        else resolve(data.landmarks ?? null);
      };
      worker.postMessage(data, transfer);
    }).finally(() => { clearTimeout(timer); rejectPending = undefined; });
  }
  try {
    await send({ model, options: options(model, bytes, delegate) });
  } catch (error) {
    close();
    throw error;
  }
  return {
    close,
    async detect(video, t) {
      const bitmap = await createImageBitmap(video);
      try {
        return await send({ bitmap, t }, [bitmap]);
      } finally {
        bitmap.close();
      }
    },
  };
}

export async function createDetector(model: Model, bytes: Uint8Array, engine: Engine, signal: AbortSignal): Promise<Detector> {
  signal.throwIfAborted();
  if (engine.worker) return startWorker(model, bytes, engine.delegate, signal);
  const { FilesetResolver, HandLandmarker, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(root + "/mediapipe/wasm");
  signal.throwIfAborted();
  const config = options(model, bytes, engine.delegate);
  const lm = model === "pose"
    ? await PoseLandmarker.createFromOptions(files, config)
    : await HandLandmarker.createFromOptions(files, config);
  return {
    close: () => lm.close(),
    async detect(video, t) {
      const { landmarks } = lm.detectForVideo(video, t);
      return landmarks.length === 1 ? landmarks[0] : null;
    },
  };
}
