import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Original grid-drawn pixel sprites. Transparent dots are empty cells.
const palette = { o: '#101d35', s: '#365179', b: '#648fc1', w: '#d7eaf3', h: '#ffffff', c: '#70e7e1', t: '#247a96', g: '#f9cd73', r: '#ee8059', p: '#a895dc' };
const sprites = {
  scout: [
    '...............oo...............',
    '..............owwo..............',
    '..............ohwo..............',
    '.............ohhwwo.............',
    '.............ohhwwo.............',
    '............ohhhhwwso...........',
    '............ohhhhwwso...........',
    '............owttttwso...........',
    '............owtcctwso...........',
    '............owtcctwso...........',
    '....oo......owtcctwso......oo....',
    '....owoo....owtcttwso....oowo....',
    '....owbso...owttttwso...osbwo....',
    '....ohwbso..owwwwwwso..osbwwo....',
    '....ohhwbso.ohwwwwbso.osbwwwo....',
    '...ohhhwwbsoohwwwwbssoobwwwwso...',
    '..ohhhhwwbbsohwwwwbssobwwwwwbso..',
    '.ohhhhhwwbbsohwwwwbssobwwwwwbbso.',
    'ohhhhhhwwbbsohwwwwbssobwwwwwbbbso',
    'ohhwwwbbbbbsowwwwwbssobbbbbbbbsso',
    'owwbbbssssssowwggwbssosssssssssso',
    'obbbssoooo..owwggwbso..oooossbbso',
    'obggo.......owwggwbso.......oggo',
    'oggro.......owwwwwbso.......orro',
    'oooo........owwwwwbso........ooo',
    '............ossbbbsso...........',
    '............otcccctto...........',
    '.............ottctto............',
    '..............oooo..............',
  ],
  drone: [
    '.......oooo.......',
    '.....oopp ppo.....'.replaceAll(' ', 'p'),
    '...ooppbbbbppoo...',
    '..oppbbwwwwbbppo..',
    '.oppbbwwwwwwbbppo.',
    'oppbbbwwccwwbbbppo',
    'opbbbtwwccwwtbbpo',
    'opbbbtwwccwwtbbpo',
    '.oppbbttttttbbppo.',
    '..opbbbg gbbbpo..'.replaceAll(' ', 'g'),
    '..opbbboobbbpo...',
    '.ogggooo ooogggo.'.replaceAll(' ', '.'),
    '.oooo.......oooo.',
  ],
  pod: [
    '...oooooooooooooooooooooooo...',
    '..otccccccccccccccccccccctto..',
    '.otcbbbbbbbbbbbbbbbbbbbbbbtto.',
    'otcbooooooooooooooooooooobbtto',
    'otcbooooooooooooooooooooobbtto',
    'otcbooooooooooooooooooooobbtto',
    'otcbooooooooooooooooooooobbtto',
    '.otcbbbbbbbbbbbbbbbbbbbbbbtto.',
    '..otccccccccccccccccccccctto..',
    '...oooooooooooooooooooooooo...',
  ],
};
const directory = fileURLToPath(new URL('../public/assets/art/', import.meta.url));
mkdirSync(directory, { recursive: true });
for (const [name, rows] of Object.entries(sprites)) {
  const width = Math.max(...rows.map(row => row.length));
  const cells = rows.flatMap((row, y) => [...row].flatMap((color, x) => palette[color]
    ? [`<rect x="${x}" y="${y}" width="1" height="1" fill="${palette[color]}"/>`] : []));
  writeFileSync(`${directory}/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${rows.length}" viewBox="0 0 ${width} ${rows.length}" shape-rendering="crispEdges">${cells.join('')}</svg>\n`);
}
// Assemble interchangeable hull, wing, paint, decal and cannon layers on the
// same pixel grid. All outfits share the same display size and flight hitbox.
mkdirSync(`${directory}/ships`, { recursive: true });
const outfits = [];
for (const hull of ['scout', 'comet', 'titan']) for (const wings of ['classic', 'swept'])
for (const paint of ['silver', 'sunrise']) for (const decal of ['none', 'star']) for (const weapon of ['pulse', 'twin', 'prism']) {
  const grid = Array.from({ length: 29 }, () => Array(32).fill('.'));
  for (let y = 0; y < 29; y++) for (let x = 0; x < 32; x++) {
    const center = x >= 12 && x <= 20;
    if (center || wings === 'classic') grid[y][x] = sprites.scout[y][x] ?? '.';
  }
  if (wings === 'swept') for (let y = 11; y < 25; y++) {
    const edge = Math.max(1, 10 - Math.floor((y - 11) * .7));
    for (let x = edge; x < 12; x++) {
      const color = y >= 23 ? 'g' : x === edge ? 'o' : x === edge + 1 ? 'w' : 'b';
      grid[y][x] = color; grid[y][31 - x] = color;
    }
  }
  if (hull === 'comet') for (let y = 0; y < 28; y++) {
    for (let x = 12; x <= 20; x++) grid[y][x] = '.';
    const half = y < 8 ? Math.floor(y / 2) : y < 23 ? 4 : 3;
    for (let x = 16 - half; x <= 16 + half; x++)
      grid[y][x] = x === 16 - half || x === 16 + half ? 'o' : x > 17 ? 'b' : 'w';
    if (y >= 6 && y <= 12) for (let x = 15; x <= 17; x++) grid[y][x] = y === 6 || y === 12 ? 't' : 'c';
    if (y >= 24) for (let x = 15; x <= 17; x++) grid[y][x] = 't';
  }
  if (hull === 'titan') for (let y = 1; y < 28; y++) {
    const half = y < 6 ? 3 : y < 23 ? 5 : 4;
    for (let x = 16 - half; x <= 16 + half; x++) grid[y][x] = x === 16 - half || x === 16 + half ? 'o' : y % 6 === 0 ? 's' : x < 16 ? 'w' : 'b';
    if (y >= 7 && y <= 12) for (let x = 14; x <= 18; x++) grid[y][x] = y === 7 || y === 12 ? 't' : 'c';
    if (y >= 24) for (let x = 14; x <= 18; x++) grid[y][x] = 'g';
  }
  if (weapon === 'prism') for (let y = 0; y < 6; y++) for (let x = 14; x <= 18; x++) grid[y][x] = x === 16 ? 'c' : 'p';
  if (decal === 'star') for (const [x, y] of [[16, 14], [15, 15], [16, 15], [17, 15], [16, 16]]) grid[y][x] = 'g';
  if (weapon === 'twin') for (const x of [7, 24]) for (let y = 7; y < 15; y++) {
    grid[y][x] = y < 9 ? 'c' : 's'; grid[y][x + 1] = 'w';
  }
  const colors = paint === 'sunrise' ? { ...palette, w: '#ffe6a6', h: '#fff6d5', b: '#e89255', s: '#9a573f' } : palette;
  const cells = grid.flatMap((row, y) => row.flatMap((color, x) => colors[color]
    ? [`<rect x="${x}" y="${y}" width="1" height="1" fill="${colors[color]}"/>`] : []));
  const name = `ships/${hull}-${wings}-${paint}-${decal}-${weapon}.svg`;
  writeFileSync(`${directory}/${name}`, `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="29" viewBox="0 0 32 29" shape-rendering="crispEdges">${cells.join('')}</svg>\n`);
  outfits.push(name);
}
writeFileSync(`${directory}/provenance.json`, JSON.stringify({ source: 'Original WordShip grid-drawn sprites and interchangeable pixel layers', generator: 'scripts/generate-art.mjs', license: 'Project-original artwork', assets: [...Object.keys(sprites).map(name => `${name}.svg`), ...outfits] }, null, 2));
