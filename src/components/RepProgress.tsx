"use client";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import type { Frame } from "@/services/movementAnalyzer";
import type { ChallengeKind, TaskRule } from "@/config/exercises";

/** Сделанные повторы — зелёные галочки, оставшиеся — пунктирные клетки. */
export function RepChecks({ reps, total, streak }: { reps: number; total: number; streak: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={reps} aria-label="Сделано движений">
      <ol className="flex gap-2" aria-hidden>
        {Array.from({ length: total }, (_, i) =>
          i < reps ? (
            <motion.li
              key={`d${i}`}
              className="grid size-10 place-items-center rounded-xl bg-leaf text-white"
              initial={{ scale: 0.4 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 16 }}
            >
              <Check className="size-6" strokeWidth={3.2} />
            </motion.li>
          ) : (
            <li key={i} className="size-10 rounded-xl border-2 border-dashed border-aida-hole" />
          ),
        )}
      </ol>
      <span className="tabular text-2xl font-bold">
        {reps} <span className="text-ink-soft">из {total}</span>
      </span>
      {streak >= 2 && (
        <motion.span
          key={streak}
          className="rounded-full bg-sun-soft px-3 py-1 text-lg font-bold"
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
        >
          Ровно {streak} подряд
        </motion.span>
      )}
    </div>
  );
}

export function TargetHint({ rule }: { rule: TaskRule }) {
  const lo = Math.round(rule.lo * 100);
  const hi = Math.round(rule.hi * 100);
  return (
    <p className="text-lg">
      <strong>{hi < 100 ? `Игровая зона — ${lo}–${hi}%` : `Порог игры — ${lo}%`}</strong> вашего комфортного размаха.
      Дальше тянуться не нужно.
    </p>
  );
}

const MAX = 1; // край шкалы — измеренный комфортный предел

/** Где сейчас рука относительно цели: заливка, цель (отметка или «окошко») и удержание. */
export function ArmMeter({ frame, rule, kind, cue = "Держите…" }: { frame: Frame | null; rule: TaskRule; kind: ChallengeKind; cue?: string }) {
  const p = Math.max(0, Math.min(MAX, frame?.progress ?? 0)) / MAX;
  const lo = rule.lo / MAX;
  const hi = rule.hi < MAX ? rule.hi / MAX : null;
  const holding = frame?.phase === "holding";
  const lost = !frame || frame.phase === "lost";
  const left = Math.max(0, Math.ceil((rule.holdMs * (1 - (frame?.hold ?? 0))) / 1000));
  const msg = lost
    ? "Ждём, когда рука будет видна"
    : frame.phase === "paused"
      ? "Пауза"
      : frame.phase === "over"
        ? "Вернитесь в удобное положение"
        : holding
          ? kind === "reps" ? cue : `${cue} ${left} с`
          : frame.phase === "returning"
            ? "Отлично! Теперь опустите руку"
            : "Двигайтесь только пока удобно";
  return (
    <div>
      <TargetHint rule={rule} />
      <p className="mt-2 text-xl font-semibold" aria-live="polite">{msg}</p>
      <div className="relative mt-3 h-8 rounded-full bg-aida-hole/60">
        {hi !== null && (
          <div
            className="absolute inset-y-[-6px] rounded-lg border-[3px] border-dashed border-rose bg-rose/10"
            style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%` }}
            aria-hidden
          />
        )}
        <div
          className={`relative h-full rounded-full transition-[width] duration-75 ${lost ? "bg-aida-hole" : holding ? "bg-sun" : "bg-leaf"}`}
          style={{ width: `${(lost ? 0 : p) * 100}%` }}
        />
        {hi === null && (
          <div className="absolute inset-y-[-6px] w-1.5 -translate-x-1/2 rounded-full bg-rose" style={{ left: `${lo * 100}%` }} aria-hidden />
        )}
      </div>
      {kind !== "reps" && (
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-aida" aria-hidden>
          <div className="h-full rounded-full bg-sun transition-[width] duration-100" style={{ width: `${(holding ? frame!.hold : 0) * 100}%` }} />
        </div>
      )}
    </div>
  );
}
