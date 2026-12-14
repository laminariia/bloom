"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getPoseLandmarker } from "@/services/poseDetection";
import type { Landmark } from "@/services/movementAnalyzer";

export type PoseStatus = "off" | "loading" | "ready" | "error";

/**
 * Подписка на кадры позы: потребитель один. Возвращает отписку, которая снимает только этого
 * потребителя, — экран, закрывающийся с анимацией, не отключит уже открывшийся следующий.
 */
export type Register = (fn: (f: PoseFrame) => void) => () => void;

export interface PoseFrame {
  landmarks: Landmark[] | null;
  /** Время кадра, мс (performance.now). */
  t: number;
  /** Ширина/высота видео. */
  aspect: number;
}

/**
 * Запускает MediaPipe Pose на каждом новом кадре видео и отдаёт результат в onFrame.
 * Состояние React не обновляется на каждый кадр: это делает потребитель.
 */
export function usePoseDetection(
  video: () => HTMLVideoElement | null,
  enabled: boolean,
  onFrame: (f: PoseFrame) => void,
) {
  const [status, setStatus] = useState<PoseStatus>("off");
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const cb = useRef(onFrame);
  useEffect(() => { cb.current = onFrame; });

  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    let alive = true;
    let lastTime = -1;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- статус загрузки модели
    setStatus("loading");
    getPoseLandmarker()
      .then((lm) => {
        if (!alive) return;
        setStatus("ready");
        const loop = () => {
          if (!alive) return;
          const v = video();
          if (v && v.currentTime !== lastTime) {
            lastTime = v.currentTime;
            const t = performance.now();
            try {
              const res = lm.detectForVideo(v, t);
              cb.current({ landmarks: res.landmarks[0] ?? null, t, aspect: v.videoWidth / v.videoHeight });
            } catch {
              cb.current({ landmarks: null, t, aspect: 4 / 3 });
            }
          }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      })
      .catch(() => alive && setStatus("error"));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [enabled, video, attempt]);

  return { status: enabled ? status : "off", retry };
}
