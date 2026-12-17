"use client";
import { useEffect, useRef, type RefObject } from "react";
import type { Arm } from "@/types";
import { LM, type Landmark } from "@/services/movementAnalyzer";
import { drawOverlay, type Overlay, type OverlayAnim } from "@/lib/arOverlay";

export type Tracking = "ok" | "lost" | "idle";

interface Props {
  setVideo?: (el: HTMLVideoElement | null) => (() => void) | undefined;
  landmarksRef: RefObject<Landmark[] | null>;
  arm: Arm;
  tracking: Tracking;
  error?: boolean;
  hint?: string | null;
  /** Предмет в руке и цель движения, если идёт задание. */
  overlay?: RefObject<Overlay | null>;
  /** Тестовый режим: вместо видео — вышитая фигурка из искусственной позы. */
  synthetic?: boolean;
  /** Просто зеркало: без руки, цели и подсказок (на экранах выбора). */
  plain?: boolean;
  className?: string;
}

const ARM_IDX = {
  left: [LM.leftShoulder, LM.leftElbow, LM.leftWrist],
  right: [LM.rightShoulder, LM.rightElbow, LM.rightWrist],
};

/**
 * Окно камеры, зеркальное как в зеркале. Поверх рисуется отслеживаемая рука
 * (зелёная — распознана, серая — потеряна), предмет в руке и цель. Видео нигде не сохраняется.
 */
export function CameraView({ setVideo, landmarksRef, arm, tracking, error, hint, overlay, synthetic, plain, className = "" }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const trackingRef = useRef(tracking);
  useEffect(() => { trackingRef.current = tracking; });
  const anim = useRef<OverlayAnim>({ reps: 0, at: 0 });

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = canvas.current, v = video.current;
      if (!c) return;
      const { clientWidth: cw, clientHeight: ch } = c;
      // Округление обязательно: при масштабе 125% размер дробный, и холст пересоздавался бы каждый кадр.
      const ratio = Math.min(2, devicePixelRatio);
      const bw = Math.round(cw * ratio), bh = Math.round(ch * ratio);
      if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
      const ctx = c.getContext("2d")!;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      const lms = plain || trackingRef.current === "idle" ? null : landmarksRef.current;
      // Тестовая поза задана в квадратном кадре; реальная — в кадре видео.
      const vw = synthetic ? 1 : v?.videoWidth ?? 0, vh = synthetic ? 1 : v?.videoHeight ?? 0;
      // A regained pose starts at the new anchor; never slide from old screen pixels.
      if (!lms || !vw || trackingRef.current !== "ok" || !overlay?.current) anim.current.tgt = undefined;
      if (!lms || !vw) return;
      // Показываем весь кадр, включая края широкоугольной камеры.
      const s = synthetic ? Math.max(cw / vw, ch / vh) : Math.min(cw / vw, ch / vh);
      const ox = (cw - vw * s) / 2, oy = (ch - vh * s) / 2;
      const toPx = (p: { x: number; y: number }) => ({ x: ox + p.x * vw * s, y: oy + p.y * vh * s });
      ctx.lineCap = ctx.lineJoin = "round";
      if (synthetic) drawBody(ctx, lms, arm, toPx);
      const ok = trackingRef.current === "ok";
      const pts = ARM_IDX[arm].map((i) => lms[i]).map(p => (p?.visibility ?? 0) > 0.3 ? toPx(p) : null);
      if (pts.some(Boolean)) {
        ctx.strokeStyle = ok ? "#6fa84e" : "#c5d6c3";
        ctx.lineWidth = 10;
        ctx.beginPath();
        pts.forEach((p, i) => { if (p) { if (pts[i - 1]) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); } });
        ctx.stroke();
        ctx.fillStyle = ok ? "#2f6b34" : "#8a9a8c";
        pts.forEach(p => { if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill(); } });
      }
      const ov = overlay?.current;
      if (ov && ok) drawOverlay(ctx, lms, toPx, vw / vh, { w: cw, h: ch }, ov, anim.current, performance.now());
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [arm, landmarksRef, overlay, synthetic, plain]);

  const pill =
    error ? { text: "Распознавание остановлено", cls: "bg-rose text-white" } :
    tracking === "ok"
      ? { text: "Рука видна", cls: "bg-leaf text-white" }
      : tracking === "lost"
        ? { text: "Руку не видно", cls: "bg-sun text-ink" }
        : { text: "Запускаем распознавание…", cls: "bg-linen text-ink" };

  return (
    <div className={`relative overflow-hidden rounded-[1.25rem] ${synthetic ? "bg-[#26402f]" : "bg-ink"} ${className}`}>
      <div className="absolute inset-0 -scale-x-100">
        {!synthetic && (
          <video
            ref={(el) => { video.current = el; return setVideo?.(el); }}
            className="size-full object-contain"
            playsInline
            muted
            autoPlay
          />
        )}
        <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden />
      </div>
      {!synthetic && !plain && (
        <div
          className={`absolute left-3 top-3 flex items-center gap-2 rounded-full px-4 py-2 text-base font-semibold ${pill.cls}`}
          role="status"
        >
          <span className={`size-3 rounded-full ${tracking === "ok" ? "bg-white" : "bg-ink/50"}`} aria-hidden />
          {pill.text}
        </div>
      )}
      {hint && !plain && tracking !== "ok" && (
        <p className="absolute inset-x-3 bottom-3 rounded-2xl bg-linen/95 px-4 py-3 text-center text-lg font-semibold text-ink">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Фигурка тестового режима: голова, плечи, корпус и вторая рука. */
function drawBody(
  ctx: CanvasRenderingContext2D, lms: Landmark[], arm: Arm, toPx: (p: { x: number; y: number }) => { x: number; y: number },
) {
  const L = toPx(lms[LM.leftShoulder]), R = toPx(lms[LM.rightShoulder]);
  const m = toPx({ x: (lms[LM.mouthLeft].x + lms[LM.mouthRight].x) / 2, y: (lms[LM.mouthLeft].y + lms[LM.mouthRight].y) / 2 });
  const W = Math.hypot(L.x - R.x, L.y - R.y);
  const mid = { x: (L.x + R.x) / 2, y: (L.y + R.y) / 2 };
  const other = arm === "left" ? [LM.rightShoulder, LM.rightElbow, LM.rightWrist] : [LM.leftShoulder, LM.leftElbow, LM.leftWrist];
  ctx.strokeStyle = "#e8e0cf";
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(L.x, L.y); ctx.lineTo(R.x, R.y);
  ctx.moveTo(mid.x, mid.y); ctx.lineTo(mid.x, mid.y + W * 1.6);
  other.map((i) => toPx(lms[i])).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(m.x, m.y - W * 0.12, W * 0.32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#e8e0cf";
  ctx.beginPath(); ctx.ellipse(m.x, m.y, W * 0.08, W * 0.035, 0, 0, Math.PI * 2); ctx.fill();
}
