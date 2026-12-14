import type { PoseLandmarker } from "@mediapipe/tasks-vision";

// WASM и модель поставляются со сборкой.
// Кадры камеры обрабатываются только на устройстве и никуда не отправляются.
const WASM_URL = `${process.env.NEXT_PUBLIC_BASE_PATH}/mediapipe/wasm`;
const MODEL_URL = `${process.env.NEXT_PUBLIC_BASE_PATH}/mediapipe/pose_landmarker_lite.task`;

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
  instance.catch(() => (instance = null)); // Разрешить повторный запуск после сбоя.
  return instance;
}
