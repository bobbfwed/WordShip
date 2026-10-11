import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import starter from '../../starter-content.json';
import { parseWords, type Priority } from '../learning/words';
import type { AudioAsset, Inventory, PracticeEvent, ProgressRepository, RewardGrant, Session } from '../learning/records';
import { localDate } from '../learning/dates';
import { legacyOwnedParts, progressionVersion, validateLoadout, type Loadout } from '../learning/progression';
import type { SaveSnapshot } from './backups';
import { validatePhonics, type PhonicsItem } from '../learning/challenges';
import type { SubjectSettings, SubjectMode, MissionBlock } from '../learning/subjects';
export { localDate } from '../learning/dates';

export type Profile = {
  id: string;
  nickname: string;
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
  introducedDate: string; createdAt: string; updatedAt?: string; priority: Priority;
  audioRef: string | null; audioStatus: string; pronunciationOverride: string | null;
};

interface WordShipDB extends DBSchema {
  profiles: { key: string; value: Profile };
  words: { key: string; value: Word; indexes: { normalizedText: string } };
  events: { key: string; value: PracticeEvent; indexes: { decision: [string, string, string, number] } };
  grants: { key: string; value: RewardGrant };
  inventory: { key: string; value: Inventory };
  sessions: { key: string; value: Session };
  audio: { key: string; value: AudioAsset };
  phonics: { key: string; value: PhonicsItem };
}

export interface ProfileRepository {
  load(): Promise<{ profile: Profile; words: Word[] }>;
  saveProfile(profile: Profile): Promise<void>;
  close(): Promise<void>;
}

export function newProfile(now = new Date()): Profile {
  return {
    id: 'local-player', nickname: '', createdAt: now.toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    voiceURI: '', remoteVoiceConsent: false, sampleReviewed: false,
  };
}

export class IndexedDBProfileRepository implements ProfileRepository, ProgressRepository {
  private database?: Promise<IDBPDatabase<WordShipDB>>;

  constructor(private readonly name = 'wordship', private readonly now = () => new Date()) {}

  private db(): Promise<IDBPDatabase<WordShipDB>> {
    this.database ??= openDB<WordShipDB>(this.name, 4, {
      upgrade(db, previous, _version, transaction) {
        if (previous < 1) {
          db.createObjectStore('profiles', { keyPath: 'id' });
          db.createObjectStore('words', { keyPath: 'id' })
            .createIndex('normalizedText', 'normalizedText', { unique: true });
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
      },
      blocking: () => { void this.close(); this.database = undefined; },
    });
    return this.database;
  }

  async load(): Promise<{ profile: Profile; words: Word[] }> {
    const db = await this.db();
    const tx = db.transaction(['profiles', 'words'], 'readwrite');
    let profile = await tx.objectStore('profiles').get('local-player');
    if (!profile) {
      const now = this.now();
      profile = newProfile(now);
      await tx.objectStore('profiles').add(profile);
      for (const word of starter.words) {
        await tx.objectStore('words').add({
          ...word, priority: word.priority as Priority, introducedDate: localDate(now, profile.timezone), createdAt: now.toISOString(),
        });
      }
    }
    const words = await tx.objectStore('words').getAll();
    await tx.done;
    return { profile, words };
  }

  async saveProfile(profile: Profile): Promise<void> {
    const db = await this.db();
    const tx = db.transaction('profiles', 'readwrite');
    await tx.store.put(profile);
    await tx.done;
  }

  async updatePreferences(patch: Partial<Pick<Profile, 'voiceURI' | 'remoteVoiceConsent' | 'pageSpeech' | 'subjectMode'>>): Promise<void> {
    const db = await this.db();
    const tx = db.transaction('profiles', 'readwrite');
    const profile = await tx.store.get('local-player');
    if (!profile) throw new Error('Load the profile before saving preferences.');
    await tx.store.put({ ...profile, ...patch, pageSpeech: { ...profile.pageSpeech, ...patch.pageSpeech } });
    await tx.done;
  }

  async close(): Promise<void> { (await this.database)?.close(); }

  async importWords(text: string, timezone: string): Promise<number> {
    const parsed = parseWords(text);
    if (parsed.rejected.length) throw new Error('Remove invalid entries before adding words.');
    const db = await this.db(), tx = db.transaction('words', 'readwrite');
    let added = 0;
    for (const text of parsed.accepted) {
      if (await tx.store.index('normalizedText').get(text)) continue;
      const now = this.now();
      await tx.store.add({
        id: crypto.randomUUID(), normalizedText: text, displayText: text,
        createdAt: now.toISOString(), updatedAt: now.toISOString(), introducedDate: localDate(now, timezone),
        priority: 'normal', active: true, source: 'parent paste', tags: [], audioRef: null,
        audioStatus: 'needs_preview_or_approved_clip', pronunciationOverride: null, phonicsMetadataRef: null,
      });
      added++;
    }
    await tx.done;
    return added;
  }

  async saveWord(word: Word): Promise<void> {
    if (parseWords(word.normalizedText).accepted[0] !== word.normalizedText
      || word.displayText.toLowerCase() !== word.normalizedText) throw new Error('Changing spelling requires adding a new word; archive the old entry.');
    const today = localDate(this.now(), (await this.load()).profile.timezone);
    const parsedDate = Date.parse(word.introducedDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(word.introducedDate) || !Number.isFinite(parsedDate)
      || new Date(parsedDate).toISOString().slice(0, 10) !== word.introducedDate || word.introducedDate > today) throw new Error('Choose a valid introduction date, no later than today.');
    const db = await this.db();
    const tx = db.transaction('words', 'readwrite');
    const existing = await tx.store.get(word.id);
    if (!existing || existing.normalizedText !== word.normalizedText) { tx.abort(); throw new Error('The word has changed. Reload the list.'); }
    await tx.store.put({ ...word, createdAt: existing.createdAt, updatedAt: this.now().toISOString() });
    await tx.done;
  }

  async progress(): Promise<{ inventory: Inventory; events: PracticeEvent[]; sessions: Session[] }> {
    const db = await this.db(), tx = db.transaction('inventory', 'readwrite');
    const inventoryRequest = tx.store.get('local-player').then(async stored => {
      if (!stored) return { profileId: 'local-player', lifetimeStars: 0, progressionVersion };
      if (stored.progressionVersion !== progressionVersion) {
        const migrated = { ...stored, progressionVersion, ownedParts: legacyOwnedParts(stored.lifetimeStars) };
        await tx.store.put(migrated); return migrated;
      }
      return stored;
    });
    const [events, inventory] = await Promise.all([db.getAll('events'), inventoryRequest]);
    events.sort((left, right) => left.timestamp.localeCompare(right.timestamp) || left.attemptIndex - right.attemptIndex || left.eventId.localeCompare(right.eventId));
    await tx.done;
    return { inventory, events, sessions: await db.getAll('sessions') };
  }

  async saveSession(session: Session): Promise<void> { await (await this.db()).put('sessions', session); }

  async equipLoadout(loadout: Loadout): Promise<Inventory> {
    const db = await this.db(), tx = db.transaction('inventory', 'readwrite');
    const inventory = await tx.store.get('local-player') ?? { profileId: 'local-player', lifetimeStars: 0, progressionVersion, ownedParts: [] };
    try { validateLoadout(loadout, inventory.lifetimeStars, inventory.ownedParts ?? []); }
    catch (error) { tx.abort(); await tx.done.catch(() => {}); throw error; }
    const saved = { ...inventory, loadout: { ...loadout } };
    await tx.store.put(saved); await tx.done;
    return saved;
  }

  async savePractice(event: PracticeEvent, completed: boolean): Promise<Inventory> {
    const db = await this.db(), tx = db.transaction(['events', 'grants', 'inventory'], 'readwrite');
    const previous = await tx.objectStore('events').index('decision').get([event.profileId, event.sessionId, event.promptId, event.attemptIndex]);
    if (!previous) await tx.objectStore('events').add(event);
    let inventory = await tx.objectStore('inventory').get(event.profileId) ?? { profileId: event.profileId, lifetimeStars: 0, progressionVersion, ownedParts: [] };
    const grantKey = JSON.stringify([event.profileId, event.sessionId, event.promptId]);
    if (completed && ['independent_correct', 'assisted_correct', 'modeled_completion'].includes((previous ?? event).outcome)
      && !(await tx.objectStore('grants').get(grantKey))) {
      await tx.objectStore('grants').add({ grantKey, profileId: event.profileId, sessionId: event.sessionId,
        promptId: event.promptId, stars: 1, createdAt: event.timestamp });
      inventory = { ...inventory, lifetimeStars: inventory.lifetimeStars + 1 };
      await tx.objectStore('inventory').put(inventory);
    }
    await tx.done;
    return inventory;
  }

  async saveAudio(word: Word, blob: Blob): Promise<void> {
    if (blob.size > 5 * 1024 * 1024 || blob.size < 12 || !['audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm'].includes(blob.type)) throw new Error('Choose a WAV, MP3, M4A, OGG, or WebM audio file under 5 MB.');
    const bytes = await blob.arrayBuffer();
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('');
    const db = await this.db(), tx = db.transaction(['audio', 'words'], 'readwrite');
    const current = await tx.objectStore('words').get(word.id);
    if (!current) { tx.abort(); throw new Error('Word not found.'); }
    const id = crypto.randomUUID();
    await tx.objectStore('audio').put({ id, wordId: word.id, blob, mimeType: blob.type, hash, transcript: word.normalizedText, approved: false });
    await tx.objectStore('words').put({ ...current, audioRef: id, audioStatus: 'needs_preview_or_approved_clip', updatedAt: this.now().toISOString() });
    await tx.done;
  }

  async approveAudio(word: Word): Promise<void> {
    const db = await this.db(), tx = db.transaction(['audio', 'words'], 'readwrite');
    const current = await tx.objectStore('words').get(word.id);
    const audio = current?.audioRef ? await tx.objectStore('audio').get(current.audioRef) : undefined;
    if (!current || !audio) { tx.abort(); throw new Error('Upload and preview a recording first.'); }
    await tx.objectStore('audio').put({ ...audio, approved: true });
    await tx.objectStore('words').put({ ...current, audioStatus: 'approved_recording' });
    await tx.done;
  }

  async audioAssets(): Promise<AudioAsset[]> { return (await this.db()).getAll('audio'); }

  async phonicsItems(): Promise<PhonicsItem[]> { return (await this.db()).getAll('phonics'); }
  async savePhonics(item: PhonicsItem): Promise<void> {
    validatePhonics(item); const db = await this.db(), tx = db.transaction('phonics', 'readwrite'), current = await tx.store.get(item.id);
    if (!current || item.soundId !== current.soundId || item.audioRef !== current.audioRef || item.approved && (!current.approved || JSON.stringify(item.allowedGraphemes) !== JSON.stringify(current.allowedGraphemes))) {
      tx.abort(); await tx.done.catch(() => {}); throw new Error('Preview and approve sound mapping changes before enabling them.');
    }
    await tx.store.put(item); await tx.done;
  }
  async uploadSound(item: PhonicsItem, blob: Blob): Promise<void> {
    validatePhonics({ ...item, enabled: false, approved: false });
    if (blob.size < 12 || blob.size > 5 * 1024 * 1024 || !['audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm'].includes(blob.type)) throw new Error('Choose a sound recording under 5 MB.');
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(value => value.toString(16).padStart(2, '0')).join('');
    const db = await this.db(), tx = db.transaction(['phonics', 'audio'], 'readwrite');
    const current = await tx.objectStore('phonics').get(item.id);
    if (!current || current.soundId !== item.soundId) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Reload the sound list.'); }
    const id = crypto.randomUUID();
    await tx.objectStore('audio').put({ id, wordId: item.id, blob, mimeType: blob.type, hash, transcript: item.soundId, approved: false });
    await tx.objectStore('phonics').put({ ...current, allowedGraphemes: item.allowedGraphemes, audioRef: id, approved: false, enabled: false }); await tx.done;
  }
  async approveSound(item: PhonicsItem): Promise<void> {
    validatePhonics({ ...item, enabled: false, approved: false });
    const db = await this.db(), tx = db.transaction(['phonics', 'audio'], 'readwrite');
    const current = await tx.objectStore('phonics').get(item.id), asset = current?.audioRef ? await tx.objectStore('audio').get(current.audioRef) : undefined;
    if (!current || !asset || current.audioRef !== item.audioRef || asset.wordId !== item.id || asset.transcript !== current.soundId) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Upload and preview a real phoneme recording first.'); }
    const updated = { ...current, allowedGraphemes: item.allowedGraphemes, approved: true, enabled: true }; validatePhonics(updated);
    await tx.objectStore('audio').put({ ...asset, approved: true }); await tx.objectStore('phonics').put(updated); await tx.done;
  }

  async snapshot(): Promise<SaveSnapshot> {
    const db = await this.db();
    const tx = db.transaction(['profiles', 'words', 'events', 'grants', 'sessions', 'inventory', 'audio', 'phonics'], 'readonly');
    const [profile, words, events, grants, sessions, inventory, audio, phonics] = await Promise.all([
      tx.objectStore('profiles').get('local-player'), tx.objectStore('words').getAll(),
      tx.objectStore('events').getAll(), tx.objectStore('grants').getAll(), tx.objectStore('sessions').getAll(),
      tx.objectStore('inventory').get('local-player'), tx.objectStore('audio').getAll(),
      tx.objectStore('phonics').getAll(),
    ]);
    await tx.done;
    if (!profile) throw new Error('Load the profile before exporting a backup.');
    return { profile, words, events, grants, sessions, audio, phonics,
      inventory: inventory ?? { profileId: profile.id, lifetimeStars: 0 } };
  }

  async mergeWordPack(words: Word[], useImportedMetadata: boolean): Promise<number> {
    const db = await this.db(), tx = db.transaction('words', 'readwrite');
    let added = 0;
    try {
      for (const word of words) {
        const sameId = await tx.store.get(word.id);
        if (sameId && sameId.normalizedText !== word.normalizedText) throw new Error('An imported word ID belongs to a different spelling. No changes were saved.');
        const current = await tx.store.index('normalizedText').get(word.normalizedText);
        if (current) {
          if (useImportedMetadata) await tx.store.put({ ...current, introducedDate: word.introducedDate,
            priority: word.priority, active: word.active, updatedAt: this.now().toISOString() });
        } else { await tx.store.add(word); added++; }
      }
      await tx.done; return added;
    } catch (error) { try { tx.abort(); } catch { /* already aborted by IndexedDB */ } await tx.done.catch(() => {}); throw error; }
  }

  // The caller validates the complete archive and obtains the mission lock before
  // confirmation. All stores replace in one transaction or the old save survives.
  async replaceSnapshot(snapshot: SaveSnapshot): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['profiles', 'words', 'events', 'grants', 'sessions', 'inventory', 'audio', 'phonics'], 'readwrite');
    try {
      for (const name of ['profiles', 'words', 'events', 'grants', 'sessions', 'inventory', 'audio', 'phonics'] as const) await tx.objectStore(name).clear();
      await tx.objectStore('profiles').put(snapshot.profile);
      await tx.objectStore('inventory').put(snapshot.inventory);
      for (const word of snapshot.words) await tx.objectStore('words').add(word);
      for (const event of snapshot.events) await tx.objectStore('events').add(event);
      for (const grant of snapshot.grants) await tx.objectStore('grants').add(grant);
      for (const session of snapshot.sessions) await tx.objectStore('sessions').add(session);
      for (const asset of snapshot.audio) await tx.objectStore('audio').add(asset);
      for (const sound of snapshot.phonics) await tx.objectStore('phonics').add(sound);
      await tx.done;
    } catch (error) { try { tx.abort(); } catch { /* already aborted by IndexedDB */ } await tx.done.catch(() => {}); throw error; }
  }
}
