// Подготавливает локальную модель до запуска dev-сервера или сборки.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";

const name = "pose_landmarker_lite.task";
const directory = new URL("../public/mediapipe/", import.meta.url);
const destination = new URL(name, directory);
const digest = "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a";
const sources = [
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/" + name,
  "https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite/resolve/main/" + name,
];

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const existing = await readFile(destination).catch(error => {
  if (error.code !== "ENOENT") throw error;
});
if (existing && hash(existing) === digest) process.exit(0);

const errors = [];
let model;
for (const source of sources) {
  try {
    const response = await fetch(source, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (hash(bytes) !== digest) throw new Error("SHA-256 mismatch");
    model = bytes;
    break;
  } catch (error) {
    errors.push(new Error(source, { cause: error }));
  }
}
if (!model) throw new AggregateError(errors, `Could not prepare ${name}`);

await mkdir(directory, { recursive: true });
const temporary = new URL(`.${name}.${randomUUID()}.tmp`, directory);
try {
  await writeFile(temporary, model);
  await rename(temporary, destination);
} finally {
  await rm(temporary, { force: true });
}
