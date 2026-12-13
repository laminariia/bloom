"use client";
import type { ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import type { Arm, MovementId } from "@/types";

const KEY_TIMES = "0;0.15;0.5;0.75;1"; // покой, подъём, удержание, возврат
const SPLINES = "0.42 0 0.58 1;0.42 0 0.58 1;0.42 0 0.58 1;0.42 0 0.58 1";

/**
 * Поворот вокруг сустава. Нативная SVG-анимация: центр задаётся в координатах рисунка,
 * поэтому рука вращается точно вокруг плеча или локтя.
 */
function Joint({ to, cx, cy, still, children }: { to: number; cx: number; cy: number; still: boolean; children: ReactNode }) {
  if (still) return <g transform={`rotate(${to} ${cx} ${cy})`}>{children}</g>;
  const r = (a: number) => `${a} ${cx} ${cy}`;
  return (
    <g>
      {children}
      <animateTransform
        attributeName="transform"
        type="rotate"
        values={[r(0), r(0), r(to), r(to), r(0)].join(";")}
        keyTimes={KEY_TIMES}
        calcMode="spline"
        keySplines={SPLINES}
        dur="4.5s"
        repeatCount="indefinite"
      />
    </g>
  );
}

const INK = "#1d3a2a", ARM = "#2f6b34", OTHER = "#8a9a8c", PATH = "#e9a93a";
const thread = { strokeLinecap: "round", strokeLinejoin: "round", fill: "none", strokeDasharray: "9 4" } as const;

/** Рука из плеча и предплечья, вышитая строчкой: плечо (x,64) → локоть (x,96) → кисть (x,128). */
function ArmLimb({ x, shoulder, elbow = 0, still }: { x: number; shoulder: number; elbow?: number; still: boolean }) {
  return (
    <Joint to={shoulder} cx={x} cy={64} still={still}>
      <path d={`M${x} 64 V96`} stroke={ARM} strokeWidth={10} {...thread} />
      <Joint to={elbow} cx={x} cy={96} still={still}>
        <path d={`M${x} 96 V122`} stroke={ARM} strokeWidth={10} {...thread} />
        <circle cx={x} cy={128} r={7} fill={ARM} />
      </Joint>
    </Joint>
  );
}

const LABEL: Record<MovementId, string> = {
  abduction: "Отведите руку в сторону, задержите и опустите",
  flexion: "Поднимите руку вперёд перед собой, задержите и опустите",
  handToMouth: "Поднесите кисть ко рту, задержите и опустите",
  crossReach: "Проведите рукой через грудь, насколько удобно, и опустите её",
};

/**
 * Демонстрация движения. Спереди — зеркально, как в камере: левая рука человека слева на экране.
 * «Рука вперёд» и «рука ко рту» показаны сбоку: спереди эти движения не разглядеть.
 */
export function ExerciseDemo({ movement = "abduction", arm, className = "" }: { movement?: MovementId; arm: Arm; className?: string }) {
  const still = !!useReducedMotion();
  const left = arm === "left";
  const dir = left ? 1 : -1;
  const side = movement === "flexion" || movement === "handToMouth";

  if (side) {
    return (
      <svg viewBox="0 0 180 170" className={className} role="img" aria-label={`${LABEL[movement]}. Вид сбоку, ${left ? "левая" : "правая"} рука`}>
        {/* Фигурка смотрит в сторону тренируемой руки: для правой руки — отражена. */}
        <g transform={left ? undefined : "translate(180 0) scale(-1 1)"}>
        {movement === "flexion" ? (
          <path d="M84 128 A64 64 0 0 0 133 105" stroke={PATH} strokeWidth={3} strokeDasharray="6 6" strokeLinecap="round" fill="none" />
        ) : (
          <path d="M84 128 Q132 104 102 50" stroke={PATH} strokeWidth={3} strokeDasharray="6 6" strokeLinecap="round" fill="none" />
        )}
        <g stroke={INK} {...thread}>
          <path d="M78 64 V124" strokeWidth={8} stroke={OTHER} />
          <circle cx={84} cy={34} r={16} strokeWidth={6} />
          <path d="M84 64 V128" strokeWidth={8} />
        </g>
        {/* нос: куда смотрит человек */}
        <path d="M99 30 L106 36 L100 38" stroke={INK} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {movement === "flexion" ? (
          <ArmLimb x={84} shoulder={-50} still={still} />
        ) : (
          <ArmLimb x={84} shoulder={-75} elbow={-136} still={still} />
        )}
        </g>
        <text x={90} y={162} textAnchor="middle" fontSize={19} fontWeight={600} fill="#46604f">
          сбоку, {left ? "левая" : "правая"} рука
        </text>
      </svg>
    );
  }

  const sx = left ? 62 : 118; // плечо тренируемой руки
  const ox = left ? 118 : 62;
  return (
    <svg viewBox="0 0 180 170" className={className} role="img" aria-label={LABEL[movement]}>
      {movement === "abduction" ? (
        <path
          d={left ? "M62 128 A64 64 0 0 1 1 84" : "M118 128 A64 64 0 0 0 179 84"}
          fill="none" stroke={PATH} strokeWidth={3} strokeDasharray="6 6" strokeLinecap="round"
        />
      ) : (
        <path
          d={left ? "M62 128 Q92 124 114 72" : "M118 128 Q88 124 66 72"}
          fill="none" stroke={PATH} strokeWidth={3} strokeDasharray="6 6" strokeLinecap="round"
        />
      )}
      <g stroke={INK} {...thread}>
        <circle cx={90} cy={34} r={16} strokeWidth={6} />
        <path d={`M${sx} 64 H${ox}`} strokeWidth={8} />
        <path d="M90 64 V128" strokeWidth={8} />
        <path d={`M${ox} 64 V124`} strokeWidth={8} stroke={OTHER} />
      </g>
      {movement === "abduction" ? (
        <ArmLimb x={sx} shoulder={dir * 72} still={still} />
      ) : (
        <ArmLimb x={sx} shoulder={-48 * dir} elbow={-70 * dir} still={still} />
      )}
    </svg>
  );
}
