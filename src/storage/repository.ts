import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import starter from '../../starter-content.json';

export type Profile = {
  id: string;
  nickname: string;
  createdAt: string;
  timezone: string;
  voiceURI: string;
  remoteVoiceConsent: boolean;
  sampleReviewed: boolean;
};

export type Word = Omit<(typeof starter.words)[number], 'introducedDate'> & { introducedDate: string; createdAt: string };

interface WordShipDB extends DBSchema {
  profiles: { key: string; value: Profile };
  words: { key: string; value: Word; indexes: { normalizedText: string } };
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

function localDate(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const value = (part: string) => parts.find(entry => entry.type === part)!.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export class IndexedDBProfileRepository implements ProfileRepository {
  private database?: Promise<IDBPDatabase<WordShipDB>>;

  constructor(private readonly name = 'wordship', private readonly now = () => new Date()) {}

  private db(): Promise<IDBPDatabase<WordShipDB>> {
    this.database ??= openDB<WordShipDB>(this.name, 1, {
      upgrade(db) {
        db.createObjectStore('profiles', { keyPath: 'id' });
        db.createObjectStore('words', { keyPath: 'id' })
          .createIndex('normalizedText', 'normalizedText', { unique: true });
      },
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
          ...word, introducedDate: localDate(now, profile.timezone), createdAt: now.toISOString(),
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

  async close(): Promise<void> { (await this.database)?.close(); }
}
