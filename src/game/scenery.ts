import type Phaser from 'phaser';
import type { Loadout } from '../learning/progression';

export function drawScenery(world: Phaser.GameObjects.Graphics, map: Loadout['map'], time: number, reduced: boolean) {
  if (map === 'ice') {
    world.fillStyle(0x183c55).fillRect(0, 0, 720, 1280);
    const scroll = time * (reduced ? 35 : 110) % 400;
    for (let tile = -1; tile < 4; tile++) for (let j = 0; j < 3; j++) {
      const x = j * 250 - 25, y = tile * 400 + scroll + j * 42;
      world.fillStyle(0x47788f).fillRect(x, y, 205, 250);
      world.fillStyle(0x79aabd, .65).fillRect(x + 12, y + 12, 181, 20).fillRect(x + 12, y + 32, 18, 196);
      world.fillStyle(0xb1d9e2, .3).fillRect(x + 80, y + 82, 98, 96);
      // Broken, stepped crevasses make a frozen surface rather than a sky.
      world.fillStyle(0x20465f).fillRect(x + 56, y + 40, 6, 85).fillRect(x + 56, y + 120, 56, 6).fillRect(x + 106, y + 120, 6, 100);
    }
  } else if (map === 'magma') {
    world.fillStyle(0x302329).fillRect(0, 0, 720, 1280);
    const scroll = time * (reduced ? 35 : 110) % 400;
    for (let tile = -1; tile < 4; tile++) {
      const y = tile * 400 + scroll;
      world.fillStyle(0x693331).fillRect(45, y + 40, 230, 280).fillRect(490, y + 110, 210, 250);
      for (let step = 0; step < 10; step++) {
        const x = 322 + Math.sin(step / 10 * Math.PI * 2) * 85;
        world.fillStyle(0x91412a).fillRect(x - 24, y + step * 40, 140, 42);
        world.fillStyle(0xd45c2e).fillRect(x, y + step * 40, 92, 42);
        world.fillStyle(0xf0a44b).fillRect(x + 26, y + step * 40, 34, 42);
      }
      world.fillStyle(0xc45a32).fillRect(90, y + 170, 260, 24).fillRect(450, y + 280, 190, 26);
      world.fillStyle(0xf0a44b).fillRect(90, y + 178, 260, 6).fillRect(450, y + 289, 190, 7);
    }
  } else {
    world.fillStyle(0x112849).fillCircle(650, 200, 145);
    for (let y = 90; y < 320; y += 12) world.fillStyle(y % 24 ? 0x1b3d60 : 0x21466d, .65).fillRect(555, y, 110 + Math.sin(y / 80) * 25, 8);
    world.lineStyle(8, 0x3d6387, .35).strokeEllipse(640, 225, 420, 85);
  }
}
