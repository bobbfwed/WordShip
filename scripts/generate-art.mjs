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
writeFileSync(`${directory}/provenance.json`, JSON.stringify({ source: 'Original WordShip grid-drawn sprites', generator: 'scripts/generate-art.mjs', license: 'Project-original artwork', assets: Object.keys(sprites).map(name => `${name}.svg`) }, null, 2));
