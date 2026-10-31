export type SalvagePickup = { id: string; x: number; y: number; age: number };
export type CollectedSalvage = { id: string; x: number; y: number };

/** A kill creates a collectible, never credit. Credit IDs are the original enemy IDs. */
export class SalvagePickups {
  readonly items: SalvagePickup[] = [];
  private readonly known = new Set<string>();
  drop(id: string, x: number, y: number): void {
    if (this.known.has(id)) return;
    if (this.items.length >= 128) this.items.shift();
    if (this.known.size > 2048) this.known.delete(this.known.values().next().value!);
    this.known.add(id); this.items.push({ id, x: Math.max(48, Math.min(672, x)), y: Math.max(415, Math.min(1160, y)), age: 0 });
  }
  update(seconds: number, ship: { x: number; y: number }, magnet = false): CollectedSalvage[] {
    if (seconds <= 0) return [];
    const collected: CollectedSalvage[] = [];
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i]; item.age += seconds;
      if (item.age > 60) { this.items.splice(i, 1); continue; }
      const dx = ship.x - item.x, dy = ship.y - item.y, distance = Math.hypot(dx, dy);
      if (distance < 64) { collected.push({ id: item.id, x: item.x, y: item.y }); this.items.splice(i, 1); continue; }
      // Slow drift stops inside the reachable field; the finale grants a clear sweep.
      if (magnet || distance < 165) {
        const step = Math.min(distance, seconds * (magnet ? 600 : 300));
        item.x += dx / distance * step; item.y += dy / distance * step;
      } else item.y = Math.min(1135, item.y + seconds * 65);
    }
    return collected;
  }
}
