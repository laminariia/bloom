// Загрузка только файлов моделей версии 1. Кадры здесь не используются.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const models = [
  ["pose_landmarker/pose_landmarker_lite", "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"],
  ["hand_landmarker/hand_landmarker", "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"],
];
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
await mkdir("public/mediapipe", {recursive: true});
for (const [model, digest] of models) {
  const name = model.split("/")[1] + ".task";
  const path = "public/mediapipe/" + name;
  const old = await readFile(path).catch(() => null);
  if (old && hash(old) === digest) continue;
  const repo = name.startsWith("pose") ? "MediaPipe-PoseLandmarker-Lite" : "MediaPipe-HandLandmarker-Full";
  const urls = [
    "https://storage.googleapis.com/mediapipe-models/" + model + "/float16/1/" + name,
    "https://huggingface.co/litert-community/" + repo + "/resolve/main/" + name,
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, {signal: AbortSignal.timeout(60000)});
      if (!res.ok) throw Error(name + " " + res.status);
      const data = Buffer.from(await res.arrayBuffer());
      if (hash(data) !== digest) throw Error("SHA256 mismatch: " + name);
      await writeFile(path, data);
      console.log(name, data.length, "bytes, SHA256 OK");
      break;
    } catch (err) {
      if (url === urls.at(-1)) throw err;
      console.warn("Trying verified mirror for", name);
    }
  }
}
