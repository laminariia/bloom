"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExerciseConfig, TaskRule } from "@/config/exercises";
import type { Calibration } from "@/types";
import { MovementAnalyzer, type Frame } from "@/services/movementAnalyzer";
import type { PoseFrame } from "./usePoseDetection";

const UI_INTERVAL_MS = 66;

/** Связывает кадры позы с анализатором и отдаёт UI-состояние не чаще ~15 раз в секунду. */
export function useExercise(
  config: ExerciseConfig,
  rule: TaskRule | null,
  calibration: Calibration | null,
  onFrame: (frame: Frame, t: number, pause: () => void) => void,
) {
  const analyzer = useMemo(
    () => (calibration && rule ? new MovementAnalyzer(config, rule, calibration) : null),
    [config, rule, calibration],
  );
  const [frame, setFrame] = useState<Frame | null>(null);
  // Пауза принадлежит конкретному анализатору: новое задание (новая калибровка или шаг) начинается без паузы.
  const [pausedOn, setPausedOn] = useState<MovementAnalyzer | null>(null);
  const paused = analyzer !== null && pausedOn === analyzer;
  const last = useRef({ t: 0, phase: "", quality: "" });
  const frameCb = useRef(onFrame);
  useEffect(() => { frameCb.current = onFrame; });

  const pause = useCallback(() => { analyzer?.pause(); setPausedOn(analyzer); }, [analyzer]);

  const handle = useCallback(
    (f: PoseFrame) => {
      if (!analyzer) return;
      const r = analyzer.update(f.landmarks, f.t, f.aspect);
      frameCb.current(r, f.t, pause);
      const l = last.current;
      if (r.counted || r.phase !== l.phase || r.quality !== l.quality || f.t - l.t > UI_INTERVAL_MS) {
        last.current = { t: f.t, phase: r.phase, quality: r.quality };
        setFrame(r);
      }
    },
    [analyzer, pause],
  );

  const resume = useCallback(() => { analyzer?.resume(); setPausedOn(null); }, [analyzer]);
  const resetReps = useCallback(() => { analyzer?.resetReps(); setFrame(null); }, [analyzer]);

  return { frame, handle, paused, pause, resume, resetReps };
}
