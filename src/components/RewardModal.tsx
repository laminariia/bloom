"use client";
import { useEffect, useRef } from "react";
import { CameraTools } from "./HandsFree";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import type { RewardEvent } from "@/services/rewardService";
import { Stitches } from "./Stitches";
import { APPLE, DROP, PLOT_H, PLOT_W } from "@/lib/patterns";

interface Props {
  event: RewardEvent;
  title: string;
  /** Итог разминки: какие шаги сделаны. */
  done?: string[];
  /** Подпись главной кнопки. */
  more: string;
  onMore: () => void;
  onFinish: () => void;
}

export function RewardModal({ event, title, done, more, onMore, onFinish }: Props) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);

  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/35 p-4"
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
            <g transform={event.action === "apple" ? "translate(25 50) scale(2)" : "translate(30 50) scale(1.6)"}>
              <Stitches pattern={event.action === "apple" ? APPLE : DROP} sew />
            </g>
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
        {event.drops > 0 && <motion.p
          className="mt-3 inline-flex items-center gap-2 rounded-full bg-water-soft px-5 py-2 text-2xl font-bold text-water"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.35, type: "spring", stiffness: 380, damping: 18 }}
        >
          <svg viewBox="0 0 50 50" className="size-8" aria-hidden>
            <Stitches pattern={DROP} />
          </svg>
          +{event.drops} капель
        </motion.p>}
        <p className="mt-5 text-lg">Отдохните. Продолжайте, когда будете готовы.</p>
        <div className="mt-4 grid gap-3">
          <button data-first="" ref={first} className="btn btn-primary" onClick={onMore}>
            {more}
          </button>
          <button className="btn btn-quiet" onClick={onFinish}>
            Завершить занятие
          </button>
          <CameraTools session mirror={false}/>
        </div>
      </motion.div>
    </motion.div>
  );
}
