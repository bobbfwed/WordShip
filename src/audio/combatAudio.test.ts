import { afterEach, expect, it, vi } from 'vitest';
import { newProfile } from '../storage/repository';
import { WordAudio } from './words';

function setup(volume = .5) {
  const sources: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; onended: (() => void) | null }> = [];
  const gains: Array<{ gain: { value: number } }> = [];
  const context = {
    currentTime: 10, state: 'running', destination: {}, resume: vi.fn(async () => {}), close: vi.fn(async () => {}),
    decodeAudioData: vi.fn(async () => ({})),
    createBufferSource: () => {
      const source = { buffer: null, onended: null as (() => void) | null, start: vi.fn(), stop: vi.fn(), connect() {}, disconnect() {} };
      source.stop.mockImplementation(() => source.onended?.()); sources.push(source); return source;
    },
    createGain: () => { const gain = { gain: { value: 1 }, connect() {}, disconnect() {} }; gains.push(gain); return gain; },
  };
  vi.stubGlobal('AudioContext', class { constructor() { return context; } });
  const fetchAudio = vi.fn(async (_path: string) => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(32) }));
  vi.stubGlobal('fetch', fetchAudio);
  const audio = new WordAudio({ ...newProfile(), effectsVolume: volume }, [], []);
  return { audio, context, sources, gains, fetchAudio };
}
afterEach(() => vi.unstubAllGlobals());

it('preloads only real selected combat cues once and retains the original resource IDs', async () => {
  const { audio, fetchAudio, context } = setup();
  try {
    await audio.prepareCombat('weapon.comet-lance', 'pulse.chrono-echo');
    await audio.prepareCombat('weapon.comet-lance', 'pulse.chrono-echo');
    expect(fetchAudio.mock.calls.map(call => call[0])).toEqual(['/assets/expansion/audio/weapons/comet-lance.wav', '/assets/expansion/audio/pulses/chrono-echo.wav']);
    expect(context.decodeAudioData).toHaveBeenCalledTimes(2);
  } finally { audio.dispose(); }
});

it('leaves muted combat playable without fetching or starting incidental audio', async () => {
  const { audio, fetchAudio, sources } = setup(0);
  try {
    await audio.prepareCombat('weapon.comet-lance', 'pulse.chrono-echo'); audio.setQuiet(false); audio.playCombat('weapon.comet-lance');
    expect(fetchAudio).not.toHaveBeenCalled(); expect(sources).toHaveLength(0);
  } finally { audio.dispose(); }
});

it('rate-limits shots, applies Effects volume, and stops every live source when quieted', async () => {
  const { audio, sources, context, gains } = setup();
  try {
    await audio.prepareCombat('weapon.comet-lance', 'pulse.chrono-echo');
    audio.playCombat('weapon.comet-lance'); expect(sources).toHaveLength(0);
    audio.setQuiet(false); audio.playCombat('weapon.comet-lance'); audio.playCombat('weapon.comet-lance');
    expect(sources).toHaveLength(1); expect(gains[0].gain.value).toBeCloseTo(.21);
    context.currentTime += .12; audio.playCombat('weapon.comet-lance'); expect(sources).toHaveLength(2);
    audio.setQuiet(true); expect(sources.every(source => source.stop.mock.calls.length === 1)).toBe(true);
    context.currentTime += 1; audio.playCombat('weapon.comet-lance'); expect(sources).toHaveLength(2);
  } finally { audio.dispose(); }
});

it('cancels running combat before speech and disposes its audio context exactly once', async () => {
  const { audio, sources, context } = setup();
  await audio.prepareCombat('weapon.comet-lance', 'power.shield'); audio.setQuiet(false); audio.playCombat('weapon.comet-lance');
  audio.cancel(); expect(sources[0].stop).toHaveBeenCalledOnce();
  audio.dispose(); audio.dispose(); expect(context.close).toHaveBeenCalledOnce();
});

it('reports a missing equipped sound before mission construction', async () => {
  const { audio, fetchAudio } = setup();
  fetchAudio.mockResolvedValue({ ok: false, arrayBuffer: async () => new ArrayBuffer(0) });
  try { await expect(audio.prepareCombat('weapon.comet-lance', 'pulse.chrono-echo')).rejects.toThrow('selected weapon sound'); }
  finally { audio.dispose(); }
});
