export const DWELL = { hold: 1600, lower: 300, gap: 270 };

export type Point = { x: number; y: number };

export class PointerFilter {
  private previous: Point | null = null;
  private last = -Infinity;

  clear() { this.previous = null; this.last = -Infinity; }

  update(p: Point, t: number): Point {
    if (this.previous && t <= this.last) return this.previous;
    const dt = t - this.last, a = this.previous;
    this.last = t;
    if (!a || dt > DWELL.gap) return this.previous = p;

    // Подавляем дрожь в несколько пикселей, но крупное движение следует
    // за рукой почти сразу. Вес зависит от интервала камеры, не от FPS экрана.
    const motion = Math.min(1, Math.max(0, (Math.hypot(p.x-a.x,p.y-a.y)-7)/32));
    const alpha = 1 - Math.exp(-dt / (145 - 132*motion));
    return this.previous = { x:a.x + (p.x-a.x)*alpha, y:a.y + (p.y-a.y)*alpha };
  }
}

type Observation<T> = {kind: "away" | "down" | "up"; t: number; hand: number; target: T | null};
type Hold<T> = {progress:number; fired:T|null};

export class DwellClock<T> {
  armed = false;
  target: T|null = null;
  private hand = -1;
  private loweredAt: number|null = null;
  private startedAt = 0;
  private last = -Infinity;
  private progress = 0;

  reset() {
    this.armed = false;
    this.target = null;
    this.hand = -1;
    this.loweredAt = null;
    this.progress = 0;
  }

  update({kind,t,hand,target}: Observation<T>): Hold<T> {
    if (!Number.isFinite(t) || t <= this.last) return {progress:this.progress, fired:null};
    if (t - this.last > DWELL.gap) this.reset();
    this.last = t;
    if (kind === "away") this.reset();
    else if (kind === "down") {
      if (this.hand >= 0) this.reset();
      this.loweredAt ??= t;
      if (t - this.loweredAt >= DWELL.lower) this.armed = true;
    } else {
      if (this.hand >= 0 && this.hand !== hand) this.reset();
      this.hand = hand;
      this.loweredAt = null;
      if (this.armed) {
        if (target !== this.target) {
          this.target = target;
          this.startedAt = t;
        }
        this.progress = target ? Math.min(1, (t - this.startedAt)/DWELL.hold) : 0;
        if (target && this.progress === 1) {
          this.reset();
          return {progress:1, fired:target};
        }
      }
    }
    return {progress:this.progress, fired:null};
  }
}
