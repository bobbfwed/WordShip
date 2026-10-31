import type Phaser from 'phaser';
import type { SalvagePickup } from './salvagePickups';

export function drawSalvage(graphics: Phaser.GameObjects.Graphics, items: readonly SalvagePickup[], reduced: boolean): void {
  for (const item of items) {
    const pulse = reduced ? 1 : .84 + .16 * Math.sin(item.age * 4);
    graphics.fillStyle(0xfbbf24, reduced ? .16 : .16 + .09 * pulse).fillCircle(item.x, item.y, 31 * pulse);
    graphics.lineStyle(3, 0xffdf75, .85).strokeCircle(item.x, item.y, 24 * pulse);
    graphics.fillStyle(0xffcd3c).fillRoundedRect(item.x - 12, item.y - 12, 24, 24, 4);
    graphics.lineStyle(2, 0xfff3bc).strokeRoundedRect(item.x - 12, item.y - 12, 24, 24, 4);
    graphics.fillStyle(0xffffff, .9).fillRect(item.x - 7, item.y - 8, 7, 4);
  }
}
