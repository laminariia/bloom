"use client";
import type { KeyboardEvent } from "react";
import type { GardenState } from "@/types";
import { CELL, Stitches } from "./Stitches";
import { Plant } from "./Plant";
import { BUTTERFLY, CAN, CLOUD, GRASS, SUN, TREE_H, TREE_W, treePattern } from "@/lib/patterns";
import { useMedia } from "@/hooks/useMedia";

export type Selection = number | "tree" | null;

/** Раскладка в клетках канвы: сетка — настоящий каркас сцены. */
function layout(wide: boolean) {
  if (wide) {
    const cols = [36, 50, 64, 78];
    return {
      w: 92, h: 48,
      tree: { x: 3, y: 10 },
      plots: [11, 29].flatMap((y) => cols.map((x) => ({ x, y }))),
      decor: [
        { p: SUN, x: 80, y: 2 }, { p: CLOUD, x: 40, y: 3 }, { p: CLOUD, x: 58, y: 5 },
        { p: BUTTERFLY, x: 72, y: 5 }, { p: CAN, x: 22, y: 39 },
        ...[5, 33, 47, 61, 75, 86].map((x) => ({ p: GRASS, x, y: 45 })),
      ],
    };
  }
  // Телефон: яблоня сверху, восемь грядок 4×2 — весь сад в первом экране.
  const cols = [2, 14, 26, 38];
  return {
    w: 51, h: 77,
    tree: { x: 11, y: 2 },
    plots: [40, 58].flatMap((y) => cols.map((x) => ({ x, y }))),
    decor: [
      { p: SUN, x: 41, y: 3 }, { p: CLOUD, x: 2, y: 4 }, { p: BUTTERFLY, x: 4, y: 22 },
      { p: CAN, x: 40, y: 30 }, ...[3, 44].map((x) => ({ p: GRASS, x, y: 37 })),
    ],
  };
}

const CORNER = [".r.", "rYr", ".r."];

interface Props {
  garden: GardenState;
  selected?: Selection;
  onSelect?: (s: Selection) => void;
  /** Подсвечивать изменившуюся грядку и довышивать её. */
  showHighlight?: boolean;
}

export function GardenScene({ garden, selected = null, onSelect, showHighlight = true }: Props) {
  const wide = useMedia("(min-width: 768px)");
  const L = layout(wide);
  const W = L.w * CELL, H = L.h * CELL;
  const treeKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect?.("tree"); }
  };

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full select-none"
      role="group"
      aria-label="Сад, вышитый крестиком"
    >
      <defs>
        <pattern id="aida-holes" width={CELL} height={CELL} patternUnits="userSpaceOnUse">
          <circle cx={0} cy={0} r={1.05} fill="#adc3ab" />
          <circle cx={CELL} cy={0} r={1.05} fill="#adc3ab" />
          <circle cx={0} cy={CELL} r={1.05} fill="#adc3ab" />
          <circle cx={CELL} cy={CELL} r={1.05} fill="#adc3ab" />
        </pattern>
      </defs>
      <rect width={W} height={H} rx={18} fill="#e2ecdd" />
      <rect width={W} height={H} rx={18} fill="url(#aida-holes)" />
      {/* Рамка образца: строчка и уголки */}
      <rect
        x={CELL * 0.8} y={CELL * 0.8} width={W - CELL * 1.6} height={H - CELL * 1.6} rx={12}
        fill="none" stroke="#b83a5e" strokeOpacity={0.55} strokeWidth={2.2} strokeDasharray="8 6" strokeLinecap="round"
      />
      {[[0, 0], [L.w - 3, 0], [0, L.h - 3], [L.w - 3, L.h - 3]].map(([x, y]) => (
        <Stitches key={`${x}-${y}`} pattern={CORNER} x={x} y={y} />
      ))}
      <g aria-hidden>
        {L.decor.map((d, i) => (
          <Stitches key={i} pattern={d.p} x={d.x} y={d.y} />
        ))}
      </g>

      <g
        role={onSelect ? "button" : undefined}
        tabIndex={onSelect ? 0 : undefined}
        aria-label={`Яблоня. Собрано яблок: ${garden.fruitsHarvested}`}
        aria-pressed={onSelect ? selected === "tree" : undefined}
        onClick={onSelect ? () => onSelect("tree") : undefined}
        onKeyDown={onSelect ? treeKey : undefined}
        className={onSelect ? "cursor-pointer outline-none" : undefined}
      >
        <rect x={L.tree.x * CELL} y={L.tree.y * CELL} width={TREE_W * CELL} height={TREE_H * CELL} fill="transparent" />
        <Stitches pattern={treePattern()} x={L.tree.x} y={L.tree.y} />
        {selected === "tree" && (
          <rect
            x={L.tree.x * CELL - 5} y={L.tree.y * CELL - 5} width={TREE_W * CELL + 10} height={TREE_H * CELL + 10}
            rx={12} fill="none" stroke="#b83a5e" strokeWidth={3} strokeDasharray="7 5" strokeLinecap="round"
          />
        )}
      </g>

      {garden.plots.map((plot, i) => {
        const pos = L.plots[i];
        if (!pos) return null;
        return (
          <Plant
            key={plot.id}
            plot={plot}
            x={pos.x}
            y={pos.y}
            selected={selected === plot.id}
            highlight={showHighlight && garden.highlightPlot === plot.id}
            onSelect={onSelect}
          />
        );
      })}
    </svg>
  );
}
