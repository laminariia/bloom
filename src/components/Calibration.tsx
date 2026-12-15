"use client";
import { useEffect, useRef, useState } from "react";
import { useIsPresent } from "framer-motion";
import { Pause, RotateCcw, SkipForward } from "lucide-react";
import type { Arm, Calibration as Cal } from "@/types";
import { CalibrationCapture, type CalibrationStatus } from "@/services/movementAnalyzer";
import { taskRule, type ActionConfig, type ExerciseConfig } from "@/config/exercises";
import type { Register } from "@/hooks/usePoseDetection";
import { qualityHint, rangeInstruction, restInstruction } from "@/lib/hints";
import { TargetHint } from "./RepProgress";

export interface Setup {
  step: "rest" | "max" | "done" | "failed";
  measuring: boolean;
  countdown?: number;
}

export const initialSetup: Setup = { step: "rest", measuring: false };

interface Props {
  arm: Arm;
  exercise: ExerciseConfig;
  action: ActionConfig;
  register: Register;
  setup: Setup;
  onSetup: (next: Setup) => void;
  onDone: (c: Cal) => void;
  onSkip: () => void;
  onReset: () => void;
  test: boolean;
}

export function Calibration({ arm, exercise, action, register, setup, onSetup, onDone, onSkip, onReset, test }: Props) {
  const { step, measuring, countdown } = setup;
  const present = useIsPresent();
  const capture = useRef<CalibrationCapture | null>(null);
  const [result, setResult] = useState<Cal | null>(null);
  const [frame, setFrame] = useState<CalibrationStatus | null>(null);
  const progress = frame?.progress ?? 0;
  const phase = frame?.phase ?? "lower";
  const hint = qualityHint(frame?.quality, arm);

  useEffect(() => {
    if (!measuring || !present) return;
    if (step === "rest") capture.current = new CalibrationCapture(exercise, arm, test);
    const attempt = capture.current;
    if (!attempt) return;
    let finished = false;
    return register((f) => {
      if (finished || document.hidden) return;
      const next = attempt.update(f.landmarks, f.t, f.aspect);
      setFrame(next);
      if (next.step === step) return;
      finished = true;
      if (next.step === "done" || next.step === "failed") capture.current = null;
      setResult(next.calibration);
      onSetup({ step: next.step, measuring: next.step === "max", countdown: next.step === "done" ? 5 : undefined });
    });
  }, [measuring, present, step, register, onSetup, exercise, arm, test]);

  useEffect(() => {
    if (!present || !countdown) return;
    const timer = window.setTimeout(() => {
      if (document.hidden) return;
      if (countdown > 1) onSetup({ ...setup, countdown: countdown - 1 });
      else if (step === "rest") onSetup({ step, measuring: true });
      else if (result) onDone(result);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [present, result, countdown, setup, step, onDone, onSetup]);

  const start = () => {
    setFrame(null);
    onSetup({ step, measuring: true });
  };
  const reset = () => {
    capture.current = null;
    setResult(null);
    onReset();
  };
  const title = {
    rest: "Рука в покое",
    max: measuring && phase === "return" ? "Верните руку в покой" : "Комфортный предел",
    failed: "Замер не получился",
    done: "Замер завершён",
  }[step];
  const movement = action.id === "belt" ? "Рука через грудь в сторону пряжки"
    : action.id === "leaf" ? "Рука через грудь в сторону листка" : exercise.title;
  const rule = result && taskRule(exercise, action, result);
  const span = result ? result.max - result.rest : 0;
  const degrees = exercise.id === "abduction";

  return (
    <div>
      <p className="mb-2 text-lg font-semibold text-leaf-deep">
        {arm === "left" ? "Левая" : "Правая"} рука · {movement}
      </p>
      <h2 className="text-3xl font-bold">{title}</h2>
      {countdown && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="tabular text-2xl font-bold">
            {step === "rest" ? "Замер покоя" : "Начало"} через {countdown} с
          </p>
          <button type="button" className="btn btn-quiet" onClick={() => onSetup({ step, measuring: false })}>
            <Pause className="size-6" aria-hidden /> Остановить отсчёт
          </button>
        </div>
      )}
      {step === "done" && result && rule ? (
        <div className="mt-4 grid gap-4">
          {!countdown && (
            <p role="status" className="text-xl">Отсчёт остановлен. Отдохните и начните, когда будете готовы.</p>
          )}
          <div className="rounded-2xl bg-aida p-4">
            <p className="text-lg">{test ? "Синтетический размах" : "Размах от покоя до удобного положения"}</p>
            <p className="tabular mb-3 text-3xl font-bold">
              {span.toLocaleString("ru-RU", { maximumFractionDigits: degrees ? 1 : 2 })}
              {degrees ? "°" : " ширины плеч"}
            </p>
            <TargetHint rule={rule} />
          </div>
          <p className="text-lg text-ink-soft">Это ориентир игры. Камера не может определить боль или безопасность движения.</p>
          <button type="button" className="btn btn-primary" onClick={() => onDone(result)}>Начать упражнение</button>
        </div>
      ) : step === "failed" ? (
        <p role="status" className="mt-4 rounded-2xl bg-sun-soft p-4 text-xl">
          Опустите руку и отдохните. Проверьте, видны ли плечи и рука. Не тянитесь дальше ради замера.
          Можно повторить настройку или пропустить задание.
        </p>
      ) : (
        <div className="mt-3 grid gap-4">
          <p className="text-xl">{step === "rest" ? restInstruction
            : measuring && phase === "return" ? "Положение записано. Плавно опустите руку."
            : rangeInstruction(exercise.id)}</p>
          <p className="text-lg text-ink-soft">
            {step === "rest"
              ? "Сначала измерим положение в покое, затем движение в удобных для вас пределах."
              : "Не тянитесь дальше. Если чувствуете боль или усталость, остановитесь."}
          </p>
          {test && <p className="rounded-2xl bg-aida p-3 text-lg">
            {step === "rest" ? "Оставьте ползунок на нуле." : "Для примера поставьте ползунок на 80. Двигать рукой не нужно."}
          </p>}
          {measuring ? (
            <>
              {frame?.amplitude !== undefined && (
                <p className="tabular text-lg">Амплитуда сейчас {degrees
                  ? Math.round(frame.amplitude) + "°"
                  : Math.round(frame.amplitude * 100) + "% от ширины плеч"}</p>
              )}
              {phase !== "return" && (
                <div>
                  <p className="mb-1 text-lg">Подтверждение положения</p>
                  <div className="h-5 overflow-hidden rounded-full bg-aida" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-label="Подтверждение положения">
                    <div className="h-full rounded-full bg-leaf" style={{ width: `${progress * 100}%` }} />
                  </div>
                </div>
              )}
              <p role="status" className="text-lg">{hint ?? (phase === "return" ? "Ждём возвращения в исходное положение."
                : progress > 0 ? "Оставайтесь так, пока удобно."
                : phase === "lower" ? "Ждём, когда обе руки будут опущены."
                : "Покой измерен. Начните движение, когда будете готовы.")}</p>
              <button type="button" className="btn btn-quiet" onClick={reset}>
                <Pause className="size-6" aria-hidden /> Остановить замер
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={start}>
              Измерить покой
            </button>
          )}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-3">
        {!measuring && step !== "rest" && (
          <button type="button" className="btn btn-quiet grow px-4" onClick={reset}>
            <RotateCcw className="size-6" aria-hidden /> Настроить заново
          </button>
        )}
        <button type="button" className="btn btn-quiet grow px-4" onClick={onSkip}>
          <SkipForward className="size-6" aria-hidden /> Пропустить
        </button>
      </div>
    </div>
  );
}
