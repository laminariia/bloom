"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Circle } from "lucide-react";
import type { Arm } from "@/types";
import { abductionAngle, MAX_FRAME_GAP_MS, type Quality } from "@/services/movementAnalyzer";
import { exerciseById } from "@/config/exercises";

const CFG = exerciseById("abduction");
import type { Register } from "@/hooks/usePoseDetection";
import { armName } from "@/lib/hints";

const READY_MS = 1500;

interface Props {
  arm: Arm;
  register: Register;
  onReady: () => void;
}

/** Проверка положения: оба плеча и поражённая рука видны полторы секунды подряд. */
export function PositionCheck({ arm, register, onReady }: Props) {
  const [q, setQ] = useState<Quality>("no-person");
  const [stable, setStable] = useState(false);
  const okSince = useRef<number | null>(null);
  const last = useRef(0);
  const ready = useRef(onReady);
  useEffect(() => { ready.current = onReady; });

  useEffect(() => {
    return register((f) => {
      const m = abductionAngle(f.landmarks, arm, f.aspect, CFG.minVisibility);
      if (f.t - last.current > MAX_FRAME_GAP_MS || f.t <= last.current) okSince.current = null;
      last.current = f.t;
      if (m.quality === "ok") okSince.current ??= f.t;
      else okSince.current = null;
      setQ(m.quality);
      setStable(okSince.current !== null && f.t - okSince.current > READY_MS);
      if (okSince.current !== null && f.t - okSince.current >= READY_MS + 800) ready.current();
    });
  }, [arm, register]);

  const shoulders = q === "ok" || q === "facing" || q === "arm-hidden";
  const armSeen = q === "ok" || q === "facing";
  const items = [
    { ok: shoulders, text: "Видны оба плеча" },
    { ok: armSeen, text: `Видна ${armName(arm)} рука до локтя` },
    { ok: stable, text: "Положение устойчивое" },
  ];

  return (
    <div>
      <ul className="grid gap-3 text-xl">
        {items.map((it) => (
          <li key={it.text} className="flex items-center gap-3">
            {it.ok ? (
              <span className="grid size-9 place-items-center rounded-full bg-leaf text-white"><Check className="size-5" strokeWidth={3} aria-hidden /></span>
            ) : (
              <span className="grid size-9 place-items-center rounded-full bg-aida text-ink-soft"><Circle className="size-4" aria-hidden /></span>
            )}
            <span className={it.ok ? "font-semibold" : "text-ink-soft"}>{it.text}</span>
            <span className="sr-only">{it.ok ? "— да" : "— пока нет"}</span>
          </li>
        ))}
      </ul>
      <button className="btn btn-primary mt-7 w-full" disabled={!stable} onClick={onReady}>
        Всё видно, дальше
      </button>
      <p className="mt-3 text-lg text-ink-soft">Когда всё видно, дальше откроется само.</p>
    </div>
  );
}
