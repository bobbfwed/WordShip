import { openDB, unwrap, type DBSchema, type IDBPDatabase, type IDBPTransaction } from 'idb';
import starter from '../../starter-content.json';
import { parseWords, type Priority } from '../learning/words';
import type { AudioAsset, Inventory, PlayLog, PracticeEvent, ProgressRepository, RewardGrant, SalvageAward, Session } from '../learning/records';
import { localDate } from '../learning/dates';
import { cosmeticRewards, normalizeInventory, progressionVersion, resolveLoadout, validateLoadout, type Loadout } from '../learning/progression';
import type { SaveSnapshot } from './backups';
import { validatePhonics, type PhonicsItem } from '../learning/challenges';
import type { SubjectSettings, SubjectMode, MissionBlock } from '../learning/subjects';
import { defaultAvatar, validateAvatar, type ProfileAvatar } from '../profiles/avatars';
import { canonicalWordKey, replayWordOps } from '../sync/ReplayWordOps';
import { replaySettingsOps } from '../sync/ReplaySettingsOps';
import { canonicalSyncRecord, compareSyncOrder, validateSyncRecord, type SyncOwnerConfig, type SyncRecord, type SyncStatus, type SyncKind } from '../sync/types';
export { localDate } from '../learning/dates';

export type Profile = {
  id: string;
  nickname: string;
  avatar?: ProfileAvatar;
  createdAt: string;
  timezone: string;
  voiceURI: string;
  remoteVoiceConsent: boolean;
  sampleReviewed: boolean;
  voiceReviewed?: boolean;
  cuesReviewed?: boolean;
  deviceId?: string;
  precision?: boolean;
  reducedEffects?: boolean;
  screenShake?: boolean;
  narrationVolume?: number;
  effectsVolume?: number;
  musicVolume?: number;
  missionMinutes?: number;
  missionComposition?: MissionBlock[];
  subjects?: SubjectSettings;
  subjectMode?: SubjectMode;
  pageSpeech?: Partial<Record<'hangar' | 'flight' | 'parent' | 'preflight' | 'mission' | 'results', boolean>>;
  cloudPlayerId?: string;
  cloudOwnerUid?: string;
};

export type Word = Omit<(typeof starter.words)[number], 'introducedDate' | 'audioRef' | 'audioStatus' | 'pronunciationOverride' | 'priority'> & {
  profileId: string; introducedDate: string; createdAt: string; updatedAt?: string; priority: Priority;
  audioRef: string | null; audioStatus: string; pronunciationOverride: string | null;
};

interface WordShipDB extends DBSchema {
  profiles: { key: string; value: Profile };
  words: { key: string; value: Word; indexes: { byProfileWord: [string, string] } };
  events: { key: string; value: PracticeEvent; indexes: { decision: [string, string, string, number] } };
  grants: { key: string; value: RewardGrant };
  inventory: { key: string; value: Inventory };
  sessions: { key: string; value: Session };
  audio: { key: string; value: AudioAsset };
  phonics: { key: string; value: PhonicsItem; indexes: { profile: string } };
  playLogs: { key: string; value: PlayLog; indexes: { profile: string } };
  salvageAwards: { key: string; value: SalvageAward; indexes: { profile: string } };
  syncOutbox: { key: string; value: { key: string; ownerUid: string; playerId: string; record: SyncRecord; createdAt: string } };
  syncRecords: { key: string; value: { key: string; record: SyncRecord } };
  syncMeta: { key: string; value: { key: string; value: unknown } };
}

export interface ProfileRepository {
  load(): Promise<{ profile: Profile; words: Word[] }>;
  saveProfile(profile: Profile): Promise<void>;
  close(): Promise<void>;
}
export type ResetCategories = { wordCollection?: boolean; learningHistory?: boolean; adventureProgress?: boolean; salvageProgress?: boolean };
const emptyInventory = (profileId: string): Inventory => ({ profileId, lifetimeStars: 0, starAdjustment: 0, salvage: 0, progressionVersion, ownedParts: [], ownedCosmetics: [] });

export function newProfile(now = new Date(), id = 'local-player'): Profile {
  return {
    id, nickname: '', avatar: defaultAvatar(id), createdAt: now.toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    voiceURI: '', remoteVoiceConsent: false, sampleReviewed: false,
  };
}

function applyProfileField(profile: Profile, path: string, value: unknown): Profile {
  const parts = path.split('.').filter(Boolean);
  if (!parts.length || ['id', 'nickname', 'avatar', 'deviceId', 'cloudOwnerUid', 'cloudPlayerId'].includes(parts[0])) return profile;
  const output = { ...profile } as Record<string, unknown>;
  let target = output;
  for (const part of parts.slice(0, -1)) {
    const prior = target[part];
    target[part] = prior && typeof prior === 'object' && !Array.isArray(prior) ? { ...(prior as Record<string, unknown>) } : {};
    target = target[part] as Record<string, unknown>;
  }
  target[parts[parts.length - 1]] = value;
  return output as Profile;
}

function flattenSettings(value: unknown, prefix: string): Array<[string, unknown]> {
  if (value && typeof value === 'object' && !Array.isArray(value))
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flattenSettings(child, `${prefix}.${key}`));
  return [[prefix, value]];
}

function withoutUndefined(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutUndefined);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .filter(([, child]) => child !== undefined).map(([key, child]) => [key, withoutUndefined(child)]));
  return value;
}

function portableAudioStatus(audioStatus: string, audioRef: string | null): string {
  if (audioStatus === 'approved_recording') return audioRef?.startsWith('bundled-word-') ? 'approved_recording' : 'missing_recording';
  if (audioStatus === 'missing_recording') return 'missing_recording';
  // The current cloud wire enum predates needs_review and approved_tts values.
  // Its legacy status now means default-approved TTS on every client.
  return 'needs_preview_or_approved_clip';
}

function stableHash(value: unknown): string {
  const text = JSON.stringify(value);
  let left = 0x811c9dc5, right = 0x9e3779b9;
  for (let index = 0; index < text.length; index++) {
    left = Math.imul(left ^ text.charCodeAt(index), 0x01000193);
    right = Math.imul(right ^ text.charCodeAt(index), 0x85ebca6b);
  }
  return `${(left >>> 0).toString(16).padStart(8, '0')}${(right >>> 0).toString(16).padStart(8, '0')}`;
}
function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).sort(([a],[b])=>a.localeCompare(b))
    .map(([key, item])=>`${JSON.stringify(key)}:${stableSerialize(item)}`).join(',')}}`;
  return JSON.stringify(value);
}
function sessionRecordId(session: Session): string { return `session:${session.id}:${stableHash(session)}`; }
function awaitLocalWordId(words: Word[], id: string): boolean { return words.some(word => word.id === id); }
function playLogLogicalId(log: PlayLog): string {
  if (log.playSessionId) return log.playSessionId;
  try {
    const parsed = JSON.parse(log.id);
    if (Array.isArray(parsed) && typeof parsed[1] === 'string') return parsed[1];
  } catch { /* Legacy log IDs are not encoded. */ }
  return log.id;
}

export class IndexedDBProfileRepository implements ProfileRepository, ProgressRepository {
  private static readonly playTimeBatchMs = 60_000;
  private database?: Promise<IDBPDatabase<WordShipDB>>;
  private activeProfileId = 'local-player';
  private readonly syncListeners = new Set<(kind?: SyncKind) => void>();
  private readonly ownerUid?: string;
  private readonly playerId: string;
  private readonly activeProfileKey: string;

  constructor(private readonly name = 'wordship', private readonly now = () => new Date(), owner?: SyncOwnerConfig) {
    this.ownerUid = owner?.ownerUid;
    this.playerId = owner?.playerId ?? 'primary';
    this.activeProfileKey = owner?.ownerUid ? `wordship-active-profile:${name}` : 'wordship-active-profile';
    try { this.activeProfileId = localStorage.getItem(this.activeProfileKey) || 'local-player'; } catch { /* use the legacy pilot */ }
  }

  private db(): Promise<IDBPDatabase<WordShipDB>> {
    if (this.database) return this.database;
    const opening = openDB<WordShipDB>(this.name, 6, {
      upgrade(db, previous, _version, transaction) {
        // openDB reports upgrade failure to its caller. Observe the wrapped
        // transaction's duplicate rejection too, including deliberate aborts.
        void transaction.done.catch(() => {});
        if (previous < 1) {
          db.createObjectStore('profiles', { keyPath: 'id' });
          db.createObjectStore('words', { keyPath: 'id' });
        }
        if (previous < 2) {
          db.createObjectStore('events', { keyPath: 'eventId' });
          db.createObjectStore('grants', { keyPath: 'grantKey' });
          db.createObjectStore('inventory', { keyPath: 'profileId' });
          db.createObjectStore('sessions', { keyPath: 'id' });
          db.createObjectStore('audio', { keyPath: 'id' });
        }
        if (previous < 3) transaction.objectStore('events').createIndex('decision', ['profileId', 'sessionId', 'promptId', 'attemptIndex']);
        if (previous < 4) {
          const sounds = db.createObjectStore('phonics', { keyPath: 'id' });
          for (const sound of starter.proposedPhonicsItems) unwrap(sounds).add({ id: sound.id, soundId: sound.soundId,
            parentLabel: sound.parentLabel, allowedGraphemes: sound.allowedGraphemes, enabled: false, audioRef: null, approved: false });
        }
        if (previous < 5) {
          const words = transaction.objectStore('words');
          const nativeWords = unwrap(words);
          if (nativeWords.indexNames.contains('normalizedText')) nativeWords.deleteIndex('normalizedText');
          words.createIndex('byProfileWord', ['profileId', 'normalizedText'], { unique: true });
          const cursor = nativeWords.openCursor();
          cursor.onsuccess = () => {
            const current = cursor.result;
            if (!current) return;
            current.update({ ...current.value, profileId: current.value.profileId ?? 'local-player' });
            current.continue();
          };
          const playLogs = db.createObjectStore('playLogs', { keyPath: 'id' });
          playLogs.createIndex('profile', 'profileId');
          const salvageAwards = db.createObjectStore('salvageAwards', { keyPath: 'id' });
          salvageAwards.createIndex('profile', 'profileId');
          const sounds = transaction.objectStore('phonics');
          sounds.createIndex('profile', 'profileId');
          const soundCursor = unwrap(sounds).openCursor();
          soundCursor.onsuccess = () => {
            const current = soundCursor.result;
            if (!current) return;
            current.update({ ...current.value, profileId: current.value.profileId ?? 'local-player' });
            current.continue();
          };
        }
        if (previous < 6) {
          db.createObjectStore('syncOutbox', { keyPath: 'key' });
          db.createObjectStore('syncRecords', { keyPath: 'key' });
          db.createObjectStore('syncMeta', { keyPath: 'key' });
        }
      },
      blocking: () => { void this.close(); this.database = undefined; },
    });
    const retryableOpening = opening.catch(error => {
      if (this.database === retryableOpening) this.database = undefined;
      throw error;
    });
    this.database = retryableOpening;
    return retryableOpening;
  }

  async load(): Promise<{ profile: Profile; words: Word[] }> {
    const db = await this.db();
    const tx = db.transaction(['profiles', 'words', 'phonics'], 'readwrite');
    let profile = await tx.objectStore('profiles').get(this.activeProfileId);
    if (!profile) {
      const existing = await tx.objectStore('profiles').getAll();
      if (existing.length) {
        profile = existing[0]; this.activeProfileId = profile.id;
        try { localStorage.setItem(this.activeProfileKey, profile.id); } catch { /* in-memory selection */ }
      } else {
        const now = this.now();
        profile = newProfile(now);
        this.activeProfileId = profile.id;
        try { localStorage.setItem(this.activeProfileKey, profile.id); } catch { /* in-memory selection */ }
        await tx.objectStore('profiles').add(profile);
        for (const word of starter.words) {
          await tx.objectStore('words').add({
            ...word, profileId: profile.id, priority: word.priority as Priority, introducedDate: localDate(now, profile.timezone), createdAt: now.toISOString(),
          });
        }
        for (const sound of await tx.objectStore('phonics').getAll()) await tx.objectStore('phonics').put({ ...sound, profileId: profile.id });
      }
    }
    const words = (await tx.objectStore('words').getAll()).filter(word => word.profileId === profile!.id);
    await tx.done;
    return { profile, words };
  }

  async listProfiles(): Promise<Profile[]> { return (await (await this.db()).getAll('profiles')).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); }

  activateProfile(profileId: string): void {
    this.activeProfileId = profileId;
    try { localStorage.setItem(this.activeProfileKey, profileId); } catch { /* selection remains active in memory */ }
  }

  async createProfile(nickname = ''): Promise<Profile> {
    const db = await this.db(), now = this.now(), profile = { ...newProfile(now, crypto.randomUUID()), nickname: nickname.trim().slice(0, 30) };
    const tx = db.transaction(['profiles', 'words', 'inventory', 'phonics'], 'readwrite');
    await tx.objectStore('profiles').add(profile);
    for (const word of starter.words) await tx.objectStore('words').add({
      ...word, id: crypto.randomUUID(), profileId: profile.id, priority: word.priority as Priority,
      introducedDate: localDate(now, profile.timezone), createdAt: now.toISOString(),
    });
    for (const sound of starter.proposedPhonicsItems) await tx.objectStore('phonics').add({ id: `${profile.id}:${sound.id}`, profileId: profile.id,
      soundId: sound.soundId, parentLabel: sound.parentLabel, allowedGraphemes: sound.allowedGraphemes, enabled: false, audioRef: null, approved: false });
    await tx.objectStore('inventory').add({ profileId: profile.id, lifetimeStars: 0, salvage: 0, progressionVersion, ownedParts: [], ownedCosmetics: [] });
    await tx.done; return profile;
  }

  async saveProfile(profile: Profile): Promise<void> {
    if (profile.avatar !== undefined) validateAvatar(profile.avatar);
    const db = await this.db();
    const tx = db.transaction(['profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    const store = tx.objectStore('profiles'), current = await store.get(profile.id);
    // Settings forms can predate an image edit. Image changes use the focused update below.
    const saved = { ...profile, avatar: current?.avatar ?? profile.avatar };
    await store.put(saved);
    if (current) for (const field of ['timezone', 'precision', 'reducedEffects', 'screenShake', 'narrationVolume', 'effectsVolume', 'musicVolume', 'missionMinutes', 'missionComposition', 'subjects', 'subjectMode', 'pageSpeech'] as const) {
      if (JSON.stringify(current[field]) !== JSON.stringify(saved[field]) && saved[field] !== undefined)
        for (const [setting, value] of flattenSettings(saved[field], field)) await this.queueOperation(tx, profile.id, 'settingsOps', { field: setting, value });
    }
    await tx.done;
    this.notifySyncChange('settingsOps');
  }

  async updateProfileAvatar(profileId: string, avatar: ProfileAvatar): Promise<void> {
    const image = validateAvatar(avatar), db = await this.db(), tx = db.transaction('profiles', 'readwrite');
    const current = await tx.store.get(profileId);
    if (!current) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Choose an existing profile before saving its image.'); }
    await tx.store.put({ ...current, avatar: image });
    await tx.done;
  }

  async renameProfile(profileId: string, nickname: string): Promise<void> {
    const db = await this.db(), tx = db.transaction('profiles', 'readwrite'), current = await tx.store.get(profileId);
    if (!current) throw new Error('Choose an existing profile first.');
    await tx.store.put({ ...current, nickname: nickname.trim().slice(0, 30) }); await tx.done;
  }

  async updatePreferences(patch: Partial<Pick<Profile, 'voiceURI' | 'remoteVoiceConsent' | 'pageSpeech' | 'subjectMode'>>, profileId = this.activeProfileId): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    const store = tx.objectStore('profiles'), profile = await store.get(profileId);
    if (!profile) throw new Error('Load the profile before saving preferences.');
    const saved = { ...profile, ...patch, pageSpeech: { ...profile.pageSpeech, ...patch.pageSpeech } };
    await store.put(saved);
    if (patch.pageSpeech) for (const [page, value] of Object.entries(patch.pageSpeech))
      await this.queueOperation(tx, profileId, 'settingsOps', { field: `pageSpeech.${page}`, value });
    if (patch.subjectMode !== undefined && patch.subjectMode !== profile.subjectMode)
      await this.queueOperation(tx, profileId, 'settingsOps', { field: 'subjectMode', value: patch.subjectMode });
    await tx.done;
    if (patch.pageSpeech || patch.subjectMode !== undefined) this.notifySyncChange('settingsOps');
  }

  async close(): Promise<void> { (await this.database)?.close(); }

  syncChanges(listener: (kind?: SyncKind) => void): () => void {
    this.syncListeners.add(listener);
    return () => this.syncListeners.delete(listener);
  }

  private notifySyncChange(kind?: SyncKind): void {
    for (const listener of this.syncListeners) listener(kind);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('wordship:sync-change', { detail: kind }));
  }

  private syncKey(kind: SyncKind, id: string): string { return JSON.stringify([this.ownerUid, this.playerId, kind, id]); }

  private async queueSync(tx: IDBPTransaction<WordShipDB, any, 'readwrite'>, profileId: string, kind: SyncKind,
    id: string, payload: Record<string, unknown>, clientCreatedAt = this.now().toISOString(), initialState = false): Promise<void> {
    if (!this.ownerUid) return;
    const profile = await tx.objectStore('profiles').get(profileId);
    if (!profile) return;
    const boundKey = `boundProfile:${this.ownerUid}:${this.playerId}`;
    const existingBinding = await tx.objectStore('syncMeta').get(boundKey);
    if (existingBinding && existingBinding.value !== profileId) return;
    if (!existingBinding) await tx.objectStore('syncMeta').put({ key: boundKey, value: profileId });
    const deviceKey = `device:${this.ownerUid}`;
    const observedKey = `observedLogical:${this.ownerUid}`;
    const [device, observed] = await Promise.all([tx.objectStore('syncMeta').get(deviceKey), tx.objectStore('syncMeta').get(observedKey)]);
    const state = (device?.value ?? {}) as { deviceId?: string; sequence?: number; logicalTime?: number };
    const deviceId = state.deviceId ?? profile.deviceId ?? crypto.randomUUID();
    const deviceSequence = (state.sequence ?? 0) + 1;
    const logicalTime = Math.max(state.logicalTime ?? 0, typeof observed?.value === 'number' ? observed.value : 0) + 1;
    await tx.objectStore('syncMeta').put({ key: deviceKey, value: { deviceId, sequence: deviceSequence, logicalTime } });
    const cleanedPayload = withoutUndefined(payload) as Record<string, unknown>;
    if (kind === 'wordOps') {
      if (cleanedPayload.word && typeof cleanedPayload.word === 'object') {
        const word = cleanedPayload.word as Record<string, unknown>;
        const audioRef = typeof word.audioRef === 'string' ? word.audioRef : null;
        word.audioStatus = portableAudioStatus(String(word.audioStatus ?? ''), audioRef);
        word.audioRef = null;
      }
      if (cleanedPayload.field === 'audioStatus') cleanedPayload.value = portableAudioStatus(String(cleanedPayload.value ?? ''), null);
    }
    const record: SyncRecord = { schemaVersion: 1, ownerUid: this.ownerUid, playerId: this.playerId, deviceId,
      id, deviceSequence, logicalTime: initialState ? 0 : logicalTime, clientCreatedAt, kind, payload: cleanedPayload };
    const key = this.syncKey(kind, id), duplicate = await tx.objectStore('syncRecords').get(key);
    if (duplicate && canonicalSyncRecord(duplicate.record) !== canonicalSyncRecord(record)) throw new Error(`Sync record collision: ${kind}/${id}`);
    if (!duplicate) await tx.objectStore('syncRecords').add({ key, record });
    await tx.objectStore('syncOutbox').put({ key, ownerUid: this.ownerUid, playerId: this.playerId, record, createdAt: clientCreatedAt });
  }

  private async queueOperation(tx: IDBPTransaction<WordShipDB, any, 'readwrite'>, profileId: string,
    kind: SyncKind, payload: Record<string, unknown>, id: string = crypto.randomUUID()): Promise<void> {
    await this.queueSync(tx, profileId, kind, id, payload);
  }

  private async queueInitialOperation(tx: IDBPTransaction<WordShipDB, any, 'readwrite'>, profileId: string,
    kind: SyncKind, payload: Record<string, unknown>, id: string = crypto.randomUUID()): Promise<void> {
    // Bootstrap is initial state, not a fresh parent edit. A new installation's
    // defaults must never outrank explicit edits already held by another device.
    await this.queueSync(tx, profileId, kind, id, payload, this.now().toISOString(), true);
  }

  private profileForSync(tx: IDBPTransaction<WordShipDB, any, 'readwrite'>): Promise<string> {
    return (async () => {
      if (!this.ownerUid) throw new Error('Cloud sync is not configured for this local profile.');
      const key = `boundProfile:${this.ownerUid}:${this.playerId}`;
      const binding = await tx.objectStore('syncMeta').get(key);
      const profileId = typeof binding?.value === 'string' ? binding.value : this.activeProfileId;
      const profile = await tx.objectStore('profiles').get(profileId);
      if (!profile) throw new Error('Load the selected child profile before synchronizing.');
      if (!binding) await tx.objectStore('syncMeta').put({ key, value: profileId });
      if (profile.cloudOwnerUid !== this.ownerUid || profile.cloudPlayerId !== this.playerId)
        await tx.objectStore('profiles').put({ ...profile, cloudOwnerUid: this.ownerUid, cloudPlayerId: this.playerId });
      return profileId;
    })();
  }

  async syncPending(ownerUid: string, limit = 50): Promise<SyncRecord[]> {
    this.assertSyncOwner(ownerUid);
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new Error('Sync batch size must be from 1 to 500.');
    const db = await this.db(), tx = db.transaction(['syncOutbox', 'profiles', 'syncMeta', 'syncRecords'], 'readwrite');
    await this.flushPlayTimeInTransaction(tx);
    const rows = await tx.objectStore('syncOutbox').getAll();
    await tx.done;
    return rows.filter(row => row.ownerUid === ownerUid && row.playerId === this.playerId).map(row => row.record)
      .sort(compareSyncOrder).slice(0, limit);
  }

  async syncLinkedProfileId(): Promise<string | undefined> {
    if (!this.ownerUid) return undefined;
    const row = await (await this.db()).get('syncMeta', `boundProfile:${this.ownerUid}:${this.playerId}`);
    return typeof row?.value === 'string' ? row.value : undefined;
  }

  async syncAcknowledge(ownerUid: string, ids: string[]): Promise<void> {
    this.assertSyncOwner(ownerUid);
    const db = await this.db(), tx = db.transaction(['syncOutbox', 'syncMeta'], 'readwrite'), rows = await tx.objectStore('syncOutbox').getAll();
    for (const row of rows) if (row.ownerUid === ownerUid && row.playerId === this.playerId && ids.includes(row.record.id)) await tx.objectStore('syncOutbox').delete(row.key);
    await tx.done;
    this.notifySyncChange();
  }

  async syncReceive(ownerUid: string, records: SyncRecord[]): Promise<number> {
    this.assertSyncOwner(ownerUid);
    for (const record of records) {
      validateSyncRecord(record);
      if (record.ownerUid !== ownerUid || record.playerId !== this.playerId) throw new Error('Received sync data for a different account or child profile.');
    }
    const db = await this.db(), tx = db.transaction(['profiles', 'words', 'events', 'grants', 'sessions', 'playLogs', 'inventory', 'salvageAwards', 'phonics', 'audio', 'syncRecords', 'syncOutbox', 'syncMeta'], 'readwrite');
    try {
      await this.flushPlayTimeInTransaction(tx);
      const profileId = await this.profileForSync(tx);
      let inserted = 0;
      for (const record of records.slice().sort(compareSyncOrder)) {
        const previous = await tx.objectStore('syncRecords').get(this.syncKey(record.kind, record.id));
        if (!previous || previous.record.deviceId !== record.deviceId || previous.record.deviceSequence !== record.deviceSequence
          || previous.record.logicalTime !== record.logicalTime || previous.record.clientCreatedAt !== record.clientCreatedAt) inserted++;
        await this.applySyncRecord(tx, profileId, record);
      }
      const maxLogical = records.reduce((max, record) => Math.max(max, record.logicalTime), 0);
      const observedKey = `observedLogical:${ownerUid}`, observed = await tx.objectStore('syncMeta').get(observedKey);
      if (maxLogical > Number(observed?.value ?? 0)) await tx.objectStore('syncMeta').put({ key: observedKey, value: maxLogical });
      if (inserted) {
        await this.reconcileInventory(tx, profileId);
        await this.reconcileProjections(tx, profileId);
      }
      await tx.done;
      if (inserted) this.notifySyncChange();
      return inserted;
    } catch (error) { try { tx.abort(); } catch { /* transaction already aborted */ } await tx.done.catch(() => {}); throw error; }
  }

  async syncStatus(ownerUid: string): Promise<SyncStatus> {
    this.assertSyncOwner(ownerUid);
    const db = await this.db(), tx = db.transaction(['syncOutbox', 'syncMeta'], 'readonly');
    const [rows, meta, last, binding] = await Promise.all([
      tx.objectStore('syncOutbox').getAll(), tx.objectStore('syncMeta').getAll(),
      tx.objectStore('syncMeta').get(`lastSynced:${ownerUid}:${this.playerId}`),
      tx.objectStore('syncMeta').get(`boundProfile:${ownerUid}:${this.playerId}`),
    ]);
    await tx.done;
    const accumulatorPrefix = `playTimeAccumulator:${ownerUid}:${this.playerId}:`;
    const boundProfile = binding?.value;
    const pendingAccumulators = meta.filter(row => row.key.startsWith(accumulatorPrefix) &&
      (typeof boundProfile === 'string' ? (row.value as PlayLog).profileId === boundProfile : (row.value as PlayLog).profileId === this.activeProfileId) &&
      (((row.value as PlayLog).menuDurationMs + (row.value as PlayLog).missionDurationMs + ((row.value as PlayLog).salvageDurationMs ?? 0)) > 0 ||
        (row.value as PlayLog).endedAt !== null || (row.value as PlayLog).missionCount > 0)).length;
    const pending = rows.filter(row => row.ownerUid === ownerUid && row.playerId === this.playerId).length + pendingAccumulators;
    return { pending,
      ...(typeof last?.value === 'string' ? { lastSyncedAt: last.value } : {}) };
  }

  async syncMarkComplete(): Promise<void> {
    if (!this.ownerUid) throw new Error('Cloud sync is not configured for this local profile.');
    const db = await this.db();
    await db.put('syncMeta', { key: `lastSynced:${this.ownerUid}:${this.playerId}`, value: this.now().toISOString() });
  }

  /** Seed immutable records for the currently selected account child exactly once after guest-save import. */
  async syncBootstrap(): Promise<void> {
    if (!this.ownerUid) throw new Error('Cloud sync is not configured for this local profile.');
    const db = await this.db(), tx = db.transaction(['profiles', 'words', 'events', 'grants', 'sessions', 'playLogs', 'inventory', 'salvageAwards', 'phonics', 'syncOutbox', 'syncRecords', 'syncMeta'], 'readwrite');
    try {
      const profileId = await this.profileForSync(tx), profile = (await tx.objectStore('profiles').get(profileId))!;
      const bootstrapKey = `bootstrapped:${this.ownerUid}:${this.playerId}`;
      if (await tx.objectStore('syncMeta').get(bootstrapKey)) { await tx.done; return; }
      // The bootstrap snapshots the full local play-log projection. Do not also
      // publish pre-bootstrap accumulated deltas for those same seconds.
      const syncMeta = tx.objectStore('syncMeta');
      for (const row of await syncMeta.getAll()) {
        if (row.key.startsWith(`playTimeAccumulator:${this.ownerUid}:${this.playerId}:`) && (row.value as PlayLog).profileId === profileId)
          await syncMeta.delete(row.key);
      }
      for (const word of (await tx.objectStore('words').getAll()).filter(item => item.profileId === profileId)) {
        const wordKey = canonicalWordKey(profile.timezone ? 'en-US' : 'en-US', word.normalizedText);
        const { id: _localId, ...wordFields } = word;
        const portable = { ...wordFields, profileId: undefined, audioRef: null, audioStatus: portableAudioStatus(word.audioStatus, word.audioRef) };
        await this.queueInitialOperation(tx, profileId, 'wordOps', { action: 'create', wordKey, aliases: [word.id], word: portable });
      }
      for (const event of (await tx.objectStore('events').getAll()).filter(item => item.profileId === profileId)) {
        const sourceContent = await tx.objectStore('syncMeta').get(`eventOriginal:${profileId}:${event.eventId}`);
        await this.queueSync(tx, profileId, 'practiceEvents', event.eventId,
          { event: { ...event, contentId: typeof sourceContent?.value === 'string' ? sourceContent.value : event.contentId, profileId: undefined } }, event.timestamp);
      }
      for (const grant of (await tx.objectStore('grants').getAll()).filter(item => item.profileId === profileId)) {
        const id = JSON.stringify([this.playerId, grant.sessionId, grant.promptId]);
        await this.queueSync(tx, profileId, 'rewardGrants', id, { grant: { sessionId: grant.sessionId, promptId: grant.promptId, stars: grant.stars, createdAt: grant.createdAt } }, grant.createdAt);
      }
      for (const session of (await tx.objectStore('sessions').getAll()).filter(item => item.profileId === profileId))
        await this.queueSync(tx, profileId, 'sessionEvents', sessionRecordId(session), { session: { ...session, profileId: undefined } }, session.endedAt ?? session.startedAt);
      for (const log of await tx.objectStore('playLogs').index('profile').getAll(profileId))
        await this.queueSync(tx, profileId, 'playLogs', `snapshot:${log.id}:${stableHash(log)}`, { log: { ...log, profileId: undefined } }, log.updatedAt);
      for (const award of await tx.objectStore('salvageAwards').index('profile').getAll(profileId))
        await this.queueSync(tx, profileId, 'salvageAwards', award.id, { award: { ...award, profileId: undefined } }, award.createdAt);
      for (const item of (await tx.objectStore('phonics').getAll()).filter(sound => sound.profileId === profileId))
        await this.queueInitialOperation(tx, profileId, 'phonicsOps', { action: 'set', sound: { ...item, audioRef: null, profileId: undefined } });
      const safeFields = ['timezone', 'precision', 'reducedEffects', 'screenShake', 'narrationVolume', 'effectsVolume', 'musicVolume', 'missionMinutes', 'missionComposition', 'subjects', 'subjectMode', 'pageSpeech'];
      for (const field of safeFields) if (profile[field as keyof Profile] !== undefined)
        for (const [setting, value] of flattenSettings(profile[field as keyof Profile], field))
          await this.queueInitialOperation(tx, profileId, 'settingsOps', { field: setting, value });
      const inventory = normalizeInventory(await tx.objectStore('inventory').get(profileId) ?? emptyInventory(profileId));
      if (inventory.loadout) for (const [slot, value] of Object.entries(inventory.loadout))
        await this.queueInitialOperation(tx, profileId, 'loadoutOps', { slot, value });
      for (const [field, value] of [['ownedParts', inventory.ownedParts ?? []], ['ownedCosmetics', inventory.ownedCosmetics ?? []]] as const)
        if (value.length) await this.queueInitialOperation(tx, profileId, 'inventoryOps', { field, action: 'union', value }, `bootstrap:${this.playerId}:${profileId}:${field}`);
      await tx.objectStore('syncMeta').put({ key: bootstrapKey, value: true });
      await tx.done;
      this.notifySyncChange();
    } catch (error) { try { tx.abort(); } catch { /* transaction already aborted */ } await tx.done.catch(() => {}); throw error; }
  }

  /** Merge a confirmed guest backup into this owner's local child without replacing already pending account data. */
  async syncImportGuestSnapshot(snapshot: SaveSnapshot): Promise<void> {
    if (!this.ownerUid) throw new Error('Cloud sync is not configured for this local profile.');
    const accountSnapshot = snapshot as SaveSnapshot & { syncRecords?: SyncRecord[] };
    const sourceRecords = accountSnapshot.syncRecords ?? [];
    const hasWireLedger = sourceRecords.length > 0;
    const db = await this.db(), tx = db.transaction(['profiles', 'words', 'events', 'grants', 'sessions', 'playLogs', 'inventory', 'salvageAwards', 'audio', 'phonics', 'syncOutbox', 'syncRecords', 'syncMeta'], 'readwrite');
    try {
      const profileId = await this.profileForSync(tx);
      const sourceIdentityValue = { profile: snapshot.profile, words: snapshot.words, events: snapshot.events,
        grants: snapshot.grants, sessions: snapshot.sessions, playLogs: snapshot.playLogs,
        salvageAwards: snapshot.salvageAwards, phonics: snapshot.phonics, inventory: snapshot.inventory };
      const sourceCanonical = stableSerialize(sourceIdentityValue), sourceIdentity = stableHash(sourceCanonical);
      const marker = `guestImport:${this.ownerUid}:${this.playerId}:${snapshot.profile.id}:${sourceIdentity}`;
      const previousImport = await tx.objectStore('syncMeta').get(marker);
      if (previousImport) {
        if (previousImport.value !== sourceCanonical) throw new Error('Guest backup identity collision; no data was imported.');
        await tx.done; return;
      }
      if (hasWireLedger) {
        const sourceOwner = snapshot.profile.cloudOwnerUid, sourcePlayer = snapshot.profile.cloudPlayerId;
        if (typeof sourceOwner !== 'string' || sourcePlayer !== 'primary') throw new Error('This account backup is missing its cloud ownership marker.');
        let maximumLogical = 0;
        for (const sourceRecord of sourceRecords) {
          validateSyncRecord(sourceRecord);
          if (sourceRecord.ownerUid !== sourceOwner || sourceRecord.playerId !== sourcePlayer) throw new Error('Backup contains sync records from a different account or child.');
          const record: SyncRecord = { ...sourceRecord, ownerUid: this.ownerUid, playerId: this.playerId };
          const key = this.syncKey(record.kind, record.id), prior = await tx.objectStore('syncRecords').get(key);
          if (prior && canonicalSyncRecord(prior.record) !== canonicalSyncRecord(record)) throw new Error(`Account backup conflicts with existing ${record.kind}/${record.id}.`);
          if (!prior) {
            await tx.objectStore('syncRecords').add({ key, record });
            await tx.objectStore('syncOutbox').put({ key, ownerUid: this.ownerUid, playerId: this.playerId, record, createdAt: record.clientCreatedAt });
          }
          maximumLogical = Math.max(maximumLogical, record.logicalTime);
        }
        const observedKey = `observedLogical:${this.ownerUid}`, observed = await tx.objectStore('syncMeta').get(observedKey);
        if (maximumLogical > Number(observed?.value ?? 0)) await tx.objectStore('syncMeta').put({ key: observedKey, value: maximumLogical });
      }
      const priorStarsKey = `guestAdjustment:${this.ownerUid}:${this.playerId}:${snapshot.profile.id}:stars`;
      const priorSalvageKey = `guestAdjustment:${this.ownerUid}:${this.playerId}:${snapshot.profile.id}:salvage`;
      const priorStarsAdjustment = Number((await tx.objectStore('syncMeta').get(priorStarsKey))?.value ?? 0);
      const priorSalvageAdjustment = Number((await tx.objectStore('syncMeta').get(priorSalvageKey))?.value ?? 0);
      const profiles = tx.objectStore('profiles'), currentProfile = (await profiles.get(profileId))!;
      if (snapshot.profile.avatar !== undefined) validateAvatar(snapshot.profile.avatar);
      const importedProfile = { ...currentProfile, ...snapshot.profile, id: profileId,
        nickname: snapshot.profile.nickname, avatar: snapshot.profile.avatar ?? currentProfile.avatar,
        cloudOwnerUid: this.ownerUid, cloudPlayerId: this.playerId };
      await profiles.put(importedProfile);
      for (const field of ['timezone', 'precision', 'reducedEffects', 'screenShake', 'narrationVolume', 'effectsVolume', 'musicVolume', 'missionMinutes', 'missionComposition', 'subjects', 'subjectMode', 'pageSpeech'] as const)
        if (!hasWireLedger && importedProfile[field] !== undefined) for (const [setting, value] of flattenSettings(importedProfile[field], field))
          await this.queueOperation(tx, profileId, 'settingsOps', { field: setting, value });

      const wordStore = tx.objectStore('words'), sourceToTarget = new Map<string, string>();
      for (const source of snapshot.words) {
        const canonical = canonicalWordKey('en-US', source.normalizedText), all = await wordStore.getAll();
        let target = all.find(word => word.profileId === profileId && canonicalWordKey('en-US', word.normalizedText) === canonical);
        if (!target) {
          const occupied = await wordStore.get(source.id), id = occupied && occupied.profileId !== profileId ? crypto.randomUUID() : source.id;
          target = { ...source, id, profileId, audioRef: null };
          await wordStore.add(target);
        } else if (source.introducedDate < target.introducedDate
          || source.audioRef?.startsWith('bundled-word-') && source.audioStatus === 'approved_recording' && !target.audioRef) {
          target = { ...target,
            ...(source.introducedDate < target.introducedDate ? { introducedDate: source.introducedDate } : {}),
            ...(source.audioRef?.startsWith('bundled-word-') && source.audioStatus === 'approved_recording' && !target.audioRef
              ? { audioRef: source.audioRef, audioStatus: source.audioStatus } : {}) };
          await wordStore.put(target);
        }
        sourceToTarget.set(source.id, target.id);
        await tx.objectStore('syncMeta').put({ key: `wordAlias:${profileId}:${source.id}`, value: target.id });
        if (!hasWireLedger) await this.queueOperation(tx, profileId, 'wordOps', { action: 'create', wordKey: canonical, aliases: [source.id],
          word: { ...source, id: undefined, profileId: undefined, audioRef: null,
            audioStatus: portableAudioStatus(source.audioStatus, source.audioRef) } });
        if (!hasWireLedger) for (const field of ['priority', 'introducedDate', 'active', 'tags', 'pronunciationOverride', 'phonicsMetadataRef'] as const)
          await this.queueOperation(tx, profileId, 'wordOps', { action: field === 'active' ? (source.active ? 'reactivate' : 'archive') : 'set',
            wordKey: canonical, ...(field === 'active' ? {} : { field, value: source[field] }) });
      }

      const audioStore = tx.objectStore('audio'), audioRemap = new Map<string, string>(), phonicsStore = tx.objectStore('phonics');
      const currentSounds = await phonicsStore.getAll(), sourceSoundToTarget = new Map<string, string>();
      for (const source of snapshot.phonics) {
        const target = currentSounds.find(item => item.profileId === profileId && item.soundId === source.soundId);
        sourceSoundToTarget.set(source.id, target?.id ?? source.id);
      }
      for (const asset of snapshot.audio) {
        const targetWordId = sourceToTarget.get(asset.wordId) ?? sourceSoundToTarget.get(asset.wordId);
        if (!targetWordId) continue;
        const existingAssets = await audioStore.getAll();
        const id = existingAssets.some(existing => existing.id === asset.id) ? crypto.randomUUID() : asset.id;
        await audioStore.put({ ...asset, id, wordId: targetWordId }); audioRemap.set(asset.id, id);
        const targetWord = await wordStore.get(targetWordId);
        if (targetWord?.profileId === profileId && asset.approved)
          await wordStore.put({ ...targetWord, audioRef: id, audioStatus: 'approved_recording' });
      }
      for (const source of snapshot.events) {
        const eventId = source.eventId, contentId = sourceToTarget.get(source.contentId) ?? source.contentId;
        const event = { ...source, profileId, contentId }, existing = await tx.objectStore('events').get(eventId);
        if (!existing) {
          await tx.objectStore('events').add(event);
          await tx.objectStore('syncMeta').put({ key: `eventOriginal:${profileId}:${eventId}`, value: source.contentId });
          if (!hasWireLedger) await this.queueSync(tx, profileId, 'practiceEvents', eventId, { event: { ...source, profileId: undefined } }, event.timestamp);
        } else if (existing.sessionId !== event.sessionId || existing.promptId !== event.promptId || existing.outcome !== event.outcome)
          throw new Error(`Guest event ID conflicts with account history: ${eventId}`);
      }
      let addedGrantCount = 0;
      for (const source of snapshot.grants) {
        const grantKey = JSON.stringify([profileId, source.sessionId, source.promptId]);
        if (!await tx.objectStore('grants').get(grantKey)) {
          const grant = { ...source, profileId, grantKey };
          await tx.objectStore('grants').add(grant);
          if (!hasWireLedger) await this.queueSync(tx, profileId, 'rewardGrants', JSON.stringify([this.playerId, grant.sessionId, grant.promptId]),
            { grant: { sessionId: grant.sessionId, promptId: grant.promptId, stars: 1, createdAt: grant.createdAt } }, grant.createdAt);
          addedGrantCount++;
        }
      }
      for (const source of snapshot.sessions) {
        const session = { ...source, profileId };
        if (!await tx.objectStore('sessions').get(session.id)) {
          await tx.objectStore('sessions').add(session);
          if (!hasWireLedger) await this.queueSync(tx, profileId, 'sessionEvents', sessionRecordId(session), { session: { ...session, profileId: undefined } }, session.endedAt ?? session.startedAt);
        }
      }
      const logStore = tx.objectStore('playLogs');
      for (const source of snapshot.playLogs ?? []) {
        const playSessionId = source.playSessionId;
        const current = (await logStore.index('profile').getAll(profileId)).find(log => log.playSessionId && log.playSessionId === playSessionId);
        if (current) continue;
        let id = JSON.stringify([profileId, playSessionId ?? source.id]);
        if (await logStore.get(id)) id = crypto.randomUUID();
        const log = { ...source, id, profileId };
        await logStore.add(log);
        if (!hasWireLedger) await this.queueSync(tx, profileId, 'playLogs', `snapshot:${id}:${stableHash(log)}`, { log: { ...log, profileId: undefined } }, log.updatedAt);
      }
      let addedSalvageCount = 0;
      for (const source of snapshot.salvageAwards ?? []) {
        const prior = await tx.objectStore('salvageAwards').get(source.id);
        if (!prior) {
          const award = { ...source, profileId };
          await tx.objectStore('salvageAwards').add(award);
          if (!hasWireLedger) await this.queueSync(tx, profileId, 'salvageAwards', award.id, { award: { id: award.id, createdAt: award.createdAt, amount: 1 } }, award.createdAt);
          addedSalvageCount++;
        }
      }
      for (const source of snapshot.phonics) {
        const target = (await phonicsStore.getAll()).find(item => item.profileId === profileId && item.soundId === source.soundId);
        const item = { ...source, id: target?.id ?? source.id, profileId, audioRef: source.audioRef ? audioRemap.get(source.audioRef) ?? target?.audioRef ?? null : target?.audioRef ?? null };
        if (target && target.approved && !item.approved) continue;
        await phonicsStore.put(item);
        if (!hasWireLedger) await this.queueOperation(tx, profileId, 'phonicsOps', { action: 'set', sound: { ...item, id: undefined, profileId: undefined, audioRef: null } });
      }

      const inventoryStore = tx.objectStore('inventory'), existingInventory = normalizeInventory(await inventoryStore.get(profileId) ?? emptyInventory(profileId));
      const sourceGrantCount = snapshot.grants.length;
      const sourceAdjustmentTotal = snapshot.inventory.starAdjustment ?? snapshot.inventory.lifetimeStars - sourceGrantCount;
      const sourceSalvageAdjustmentTotal = (snapshot.inventory.salvage ?? 0) - (snapshot.salvageAwards?.length ?? 0);
      const sourceAdjustment = sourceAdjustmentTotal - priorStarsAdjustment;
      const sourceSalvageAdjustment = sourceSalvageAdjustmentTotal - priorSalvageAdjustment;
      await inventoryStore.put(normalizeInventory({ ...existingInventory,
        lifetimeStars: existingInventory.lifetimeStars + addedGrantCount + sourceAdjustment,
        salvage: (existingInventory.salvage ?? 0) + addedSalvageCount + sourceSalvageAdjustment,
        ownedParts: [...new Set([...(existingInventory.ownedParts ?? []), ...(snapshot.inventory.ownedParts ?? [])])],
        ownedCosmetics: [...new Set([...(existingInventory.ownedCosmetics ?? []), ...(snapshot.inventory.ownedCosmetics ?? [])])],
        loadout: existingInventory.loadout ?? snapshot.inventory.loadout }));
      if (!hasWireLedger && sourceAdjustment) await this.queueSync(tx, profileId, 'collectionOps', `guestImport:${snapshot.profile.id}:${sourceIdentity}:stars`,
        { track: 'stars', delta: sourceAdjustment });
      if (!hasWireLedger && sourceSalvageAdjustment) await this.queueSync(tx, profileId, 'collectionOps', `guestImport:${snapshot.profile.id}:${sourceIdentity}:salvage`,
        { track: 'salvage', delta: sourceSalvageAdjustment });
      await tx.objectStore('syncMeta').put({ key: priorStarsKey, value: sourceAdjustmentTotal });
      await tx.objectStore('syncMeta').put({ key: priorSalvageKey, value: sourceSalvageAdjustmentTotal });
      for (const [field, value] of [['ownedParts', snapshot.inventory.ownedParts ?? []], ['ownedCosmetics', snapshot.inventory.ownedCosmetics ?? []]] as const) if (!hasWireLedger)
        await this.queueOperation(tx, profileId, 'inventoryOps', { field, action: 'union', value });
      await tx.objectStore('syncMeta').put({ key: marker, value: sourceCanonical });
      if (hasWireLedger) {
        await this.reconcileInventory(tx, profileId);
        await this.reconcileProjections(tx, profileId);
        await tx.objectStore('syncMeta').put({ key: `bootstrapped:${this.ownerUid}:${this.playerId}`, value: true });
      }
      await tx.done;
      this.notifySyncChange();
    } catch (error) { try { tx.abort(); } catch { /* transaction already aborted */ } await tx.done.catch(() => {}); throw error; }
  }

  async syncConflictHistory(): Promise<SyncRecord[]> {
    if (!this.ownerUid) return [];
    return (await (await this.db()).getAll('syncRecords')).map(row => row.record)
      .filter(record => record.ownerUid === this.ownerUid && record.playerId === this.playerId
        && ['wordOps', 'settingsOps', 'loadoutOps'].includes(record.kind)).sort(compareSyncOrder);
  }

  private assertSyncOwner(ownerUid: string): void {
    if (!this.ownerUid || ownerUid !== this.ownerUid) throw new Error('Sync account does not match this local database namespace.');
  }

  private async applySyncRecord(tx: IDBPTransaction<WordShipDB, any, 'readwrite'>, profileId: string, record: SyncRecord): Promise<void> {
    const key = this.syncKey(record.kind, record.id), prior = await tx.objectStore('syncRecords').get(key);
    if (prior) {
      if (canonicalSyncRecord(prior.record) !== canonicalSyncRecord(record)) throw new Error(`Conflicting immutable sync record ${record.kind}/${record.id}.`);
      // Identical legacy facts can be bootstrapped on separate installations. The
      // server-confirmed envelope is their shared ordering representative; facts stay unchanged.
      await tx.objectStore('syncRecords').put({ key, record });
      return;
    }
    await tx.objectStore('syncRecords').add({ key, record });
    const payload = record.payload, meta = tx.objectStore('syncMeta');
    if (record.kind === 'practiceEvents' || record.kind === 'rewardGrants') {
      // Local rows are rebuilt from the full immutable ledger after the batch.
    } else if (record.kind === 'sessionEvents' && payload.session && typeof payload.session === 'object') {
      // Rebuild session projection from all immutable versions after the batch.
    } else if (record.kind === 'playLogs' && ((payload.log && typeof payload.log === 'object') || (payload.delta && typeof payload.delta === 'object'))) {
      // Rebuild play-time projection from all immutable snapshots/deltas after the batch.
    } else if (record.kind === 'salvageAwards' && payload.award && typeof payload.award === 'object') {
      const award = { ...(payload.award as SalvageAward), profileId };
      if (!await tx.objectStore('salvageAwards').get(award.id)) await tx.objectStore('salvageAwards').add(award);
    } else if (record.kind === 'wordOps') {
      // Rebuild words and aliases from the complete operation log after the batch.
    } else if (record.kind === 'settingsOps' || record.kind === 'profileOps' || record.kind === 'loadoutOps' || record.kind === 'phonicsOps') {
      // Rebuild field-level settings/loadout/phonics views from all operations after the batch.
    } else if (record.kind === 'inventoryOps' && ['ownedParts', 'ownedCosmetics'].includes(String(payload.field))) {
      // Inventory ownership is replayed in order by reconcileInventory.
    }
  }

  private async reconcileProjections(tx: IDBPTransaction<WordShipDB, any, 'readwrite'>, profileId: string): Promise<void> {
    const records = (await tx.objectStore('syncRecords').getAll()).map(row => row.record)
      .filter(record => record.ownerUid === this.ownerUid && record.playerId === this.playerId).sort(compareSyncOrder);
    let profile = await tx.objectStore('profiles').get(profileId);
    if (profile) {
      for (const record of records) if (record.kind === 'profileOps' && typeof record.payload.field === 'string')
        profile = applyProfileField(profile, record.payload.field, record.payload.value);
      for (const [field, value] of Object.entries(replaySettingsOps(records).values)) profile = applyProfileField(profile, field, value);
      await tx.objectStore('profiles').put(profile);
    }

    const projected = replayWordOps(records), wordStore = tx.objectStore('words'), currentWords = (await wordStore.getAll()).filter(word => word.profileId === profileId);
    for (const projection of projected.words) {
      const wordKey = String(projection.wordKey), existing = currentWords.find(word => canonicalWordKey('en-US', word.normalizedText) === wordKey);
      const normalizedText = String(projection.normalizedText ?? '');
      if (!normalizedText) continue;
      const aliases = Object.entries(projected.aliases).filter(([, target]) => target === wordKey).map(([alias]) => alias);
      const { wordKey: _key, locale: _locale, ...fields } = projection;
      if (!existing) {
        const collision = aliases.find(alias => !awaitLocalWordId(currentWords, alias));
        await wordStore.add({ ...(fields as unknown as Word), id: collision ?? crypto.randomUUID(), profileId, audioRef: null,
          source: typeof fields.source === 'string' ? fields.source : 'parent cloud word',
          pronunciationOverride: typeof fields.pronunciationOverride === 'string' ? fields.pronunciationOverride : null,
          phonicsMetadataRef: null, audioStatus: 'approved_tts:default' });
      } else {
        await wordStore.put({ ...existing, ...fields, id: existing.id, profileId, audioRef: existing.audioRef, audioStatus: existing.audioStatus });
      }
    }
    const liveWordKeys = new Set(projected.words.map(word => String(word.wordKey)));
    const removedWordIds = new Set<string>();
    for (const word of currentWords) if (!liveWordKeys.has(canonicalWordKey('en-US', word.normalizedText))) {
      removedWordIds.add(word.id); await wordStore.delete(word.id);
    }
    for (const asset of await tx.objectStore('audio').getAll()) if (removedWordIds.has(asset.wordId)) await tx.objectStore('audio').delete(asset.id);
    for (const [alias, targetKey] of Object.entries(projected.aliases)) {
      const target = (await wordStore.getAll()).find(word => word.profileId === profileId && canonicalWordKey('en-US', word.normalizedText) === targetKey);
      if (target) await tx.objectStore('syncMeta').put({ key: `wordAlias:${profileId}:${alias}`, value: target.id });
    }

    const reset = records.filter(record => record.kind === 'collectionOps' && record.payload.track === 'learningHistory' && record.payload.action === 'reset').at(-1);
    const projectedEvents = new Map<string, PracticeEvent>();
    for (const record of records) if (record.kind === 'practiceEvents' && record.payload.event && (!reset || compareSyncOrder(record, reset) > 0)) {
      const raw = record.payload.event as PracticeEvent;
      const alias = await tx.objectStore('syncMeta').get(`wordAlias:${profileId}:${raw.contentId}`);
      const event = { ...raw, profileId, contentId: typeof alias?.value === 'string' ? alias.value : raw.contentId };
      const previous = projectedEvents.get(event.eventId);
      if (previous && JSON.stringify(previous) !== JSON.stringify(event)) throw new Error(`Conflicting practice event ${event.eventId}.`);
      projectedEvents.set(event.eventId, event);
    }
    const eventStore = tx.objectStore('events');
    for (const event of await eventStore.getAll()) if (event.profileId === profileId && !projectedEvents.has(event.eventId)) await eventStore.delete(event.eventId);
    for (const event of projectedEvents.values()) await eventStore.put(event);

    const projectedGrants = new Map<string, RewardGrant>();
    for (const record of records) if (record.kind === 'rewardGrants' && record.payload.grant && (!reset || compareSyncOrder(record, reset) > 0)) {
      const grant = record.payload.grant as Omit<RewardGrant, 'grantKey' | 'profileId'>;
      const grantKey = JSON.stringify([profileId, grant.sessionId, grant.promptId]);
      projectedGrants.set(grantKey, { ...grant, profileId, grantKey });
    }
    const grantStore = tx.objectStore('grants');
    for (const grant of await grantStore.getAll()) if (grant.profileId === profileId && !projectedGrants.has(grant.grantKey)) await grantStore.delete(grant.grantKey);
    for (const grant of projectedGrants.values()) await grantStore.put(grant);

    const projectedAwards = new Set(records.filter(record => record.kind === 'salvageAwards' && record.payload.award)
      .map(record => String((record.payload.award as SalvageAward).id)));
    const awardStore = tx.objectStore('salvageAwards');
    for (const award of await awardStore.getAll()) if (award.profileId === profileId && !projectedAwards.has(award.id)) await awardStore.delete(award.id);
    const sessions = new Map<string, { record: SyncRecord; value: Session }>();
    for (const record of records) if (record.kind === 'sessionEvents' && record.payload.session) {
      if (reset && compareSyncOrder(record, reset) < 0) continue;
      const value = record.payload.session as Session, prior = sessions.get(value.id);
      if (!prior || compareSyncOrder(prior.record, record) < 0) sessions.set(value.id, { record, value });
    }
    for (const value of await tx.objectStore('sessions').getAll()) if (value.profileId === profileId && !sessions.has(value.id)) await tx.objectStore('sessions').delete(value.id);
    for (const { value } of sessions.values()) await tx.objectStore('sessions').put({ ...value, profileId });

    const logs = new Map<string, { record: SyncRecord; value: PlayLog }>();
    for (const record of records) if (record.kind === 'playLogs') {
      if (reset && compareSyncOrder(record, reset) < 0) continue;
      const incoming = (record.payload.log ?? record.payload.delta) as PlayLog | undefined;
      if (!incoming) continue;
      const logicalId = playLogLogicalId(incoming), prior = logs.get(logicalId);
      if (record.payload.log) {
        if (!prior || compareSyncOrder(prior.record, record) < 0) logs.set(logicalId, { record, value: incoming });
      } else {
        const previous = prior?.value;
        logs.set(logicalId, { record, value: { ...incoming, id: logicalId, profileId,
          startedAt: previous?.startedAt ?? incoming.startedAt,
          menuDurationMs: (previous?.menuDurationMs ?? 0) + incoming.menuDurationMs,
          missionDurationMs: (previous?.missionDurationMs ?? 0) + incoming.missionDurationMs,
          salvageDurationMs: (previous?.salvageDurationMs ?? 0) + (incoming.salvageDurationMs ?? 0),
          missionCount: Math.max(previous?.missionCount ?? 0, incoming.missionCount),
          endedAt: incoming.endedAt ?? previous?.endedAt ?? null } });
      }
    }
    const logsStore = tx.objectStore('playLogs');
    const priorLogs = (await logsStore.getAll()).filter(prior => prior.profileId === profileId);
    const priorIds = new Map<string, string>();
    for (const prior of priorLogs) {
      const logicalId = playLogLogicalId(prior);
      if (!logs.has(logicalId) || priorIds.has(logicalId)) await logsStore.delete(prior.id);
      else priorIds.set(logicalId, prior.id);
    }
    for (const [logicalId, { value }] of logs) await logsStore.put({ ...value,
      id: priorIds.get(logicalId) ?? JSON.stringify([profileId, value.playSessionId ?? value.id]), profileId });

    const bySlot = new Map<string, SyncRecord>(), soundOps = new Map<string, SyncRecord>();
    for (const record of records) {
      if (record.kind === 'loadoutOps' && typeof record.payload.slot === 'string') bySlot.set(record.payload.slot, record);
      if (record.kind === 'phonicsOps' && record.payload.sound && typeof record.payload.sound === 'object') {
        const sound = record.payload.sound as PhonicsItem, previous = soundOps.get(sound.soundId);
        if (!previous || compareSyncOrder(previous, record) < 0) soundOps.set(sound.soundId, record);
      }
    }
    const inventoryStore = tx.objectStore('inventory'), inventory = normalizeInventory(await inventoryStore.get(profileId) ?? emptyInventory(profileId));
    const loadout = { ...(inventory.loadout ?? {}) } as Loadout;
    for (const [slot, record] of bySlot) (loadout as unknown as Record<string, unknown>)[slot] = record.payload.value;
    await inventoryStore.put({ ...inventory, loadout: resolveLoadout(loadout, inventory.lifetimeStars, inventory.ownedParts, inventory.salvage, inventory.ownedCosmetics) });
    const phonicsStore = tx.objectStore('phonics');
    for (const record of soundOps.values()) {
      const incoming = record.payload.sound as PhonicsItem, local = (await phonicsStore.getAll()).find(item => item.profileId === profileId && item.soundId === incoming.soundId);
      if (local) await phonicsStore.put({ ...local, ...incoming, id: local.id, profileId, audioRef: local.audioRef,
        ...(local.audioRef ? {} : { approved: false, enabled: false }) });
    }
  }

  private async reconcileInventory(tx: IDBPTransaction<WordShipDB, any, 'readwrite'>, profileId: string): Promise<void> {
    const inventoryStore = tx.objectStore('inventory'), current = normalizeInventory(await inventoryStore.get(profileId) ?? emptyInventory(profileId));
    const records = (await tx.objectStore('syncRecords').getAll()).map(row => row.record).filter(record => record.ownerUid === this.ownerUid && record.playerId === this.playerId);
    const balance = (track: 'stars' | 'salvage', fallback: number) => {
      const relevant = records.filter(record => track === 'stars' ? record.kind === 'rewardGrants' || record.kind === 'collectionOps' && record.payload.track === 'stars'
        : record.kind === 'salvageAwards' || record.kind === 'collectionOps' && record.payload.track === 'salvage');
      if (!relevant.length) return fallback;
      let total = 0;
      for (const record of relevant.sort(compareSyncOrder)) {
        if (record.kind === 'rewardGrants') { total += Number((record.payload.grant as Record<string, unknown> | undefined)?.stars ?? 0); continue; }
        if (record.kind === 'salvageAwards') { total += Number((record.payload.award as Record<string, unknown> | undefined)?.amount ?? 1); continue; }
        if (record.payload.action === 'reset') total = 0;
        else if (record.payload.action === 'set' && Number.isSafeInteger(record.payload.value)) total = Math.max(0, record.payload.value as number);
        else if (Number.isSafeInteger(record.payload.delta)) total = Math.max(0, total + (record.payload.delta as number));
      }
      return total;
    };
    const stars = balance('stars', current.lifetimeStars), salvageCount = balance('salvage', current.salvage ?? 0);
    const updated = normalizeInventory({ ...current, lifetimeStars: stars, salvage: salvageCount });
    for (const field of ['ownedParts', 'ownedCosmetics'] as const) {
      const ops = records.filter(record => record.kind === 'inventoryOps' && record.payload.field === field);
      if (!ops.length) continue;
      const values = new Set<string>();
      for (const op of ops) {
        if (op.payload.action === 'reset') values.clear();
        else if (Array.isArray(op.payload.value)) for (const value of op.payload.value) if (typeof value === 'string') values.add(value);
      }
      updated[field] = [...values];
    }
    await inventoryStore.put(normalizeInventory(updated));
  }

  async importWordsWithResult(text: string, timezone: string, profileId = this.activeProfileId): Promise<Word[]> {
    const parsed = parseWords(text);
    if (parsed.rejected.length) throw new Error('Remove invalid entries before adding words.');
    const db = await this.db(), tx = db.transaction(['words', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    const wordStore = tx.objectStore('words');
    const added: Word[] = [];
    for (const text of parsed.accepted) {
      if (await tx.objectStore('words').index('byProfileWord').get([profileId, text])) continue;
      const now = this.now();
      await tx.objectStore('words').add({
        id: crypto.randomUUID(), profileId, normalizedText: text, displayText: text,
        createdAt: now.toISOString(), updatedAt: now.toISOString(), introducedDate: localDate(now, timezone),
        priority: 'normal', active: true, source: 'parent paste', tags: [], audioRef: null,
        audioStatus: 'approved_tts:default', pronunciationOverride: null, phonicsMetadataRef: null,
      });
      const word = await tx.objectStore('words').index('byProfileWord').get([profileId, text]);
      if (word) await this.queueOperation(tx, profileId, 'wordOps', { action: 'create', wordKey: canonicalWordKey('en-US', word.normalizedText), aliases: [word.id],
        word: { ...word, profileId: undefined, audioRef: null, audioStatus: 'approved_tts:default' } });
      if (word) added.push(word);
    }
    await tx.done;
    if (added.length) this.notifySyncChange('wordOps');
    return added;
  }

  async importWords(text: string, timezone: string, profileId = this.activeProfileId): Promise<number> {
    return (await this.importWordsWithResult(text, timezone, profileId)).length;
  }

  async saveWord(word: Word, profileId = word.profileId || this.activeProfileId): Promise<void> {
    if (parseWords(word.normalizedText).accepted[0] !== word.normalizedText
      || word.displayText.toLowerCase() !== word.normalizedText) throw new Error('Changing spelling requires adding a new word; archive the old entry.');
    const db = await this.db(), profile = await db.get('profiles', profileId);
    if (!profile) throw new Error('Choose an existing profile first.');
    const today = localDate(this.now(), profile.timezone);
    const parsedDate = Date.parse(word.introducedDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(word.introducedDate) || !Number.isFinite(parsedDate)
      || new Date(parsedDate).toISOString().slice(0, 10) !== word.introducedDate || word.introducedDate > today) throw new Error('Choose a valid introduction date, no later than today.');
    const tx = db.transaction(['words', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    const wordStore = tx.objectStore('words'), existing = await wordStore.get(word.id);
    if (!existing || existing.profileId !== profileId || existing.normalizedText !== word.normalizedText) { tx.abort(); await tx.done.catch(() => {}); throw new Error('The word has changed. Reload the list.'); }
    await wordStore.put({ ...word, profileId, createdAt: existing.createdAt, updatedAt: this.now().toISOString() });
    const wordKey = canonicalWordKey('en-US', word.normalizedText);
      for (const field of ['displayText', 'introducedDate', 'priority', 'active', 'tags', 'pronunciationOverride', 'phonicsMetadataRef'] as const) {
      if (JSON.stringify(existing[field]) === JSON.stringify(word[field])) continue;
      if (field === 'active') await this.queueOperation(tx, profileId, 'wordOps', { action: word.active ? 'reactivate' : 'archive', wordKey });
      else await this.queueOperation(tx, profileId, 'wordOps', { action: 'set', wordKey, field, value: word[field] });
    }
    await tx.done;
    this.notifySyncChange('wordOps');
  }

  async progress(profileId = this.activeProfileId): Promise<{ inventory: Inventory; events: PracticeEvent[]; sessions: Session[]; playLogs: PlayLog[] }> {
    const db = await this.db(), tx = db.transaction('inventory', 'readwrite');
    const inventoryRequest = tx.store.get(profileId).then(async stored => {
      const inventory = normalizeInventory(stored ?? emptyInventory(profileId));
      await tx.store.put(inventory); return inventory;
    });
    const [allEvents, inventory] = await Promise.all([db.getAll('events'), inventoryRequest]);
    const events = allEvents.filter(event => event.profileId === profileId);
    events.sort((left, right) => left.timestamp.localeCompare(right.timestamp) || left.attemptIndex - right.attemptIndex || left.eventId.localeCompare(right.eventId));
    await tx.done;
    const [allSessions, playLogs] = await Promise.all([db.getAll('sessions'), db.getAllFromIndex('playLogs', 'profile', profileId)]);
    return { inventory, events, sessions: allSessions.filter(session => session.profileId === profileId), playLogs };
  }

  async saveSession(session: Session): Promise<void> {
    const db = await this.db(), tx = db.transaction(['sessions', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    await tx.objectStore('sessions').put(session);
    await this.queueSync(tx, session.profileId, 'sessionEvents', sessionRecordId(session), { session: { ...session, profileId: undefined } }, session.endedAt ?? session.startedAt);
    await tx.done;
    this.notifySyncChange('sessionEvents');
  }

  async savePlayLog(log: PlayLog): Promise<void> {
    const db = await this.db(), tx = db.transaction(['playLogs', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    await tx.objectStore('playLogs').put(log);
    await this.queueSync(tx, log.profileId, 'playLogs', `snapshot:${log.id}:${stableHash(log)}`, { log: { ...log, profileId: undefined } }, log.updatedAt);
    await tx.done;
  }

  async recordPlayTime(delta: PlayLog): Promise<PlayLog> {
    const db = await this.db(), tx = db.transaction(['playLogs', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite'), store = tx.objectStore('playLogs'), current = await store.get(delta.id);
    const saved = { ...delta, startedAt: current?.startedAt ?? delta.startedAt,
      missionCount: Math.max(current?.missionCount ?? 0, delta.missionCount),
      menuDurationMs: (current?.menuDurationMs ?? 0) + delta.menuDurationMs,
      missionDurationMs: (current?.missionDurationMs ?? 0) + delta.missionDurationMs,
      salvageDurationMs: (current?.salvageDurationMs ?? 0) + (delta.salvageDurationMs ?? 0) };
    await store.put(saved);
    if (this.ownerUid) {
      try {
        const meta = tx.objectStore('syncMeta'), bound = await meta.get(`boundProfile:${this.ownerUid}:${this.playerId}`);
        if ((!bound && delta.profileId === this.activeProfileId) || bound?.value === delta.profileId) {
          const key = this.playTimeAccumulatorKey(delta.profileId, delta.id), existing = await meta.get(key);
          const prior = existing?.value as Partial<PlayLog> | undefined;
          const hasDuration = delta.menuDurationMs + delta.missionDurationMs + (delta.salvageDurationMs ?? 0) > 0;
          const hasMetadata = delta.endedAt !== null || delta.missionCount > (current?.missionCount ?? 0);
          if (hasDuration || hasMetadata) {
            const accumulated: PlayLog = {
              ...delta,
              startedAt: prior?.startedAt ?? delta.startedAt,
              updatedAt: delta.updatedAt,
              endedAt: delta.endedAt ?? prior?.endedAt ?? null,
              menuDurationMs: (prior?.menuDurationMs ?? 0) + delta.menuDurationMs,
              missionDurationMs: (prior?.missionDurationMs ?? 0) + delta.missionDurationMs,
              salvageDurationMs: (prior?.salvageDurationMs ?? 0) + (delta.salvageDurationMs ?? 0),
              missionCount: Math.max(prior?.missionCount ?? 0, delta.missionCount),
            };
            const duration = accumulated.menuDurationMs + accumulated.missionDurationMs + (accumulated.salvageDurationMs ?? 0);
            if (duration >= IndexedDBProfileRepository.playTimeBatchMs) await this.publishPlayTimeAccumulator(tx, delta.profileId, delta.id, key, accumulated);
            else await meta.put({ key, value: accumulated });
          }
        }
      } catch (error) { try { tx.abort(); } catch { /* transaction already aborted */ } await tx.done.catch(() => {}); throw error; }
    }
    await tx.done; return saved;
  }

  private playTimeAccumulatorKey(profileId: string, logId: string): string {
    return `playTimeAccumulator:${this.ownerUid}:${this.playerId}:${encodeURIComponent(profileId)}:${encodeURIComponent(logId)}`;
  }

  private async publishPlayTimeAccumulator(tx: IDBPTransaction<WordShipDB, any, 'readwrite'>, profileId: string,
    logId: string, key: string, accumulated: PlayLog): Promise<void> {
    const duration = accumulated.menuDurationMs + accumulated.missionDurationMs + (accumulated.salvageDurationMs ?? 0);
    if (duration <= 0 && accumulated.endedAt === null && accumulated.missionCount <= 0) { await tx.objectStore('syncMeta').delete(key); return; }
    await this.queueSync(tx, profileId, 'playLogs', `delta:${crypto.randomUUID()}`, {
      delta: { ...accumulated, id: logId, profileId: undefined },
    }, accumulated.updatedAt);
    await tx.objectStore('syncMeta').delete(key);
  }

  /** Materialize locally durable cloud timing before sync, export, or account transitions. */
  async flushPendingPlayTime(profileId?: string): Promise<void> {
    if (!this.ownerUid) return;
    const db = await this.db(), tx = db.transaction(['profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    await this.flushPlayTimeInTransaction(tx, profileId);
    await tx.done;
  }

  private async flushPlayTimeInTransaction(tx: IDBPTransaction<WordShipDB, any, 'readwrite'>, profileId?: string): Promise<void> {
    if (!this.ownerUid) return;
    try {
      const store = tx.objectStore('syncMeta'), bound = await store.get(`boundProfile:${this.ownerUid}:${this.playerId}`);
      const selectedProfile = typeof bound?.value === 'string' ? bound.value : this.activeProfileId;
      for (const row of await store.getAll()) {
        if (!row.key.startsWith(`playTimeAccumulator:${this.ownerUid}:${this.playerId}:`)) continue;
        const accumulated = row.value as PlayLog;
        if (profileId && accumulated.profileId !== profileId) continue;
        if (selectedProfile !== accumulated.profileId) continue;
        await this.publishPlayTimeAccumulator(tx, accumulated.profileId, accumulated.id, row.key, accumulated);
      }
    } catch (error) { try { tx.abort(); } catch { /* transaction already aborted */ } throw error; }
  }

  async getPlayLog(id: string): Promise<PlayLog | undefined> { return (await this.db()).get('playLogs', id); }

  async awardSalvage(id: string, profileId = this.activeProfileId): Promise<Inventory> {
    if (!id || id.length > 512) throw new Error('Invalid Salvage award.');
    const db = await this.db(), tx = db.transaction(['salvageAwards', 'inventory', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    try {
    const awards = tx.objectStore('salvageAwards'), prior = await awards.get(id);
    let inventory = normalizeInventory(await tx.objectStore('inventory').get(profileId) ?? emptyInventory(profileId));
    if (!prior) {
      const award = { id, profileId, createdAt: this.now().toISOString(), amount: 1 as const };
      await awards.add(award);
      await this.queueSync(tx, profileId, 'salvageAwards', id, { award: { id, createdAt: award.createdAt, amount: 1 } }, award.createdAt);
      const salvage = (inventory.salvage ?? 0) + 1, ownedCosmetics = [...new Set([...(inventory.ownedCosmetics ?? []), ...cosmeticRewards(salvage, inventory.ownedCosmetics ?? []).flatMap(reward => reward.parts)])];
      inventory = { ...inventory, salvage, ownedCosmetics };
      await tx.objectStore('inventory').put(inventory);
    }
    await tx.done; this.notifySyncChange('salvageAwards'); return inventory;
    } catch (error) { try { tx.abort(); } catch { /* already aborted */ } await tx.done.catch(() => {}); throw error; }
  }

  async setAdventureStars(count: number, profileId = this.activeProfileId): Promise<Inventory> {
    return this.setCollectionCounts({ stars: count }, profileId);
  }

  async setSalvage(count: number, profileId = this.activeProfileId): Promise<Inventory> {
    return this.setCollectionCounts({ salvage: count }, profileId);
  }

  async setCollectionCounts(counts: { stars?: number; salvage?: number }, profileId = this.activeProfileId): Promise<Inventory> {
    for (const value of Object.values(counts)) if (!Number.isSafeInteger(value) || value < 0 || value > 100000) throw new Error('Collection counts must be whole numbers from 0 to 100000.');
    const db = await this.db(), tx = db.transaction(['inventory', 'grants', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    if (!await tx.objectStore('profiles').get(profileId)) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Choose an existing profile first.'); }
    const previous = normalizeInventory(await tx.objectStore('inventory').get(profileId) ?? emptyInventory(profileId));
    const grantCount = (await tx.objectStore('grants').getAll()).filter(grant => grant.profileId === profileId).length;
    const saved = normalizeInventory({ ...previous, lifetimeStars: counts.stars ?? previous.lifetimeStars,
      starAdjustment: (counts.stars ?? previous.lifetimeStars) - grantCount, salvage: counts.salvage ?? previous.salvage });
    await tx.objectStore('inventory').put(saved);
    if (counts.stars !== undefined) await this.queueOperation(tx, profileId, 'collectionOps', { track: 'stars', action: 'set', value: counts.stars });
    if (counts.salvage !== undefined) await this.queueOperation(tx, profileId, 'collectionOps', { track: 'salvage', action: 'set', value: counts.salvage });
    await tx.done; this.notifySyncChange('collectionOps'); return saved;
  }

  async resetProfile(categories: ResetCategories, profileId = this.activeProfileId): Promise<void> {
    const db = await this.db(), tx = db.transaction(['profiles', 'words', 'events', 'grants', 'sessions', 'playLogs', 'inventory', 'audio', 'salvageAwards', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    if (categories.learningHistory || categories.wordCollection) await this.flushPlayTimeInTransaction(tx, profileId);
    const profile = await tx.objectStore('profiles').get(profileId);
    if (!profile) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Choose a saved profile first.'); }
    if (categories.learningHistory || categories.wordCollection)
      await this.queueOperation(tx, profileId, 'collectionOps', { track: 'learningHistory', action: 'reset' });
    if (categories.wordCollection) {
      await this.queueOperation(tx, profileId, 'collectionOps', { track: 'wordCollection', action: 'reset' });
      for (const old of (await tx.objectStore('words').getAll()).filter(word => word.profileId === profileId))
        await this.queueOperation(tx, profileId, 'wordOps', { action: 'archive', wordKey: canonicalWordKey('en-US', old.normalizedText) });
    }
    if (categories.adventureProgress) {
      await this.queueOperation(tx, profileId, 'collectionOps', { track: 'stars', action: 'reset', value: 0 });
      await this.queueOperation(tx, profileId, 'inventoryOps', { field: 'ownedParts', action: 'reset', value: [] });
    }
    if (categories.salvageProgress) {
      await this.queueOperation(tx, profileId, 'collectionOps', { track: 'salvage', action: 'reset', value: 0 });
      await this.queueOperation(tx, profileId, 'inventoryOps', { field: 'ownedCosmetics', action: 'reset', value: [] });
    }
    if (categories.wordCollection) {
      const words = tx.objectStore('words'), all = await words.getAll(), removed = all.filter(word => word.profileId === profileId);
      const removedIds = new Set(removed.map(word => word.id));
      for (const word of removed) await words.delete(word.id);
      const audio = tx.objectStore('audio');
      for (const clip of await audio.getAll()) if (removedIds.has(clip.wordId)) await audio.delete(clip.id);
      const now = this.now();
      for (const word of starter.words) {
        const added = { ...word, id: crypto.randomUUID(), profileId,
          priority: word.priority as Priority, introducedDate: localDate(now, profile.timezone), createdAt: now.toISOString() };
        await words.add(added);
        await this.queueOperation(tx, profileId, 'wordOps', { action: 'create', wordKey: canonicalWordKey('en-US', added.normalizedText), aliases: [added.id],
          word: { ...added, profileId: undefined, audioRef: null } });
      }
    }
    const clearHistory = categories.learningHistory || categories.wordCollection;
    if (clearHistory) {
      for (const event of await tx.objectStore('events').getAll()) if (event.profileId === profileId) await tx.objectStore('events').delete(event.eventId);
      for (const session of await tx.objectStore('sessions').getAll()) if (session.profileId === profileId) await tx.objectStore('sessions').delete(session.id);
      for (const log of await tx.objectStore('playLogs').index('profile').getAll(profileId)) await tx.objectStore('playLogs').delete(log.id);
      for (const grant of await tx.objectStore('grants').getAll()) if (grant.profileId === profileId) await tx.objectStore('grants').delete(grant.grantKey);
    }
    if (clearHistory || categories.adventureProgress || categories.salvageProgress) {
      const inventoryStore = tx.objectStore('inventory'), previous = normalizeInventory(await inventoryStore.get(profileId) ?? emptyInventory(profileId));
      const grantCount = (await tx.objectStore('grants').getAll()).filter(grant => grant.profileId === profileId).length;
      const updated = { ...previous,
        ...(clearHistory ? { starAdjustment: previous.lifetimeStars } : {}),
        ...(categories.adventureProgress ? { lifetimeStars: 0, starAdjustment: -grantCount, ownedParts: [] } : {}),
        ...(categories.salvageProgress ? { salvage: 0, ownedCosmetics: [] } : {}) };
      if (updated.loadout) updated.loadout = resolveLoadout(updated.loadout, updated.lifetimeStars, updated.ownedParts, updated.salvage, updated.ownedCosmetics);
      await inventoryStore.put(updated);
      if (clearHistory) await this.queueOperation(tx, profileId, 'collectionOps', { track: 'stars', action: categories.adventureProgress ? 'reset' : 'set', value: categories.adventureProgress ? 0 : previous.lifetimeStars });
    }
    await tx.done;
    this.notifySyncChange('collectionOps');
  }

  async equipLoadout(loadout: Loadout, profileId = this.activeProfileId): Promise<Inventory> {
    const db = await this.db(), tx = db.transaction(['inventory', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    const inventory = normalizeInventory(await tx.objectStore('inventory').get(profileId) ?? emptyInventory(profileId));
    try { validateLoadout(loadout, inventory.lifetimeStars, inventory.ownedParts ?? [], inventory.salvage ?? 0, inventory.ownedCosmetics ?? []); }
    catch (error) { tx.abort(); await tx.done.catch(() => {}); throw error; }
    const saved = { ...inventory, loadout: { ...loadout } };
    await tx.objectStore('inventory').put(saved);
    for (const [slot, value] of Object.entries(loadout)) if (inventory.loadout?.[slot as keyof Loadout] !== value)
      await this.queueOperation(tx, profileId, 'loadoutOps', { slot, value });
    await tx.done;
    this.notifySyncChange('loadoutOps');
    return saved;
  }

  async savePractice(event: PracticeEvent, completed: boolean): Promise<Inventory> {
    const db = await this.db(), tx = db.transaction(['events', 'grants', 'inventory', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    try {
    const previous = await tx.objectStore('events').index('decision').get([event.profileId, event.sessionId, event.promptId, event.attemptIndex]);
    if (!previous) {
      await tx.objectStore('events').add(event);
      await this.queueSync(tx, event.profileId, 'practiceEvents', event.eventId, { event: { ...event, profileId: undefined } }, event.timestamp);
    }
    let inventory = normalizeInventory(await tx.objectStore('inventory').get(event.profileId) ?? emptyInventory(event.profileId));
    const grantKey = JSON.stringify([event.profileId, event.sessionId, event.promptId]);
    if (completed && ['independent_correct', 'assisted_correct', 'modeled_completion'].includes((previous ?? event).outcome)
      && !(await tx.objectStore('grants').get(grantKey))) {
      const grant = { grantKey, profileId: event.profileId, sessionId: event.sessionId, promptId: event.promptId, stars: 1 as const, createdAt: event.timestamp };
      await tx.objectStore('grants').add(grant);
      const cloudGrantId = JSON.stringify([this.playerId, grant.sessionId, grant.promptId]);
      await this.queueSync(tx, event.profileId, 'rewardGrants', cloudGrantId,
        { grant: { sessionId: grant.sessionId, promptId: grant.promptId, stars: 1, createdAt: grant.createdAt } }, grant.createdAt);
      inventory = normalizeInventory({ ...inventory, lifetimeStars: inventory.lifetimeStars + 1 });
      await tx.objectStore('inventory').put(inventory);
    }
    await tx.done;
    this.notifySyncChange('practiceEvents');
    return inventory;
    } catch (error) { try { tx.abort(); } catch { /* already aborted */ } await tx.done.catch(() => {}); throw error; }
  }

  async saveAudio(word: Word, blob: Blob): Promise<void> {
    if (blob.size > 5 * 1024 * 1024 || blob.size < 12 || !['audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm'].includes(blob.type)) throw new Error('Choose a WAV, MP3, M4A, OGG, or WebM audio file under 5 MB.');
    const bytes = await blob.arrayBuffer();
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('');
    const db = await this.db(), tx = db.transaction(['audio', 'words'], 'readwrite');
    const current = await tx.objectStore('words').get(word.id);
    if (!current || current.profileId !== word.profileId) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Word not found in the selected profile.'); }
    const id = crypto.randomUUID();
    await tx.objectStore('audio').put({ id, wordId: word.id, blob, mimeType: blob.type, hash, transcript: current.normalizedText, approved: false });
    await tx.objectStore('words').put({ ...current, audioRef: id,
      audioStatus: current.audioStatus === 'needs_review' ? 'needs_review' : 'approved_tts:default', updatedAt: this.now().toISOString() });
    await tx.done;
  }

  async approveAudio(word: Word): Promise<void> {
    const db = await this.db(), tx = db.transaction(['audio', 'words'], 'readwrite');
    const current = await tx.objectStore('words').get(word.id);
    const audio = current?.audioRef ? await tx.objectStore('audio').get(current.audioRef) : undefined;
    if (!current || current.profileId !== word.profileId || current.audioRef !== word.audioRef || !audio || audio.wordId !== current.id || audio.transcript !== current.normalizedText || !audio.blob || audio.blob.size <= 0) {
      tx.abort(); await tx.done.catch(() => {}); throw new Error('Upload and preview the current recording first.');
    }
    await tx.objectStore('audio').put({ ...audio, approved: true });
    await tx.objectStore('words').put({ ...current, audioStatus: 'approved_recording' });
    await tx.done;
  }

  async audioAssets(profileId = this.activeProfileId): Promise<AudioAsset[]> {
    const db = await this.db(), tx = db.transaction(['audio', 'words', 'phonics'], 'readonly');
    const [assets, words, sounds] = await Promise.all([tx.objectStore('audio').getAll(), tx.objectStore('words').getAll(), tx.objectStore('phonics').getAll()]);
    await tx.done;
    const ids = new Set([...words.filter(word => word.profileId === profileId).map(word => word.id), ...sounds.filter(sound => sound.profileId === profileId).map(sound => sound.id)]);
    return assets.filter(asset => ids.has(asset.wordId));
  }

  async phonicsItems(profileId = this.activeProfileId): Promise<PhonicsItem[]> { return (await (await this.db()).getAll('phonics')).filter(sound => sound.profileId === profileId); }
  async savePhonics(item: PhonicsItem, profileId = item.profileId || this.activeProfileId): Promise<void> {
    validatePhonics(item); const db = await this.db(), tx = db.transaction(['phonics', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite'), current = await tx.objectStore('phonics').get(item.id);
    if (!current || current.profileId !== profileId || item.soundId !== current.soundId || item.audioRef !== current.audioRef || item.approved && (!current.approved || JSON.stringify(item.allowedGraphemes) !== JSON.stringify(current.allowedGraphemes))) {
      tx.abort(); await tx.done.catch(() => {}); throw new Error('Preview and approve sound mapping changes before enabling them.');
    }
    await tx.objectStore('phonics').put({ ...item, profileId });
    const { id: _id, profileId: _profileId, audioRef: _audioRef, ...portable } = item;
    await this.queueOperation(tx, profileId, 'phonicsOps', { action: 'set', sound: { ...portable, audioRef: null } });
    await tx.done; this.notifySyncChange('phonicsOps');
  }
  async uploadSound(item: PhonicsItem, blob: Blob, profileId = item.profileId || this.activeProfileId): Promise<void> {
    validatePhonics({ ...item, enabled: false, approved: false });
    if (blob.size < 12 || blob.size > 5 * 1024 * 1024 || !['audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm'].includes(blob.type)) throw new Error('Choose a sound recording under 5 MB.');
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(value => value.toString(16).padStart(2, '0')).join('');
    const db = await this.db(), tx = db.transaction(['phonics', 'audio', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    const current = await tx.objectStore('phonics').get(item.id);
    if (!current || current.profileId !== profileId || current.soundId !== item.soundId) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Reload the sound list.'); }
    const id = crypto.randomUUID();
    await tx.objectStore('audio').put({ id, wordId: item.id, blob, mimeType: blob.type, hash, transcript: item.soundId, approved: false });
    const updated = { ...current, allowedGraphemes: item.allowedGraphemes, audioRef: id, approved: false, enabled: false };
    await tx.objectStore('phonics').put(updated);
    const { id: _id, profileId: _profileId, audioRef: _audioRef, ...portable } = updated;
    await this.queueOperation(tx, profileId, 'phonicsOps', { action: 'set', sound: { ...portable, audioRef: null } });
    await tx.done; this.notifySyncChange('phonicsOps');
  }
  async approveSound(item: PhonicsItem, profileId = item.profileId || this.activeProfileId): Promise<void> {
    validatePhonics({ ...item, enabled: false, approved: false });
    const db = await this.db(), tx = db.transaction(['phonics', 'audio', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    const current = await tx.objectStore('phonics').get(item.id), asset = current?.audioRef ? await tx.objectStore('audio').get(current.audioRef) : undefined;
    if (!current || current.profileId !== profileId || !asset || current.audioRef !== item.audioRef || asset.wordId !== item.id || asset.transcript !== current.soundId) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Upload and preview a real phoneme recording first.'); }
    const updated = { ...current, allowedGraphemes: item.allowedGraphemes, approved: true, enabled: true }; validatePhonics(updated);
    await tx.objectStore('audio').put({ ...asset, approved: true }); await tx.objectStore('phonics').put(updated);
    const { id: _id, profileId: _profileId, audioRef: _audioRef, ...portable } = updated;
    await this.queueOperation(tx, profileId, 'phonicsOps', { action: 'set', sound: { ...portable, audioRef: null } });
    await tx.done; this.notifySyncChange('phonicsOps');
  }

  async snapshot(profileId = this.activeProfileId): Promise<SaveSnapshot> {
    const db = await this.db();
    const tx = db.transaction(['profiles', 'words', 'events', 'grants', 'sessions', 'playLogs', 'salvageAwards', 'inventory', 'audio', 'phonics', 'syncRecords', 'syncMeta', 'syncOutbox'], 'readwrite');
    await this.flushPlayTimeInTransaction(tx, profileId);
    const [profile, allWords, allEvents, allGrants, allSessions, allPlayLogs, inventory, allAudio, phonics, salvageAwards, ledger, binding] = await Promise.all([
      tx.objectStore('profiles').get(profileId), tx.objectStore('words').getAll(),
      tx.objectStore('events').getAll(), tx.objectStore('grants').getAll(), tx.objectStore('sessions').getAll(),
      tx.objectStore('playLogs').index('profile').getAll(profileId),
      tx.objectStore('inventory').get(profileId), tx.objectStore('audio').getAll(),
      tx.objectStore('phonics').getAll(),
      tx.objectStore('salvageAwards').index('profile').getAll(profileId),
      tx.objectStore('syncRecords').getAll(),
      this.ownerUid ? tx.objectStore('syncMeta').get(`boundProfile:${this.ownerUid}:${this.playerId}`) : Promise.resolve(undefined),
    ]);
    await tx.done;
    if (!profile) throw new Error('Load the profile before exporting a backup.');
    const words = allWords.filter(word => word.profileId === profileId), profilePhonics = phonics.filter(sound => sound.profileId === profileId);
    const ids = new Set([...words.map(word => word.id), ...profilePhonics.map(sound => sound.id)]);
    const events = allEvents.filter(event => event.profileId === profileId), grants = allGrants.filter(grant => grant.profileId === profileId);
    const sessions = allSessions.filter(session => session.profileId === profileId), audio = allAudio.filter(asset => ids.has(asset.wordId));
    const savedInventory = normalizeInventory(inventory ?? emptyInventory(profileId));
    const snapshotProfile = this.ownerUid && binding?.value === profileId
      ? { ...profile, cloudOwnerUid: this.ownerUid, cloudPlayerId: this.playerId } : profile;
    const snapshot: SaveSnapshot & { syncRecords?: SyncRecord[] } = { profile: snapshotProfile, words, events, grants, sessions, playLogs: allPlayLogs, salvageAwards, audio, phonics: profilePhonics,
      inventory: { ...savedInventory, starAdjustment: savedInventory.lifetimeStars - grants.length } };
    if (this.ownerUid && this.playerId === 'primary' && binding?.value === profileId)
      snapshot.syncRecords = ledger.filter(row => row.record.ownerUid === this.ownerUid && row.record.playerId === this.playerId).map(row => row.record);
    return snapshot;
  }

  async mergeWordPack(words: Word[], useImportedMetadata: boolean, profileId = this.activeProfileId): Promise<number> {
    const db = await this.db(), tx = db.transaction(['words', 'profiles', 'syncMeta', 'syncOutbox', 'syncRecords'], 'readwrite');
    const wordStore = tx.objectStore('words');
    let added = 0;
    try {
      for (const word of words) {
        const sameId = await wordStore.get(word.id);
        if (sameId?.profileId === profileId && sameId.normalizedText !== word.normalizedText) throw new Error('An imported word ID belongs to a different spelling. No changes were saved.');
        const current = await wordStore.index('byProfileWord').get([profileId, word.normalizedText]);
        if (current) {
          if (useImportedMetadata) {
            await wordStore.put({ ...current, displayText: word.displayText, introducedDate: word.introducedDate,
              priority: word.priority, active: word.active, updatedAt: this.now().toISOString() });
            const wordKey = canonicalWordKey('en-US', current.normalizedText);
            for (const [field, value] of [['displayText', word.displayText], ['introducedDate', word.introducedDate], ['priority', word.priority], ['active', word.active]] as const)
              await this.queueOperation(tx, profileId, 'wordOps', { action: field === 'active' ? (value ? 'reactivate' : 'archive') : 'set', wordKey,
                ...(field === 'active' ? {} : { field, value }) });
          }
        } else {
          const duplicateId = await wordStore.get(word.id);
          const imported = { ...word, id: duplicateId ? crypto.randomUUID() : word.id, profileId,
            audioStatus: word.audioStatus === 'needs_review' || word.audioStatus === 'approved_recording'
              ? word.audioStatus : 'approved_tts:default' };
          await wordStore.add(imported);
          const { id: _id, profileId: _profileId, audioRef: _audioRef, ...portable } = imported;
          await this.queueOperation(tx, profileId, 'wordOps', { action: 'create', wordKey: canonicalWordKey('en-US', imported.normalizedText), aliases: [word.id],
            word: { ...portable, audioRef: null, audioStatus: portableAudioStatus(imported.audioStatus, imported.audioRef) } }); added++;
        }
      }
      await tx.done; if (added || useImportedMetadata) this.notifySyncChange('wordOps'); return added;
    } catch (error) { try { tx.abort(); } catch { /* already aborted by IndexedDB */ } await tx.done.catch(() => {}); throw error; }
  }

  // The caller validates the complete archive and obtains the mission lock before
  // confirmation. All stores replace in one transaction or the old save survives.
  async replaceSnapshot(snapshot: SaveSnapshot, profileId = this.activeProfileId): Promise<void> {
    if (this.ownerUid) {
      const linked = await this.syncLinkedProfileId();
      if (profileId === (linked ?? this.activeProfileId)) return this.syncImportGuestSnapshot(snapshot);
    }
    if (snapshot.profile.avatar !== undefined) validateAvatar(snapshot.profile.avatar);
    const db = await this.db();
    const tx = db.transaction(['profiles', 'words', 'events', 'grants', 'sessions', 'playLogs', 'inventory', 'audio', 'salvageAwards', 'phonics'], 'readwrite');
    try {
      const oldWords = await tx.objectStore('words').getAll(), removed = oldWords.filter(word => word.profileId === profileId);
      const removedIds = new Set(removed.map(word => word.id));
      for (const word of removed) await tx.objectStore('words').delete(word.id);
      const phonicsStore = tx.objectStore('phonics'), oldSounds = await phonicsStore.index('profile').getAll(profileId);
      for (const sound of oldSounds) removedIds.add(sound.id), await phonicsStore.delete(sound.id);
      for (const row of await tx.objectStore('events').getAll()) if (row.profileId === profileId) await tx.objectStore('events').delete(row.eventId);
      for (const row of await tx.objectStore('grants').getAll()) if (row.profileId === profileId) await tx.objectStore('grants').delete(row.grantKey);
      for (const row of await tx.objectStore('sessions').getAll()) if (row.profileId === profileId) await tx.objectStore('sessions').delete(row.id);
      for (const log of await tx.objectStore('playLogs').index('profile').getAll(profileId)) await tx.objectStore('playLogs').delete(log.id);
      for (const award of await tx.objectStore('salvageAwards').index('profile').getAll(profileId)) await tx.objectStore('salvageAwards').delete(award.id);
      for (const asset of await tx.objectStore('audio').getAll()) if (removedIds.has(asset.wordId)) await tx.objectStore('audio').delete(asset.id);
      const allIds = new Set([...(await tx.objectStore('words').getAll()).map(word => word.id), ...(await phonicsStore.getAll()).map(sound => sound.id)]), remap = new Map<string, string>();
      for (const word of snapshot.words) if (allIds.has(word.id)) remap.set(word.id, crypto.randomUUID());
      for (const sound of snapshot.phonics) if (allIds.has(sound.id)) remap.set(sound.id, crypto.randomUUID());
      const sessionIds = new Set((await tx.objectStore('sessions').getAll()).map(row => row.id)), sessionRemap = new Map<string, string>();
      for (const session of snapshot.sessions) if (sessionIds.has(session.id)) sessionRemap.set(session.id, crypto.randomUUID());
      const eventIds = new Set((await tx.objectStore('events').getAll()).map(row => row.eventId));
      const audioIds = new Set((await tx.objectStore('audio').getAll()).map(row => row.id)), audioRemap = new Map<string, string>();
      for (const asset of snapshot.audio) if (audioIds.has(asset.id)) audioRemap.set(asset.id, crypto.randomUUID());
      const importedProfile = { ...snapshot.profile, id: profileId };
      await tx.objectStore('profiles').put(importedProfile);
      await tx.objectStore('inventory').put(normalizeInventory({ ...snapshot.inventory, profileId }));
      for (const word of snapshot.words) await tx.objectStore('words').add({ ...word, id: remap.get(word.id) ?? word.id, profileId, audioRef: word.audioRef ? audioRemap.get(word.audioRef) ?? word.audioRef : null });
      for (const sound of snapshot.phonics) await phonicsStore.add({ ...sound, id: remap.get(sound.id) ?? sound.id, profileId, audioRef: sound.audioRef ? audioRemap.get(sound.audioRef) ?? sound.audioRef : null });
      for (const event of snapshot.events) await tx.objectStore('events').add({ ...event, profileId, eventId: eventIds.has(event.eventId) ? crypto.randomUUID() : event.eventId,
        sessionId: sessionRemap.get(event.sessionId) ?? event.sessionId, contentId: remap.get(event.contentId) ?? event.contentId });
      for (const grant of snapshot.grants) {
        const sessionId = sessionRemap.get(grant.sessionId) ?? grant.sessionId;
        const saved = { ...grant, profileId, sessionId, grantKey: JSON.stringify([profileId, sessionId, grant.promptId]) };
        await tx.objectStore('grants').add(saved);
      }
      for (const session of snapshot.sessions) await tx.objectStore('sessions').add({ ...session, id: sessionRemap.get(session.id) ?? session.id, profileId });
      const logIds = new Set((await tx.objectStore('playLogs').getAll()).map(log => log.id));
      for (const log of snapshot.playLogs ?? []) {
        let playSessionId = log.playSessionId;
        try { const pair = JSON.parse(log.id); if (!playSessionId && Array.isArray(pair) && pair[0] === snapshot.profile.id && typeof pair[1] === 'string') playSessionId = pair[1]; } catch { /* Legacy log ID. */ }
        const id = playSessionId ? JSON.stringify([profileId, playSessionId]) : logIds.has(log.id) ? crypto.randomUUID() : log.id;
        await tx.objectStore('playLogs').add({ ...log, id, profileId, ...(playSessionId ? { playSessionId } : {}) });
      }
      const awardIds = new Set((await tx.objectStore('salvageAwards').getAll()).map(award => award.id));
      for (const award of snapshot.salvageAwards ?? []) await tx.objectStore('salvageAwards').add({ ...award, id: awardIds.has(award.id) ? crypto.randomUUID() : award.id, profileId });
      for (const asset of snapshot.audio) await tx.objectStore('audio').add({ ...asset, id: audioRemap.get(asset.id) ?? asset.id, wordId: remap.get(asset.wordId) ?? asset.wordId });
      await tx.done;
    } catch (error) { try { tx.abort(); } catch { /* already aborted by IndexedDB */ } await tx.done.catch(() => {}); throw error; }
  }
}
