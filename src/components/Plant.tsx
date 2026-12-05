import type { KeyboardEvent } from "react";
import type { Plot } from "@/types";
import { CELL, Stitches } from "./Stitches";
import { EMPTY_PLOT, PLOT_H, PLOT_W, plantPattern } from "@/lib/patterns";
import { kindName, COST } from "@/services/rewardService";

const STAGE = ["семечко", "росток", "цветёт"];

export function plotLabel(p: Plot) {
  if (!p.unlocked) return `Закрытая грядка, открыть за ${COST.plot} капель`;
  if (!p.plant) return "Свободная грядка";
  return `${kindName(p.plant.kind)}, ${STAGE[p.plant.stage]}`;
}

interface Props {
  plot: Plot;
  x: number;
  y: number;
  selected: boolean;
  highlight: boolean;
  onSelect?: (id: number) => void;
}

/** Грядка на канве: растение крестиком, свободная земля или незашитая схема. */
export function Plant({ plot, x, y, selected, highlight, onSelect }: Props) {
  const w = PLOT_W * CELL, h = PLOT_H * CELL;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect?.(plot.id);
    }
  };
  const pattern = plot.plant ? plantPattern(plot.plant.kind, plot.plant.stage) : EMPTY_PLOT;

  return (
    <g
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-label={plotLabel(plot)}
      aria-pressed={onSelect ? selected : undefined}
      onClick={onSelect ? () => onSelect(plot.id) : undefined}
      onKeyDown={onSelect ? onKey : undefined}
      className={onSelect ? "cursor-pointer outline-none [&:focus-visible>rect.ring]:stroke-sun" : undefined}
    >
      <rect x={x * CELL - 6} y={y * CELL - 6} width={w + 12} height={h + 12} rx={12} fill="transparent" />
      {plot.unlocked ? (
        <Stitches
          key={plot.plant ? `${plot.plant.kind}-${plot.plant.stage}` : "empty"}
          pattern={pattern}
          x={x}
          y={y}
          sew={highlight}
          delay={300}
        />
      ) : (
        <LockedChart x={x} y={y} />
      )}
      {(selected || highlight) && (
        <rect
          className={highlight && !selected ? "plot-glow" : undefined}
          x={x * CELL - 5}
          y={y * CELL - 5}
          width={w + 10}
          height={h + 10}
          rx={10}
          fill="none"
          stroke={selected ? "#b83a5e" : "#e9a93a"}
          strokeWidth={3}
          strokeDasharray="7 5"
          strokeLinecap="round"
        />
      )}
      <rect
        className="ring"
        x={x * CELL - 5}
        y={y * CELL - 5}
        width={w + 10}
        height={h + 10}
        rx={10}
        fill="none"
        stroke="transparent"
        strokeWidth={3}
      />
    </g>
  );
}

/** Закрытая грядка выглядит как напечатанная, но ещё не вышитая схема. */
function LockedChart({ x, y }: { x: number; y: number }) {
  const ox = x * CELL, oy = y * CELL;
  const w = PLOT_W * CELL, h = PLOT_H * CELL;
  return (
    <g aria-hidden>
      <rect x={ox} y={oy} width={w} height={h} fill="#f7faf4" opacity={0.55} rx={4} />
      {Array.from({ length: PLOT_W + 1 }, (_, i) => (
        <line key={`v${i}`} x1={ox + i * CELL} y1={oy} x2={ox + i * CELL} y2={oy + h} stroke="#9fb7a0" strokeWidth={i % 5 === 0 ? 0.9 : 0.4} />
      ))}
      {Array.from({ length: PLOT_H + 1 }, (_, i) => (
        <line key={`h${i}`} x1={ox} y1={oy + i * CELL} x2={ox + w} y2={oy + i * CELL} stroke="#9fb7a0" strokeWidth={i % 5 === 0 ? 0.9 : 0.4} />
      ))}
      <g transform={`translate(${ox + w / 2} ${oy + h / 2})`} stroke="#46604f" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <rect x={-11} y={-4} width={22} height={17} rx={3} fill="#f7faf4" />
        <path d="M-6 -4 v-5 a6 6 0 0 1 12 0 v5" />
      </g>
    </g>
  );
}
