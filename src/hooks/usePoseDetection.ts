"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createDetector, loadModel, type Detector, type Engine, type Model } from "@/services/poseDetection";
import type { Landmark } from "@/services/movementAnalyzer";

export type PoseStatus = "off" | "loading" | "ready" | "error";
export type Register = (fn: (f: PoseFrame) => void) => () => void;
export interface PoseFrame {
  landmarks: Landmark[] | null;
  t: number;
  aspect: number;
}
type State = { model: Model | "off"; status: PoseStatus; error?: string };

export function usePoseDetection(
  video: () => HTMLVideoElement | null,
  model: Model | "off",
  onFrame: (f: PoseFrame) => void,
) {
  const [state, setState] = useState<State>({ model: "off", status: "off" });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  const cb = useRef(onFrame);
  useEffect(() => { cb.current = onFrame; });
  useEffect(() => {
    if (model === "off") return;
    // На холодном GPU первый расчёт может занять секунды даже после ready.
    const engines: Engine[] = [{worker:false,delegate:"CPU"}, {worker:false,delegate:"GPU"}];
    if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap !== "undefined")
      engines.unshift({worker:true,delegate:"CPU"}, {worker:true,delegate:"GPU"});
    const controller = new AbortController();
    const { signal } = controller;
    let raf = 0, watchdog = 0, epoch = 0;
    let detector: Detector | undefined;
    let accelerated: Detector | undefined;
    let samples = 0;
    let lastDelivery = performance.now(), lastImage = lastDelivery;
    let next = 0, busy = false, failures = 0, avg = 0, inWorker = false;
    let previous: HTMLVideoElement | null = null, frameId = -1;
    let bytes: Uint8Array;
    const lost = () => {
      lastDelivery = performance.now();
      epoch++;
      cb.current({ landmarks: null, aspect: 1, t: lastDelivery });
    };
    const visibility = () => {
      epoch++;
      lastImage = performance.now();
      if (document.hidden) lost();
    };
    const fail = (error: string) => {
      if (signal.aborted) return;
      lost();
      controller.abort();
      detector?.close();
      clearTimeout(watchdog);
      setState({ model, status: "error", error });
    };
    const start = async () => {
      if (signal.aborted) return;
      const engine = engines.shift();
      if (!engine) return fail("Не удалось запустить распознавание. Проверьте, доступен ли WebGL в браузере.");
      detector?.close();
      detector = undefined;
      setState({ model, status: "loading" });
      try {
        const created = await createDetector(model, bytes, engine, signal);
        if (signal.aborted) return created.close();
        clearTimeout(watchdog);
        detector = created;
        inWorker = engine.worker;
        failures = avg = 0;
        lastImage = lastDelivery = performance.now();
        setState({ model, status: "ready" });
      } catch (error) {
        if (signal.aborted) return;
        console.warn("Bloom", engine, error);
        return start();
      }
    };
    // A slow CPU can miss a double squeeze. Prepare GPU kernels off the UI
    // thread while the first detector continues to serve the camera.
    const accelerate = (current: Detector) => {
      if (!inWorker || engines[0]?.delegate !== "GPU" || !engines[0].worker) return;
      const gpu = engines.shift()!;
      void createDetector(model, bytes, gpu, signal).then(candidate => {
        if (signal.aborted || detector !== current) candidate.close();
        else accelerated = candidate;
      }, () => { /* The current detector still works. */ });
    };
    const timeout = () => fail("Распознавание долго не отвечает. Попробуйте запустить его снова.");
    const processFrame = async (v: HTMLVideoElement, t: number, run: number, current: Detector) => {
      busy = true;
      const aspect = v.videoWidth / v.videoHeight;
      let landmarks: Landmark[] | null = null;
      try {
        landmarks = await current.detect(v, t);
        failures = 0;
      } catch (error) {
        if (signal.aborted) return;
        if (accelerated) { busy = false; return; }
        if (inWorker || ++failures >= 3) {
          console.warn("Bloom tracking", error);
          lost();
          watchdog = window.setTimeout(timeout, 30000);
          await start();
          busy = false;
          return;
        }
      }
      busy = false;
      if (signal.aborted || document.hidden || v !== video()) return;
      const now = performance.now(), cost = now - t;
      avg = avg ? avg * .8 + cost * .2 : cost;
      if (++samples >= 6 && avg > 85) accelerate(current);
      if (run !== epoch) return;
      // Keep buttons responsive even in the synchronous fallback.
      next = t + Math.max(40, Math.min(200, avg * (inWorker ? 1 : 2.2)));
      if (cost > 300) return lost();
      // Arrival times drive the stall watchdog. Capture times drive gesture and exercise timing.
      lastDelivery = now;
      cb.current({ landmarks, t, aspect });
    };
    const loop = () => {
      if (signal.aborted) return;
      raf = requestAnimationFrame(loop);
      if (document.hidden || !detector) return;
      const t = performance.now();
      if (t - lastDelivery > 300) lost();
      if (busy || t < next) return;
      if (t - lastImage > 4500) return fail("От камеры нет новых кадров. Проверьте, доступна ли она.");
      if (accelerated) {
        // Switch only between frames. No gesture or hold may straddle two detectors.
        detector.close();
        detector = accelerated;
        accelerated = undefined;
        avg = 0;
        lost();
      }
      const v = video();
      if (!v || !v.videoHeight || v.paused) return;
      const id = v.getVideoPlaybackQuality?.().totalVideoFrames || v.currentTime;
      if (v === previous && frameId === id) return;
      previous = v;
      frameId = id;
      lastImage = t;
      void processFrame(v, t, epoch, detector);
    };

    document.addEventListener("visibilitychange", visibility);
    watchdog = window.setTimeout(timeout, 20000);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- new camera or explicit retry
    setState({ model, status: "loading" });
    loadModel(model, signal).then(async data => {
      bytes = data;
      await start();
      if (!signal.aborted) raf = requestAnimationFrame(loop);
    }, error => {
      if (!signal.aborted) {
        console.warn("Bloom model", error);
        fail("Не удалось загрузить модель с этого сайта. Повторите попытку или откройте обновлённую версию Bloom.");
      }
    });
    return () => {
      if (!signal.aborted) {
        controller.abort();
        detector?.close();
      }
      clearTimeout(watchdog);
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [model, video, attempt]);
  const status = model === "off" ? "off" : model === state.model ? state.status : "loading";
  return { status, error: status === "error" ? state.error : undefined, retry };
}
