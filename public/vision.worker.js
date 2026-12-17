// Classic worker. MediaPipe's WASM loader uses importScripts.
importScripts("./mediapipe/vision_bundle.js");
let detector;
self.onmessage = async ({ data }) => {
  const { bitmap, t, model, options } = data;
  try {
    if (bitmap) {
      const { landmarks } = detector.detectForVideo(bitmap, t);
      self.postMessage({ landmarks: landmarks.length === 1 ? landmarks[0] : null });
    } else {
      const { FilesetResolver, PoseLandmarker, HandLandmarker } = self.Vision;
      const files = await FilesetResolver.forVisionTasks(new URL("./mediapipe/wasm", self.location.href).href);
      const Task = model === "pose" ? PoseLandmarker : HandLandmarker;
      detector = await Task.createFromOptions(files, options);
      // Compile and test the graph without touching a camera frame.
      const blank = new OffscreenCanvas(640,480);
      blank.getContext("2d").fillRect(0,0,640,480);
      detector.detectForVideo(blank, 1);
      self.postMessage({ ready: true });
    }
  } catch (error) {
    self.postMessage({ error: String(error) });
  } finally {
    bitmap?.close();
  }
};
