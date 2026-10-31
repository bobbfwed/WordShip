import { describe, expect, it } from 'vitest';
import { createPlayLock, matchesPlayLock, matchesRecovery, parsePlayLock, PLAY_LOCK_DURATION_MS, recoveryQuestion } from './playLock';

describe('mobile parent play lock', () => {
  it('keeps leading zeros, persists only a salted digest, and allows repeated wrong attempts without changing the deadline', async () => {
    const record = await createPlayLock('0072', 1000);
    expect(JSON.stringify(record)).not.toContain('0072');
    expect(await matchesPlayLock(record, '0072')).toBe(true);
    for (let i = 0; i < 20; i++) expect(await matchesPlayLock(record, '0000')).toBe(false);
    expect(await matchesPlayLock(record, '0072')).toBe(true);
    expect(record.expiresAt).toBe(1000 + PLAY_LOCK_DURATION_MS);
    expect((await createPlayLock('0072', 1000)).hash).not.toBe(record.hash);
  });
  it('expires after one wall-clock hour, survives reload, and rejects malformed or extended records', async () => {
    const record = await createPlayLock('1234', 1000), raw = JSON.stringify(record);
    expect(parsePlayLock(raw, 1000 + PLAY_LOCK_DURATION_MS - 1)).toEqual(record);
    expect(parsePlayLock(raw, 1000 + PLAY_LOCK_DURATION_MS)).toBeNull();
    expect(parsePlayLock(JSON.stringify({ ...record, expiresAt: record.expiresAt + 1 }), 1001)).toBeNull();
    expect(parsePlayLock(raw, 999)).toBeNull(); // Clock rollback must not trap the family.
    expect(parsePlayLock('{broken')).toBeNull();
    await expect(createPlayLock('123')).rejects.toThrow('four digits');
  });
  it('accepts an algebra recovery answer without accepting empty, partial or non-finite numbers', () => {
    const challenge = recoveryQuestion(() => .5);
    expect(challenge.text).toMatch(/Solve for x: \d+x \+ \d+ = \d+/);
    expect(matchesRecovery(String(challenge.answer), challenge.answer)).toBe(true);
    for (const wrong of ['', 'Infinity', `${challenge.answer}junk`, '0', '1e2']) expect(matchesRecovery(wrong, challenge.answer)).toBe(false);
  });
});
