"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Hand } from "lucide-react";
import type { PoseFrame } from "@/hooks/usePoseDetection";
import { activate, controls, gestureScope } from "@/lib/focus";
import { DWELL, DwellClock, PointerFilter } from "@/lib/dwell";
import { pointer } from "@/lib/handPointer";

type Status = "off" | "away" | "lower" | "ready" | "pointing";

const TEXT: Record<Exclude<Status, "off">, string> = {
  away: "Расположитесь так, чтобы камера видела плечи и кисть",
  lower: "Опустите руки, потом поднимите одну — появится кружок",
  ready: "Поднимите руку и наведите кружок на кнопку",
  pointing: "Держите кружок на кнопке — она нажмётся сама",
};

type Target = HTMLElement | SVGElement;

function hit(x: number, y: number, current: Target | null, scope: ParentNode): Target | null {
  const px = Math.min(window.innerWidth-1, Math.max(0,x)), py = Math.min(window.innerHeight-1, Math.max(0,y));
  const under = document.elementFromPoint(px, py);
  const items = controls(scope);
  const direct = items.find(el => el.contains(under)) ?? null;
  if (direct || !current || !items.includes(current)) return direct;

  // Возле края сохраняем только прежнюю кнопку, никогда не захватываем
  // соседнюю «на расстоянии». Учитываем перекрытие прокруткой и панелями.
  const r = current.getBoundingClientRect();
  const sx = Math.min(r.right-1, Math.max(r.left+1,px)), sy = Math.min(r.bottom-1, Math.max(r.top+1,py));
  const near = Math.hypot(px-sx,py-sy) <= 9;
  return near && current.contains(document.elementFromPoint(sx,sy)) ? current : null;
}

interface Props {
  enabled: boolean;
  /** Смена экрана: после неё руки надо опустить, прежде чем выбирать, — чтобы ничего не нажать случайно. */
  screen: string;
  frameRef: RefObject<PoseFrame | null>;
  /** В меню без подсказок «как начать»: человек может сидеть с мышкой. Показываем, только когда рука поднята. */
  quiet?: boolean;
}

/**
 * Управление без касаний: поднятая рука водит кружок по экрану, задержка на кнопке её нажимает.
 * Человек сидит в метре от камеры и не подходит к ноутбуку. Видео никуда не уходит — работают
 * те же точки позы, что и в упражнениях.
 */
export function HandCursor({ enabled, screen, frameRef, quiet }: Props) {
  const dot = useRef<HTMLDivElement>(null);
  const arc = useRef<SVGCircleElement>(null);
  const [status, setStatus] = useState<Status>("off");

  useEffect(() => {
    if (!enabled) return;
    let raf = 0, shown: Status = "off", last = -Infinity, hand = -1;
    let scope = gestureScope(), hovered: Target | null = null;
    const clock = new DwellClock<Target>(), filter = new PointerFilter();
    const show = (s: Status) => { if (s !== shown) { shown = s; setStatus(s); } };
    const aim = (el: Target | null) => {
      if (hovered === el) return;
      hovered?.removeAttribute("data-air-hover");
      hovered = el;
      hovered?.setAttribute("data-air-hover", "");
    };
    const hide = () => {
      aim(null);
      filter.clear();
      if (dot.current) dot.current.style.opacity = "0";
      arc.current?.setAttribute("stroke-dashoffset", "201");
    };
    const interrupt = () => {
      clock.reset();
      hand = -1;
      hide();
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const scopeBefore = gestureScope();
      if (scope !== scopeBefore) {
        interrupt();
        scope = scopeBefore;
      }
      const frame = frameRef.current;
      if (document.hidden || !frame || now - frame.t > DWELL.gap) {
        interrupt();
        show("away");
        return;
      }
      // Удержание движется только по кадрам, а зависшее видео не нажмёт кнопку.
      if (frame.t <= last) return;
      last = frame.t;
      const p = frame.landmarks ? pointer(frame.landmarks, frame.aspect, hand) : "away";
      if (p === "away" || p === null) {
        hand = -1;
        hide();
        clock.update({ kind:p === "away" ? "away" : "down", t:frame.t, hand:-1, target:null });
        show(p === "away" ? "away" : clock.armed ? "ready" : "lower");
        return;
      }
      if (hand >= 0 && hand !== p.hand) filter.clear();
      hand = p.hand;
      const point = filter.update({x:p.x*window.innerWidth,y:p.y*window.innerHeight}, frame.t);
      const target = clock.armed ? hit(point.x,point.y,hovered,scope) : null;
      const result = clock.update({kind:"up",t:frame.t,hand,target});
      if (result.fired) {
        hide();
        show("lower");
        activate(result.fired);
        return;
      }
      if (!clock.armed) { hide(); show("lower"); return; }
      aim(target);
      if (dot.current) {
        dot.current.style.opacity = "1";
        dot.current.style.transform = `translate(${point.x - 36}px, ${point.y - 36}px)`;
      }
      arc.current?.setAttribute("stroke-dashoffset", String(201 * (1 - result.progress)));
      show("pointing");
    };
    raf = requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", interrupt);
    document.addEventListener("pointerdown", interrupt, true);
    document.addEventListener("keydown", interrupt, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", interrupt);
      document.removeEventListener("pointerdown", interrupt, true);
      document.removeEventListener("keydown", interrupt, true);
      hide();
      setStatus("off");
    };
  }, [enabled, screen, frameRef]);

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
