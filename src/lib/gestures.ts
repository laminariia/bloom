export type GestureMode = "pinch" | "palm";
export type Signal = "open" | "closed" | "between" | "lost";
export type Command = "next" | "activate" | "cancel";
type Point = { x: number; y: number };

// Гистерезис по отношению расстояний в плоскости изображения. Ни сторона,
// ни сила хвата из этих данных не выводятся. Удобно управлять любой кистью.
export function handSignal(points: Point[] | undefined, aspect: number, mode: GestureMode): Signal {
  if (!points || points.length !== 21 || !(aspect > 0 && Number.isFinite(aspect)) ||
    points.some(p => !(p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1))) return "lost";
  const distance = (a: number, b: number) =>
    Math.hypot((points[a].x - points[b].x) * aspect, points[a].y - points[b].y);
  const width = distance(5, 17), length = distance(0, 9);
  if (length < .06 || width > length * 1.65) return "lost";
  if (mode === "pinch") {
    // В профиль пястные суставы почти совмещаются. Базу для щипка
    // ограничиваем снизу длиной ладони, сохраняя проверку масштаба.
    if (width < .026 || width < .13 * length || (width < .048 && length < .09)) return "lost";
    const gap = distance(4, 8) / Math.max(width, .7 * length);
    return gap <= .26 ? "closed" : gap >= .54 ? "open" : "between";
  }
  if (width < .048 || width < .44 * length) return "lost";
  // Нужны хотя бы три согласованных пальца. Большой палец свободен.
  const reach = [8, 12, 16, 20].map(i => distance(i, 0) / distance(i - 3, 0));
  if (reach.some(n => !Number.isFinite(n))) return "lost";
  if (reach.filter(n => n < 1.16).length >= 3) return "closed";
  if (reach.filter(n => n > 1.48).length >= 3) return "open";
  return "between";
}

export const TIMING = {
  press: 90, release: 95, series: 680, doubleGuard: 360, cooldown: 190, gap: 280, uncertain: 260,
};

// Обрабатываем только новые измерения. Отдельно ждём второе сжатие и
// короткий защитный интервал: быстрое третье движение отменяет серию.
export class SqueezeSeries {
  private last = -Infinity;
  private since = 0;
  private samples = 0;
  private candidate: Signal = "lost";
  private stable: Signal = "lost";
  private until = 0;
  private lock = -Infinity;
  private count = 0;

  get pending() { return this.count; }
  get closed() { return this.stable === "closed"; }
  get engaged() { return this.count > 0 || this.closed || this.candidate === "closed"; }

  private clear() {
    this.stable = this.candidate = "lost";
    this.count = this.samples = 0;
    this.last = -Infinity;
  }

  reset() {
    this.clear();
    this.lock = -Infinity;
  }

  update(signal: Signal, t: number): Command | null {
    if (!Number.isFinite(t)) { this.clear(); return null; }
    if (t <= this.last) return null;
    if (signal === "lost" || (t < this.lock && signal !== "open")) {
      this.clear();
      this.last = t;
      return null;
    }
    const elapsed = t - this.last;
    if (elapsed > TIMING.gap) this.clear();
    this.last = t;
    if (this.candidate !== signal) {
      this.candidate = signal;
      this.since = t;
      this.samples = 1;
    } else this.samples++;

    if (signal === "between") {
      if (t - this.since >= TIMING.uncertain) this.clear();
      return null;
    }
    if (signal !== this.stable) {
      // На редком видеопотоке граница движения находится между кадрами.
      // Учитываем часть интервала, но одного наблюдения никогда не достаточно.
      const slack = Math.min(35, elapsed * .45);
      if (this.samples < 2 || t - this.since + slack < (signal === "closed" ? TIMING.press : TIMING.release)) return null;
      if (signal === "closed") {
        if (this.stable !== "open") return null;
        // На запоздавшем кадре не превращаем уже истекшую серию в двойную.
        if (this.count && this.since >= this.until) { this.clear(); return "cancel"; }
      } else if (this.stable === "closed") {
        this.count++;
        if (this.count >= 3) {
          this.clear();
          this.lock = t + TIMING.cooldown;
          return "cancel";
        }
        this.until = t + (this.count === 1 ? TIMING.series : TIMING.doubleGuard);
      }
      this.stable = signal;
    }
    if (this.count && signal === "open" && t >= this.until && t - this.since >= TIMING.release) {
      const action = this.count === 1 ? "next" : "activate";
      this.clear();
      this.lock = t + TIMING.cooldown;
      return action;
    }
    return null;
  }
}
