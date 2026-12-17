"use client";
import { useEffect, useState } from "react";
import type { Arm, Calibration as Cal } from "@/types";
import { calibrationOk, createCalibration, type CalibrationFrame } from "@/services/movementAnalyzer";
import type { ExerciseConfig } from "@/config/exercises";
import type { Register } from "@/hooks/usePoseDetection";
import { qualityHint } from "@/lib/hints";
import { ExerciseDemo } from "./ExerciseDemo";

interface Props {
  arm: Arm;
  exercise: ExerciseConfig;
  previous: Cal | undefined;
  register: Register;
  onDone: (c: Cal) => void;
}

const initial: CalibrationFrame = {
  step: "rest", quality: "ok", hold: 0, amplitude: null, result: null,
};

export function Calibration({ arm, exercise, previous, register, onDone }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [frame, setFrame] = useState(initial);
  useEffect(() => {
    const update = createCalibration(arm, exercise);
    return register(({ landmarks, aspect, t }) => {
      const next = update(landmarks, aspect, t);
      if (next.result) onDone(next.result);
      else setFrame(next);
    });
  }, [arm, exercise, attempt, register, onDone]);

  const { step, quality, hold, amplitude } = frame;
  const rest = step === "rest";
  const returning = step === "return";
  const hint = qualityHint(quality, arm) ?? (returning
    ? "Положение записано. Плавно опустите руку для завершения замера."
    : hold > 0
      ? "Удерживайте положение, пока вам удобно."
      : rest
        ? "Ждём, когда рука опустится и остановится."
        : "Двигайтесь в своём темпе. Если движение даётся трудно, можно пропустить задание.");
  return (
    <div>
      <h2 className="text-3xl font-bold">{rest ? "Рука в покое" : returning ? "Верните руку в покой" : exercise.title}</h2>
      <p className="mt-1 text-lg text-ink-soft">{arm === "left" ? "Левая" : "Правая"} рука, шаг {rest ? 1 : returning ? 3 : 2} из 3</p>
      {rest && <p className="mt-3 text-xl">Опустите обе руки после выбора. Оставьте кисть и оба плеча в кадре.</p>}
      {step === "max" && (
        <>
          <p className="mt-3 text-xl leading-relaxed">{exercise.calibrateMax} Ненадолго задержитесь в удобном положении.</p>
          <ExerciseDemo movement={exercise.id} arm={arm} className="mx-auto mt-4 h-40 w-auto" />
        </>
      )}
      <p className="mt-4 rounded-2xl bg-sun-soft px-5 py-4 text-xl font-semibold" role="status">{hint}</p>
      {!rest && (
        <p className="mt-3 text-lg tabular">
          Амплитуда сейчас {amplitude === null ? "—" : exercise.id === "abduction"
            ? `${Math.round(amplitude)}°`
            : `${Math.round(amplitude * 100)}% от ширины плеч`}
        </p>
      )}
      {!returning && (
        <label className="mt-3 block text-lg">
          Подтверждение неподвижного положения
          <progress className="block h-5 w-full accent-leaf" max={1} value={hold} />
        </label>
      )}
      {rest && previous && previous.arm === arm && calibrationOk(previous, exercise) && (
        <button className="btn btn-quiet mt-4" onClick={() => onDone(previous)}>Оставить прошлую настройку</button>
      )}
      {!rest && (
        <button type="button" className="btn btn-quiet mt-4" onClick={() => {
          setFrame(initial);
          setAttempt(n => n + 1);
        }}>
          Настроить заново
        </button>
      )}
    </div>
  );
}
