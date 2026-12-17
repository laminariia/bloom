"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Hand } from "lucide-react";
import type { Landmark } from "@/services/movementAnalyzer";
import { activate, controls } from "@/lib/focus";
import { pointer } from "@/lib/handPointer";

/** Сколько держать кружок на кнопке, чтобы она нажалась. */
const DWELL_MS = 1600;
/** Сколько руки должны побыть опущенными, прежде чем можно выбирать. */
const DOWN_MS = 300;

type Status = "off" | "away" | "lower" | "ready" | "pointing";

const TEXT: Record<Exclude<Status, "off">, string> = {
  away: "Сядьте так, чтобы камера видела плечи — тогда можно управлять рукой",
  lower: "Опустите руки, потом поднимите одну — появится кружок",
  ready: "Поднимите руку и наведите кружок на кнопку",
  pointing: "Держите кружок на кнопке — она нажмётся сама",
};

/** Кнопка под кружком (с запасом по краям). В открытом окне — только кнопки окна. */
type Target = HTMLElement | SVGElement;
function hit(x: number, y: number): Target | null {
  let best: Target | null = null, bestD = 28, bestArea = Infinity;
  for (const el of controls()) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    const area = r.width * r.height;
    if (d < bestD || (d === bestD && area < bestArea)) { best = el; bestD = d; bestArea = area; }
  }
  return best;
}

interface Props {
  enabled: boolean;
  /** Смена экрана: после неё руки надо опустить, прежде чем выбирать, — чтобы ничего не нажать случайно. */
  screen: string;
  landmarksRef: RefObject<Landmark[] | null>;
  aspectRef: RefObject<number>;
  /** В меню без подсказок «как начать»: человек может сидеть с мышкой. Показываем, только когда рука поднята. */
  quiet?: boolean;
}

/**
 * Управление без касаний: поднятая рука водит кружок по экрану, задержка на кнопке её нажимает.
 * Человек сидит в метре от камеры и не подходит к ноутбуку. Видео никуда не уходит — работают
 * те же точки позы, что и в упражнениях.
 */
export function HandCursor({ enabled, screen, landmarksRef, aspectRef, quiet }: Props) {
  const dot = useRef<HTMLDivElement>(null);
  const arc = useRef<SVGCircleElement>(null);
  const [status, setStatus] = useState<Status>("off");

  useEffect(() => {
    if (!enabled) return;
    let raf = 0, shown: Status = "off";
    const st = {
      armed: false, downSince: 0, hand: -1,
      pos: null as { x: number; y: number } | null,
      target: null as Target | null, since: 0,
    };
    const show = (s: Status) => { if (s !== shown) { shown = s; setStatus(s); } };
    const aim = (el: Target | null, now: number) => {
      if (st.target === el) return;
      st.target?.removeAttribute("data-air-hover");
      el?.setAttribute("data-air-hover", "");
      st.target = el;
      st.since = now;
    };
    const hide = (now: number) => {
      aim(null, now);
      st.pos = null;
      if (dot.current) dot.current.style.opacity = "0";
    };

    let lastTick = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - lastTick > 300) { hide(now); st.armed = false; st.downSince = 0; }
      lastTick = now;
      const lms = landmarksRef.current;
      const p = lms ? pointer(lms, aspectRef.current || 4 / 3, st.hand) : "away";
      if (p === "away" || p === null) {
        st.hand = -1;
        hide(now);
        if (p === null) {
          st.downSince ||= now;
          if (now - st.downSince > DOWN_MS) st.armed = true;
        } else { st.downSince = 0; st.armed = false; }
        show(p === "away" ? "away" : st.armed ? "ready" : "lower");
        return;
      }
      st.downSince = 0;
      st.hand = p.hand;
      if (!st.armed) { hide(now); show("lower"); return; }

      const x = p.x * window.innerWidth, y = p.y * window.innerHeight;
      st.pos = st.pos ? { x: st.pos.x + (x - st.pos.x) * 0.3, y: st.pos.y + (y - st.pos.y) * 0.3 } : { x, y };
      const el = hit(st.pos.x, st.pos.y);
      aim(el, now);
      const k = el ? Math.min(1, (now - st.since) / DWELL_MS) : 0;
      if (dot.current) {
        dot.current.style.opacity = "1";
        dot.current.style.transform = `translate(${st.pos.x - 36}px, ${st.pos.y - 36}px)`;
      }
      arc.current?.setAttribute("stroke-dashoffset", String(201 * (1 - k)));
      show("pointing");
      if (el && k >= 1) {
        aim(null, now);
        st.armed = false; // следующее нажатие — только после того, как рука опустится
        activate(el);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      st.target?.removeAttribute("data-air-hover");
      setStatus("off");
    };
  }, [enabled, screen, landmarksRef, aspectRef]);

  if (!enabled) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[60]" aria-hidden>
      <div ref={dot} className="absolute left-0 top-0 size-[72px] opacity-0 transition-opacity duration-150">
        <svg viewBox="0 0 72 72" className="size-full">
          <circle cx={36} cy={36} r={30} fill="rgb(247 250 244 / 0.85)" stroke="var(--color-leaf)" strokeWidth={4} />
          <circle
            ref={arc}
            cx={36} cy={36} r={32}
            fill="none" stroke="var(--color-sun)" strokeWidth={7} strokeLinecap="round"
            strokeDasharray={201} strokeDashoffset={201}
            transform="rotate(-90 36 36)"
          />
        </svg>
        <Hand className="absolute left-1/2 top-1/2 size-8 -translate-x-1/2 -translate-y-1/2 text-leaf-deep" strokeWidth={2.4} />
      </div>
      {screen !== "settings" && status !== "off" && (!quiet || status === "lower" || status === "pointing") && (
        <p className="absolute bottom-4 left-1/2 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full bg-ink px-5 py-3 text-lg font-semibold text-white shadow-lg">
          <Hand className="size-6 shrink-0" aria-hidden />
          {TEXT[status]}
        </p>
      )}
    </div>
  );
}
