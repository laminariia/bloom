// Копирует wasm MediaPipe в public/, чтобы версия всегда совпадала с установленным пакетом.
import { cpSync } from "node:fs";
cpSync("node_modules/@mediapipe/tasks-vision/wasm", "public/mediapipe/wasm", { recursive: true });
for (const name of ["vision_bundle.js", "LICENSE", "NOTICE"]) {
  cpSync("node_modules/@mediapipe/tasks-vision/" + name, "public/mediapipe/" + name);
}
