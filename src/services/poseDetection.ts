import type { PoseLandmarker } from "@mediapipe/tasks-vision";

// wasm лежит в public/ (scripts/copy-mediapipe.mjs), модель грузится один раз с сервера Google.
// Кадры камеры обрабатываются только на устройстве и никуда не отправляются.
const WASM_URL = `${process.env.NEXT_PUBLIC_BASE_PATH}/mediapipe/wasm`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

let instance: Promise<PoseLandmarker> | null = null;

async function create(delegate: "GPU" | "CPU") {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  return PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: "VIDEO",
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

export function getPoseLandmarker(): Promise<PoseLandmarker> {
  instance ??= create("GPU").catch(() => create("CPU"));
  instance.catch(() => (instance = null)); // дать повторить после сбоя сети
  return instance;
}
