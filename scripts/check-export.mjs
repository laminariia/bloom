import { readFile, copyFile } from "node:fs/promises";
import assert from "node:assert/strict";

const prefix = process.env.PAGES_BASE_PATH;
if (prefix !== undefined) {
  // On Windows the exporter writes a subdirectory, while Link prefetch
  // requests the flattened segment. Retain both for plain static hosts.
  for (const route of ["session", "progress", "garden"]) {
    const stem = "out/" + route + "/__next." + route;
    const flat = stem + ".__PAGE__.txt";
    if (!(await readFile(flat).catch(() => null))) await copyFile(stem + "/__PAGE__.txt", flat);
  }
  for (const route of ["", "session/", "progress/", "garden/"]) {
    const html = await readFile("out/" + route + "index.html", "utf8");
    assert(html.includes('src="' + prefix + '/_next/'), "Wrong base path in " + (route || "home"));
  }
  for (const path of [
    "vision.worker.js", "mediapipe/vision_bundle.js",
    "mediapipe/pose_landmarker_lite.task", "mediapipe/hand_landmarker.task",
    "mediapipe/wasm/vision_wasm_internal.js", "mediapipe/wasm/vision_wasm_internal.wasm",
  ]) {
    const bytes = await readFile("public/" + path);
    assert(bytes.length && bytes.equals(await readFile("out/" + path)), "Missing or stale " + path);
  }
  console.log("Checked exported tracking assets at " + prefix + "/");
}
