/** Only rendered guidance. Never feed this point back to calibration, repetitions or gestures. */
type Point = { x: number; y: number };
type View = { w: number; h: number; aspect: number; arm: string; action: string };
export type ARTarget = Point & View & { t: number };

export function advanceARTarget(previous: ARTarget | undefined, point: Point, view: View, shoulderPx: number, t: number): ARTarget {
  const elapsed = previous ? t-previous.t : 0;
  if (!previous || elapsed < 0 || elapsed > 300 || previous.w !== view.w || previous.h !== view.h ||
      previous.aspect !== view.aspect || previous.arm !== view.arm || previous.action !== view.action) {
    return {...point, ...view, t};
  }
  // Retain small pose fluctuations in a dead band. Smooth the excess by elapsed
  // milliseconds rather than applying a fixed percentage on each display refresh.
  const dx = point.x-previous.x, dy = point.y-previous.y, distance = Math.hypot(dx,dy);
  const excess = Math.max(0, distance-shoulderPx*.08);
  const step = distance ? -Math.expm1(-elapsed/190) * excess / distance : 0;
  return {...view, x:previous.x+dx*step, y:previous.y+dy*step, t};
}

export function paintTargetRing(ctx: CanvasRenderingContext2D, p: Point, r: number, holding: boolean, hold: number, done = false) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.setLineDash(!done && !holding ? [10, 8] : []);
  ctx.beginPath(); ctx.arc(p.x,p.y,r,0,2*Math.PI);
  // Both strokes trace the very same path/dash phase. The light core stays
  // visible on a dark shirt; the dark border distinguishes it on a white sleeve.
  ctx.strokeStyle = "#1b2924"; ctx.lineWidth = done || holding ? 10 : 7; ctx.stroke();
  ctx.strokeStyle = done ? "#8bc55f" : holding ? "#fff1c3" : "#fff";
  ctx.lineWidth = done || holding ? 6 : 3; ctx.stroke();
  if (holding && !done && hold > 0) {
    ctx.beginPath();ctx.arc(p.x,p.y,r,-Math.PI/2,-Math.PI/2+Math.min(1,hold)*Math.PI*2);
    ctx.strokeStyle = "#ce852c";ctx.lineWidth = 6;ctx.stroke();
  }
  ctx.restore();
}
