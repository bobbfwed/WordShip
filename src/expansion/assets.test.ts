import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import assets from './asset-manifest.json';
import audio from './audio-manifest.json';
import behavior from './behavior-catalog.json';

const runtime = path.resolve(process.cwd(), 'public/assets/expansion');
const runtimePath = (sourcePath: string) => path.join(runtime, sourcePath.replace(/^assets\//, ''));

describe('expanded art import', () => {
  it('keeps every manifest PNG in the single runtime layout with its declared dimensions', async () => {
    expect(assets.files).toHaveLength(264);
    for (const entry of assets.files) {
      const file = await readFile(runtimePath(entry.path));
      expect(file.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual(entry.sizePx);
    }
  });

  it('keeps every optional effect sound at its manifest path', async () => {
    expect(audio.files).toHaveLength(34);
    await Promise.all(audio.files.map(entry => access(runtimePath(entry.path))));
  });

  it('has a real visual-only particle texture and bounded emission settings for every trail', async () => {
    const trails = Object.values(behavior.trails);
    expect(trails).toHaveLength(20);
    for (const trail of trails) {
      expect(trail.visualOnly).toBe(true);
      expect(trail.nominalParticlesPerSecond).toBeGreaterThan(0);
      expect(trail.nominalParticlesPerSecond).toBeLessThanOrEqual(24);
      expect(trail.particleLifetimeMs.max).toBeGreaterThanOrEqual(trail.particleLifetimeMs.min);
      expect(assets.files.some(file => file.id === trail.id && file.path === trail.particleTexture)).toBe(true);
      await access(runtimePath(trail.particleTexture));
    }
  });
});

