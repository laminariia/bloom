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

export const TIMING = { press: 90, release: 95, series: 740, cooldown: 240, gap: 320, uncertain: 300 };

// Один цикл требует устойчивого раскрытия до и после сжатия.
// Команду выдаёт только свежий открытый кадр, никогда отложенный таймер.
export class SqueezeSeries {
  private last = -Infinity;
  private since = 0;
  private candidate: Signal = "lost";
  private stable: Signal = "lost";
  private until = 0;
  private lock = 0;
  private count = 0;

  get pending() { return this.count; }
  get closed() { return this.stable === "closed"; }

  reset() {
    this.stable = this.candidate = "lost";
    this.count = 0;
    this.last = -Infinity;
  }

  update(signal: Signal, t: number): Command | null {
    // Открытая кисть после команды уже готовит следующий цикл.
    // Сжатие во время блокировки не переносим на следующую кнопку.
    if (!Number.isFinite(t) || (t < this.lock && signal !== "open") || signal === "lost" || t <= this.last) {
      this.reset();
      return null;
    }
    if (t - this.last > TIMING.gap) this.reset();
    this.last = t;
    if (this.candidate !== signal) {
      this.candidate = signal;
      this.since = t;
    }
    if (signal === "between") {
      if (t - this.since >= TIMING.uncertain) this.reset();
      return null;
    }
    if (signal !== this.stable) {
      if (t - this.since < (signal === "closed" ? TIMING.press : TIMING.release)) return null;
      if (signal === "closed" && this.stable !== "open") return null;
      if (signal === "open" && this.stable === "closed") {
        this.count++;
        this.until = t + TIMING.series;
      }
      this.stable = signal;
    }
    if (this.count && signal === "open" && t >= this.until && t - this.since >= TIMING.release) {
      const action = this.count === 1 ? "next" : this.count === 2 ? "activate" : "cancel";
      this.reset();
      this.lock = t + TIMING.cooldown;
      return action;
    }
    return null;
  }
}
