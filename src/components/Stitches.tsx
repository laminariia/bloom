import { memo } from "react";
import { FLOSS } from "@/lib/patterns";

export const CELL = 10;

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number) => Math.round(((n >> s) & 255) * k).toString(16).padStart(2, "0");
  return `#${c(16)}${c(8)}${c(0)}`;
};

interface Props {
  pattern: string[];
  /** Смещение в клетках канвы. */
  x?: number;
  y?: number;
  /** Вышивать стежок за стежком (снизу вверх). */
  sew?: boolean;
  /** Задержка начала вышивания, мс. */
  delay?: number;
}

/**
 * Узор крестиком. Каждый символ схемы — крестик из двух нитей:
 * нижняя чуть темнее, как у настоящей вышивки.
 */
export const Stitches = memo(function Stitches({ pattern, x = 0, y = 0, sew = false, delay = 0 }: Props) {
  const cells: { cx: number; cy: number; color: string }[] = [];
  for (let r = pattern.length - 1; r >= 0; r--)
    for (let c = 0; c < pattern[r].length; c++) {
      const color = FLOSS[pattern[r][c]];
      if (color) cells.push({ cx: c, cy: r, color });
    }
  const step = Math.max(6, Math.min(18, 900 / Math.max(1, cells.length)));
  const p = 1.6, q = CELL - 1.6;
  return (
    <g transform={`translate(${x * CELL} ${y * CELL})`} strokeLinecap="round" strokeWidth={2.7}>
      {cells.map(({ cx, cy, color }, i) => (
        <g key={`${cx}-${cy}`} transform={`translate(${cx * CELL} ${cy * CELL})`}>
          <g
            className={sew ? "stitch-sew" : undefined}
            style={sew ? { animationDelay: `${delay + i * step}ms` } : undefined}
          >
            <line x1={p} y1={q} x2={q} y2={p} stroke={shade(color, 0.8)} />
            <line x1={p} y1={p} x2={q} y2={q} stroke={color} />
          </g>
        </g>
      ))}
    </g>
  );
});
