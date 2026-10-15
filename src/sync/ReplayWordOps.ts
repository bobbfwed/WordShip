import { compareSyncOrder, type SyncRecord } from './types';

export type WordFieldConflict = { wordKey: string; field: string; records: SyncRecord[] };
export type WordProjection = { words: Record<string, unknown>[]; aliases: Record<string, string>; conflicts: WordFieldConflict[] };

export function replayWordOps(records: readonly SyncRecord[]): WordProjection {
  const all = records.slice().sort(compareSyncOrder);
  const resets = all.filter(record => record.kind === 'collectionOps' && record.payload.track === 'wordCollection' && record.payload.action === 'reset');
  const reset = resets.at(-1);
  const ordered = all.filter(record => record.kind === 'wordOps' && (!reset || compareSyncOrder(record, reset) > 0));
  const state = new Map<string, Record<string, unknown>>(), aliases: Record<string, string> = {}, fields = new Map<string, SyncRecord[]>();
  const creates = new Map<string, Array<{ record: SyncRecord; word: Record<string, unknown> }>>();
  for (const record of ordered) {
    const operation = record.payload as unknown as WordOperation;
    const key = operation.wordKey || (operation.word && canonicalWordKey(String(operation.word.locale ?? 'en-US'), String(operation.word.normalizedText ?? '')));
    if (!key) continue;
    if (operation.action === 'create' && operation.word) {
      const history = creates.get(key) ?? [];
      history.push({ record, word: operation.word }); creates.set(key, history);
      for (const alias of operation.aliases ?? []) aliases[alias] = key;
    }
  }
  for (const [key, history] of creates) {
    history.sort((a,b)=>compareSyncOrder(a.record,b.record));
    const base: Record<string, unknown> = { wordKey: key, active: true, ...history[0].word };
    const introductions = history.map(entry=>String(entry.word.introducedDate??'9999-12-31')).sort();
    if (introductions.length) base.introducedDate=introductions[0];
    state.set(key,base);
  }
  for (const record of ordered) {
    const operation = record.payload as unknown as WordOperation;
    const key = operation.wordKey || (operation.word && canonicalWordKey(String(operation.word.locale ?? 'en-US'), String(operation.word.normalizedText ?? '')));
    if (!key || operation.action==='create') continue;
    const word = state.get(key) ?? { wordKey: key, active: true };
    if (operation.action === 'set' && operation.field) {
      word[operation.field] = operation.value;
      const conflictKey = `${key}\u0000${operation.field}`, history = fields.get(conflictKey) ?? [];
      history.push(record); fields.set(conflictKey, history);
    } else if (operation.action === 'archive') word.active = false;
    else if (operation.action === 'reactivate') word.active = true;
    state.set(key, word);
  }
  const conflicts = [...fields.entries()].flatMap(([compound, history]) => {
    const values = new Set(history.map(record => JSON.stringify(record.payload.value)));
    if (values.size < 2) return [];
    const [wordKey, field] = compound.split('\u0000');
    return [{ wordKey, field, records: history.slice().sort(compareSyncOrder) }];
  });
  return { words: [...state.values()].sort((a, b) => String(a.wordKey).localeCompare(String(b.wordKey))), aliases, conflicts };
}

export function canonicalWordKey(locale: string, normalizedText: string): string {
  return `word|${locale.trim().toLowerCase()}|${normalizedText.normalize('NFKC').trim().toLocaleLowerCase(locale || 'en-US')}`;
}

export type WordOperation = { action: 'create' | 'set' | 'archive' | 'reactivate'; wordKey: string;
  word?: Record<string, unknown>; field?: string; value?: unknown; aliases?: string[] };

