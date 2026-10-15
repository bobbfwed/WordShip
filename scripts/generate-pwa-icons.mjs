import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';

const output = new URL('../public/icons/', import.meta.url);
await mkdir(output, { recursive: true });

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(name, data) {
  const type = Buffer.from(name, 'ascii');
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(Buffer.concat([type, data])));
  return Buffer.concat([length, type, data, checksum]);
}

function iconPng(size) {
  const pixels = Buffer.alloc((size * 4 + 1) * size);
  const scale = size / 128;
  const rect = (x, y, w, h, color) => {
    const left = Math.floor(x * scale), top = Math.floor(y * scale);
    const right = Math.ceil((x + w) * scale), bottom = Math.ceil((y + h) * scale);
    for (let py = top; py < bottom; py++) for (let px = left; px < right; px++) {
      const offset = py * (size * 4 + 1) + 1 + px * 4;
      pixels.set(color, offset);
    }
  };

  // Every scanline uses PNG filter type 0. The small, crisp ship mark scales cleanly.
  for (let y = 0; y < size; y++) pixels[y * (size * 4 + 1)] = 0;
  rect(0, 0, 128, 128, [8, 15, 36, 255]);
  rect(17, 17, 94, 94, [15, 35, 73, 255]);
  rect(48, 22, 32, 12, [255, 213, 92, 255]);
  rect(39, 34, 50, 16, [255, 213, 92, 255]);
  rect(31, 50, 66, 17, [106, 214, 255, 255]);
  rect(40, 67, 48, 12, [56, 139, 218, 255]);
  rect(49, 79, 30, 13, [255, 129, 91, 255]);
  rect(55, 92, 18, 12, [255, 213, 92, 255]);
  rect(25, 27, 5, 5, [255, 255, 255, 255]);
  rect(97, 39, 5, 5, [255, 255, 255, 255]);
  rect(22, 86, 5, 5, [255, 255, 255, 255]);

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4);
  header[8] = 8; header[9] = 6;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(pixels, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

for (const size of [192, 512]) {
  await writeFile(new URL(`icon-${size}.png`, output), iconPng(size));
}
