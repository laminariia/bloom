"use client";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import type { GardenState } from "@/types";
import type { RewardEvent } from "@/services/rewardService";
import { Stitches } from "./Stitches";
import { Plant } from "./Plant";
import { APPLE, DROP, PLOT_H, PLOT_W } from "@/lib/patterns";

interface Props {
  event: RewardEvent;
  garden: GardenState;
  title: string;
  /** Итог разминки: какие шаги сделаны. */
  done?: string[];
  /** Подпись главной кнопки. */
  more: string;
  onMore: () => void;
  onFinish: () => void;
  /** Передышка, после которой главная кнопка нажмётся сама (человек стоит далеко от экрана). */
  autoMs?: number;
}

/** Награда за шаг или за всю разминку: капли и что изменилось в саду. Изменение довышивается на глазах. */
export function RewardModal({ event, garden, title, done, more, onMore, onFinish, autoMs }: Props) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  const moreRef = useRef(onMore);
  useEffect(() => { moreRef.current = onMore; });
  const [left, setLeft] = useState(autoMs ? Math.ceil(autoMs / 1000) : 0);
  useEffect(() => {
    if (!autoMs) return;
    const end = performance.now() + autoMs;
    const id = setInterval(() => {
      const s = Math.ceil((end - performance.now()) / 1000);
      if (s <= 0) { clearInterval(id); moreRef.current(); } else setLeft(s);
    }, 250);
    return () => clearInterval(id);
  }, [autoMs]);
  const plot = event.plotId !== null ? garden.plots.find((p) => p.id === event.plotId) : null;

  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center bg-ink/35 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reward-title"
        className="linen w-full max-w-md p-7 text-center sm:p-9"
        initial={{ y: 24, scale: 0.96, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <h2 id="reward-title" className="text-3xl font-bold">{title}</h2>
        <div className="mx-auto mt-5 grid h-44 place-items-center rounded-2xl bg-aida">
          <svg viewBox={`-10 -10 ${PLOT_W * 10 + 20} ${PLOT_H * 10 + 20}`} className="h-40 w-auto" aria-hidden>
            {plot ? (
              <Plant plot={plot} x={0} y={0} selected={false} highlight />
            ) : (
              <g transform={event.action === "apple" ? "translate(25 50) scale(2)" : "translate(30 50) scale(1.6)"}>
                <Stitches pattern={event.action === "apple" ? APPLE : DROP} sew />
              </g>
            )}
          </svg>
        </div>
        <p className="mt-4 text-xl">{event.change}</p>
        {done && (
          <ul className="mt-4 flex flex-wrap justify-center gap-2">
            {done.map((d) => (
              <li key={d} className="flex items-center gap-1.5 rounded-full bg-leaf-soft px-3 py-1 text-base font-semibold text-leaf-deep">
                <Check className="size-4" strokeWidth={3} aria-hidden /> {d}
              </li>
            ))}
          </ul>
        )}
        <motion.p
          className="mt-3 inline-flex items-center gap-2 rounded-full bg-water-soft px-5 py-2 text-2xl font-bold text-water"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.35, type: "spring", stiffness: 380, damping: 18 }}
        >
          <svg viewBox="0 0 50 50" className="size-8" aria-hidden>
            <Stitches pattern={DROP} />
          </svg>
          +{event.drops} капель
        </motion.p>
        {event.bonus > 0 && (
          <motion.p
            className="mt-2 text-lg font-semibold text-leaf-deep"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
          >
            Из них {event.bonus} — за ровную серию, без единого срыва
          </motion.p>
        )}
        {autoMs && (
          <p className="mt-6 rounded-2xl bg-sun-soft px-4 py-3 text-xl font-semibold" role="status">
            Отдохните. Следующее начнётся само через <span className="tabular">{left}</span> с
          </p>
        )}
        <div className={`${autoMs ? "mt-4" : "mt-7"} grid gap-3`}>
          <button ref={first} className="btn btn-primary" onClick={onMore}>
            {more}
          </button>
          <button className="btn btn-quiet" onClick={onFinish}>
            Завершить занятие
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
