export type Point = { x: number; y: number };

export const FLIGHT_BOUNDS = { left: 48, right: 672, top: 720, bottom: 1170 };

export function clampShip(point: Point): Point {
  return {
    x: Math.min(FLIGHT_BOUNDS.right, Math.max(FLIGHT_BOUNDS.left, point.x)),
    y: Math.min(FLIGHT_BOUNDS.bottom, Math.max(FLIGHT_BOUNDS.top, point.y)),
  };
}

export function steer(point: Point, direction: Point, seconds: number): Point {
  const magnitude = Math.hypot(direction.x, direction.y);
  if (!magnitude) return point;
  const distance = 440 * seconds / magnitude;
  return clampShip({ x: point.x + direction.x * distance, y: point.y + direction.y * distance });
}

export function relativeDrag(point: Point, from: Point, to: Point): Point {
  return clampShip({ x: point.x + to.x - from.x, y: point.y + to.y - from.y });
}

export class ActiveClock {
  private last: number;
  private elapsed = 0;
  private readonly reasons = new Set<string>();

  constructor(private readonly now: () => number) { this.last = now(); }

  tick(): number {
    const current = this.now();
    if (!this.paused) this.elapsed += Math.max(0, current - this.last);
    this.last = current;
    return this.elapsed;
  }

  setPaused(reason: string, paused: boolean): void {
    this.tick();
    if (paused) this.reasons.add(reason);
    else this.reasons.delete(reason);
  }

  get paused(): boolean { return this.reasons.size > 0; }
}
