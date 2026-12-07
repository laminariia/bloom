"use client";
import { useEffect, useRef, useState } from "react";
import type { Arm, Calibration as Cal } from "@/types";
import { calibrationFromSamples, calibrationOk, measure, type Landmark } from "@/services/movementAnalyzer";
import type { ExerciseConfig } from "@/config/exercises";
import type { Register } from "@/hooks/usePoseDetection";
import { armName } from "@/lib/hints";
import { ExerciseDemo } from "./ExerciseDemo";

const MEASURE_MS = 3000;
/** Сколько рука должна быть видна, прежде чем начнётся замер покоя. */
const WAIT_MS = 3000;
const RETRY_MS = 5000;

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;

type Step = "rest" | "max" | "failed" | "done";

interface Props {
  arm: Arm;
  exercise: ExerciseConfig;
  previous: Cal | undefined;
  register: Register;
  onDone: (c: Cal) => void;
}

/**
 * Калибровка под человека для конкретного движения: покой и комфортный максимум.
 * Замер идёт только пока рука хорошо видна; задания потом считаются от этого диапазона.
 */
export function Calibration({ arm, exercise: CFG, previous, register, onDone }: Props) {
  const [step, setStep] = useState<Step>("rest");
  const [measuring, setMeasuring] = useState(false);
  const [done, setDone] = useState(0); // 0..1
  const [seen, setSeen] = useState(true);
  const samples = useRef<{ rest: number[]; max: number[] }>({ rest: [], max: [] });
  const acc = useRef({ ms: 0, last: 0 });
  /** Поза в покое: от её плеч меряем максимум — так же, как потом в задании (см. measure, ref). */
  const restPose = useRef<Landmark[] | null>(null);

  useEffect(() => {
    if (!measuring) return;
    acc.current = { ms: 0, last: 0 };
    const bucket = step === "rest" ? samples.current.rest : samples.current.max;
    bucket.length = 0;
    return register((f) => {
      const m = measure(CFG.id, f.landmarks, arm, f.aspect, CFG.minVisibility, step === "max" ? restPose.current : null);
      const dt = acc.current.last ? Math.min(100, f.t - acc.current.last) : 0;
      acc.current.last = f.t;
      setSeen(m.quality === "ok");
      if (m.quality !== "ok" || m.value === null) return;
      if (step === "rest") restPose.current = f.landmarks;
      bucket.push(m.value);
      acc.current.ms += dt;
      setDone(Math.min(1, acc.current.ms / MEASURE_MS));
      if (acc.current.ms >= MEASURE_MS) {
        setMeasuring(false);
        setDone(0);
        if (step === "rest") setStep("max");
        else {
          const cal = calibrationFromSamples(arm, samples.current.rest, samples.current.max, CFG);
          // Готово: больше не слушаем камеру, кадры уходят заданию.
          if (cal) { setStep("done"); onDone(cal); }
          else setStep("failed");
        }
      }
    });
  }, [measuring, step, arm, register, onDone, CFG]);

  /*
   * Замер запускается сам, без кнопок: человек уже отошёл от экрана.
   * Покой — после отсчёта, пока рука видна. Максимум — как только рука заметно сдвинулась.
   */
  const [countdown, setCountdown] = useState(Math.ceil(WAIT_MS / 1000));
  useEffect(() => {
    if (measuring || step === "failed" || step === "done") return;
    let okMs = 0, last = 0;
    const rest = median(samples.current.rest);
    return register((f) => {
      const m = measure(CFG.id, f.landmarks, arm, f.aspect, CFG.minVisibility, step === "max" ? restPose.current : null);
      const ok = m.quality === "ok" && m.value !== null;
      setSeen(ok);
      if (step === "max") {
        if (ok && m.value! - rest >= CFG.minCalibrationRange) setMeasuring(true);
        return;
      }
      okMs = ok ? okMs + (last ? Math.min(100, f.t - last) : 0) : 0;
      last = f.t;
      setCountdown(Math.max(1, Math.ceil((WAIT_MS - okMs) / 1000)));
      if (okMs >= WAIT_MS) setMeasuring(true);
    });
  }, [measuring, step, arm, register, CFG]);

  // Не получилось — через несколько секунд пробуем заново, тоже без кнопки.
  useEffect(() => {
    if (step !== "failed") return;
    const id = setTimeout(() => setStep("rest"), RETRY_MS);
    return () => clearTimeout(id);
  }, [step]);

  const text = {
    rest: { h: "Рука в покое", p: `Опустите ${armName(arm) === "левая" ? "левую" : "правую"} руку свободно вдоль тела и не двигайте ею 3 секунды.` },
    max: { h: CFG.title, p: CFG.calibrateMax },
    failed: { h: "Не получилось измерить", p: "Не удалось надёжно измерить. В покое рука должна свободно висеть вниз, а камера — видеть вас от головы до пояса. Сядьте чуть дальше от камеры и попробуйте ещё раз, без боли." },
    done: { h: "Готово", p: "Настройка сохранена. Начинаем задание." },
  }[step];

  return (
    <div>
      <h2 className="text-3xl font-bold">{text.h}</h2>
      <p className="mt-1 text-lg text-ink-soft">Настройка движения «{CFG.title}» под вас, шаг {step === "rest" ? 1 : 2} из 2</p>
      <p className="mt-3 text-xl leading-relaxed">{text.p}</p>
      {step === "max" && <ExerciseDemo movement={CFG.id} arm={arm} className="mx-auto mt-4 h-40 w-auto" />}

      {measuring ? (
        <div className="mt-6" role="status" aria-live="polite">
          <div className="h-5 overflow-hidden rounded-full bg-aida">
            <div className="h-full rounded-full bg-leaf transition-[width] duration-100" style={{ width: `${done * 100}%` }} />
          </div>
          <p className="mt-3 text-lg">{seen ? "Замеряем… держите так" : "Руку не видно — замер на паузе"}</p>
        </div>
      ) : (
        <div className="mt-6 grid gap-3">
          <p className="rounded-2xl bg-sun-soft px-5 py-4 text-xl font-semibold" role="status" aria-live="polite">
            {step === "failed"
              ? "Сейчас попробуем ещё раз"
              : !seen
                ? "Встаньте так, чтобы руку было видно в камере — замер начнётся сам"
                : step === "rest"
                  ? <>Замер начнётся сам через <span className="tabular">{countdown}</span> с</>
                  : "Замер начнётся сам, как только рука двинется"}
          </p>
          {previous && previous.arm === arm && calibrationOk(previous, CFG) && step === "rest" && (
            <button className="btn btn-quiet" onClick={() => onDone(previous)}>
              Оставить прошлую настройку
            </button>
          )}
        </div>
      )}
    </div>
  );
}
