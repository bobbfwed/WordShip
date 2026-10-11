import type Phaser from 'phaser';
import type { Loadout } from '../learning/progression';

export function drawScenery(world: Phaser.GameObjects.Graphics, map: Loadout['map'], time: number, reduced: boolean) {
  if (map === 'ice') {
    // Opaque labels remain above this scenery. No ice changes steering or pod lanes.
    for (let i = 0; i < 5; i++) {
      const y = 95 + i * 22 + (reduced ? 0 : Math.sin(time * .3 + i) * 10);
      world.fillStyle(i % 2 ? 0x264f68 : 0x22415d, .6).fillRect(0, y, 720, 12);
    }
    world.lineStyle(12, 0x84c7de, .22).strokeEllipse(640, 235, 470, 170);
    world.lineStyle(5, 0xd0ecff, .35).strokeEllipse(640, 235, 390, 130);
    for (let i = 0; i < 8; i++) {
      const x = 16 + i * 99, y = 290 + (i % 3) * 28;
      world.fillStyle(i % 2 ? 0x7fb1cf : 0x477994, .55).fillRect(x, y, 12, 25).fillRect(x + 4, y - 8, 4, 41);
    }
  } else if (map === 'magma') {
    for (let i = 0; i < 5; i++) {
      const x = 30 + i * 145;
      world.fillStyle(0x493236, .8).fillRect(x, 100, 110, 220);
      world.fillStyle(0xb25933, .65).fillRect(x + 15, 155, 80, 115);
      for (let y = 165; y < 260; y += 24) world.fillStyle(0xeb994e, .5).fillRect(x + 22, y, 66, 9);
    }
    if (!reduced) for (let i = 0; i < 16; i++) world.fillStyle(0xdd8c53, .45).fillRect((i * 83 + 15) % 720, 340 - (time * 25 + i * 17) % 240, 3, 5);
  } else {
    world.fillStyle(0x112849).fillCircle(650, 200, 145);
    for (let y = 90; y < 320; y += 12) world.fillStyle(y % 24 ? 0x1b3d60 : 0x21466d, .65).fillRect(555, y, 110 + Math.sin(y / 80) * 25, 8);
    world.lineStyle(8, 0x3d6387, .35).strokeEllipse(640, 225, 420, 85);
  }
}
