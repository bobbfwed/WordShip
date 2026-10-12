import { openDB, unwrap, type DBSchema, type IDBPDatabase } from 'idb';
import starter from '../../starter-content.json';
import { parseWords, type Priority } from '../learning/words';
import type { AudioAsset, Inventory, PlayLog, PracticeEvent, ProgressRepository, RewardGrant, SalvageAward, Session } from '../learning/records';
import { localDate } from '../learning/dates';
import { cosmeticRewards, normalizeInventory, progressionVersion, resolveLoadout, validateLoadout, type Loadout } from '../learning/progression';
import type { SaveSnapshot } from './backups';
import { validatePhonics, type PhonicsItem } from '../learning/challenges';
import type { SubjectSettings, SubjectMode, MissionBlock } from '../learning/subjects';
import { defaultAvatar, validateAvatar, type ProfileAvatar } from '../profiles/avatars';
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
  narrationVolume?: number;
  effectsVolume?: number;
  musicVolume?: number;
  missionMinutes?: number;
  missionComposition?: MissionBlock[];
  subjects?: SubjectSettings;
  subjectMode?: SubjectMode;
  pageSpeech?: Partial<Record<'hangar' | 'flight' | 'parent' | 'preflight' | 'mission' | 'results', boolean>>;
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

export class IndexedDBProfileRepository implements ProfileRepository, ProgressRepository {
  private database?: Promise<IDBPDatabase<WordShipDB>>;
  private activeProfileId = 'local-player';

  constructor(private readonly name = 'wordship', private readonly now = () => new Date()) {
    try { this.activeProfileId = localStorage.getItem('wordship-active-profile') || 'local-player'; } catch { /* use the legacy pilot */ }
  }

  private db(): Promise<IDBPDatabase<WordShipDB>> {
    this.database ??= openDB<WordShipDB>(this.name, 5, {
      upgrade(db, previous, _version, transaction) {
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
          for (const sound of starter.proposedPhonicsItems) sounds.add({ id: sound.id, soundId: sound.soundId,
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
      },
      blocking: () => { void this.close(); this.database = undefined; },
    });
    return this.database;
  }

  async load(): Promise<{ profile: Profile; words: Word[] }> {
    const db = await this.db();
    const tx = db.transaction(['profiles', 'words', 'phonics'], 'readwrite');
    let profile = await tx.objectStore('profiles').get(this.activeProfileId);
    if (!profile) {
      const existing = await tx.objectStore('profiles').getAll();
      if (existing.length) {
        profile = existing[0]; this.activeProfileId = profile.id;
        try { localStorage.setItem('wordship-active-profile', profile.id); } catch { /* in-memory selection */ }
      } else {
        const now = this.now();
        profile = newProfile(now);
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
    try { localStorage.setItem('wordship-active-profile', profileId); } catch { /* selection remains active in memory */ }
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
    const tx = db.transaction('profiles', 'readwrite');
    const current = await tx.store.get(profile.id);
    // Settings forms can predate an image edit. Image changes use the focused update below.
    await tx.store.put({ ...profile, avatar: current?.avatar ?? profile.avatar });
    await tx.done;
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
    const tx = db.transaction('profiles', 'readwrite');
    const profile = await tx.store.get(profileId);
    if (!profile) throw new Error('Load the profile before saving preferences.');
    await tx.store.put({ ...profile, ...patch, pageSpeech: { ...profile.pageSpeech, ...patch.pageSpeech } });
    await tx.done;
  }

  async close(): Promise<void> { (await this.database)?.close(); }

  async importWords(text: string, timezone: string, profileId = this.activeProfileId): Promise<number> {
    const parsed = parseWords(text);
    if (parsed.rejected.length) throw new Error('Remove invalid entries before adding words.');
    const db = await this.db(), tx = db.transaction('words', 'readwrite');
    let added = 0;
    for (const text of parsed.accepted) {
      if (await tx.store.index('byProfileWord').get([profileId, text])) continue;
      const now = this.now();
      await tx.store.add({
        id: crypto.randomUUID(), profileId, normalizedText: text, displayText: text,
        createdAt: now.toISOString(), updatedAt: now.toISOString(), introducedDate: localDate(now, timezone),
        priority: 'normal', active: true, source: 'parent paste', tags: [], audioRef: null,
        audioStatus: 'needs_preview_or_approved_clip', pronunciationOverride: null, phonicsMetadataRef: null,
      });
      added++;
    }
    await tx.done;
    return added;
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
    const tx = db.transaction('words', 'readwrite');
    const existing = await tx.store.get(word.id);
    if (!existing || existing.profileId !== profileId || existing.normalizedText !== word.normalizedText) { tx.abort(); await tx.done.catch(() => {}); throw new Error('The word has changed. Reload the list.'); }
    await tx.store.put({ ...word, profileId, createdAt: existing.createdAt, updatedAt: this.now().toISOString() });
    await tx.done;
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

  async saveSession(session: Session): Promise<void> { await (await this.db()).put('sessions', session); }

  async savePlayLog(log: PlayLog): Promise<void> { await (await this.db()).put('playLogs', log); }

  async recordPlayTime(delta: PlayLog): Promise<PlayLog> {
    const db = await this.db(), tx = db.transaction('playLogs', 'readwrite'), current = await tx.store.get(delta.id);
    const saved = { ...delta, startedAt: current?.startedAt ?? delta.startedAt,
      missionCount: Math.max(current?.missionCount ?? 0, delta.missionCount),
      menuDurationMs: (current?.menuDurationMs ?? 0) + delta.menuDurationMs,
      missionDurationMs: (current?.missionDurationMs ?? 0) + delta.missionDurationMs,
      salvageDurationMs: (current?.salvageDurationMs ?? 0) + (delta.salvageDurationMs ?? 0) };
    await tx.store.put(saved); await tx.done; return saved;
  }

  async getPlayLog(id: string): Promise<PlayLog | undefined> { return (await this.db()).get('playLogs', id); }

  async awardSalvage(id: string, profileId = this.activeProfileId): Promise<Inventory> {
    if (!id || id.length > 512) throw new Error('Invalid Salvage award.');
    const db = await this.db(), tx = db.transaction(['salvageAwards', 'inventory'], 'readwrite');
    try {
    const awards = tx.objectStore('salvageAwards'), prior = await awards.get(id);
    let inventory = normalizeInventory(await tx.objectStore('inventory').get(profileId) ?? emptyInventory(profileId));
    if (!prior) {
      await awards.add({ id, profileId, createdAt: this.now().toISOString(), amount: 1 });
      const salvage = (inventory.salvage ?? 0) + 1, ownedCosmetics = [...new Set([...(inventory.ownedCosmetics ?? []), ...cosmeticRewards(salvage, inventory.ownedCosmetics ?? []).flatMap(reward => reward.parts)])];
      inventory = { ...inventory, salvage, ownedCosmetics };
      await tx.objectStore('inventory').put(inventory);
    }
    await tx.done; return inventory;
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
    const db = await this.db(), tx = db.transaction(['inventory', 'grants', 'profiles'], 'readwrite');
    if (!await tx.objectStore('profiles').get(profileId)) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Choose an existing profile first.'); }
    const previous = normalizeInventory(await tx.objectStore('inventory').get(profileId) ?? emptyInventory(profileId));
    const grantCount = (await tx.objectStore('grants').getAll()).filter(grant => grant.profileId === profileId).length;
    const saved = normalizeInventory({ ...previous, lifetimeStars: counts.stars ?? previous.lifetimeStars,
      starAdjustment: (counts.stars ?? previous.lifetimeStars) - grantCount, salvage: counts.salvage ?? previous.salvage });
    await tx.objectStore('inventory').put(saved); await tx.done; return saved;
  }

  async resetProfile(categories: ResetCategories, profileId = this.activeProfileId): Promise<void> {
    const db = await this.db(), tx = db.transaction(['profiles', 'words', 'events', 'grants', 'sessions', 'playLogs', 'inventory', 'audio', 'salvageAwards'], 'readwrite');
    const profile = await tx.objectStore('profiles').get(profileId);
    if (!profile) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Choose a saved profile first.'); }
    if (categories.wordCollection) {
      const words = tx.objectStore('words'), all = await words.getAll(), removed = all.filter(word => word.profileId === profileId);
      const removedIds = new Set(removed.map(word => word.id));
      for (const word of removed) await words.delete(word.id);
      const audio = tx.objectStore('audio');
      for (const clip of await audio.getAll()) if (removedIds.has(clip.wordId)) await audio.delete(clip.id);
      const now = this.now();
      for (const word of starter.words) await words.add({ ...word, id: crypto.randomUUID(), profileId,
        priority: word.priority as Priority, introducedDate: localDate(now, profile.timezone), createdAt: now.toISOString() });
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
    }
    await tx.done;
  }

  async equipLoadout(loadout: Loadout, profileId = this.activeProfileId): Promise<Inventory> {
    const db = await this.db(), tx = db.transaction('inventory', 'readwrite');
    const inventory = normalizeInventory(await tx.store.get(profileId) ?? emptyInventory(profileId));
    try { validateLoadout(loadout, inventory.lifetimeStars, inventory.ownedParts ?? [], inventory.salvage ?? 0, inventory.ownedCosmetics ?? []); }
    catch (error) { tx.abort(); await tx.done.catch(() => {}); throw error; }
    const saved = { ...inventory, loadout: { ...loadout } };
    await tx.store.put(saved); await tx.done;
    return saved;
  }

  async savePractice(event: PracticeEvent, completed: boolean): Promise<Inventory> {
    const db = await this.db(), tx = db.transaction(['events', 'grants', 'inventory'], 'readwrite');
    try {
    const previous = await tx.objectStore('events').index('decision').get([event.profileId, event.sessionId, event.promptId, event.attemptIndex]);
    if (!previous) await tx.objectStore('events').add(event);
    let inventory = normalizeInventory(await tx.objectStore('inventory').get(event.profileId) ?? emptyInventory(event.profileId));
    const grantKey = JSON.stringify([event.profileId, event.sessionId, event.promptId]);
    if (completed && ['independent_correct', 'assisted_correct', 'modeled_completion'].includes((previous ?? event).outcome)
      && !(await tx.objectStore('grants').get(grantKey))) {
      await tx.objectStore('grants').add({ grantKey, profileId: event.profileId, sessionId: event.sessionId,
        promptId: event.promptId, stars: 1, createdAt: event.timestamp });
      inventory = normalizeInventory({ ...inventory, lifetimeStars: inventory.lifetimeStars + 1 });
      await tx.objectStore('inventory').put(inventory);
    }
    await tx.done;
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
    await tx.objectStore('words').put({ ...current, audioRef: id, audioStatus: 'needs_preview_or_approved_clip', updatedAt: this.now().toISOString() });
    await tx.done;
  }

  async approveAudio(word: Word): Promise<void> {
    const db = await this.db(), tx = db.transaction(['audio', 'words'], 'readwrite');
    const current = await tx.objectStore('words').get(word.id);
    const audio = current?.audioRef ? await tx.objectStore('audio').get(current.audioRef) : undefined;
    if (!current || current.profileId !== word.profileId || !audio || audio.wordId !== current.id || audio.transcript !== current.normalizedText) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Upload and preview a recording first.'); }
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
    validatePhonics(item); const db = await this.db(), tx = db.transaction('phonics', 'readwrite'), current = await tx.store.get(item.id);
    if (!current || current.profileId !== profileId || item.soundId !== current.soundId || item.audioRef !== current.audioRef || item.approved && (!current.approved || JSON.stringify(item.allowedGraphemes) !== JSON.stringify(current.allowedGraphemes))) {
      tx.abort(); await tx.done.catch(() => {}); throw new Error('Preview and approve sound mapping changes before enabling them.');
    }
    await tx.store.put({ ...item, profileId }); await tx.done;
  }
  async uploadSound(item: PhonicsItem, blob: Blob, profileId = item.profileId || this.activeProfileId): Promise<void> {
    validatePhonics({ ...item, enabled: false, approved: false });
    if (blob.size < 12 || blob.size > 5 * 1024 * 1024 || !['audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm'].includes(blob.type)) throw new Error('Choose a sound recording under 5 MB.');
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(value => value.toString(16).padStart(2, '0')).join('');
    const db = await this.db(), tx = db.transaction(['phonics', 'audio'], 'readwrite');
    const current = await tx.objectStore('phonics').get(item.id);
    if (!current || current.profileId !== profileId || current.soundId !== item.soundId) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Reload the sound list.'); }
    const id = crypto.randomUUID();
    await tx.objectStore('audio').put({ id, wordId: item.id, blob, mimeType: blob.type, hash, transcript: item.soundId, approved: false });
    await tx.objectStore('phonics').put({ ...current, allowedGraphemes: item.allowedGraphemes, audioRef: id, approved: false, enabled: false }); await tx.done;
  }
  async approveSound(item: PhonicsItem, profileId = item.profileId || this.activeProfileId): Promise<void> {
    validatePhonics({ ...item, enabled: false, approved: false });
    const db = await this.db(), tx = db.transaction(['phonics', 'audio'], 'readwrite');
    const current = await tx.objectStore('phonics').get(item.id), asset = current?.audioRef ? await tx.objectStore('audio').get(current.audioRef) : undefined;
    if (!current || current.profileId !== profileId || !asset || current.audioRef !== item.audioRef || asset.wordId !== item.id || asset.transcript !== current.soundId) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Upload and preview a real phoneme recording first.'); }
    const updated = { ...current, allowedGraphemes: item.allowedGraphemes, approved: true, enabled: true }; validatePhonics(updated);
    await tx.objectStore('audio').put({ ...asset, approved: true }); await tx.objectStore('phonics').put(updated); await tx.done;
  }

  async snapshot(profileId = this.activeProfileId): Promise<SaveSnapshot> {
    const db = await this.db();
    const tx = db.transaction(['profiles', 'words', 'events', 'grants', 'sessions', 'playLogs', 'salvageAwards', 'inventory', 'audio', 'phonics'], 'readonly');
    const [profile, allWords, allEvents, allGrants, allSessions, allPlayLogs, inventory, allAudio, phonics, salvageAwards] = await Promise.all([
      tx.objectStore('profiles').get(profileId), tx.objectStore('words').getAll(),
      tx.objectStore('events').getAll(), tx.objectStore('grants').getAll(), tx.objectStore('sessions').getAll(),
      tx.objectStore('playLogs').index('profile').getAll(profileId),
      tx.objectStore('inventory').get(profileId), tx.objectStore('audio').getAll(),
      tx.objectStore('phonics').getAll(),
      tx.objectStore('salvageAwards').index('profile').getAll(profileId),
    ]);
    await tx.done;
    if (!profile) throw new Error('Load the profile before exporting a backup.');
    const words = allWords.filter(word => word.profileId === profileId), profilePhonics = phonics.filter(sound => sound.profileId === profileId);
    const ids = new Set([...words.map(word => word.id), ...profilePhonics.map(sound => sound.id)]);
    const events = allEvents.filter(event => event.profileId === profileId), grants = allGrants.filter(grant => grant.profileId === profileId);
    const sessions = allSessions.filter(session => session.profileId === profileId), audio = allAudio.filter(asset => ids.has(asset.wordId));
    const savedInventory = normalizeInventory(inventory ?? emptyInventory(profileId));
    return { profile, words, events, grants, sessions, playLogs: allPlayLogs, salvageAwards, audio, phonics: profilePhonics,
      inventory: { ...savedInventory, starAdjustment: savedInventory.starAdjustment ?? savedInventory.lifetimeStars - grants.length } };
  }

  async mergeWordPack(words: Word[], useImportedMetadata: boolean, profileId = this.activeProfileId): Promise<number> {
    const db = await this.db(), tx = db.transaction('words', 'readwrite');
    let added = 0;
    try {
      for (const word of words) {
        const sameId = await tx.store.get(word.id);
        if (sameId?.profileId === profileId && sameId.normalizedText !== word.normalizedText) throw new Error('An imported word ID belongs to a different spelling. No changes were saved.');
        const current = await tx.store.index('byProfileWord').get([profileId, word.normalizedText]);
        if (current) {
          if (useImportedMetadata) await tx.store.put({ ...current, introducedDate: word.introducedDate,
            priority: word.priority, active: word.active, updatedAt: this.now().toISOString() });
        } else {
          const duplicateId = await tx.store.get(word.id);
          await tx.store.add({ ...word, id: duplicateId ? crypto.randomUUID() : word.id, profileId }); added++;
        }
      }
      await tx.done; return added;
    } catch (error) { try { tx.abort(); } catch { /* already aborted by IndexedDB */ } await tx.done.catch(() => {}); throw error; }
  }

  // The caller validates the complete archive and obtains the mission lock before
  // confirmation. All stores replace in one transaction or the old save survives.
  async replaceSnapshot(snapshot: SaveSnapshot, profileId = this.activeProfileId): Promise<void> {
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
