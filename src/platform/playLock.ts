export const PLAY_LOCK_KEY = 'wordship-mobile-play-lock';
export const PLAY_LOCK_DURATION_MS = 60 * 60 * 1000;
export type PlayLockRecord = { version: 1; salt: string; hash: string; startedAt: number; expiresAt: number };

async function codeHash(code: string, salt: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${code}`));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function createPlayLock(code: string, now = Date.now()): Promise<PlayLockRecord> {
  if (!/^\d{4}$/.test(code)) throw new Error('Enter exactly four digits.');
  const salt = crypto.randomUUID();
  return { version: 1, salt, hash: await codeHash(code, salt), startedAt: now, expiresAt: now + PLAY_LOCK_DURATION_MS };
}
export function parsePlayLock(raw: string | null, now = Date.now()): PlayLockRecord | null {
  try {
    const value = JSON.parse(raw ?? 'null') as PlayLockRecord | null;
    return value?.version === 1 && typeof value.salt === 'string' && /^[a-f\d-]{36}$/i.test(value.salt)
      && typeof value.hash === 'string' && /^[a-f\d]{64}$/i.test(value.hash)
      && Number.isSafeInteger(value.startedAt) && value.startedAt <= now && value.startedAt >= 0
      && value.expiresAt === value.startedAt + PLAY_LOCK_DURATION_MS && now < value.expiresAt ? value : null;
  } catch { return null; }
}
export async function matchesPlayLock(record: PlayLockRecord, code: string): Promise<boolean> {
  return /^\d{4}$/.test(code) && await codeHash(code, record.salt) === record.hash;
}
export function recoveryQuestion(random: () => number = Math.random): { text: string; answer: number } {
  const coefficient = 6 + Math.floor(random() * 8), answer = 13 + Math.floor(random() * 67), add = 17 + Math.floor(random() * 40);
  return { text: `Solve for x: ${coefficient}x + ${add} = ${coefficient * answer + add}`, answer };
}
export function matchesRecovery(answer: string, expected: number): boolean {
  return /^\d+$/.test(answer.trim()) && Number(answer.trim()) === expected;
}
