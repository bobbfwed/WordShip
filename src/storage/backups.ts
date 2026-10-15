import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { AudioAsset, Inventory, PlayLog, PracticeEvent, RewardGrant, SalvageAward, Session } from '../learning/records';
import { equipment, isCosmeticSlot, normalizeInventory, progressionVersion, validateLoadout, type LoadoutSlot } from '../learning/progression';
import { parseWords } from '../learning/words';
import { localDate } from '../learning/dates';
import type { Profile, Word } from './repository';
import recordings from '../audio/starter-recordings.json';
import starter from '../../starter-content.json';
import { mathFacts, validatePhonics, type PhonicsItem } from '../learning/challenges';
import { subjects, validComposition } from '../learning/subjects';
import { validateAvatar } from '../profiles/avatars';
import { canonicalSyncRecord, validateSyncRecord, type SyncRecord } from '../sync/types';

export const JSON_LIMIT = 5 * 1024 * 1024, BACKUP_LIMIT = 100 * 1024 * 1024, AUDIO_LIMIT = 5 * 1024 * 1024;
export const audioTypes = ['audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm'];
export type SaveSnapshot = { profile: Profile; words: Word[]; events: PracticeEvent[]; grants: RewardGrant[];
  sessions: Session[]; playLogs?: PlayLog[]; salvageAwards?: SalvageAward[]; inventory: Inventory; audio: AudioAsset[]; phonics: PhonicsItem[]; syncRecords?: SyncRecord[] };
export type WordPack = { format: 'wordship-words'; version: 1; exportedAt: string; words: Word[] };
type Obj = Record<string, any>;
const fail = (message = 'The backup contains invalid or unsupported data.'): never => { throw new Error(message); };
function object(value: unknown): Obj { if (!value || typeof value !== 'object' || Array.isArray(value)) fail(); return value as Obj; }
function shape(value: Obj, names: string) { if (Object.keys(value).some(key => !names.split(' ').includes(key))) fail(); }
function text(value: unknown, max = 512): asserts value is string {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) fail();
}
function id(value: unknown) { text(value); if (!value) fail(); }
function bool(value: unknown) { if (typeof value !== 'boolean') fail(); }
function number(value: unknown, max = Number.MAX_SAFE_INTEGER) { if (!Number.isSafeInteger(value) || Number(value) < 0 || Number(value) > max) fail(); }
function duration(value: unknown) { if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) fail(); }
function stamp(value: unknown) { text(value, 32); if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) || !Number.isFinite(Date.parse(value))) fail(); }
function list(value: unknown, max = 100000): any[] { if (!Array.isArray(value) || value.length > max) fail(); return value as any[]; }
function unique(items: Obj[], field: string) { const seen = new Set(); for (const item of items) { id(item[field]); if (seen.has(item[field])) fail('Duplicate record in backup.'); seen.add(item[field]); } }
function json(bytes: Uint8Array): unknown { try { return JSON.parse(strFromU8(bytes)); } catch { return fail('Could not read the backup JSON.'); } }
export async function sha256(bytes: Uint8Array): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer))].map(value => value.toString(16).padStart(2, '0')).join('');
}

export function validateWord(raw: unknown, timezone: string): Word {
  const word = object(raw);
  if (typeof word.id === 'string' && (word.id.startsWith('math:') || word.id.startsWith('seed-sound-'))) fail('Word IDs cannot use the sound or math namespaces.');
  shape(word, 'id profileId normalizedText displayText introducedDate createdAt updatedAt priority active source tags audioRef audioStatus pronunciationOverride phonicsMetadataRef');
  id(word.id); text(word.normalizedText, 12); text(word.displayText, 12);
  if (word.profileId !== undefined) id(word.profileId); else word.profileId = 'local-player';
  if (parseWords(word.normalizedText).accepted[0] !== word.normalizedText || word.displayText.toLowerCase() !== word.normalizedText) fail('Invalid word spelling in backup.');
  text(word.introducedDate, 10);
  const day = Date.parse(word.introducedDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(word.introducedDate) || !Number.isFinite(day)
    || new Date(day).toISOString().slice(0, 10) !== word.introducedDate || word.introducedDate > localDate(new Date(), timezone)) fail('Invalid introduction date in backup.');
  stamp(word.createdAt); if (word.updatedAt !== undefined) stamp(word.updatedAt);
  if (!['rare', 'normal', 'focus', 'paused'].includes(word.priority)) fail();
  bool(word.active); text(word.source, 200); list(word.tags, 30).forEach(tag => text(tag, 80));
  if (word.audioRef !== null) id(word.audioRef);
  text(word.audioStatus); if (!['needs_preview_or_approved_clip', 'approved_recording'].includes(word.audioStatus) && !word.audioStatus.startsWith('approved_tts:')) fail();
  if (word.audioStatus === 'approved_recording' && !word.audioRef) fail('An approved recording needs an audio reference.');
  if (word.pronunciationOverride !== null) text(word.pronunciationOverride, 80);
  if (word.phonicsMetadataRef !== null) fail('This backup version does not support word phonics mappings.');
  return word as Word;
}

export function encodeWords(words: Word[]): Blob {
  const pack: WordPack = { format: 'wordship-words', version: 1, exportedAt: new Date().toISOString(), words: words.map(word => {
    const bundled = recordings.find(clip => clip.id === word.audioRef && clip.transcript === word.normalizedText);
    return { ...word, audioRef: bundled ? word.audioRef : null,
      audioStatus: bundled && word.audioStatus === 'approved_recording' ? 'approved_recording' : 'needs_preview_or_approved_clip' };
  }) };
  const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
  if (blob.size > JSON_LIMIT) fail('Word lists must be under 5 MB.');
  return blob;
}
export async function decodeWords(file: Blob, timezone: string): Promise<WordPack> {
  if (file.size > JSON_LIMIT) fail('Word lists must be under 5 MB.');
  const pack = object(json(new Uint8Array(await file.arrayBuffer())));
  shape(pack, 'format version exportedAt words');
  if (pack.format !== 'wordship-words' || pack.version !== 1) fail('Unsupported word-list format or version.');
  stamp(pack.exportedAt);
  const words = list(pack.words, 5000).map(word => validateWord(word, timezone));
  unique(words, 'id'); unique(words, 'normalizedText');
  for (const word of words) if (word.audioRef && !recordings.some(clip => clip.id === word.audioRef && clip.transcript === word.normalizedText)) fail('Custom recordings require a full ZIP backup.');
  for (const word of words) if (word.audioStatus !== 'approved_recording') word.audioStatus = 'needs_preview_or_approved_clip';
  return { ...pack, words } as WordPack;
}

function validateRecords(raw: Obj): Omit<SaveSnapshot, 'audio'> & { audio: Obj[] } {
  shape(raw, 'profile words events grants sessions playLogs salvageAwards inventory audio phonics syncRecords');
  const profile = object(raw.profile);
  shape(profile, 'id nickname avatar createdAt timezone voiceURI remoteVoiceConsent sampleReviewed voiceReviewed cuesReviewed deviceId precision reducedEffects narrationVolume effectsVolume musicVolume missionMinutes missionComposition pageSpeech subjects subjectMode cloudOwnerUid cloudPlayerId');
  if (profile.cloudOwnerUid !== undefined) { id(profile.cloudOwnerUid); if (profile.cloudOwnerUid.length > 128 || profile.cloudPlayerId !== 'primary') fail('Invalid cloud backup identity.'); }
  if (profile.cloudPlayerId !== undefined && profile.cloudOwnerUid === undefined) fail('Missing cloud backup owner.');
  let syncRecords: SyncRecord[] | undefined;
  if (raw.syncRecords !== undefined) {
    syncRecords = list(raw.syncRecords, 100000) as SyncRecord[];
    const identities = new Map<string, string>();
    for (const record of syncRecords) {
      validateSyncRecord(record);
      if (record.ownerUid !== profile.cloudOwnerUid || record.playerId !== profile.cloudPlayerId) fail('Cloud history belongs to a different backup owner.');
      const key = `${record.kind}/${record.id}`, canonical = canonicalSyncRecord(record);
      if (identities.has(key)) fail('Duplicate cloud record in backup.');
      identities.set(key, canonical);
    }
  }
  if (profile.avatar !== undefined) profile.avatar = validateAvatar(profile.avatar);
  id(profile.id);
  text(profile.nickname, 30); stamp(profile.createdAt); text(profile.timezone, 100);
  try { new Intl.DateTimeFormat('en', { timeZone: profile.timezone }); } catch { fail('Invalid profile timezone.'); }
  text(profile.voiceURI); bool(profile.remoteVoiceConsent); bool(profile.sampleReviewed);
  for (const field of ['voiceReviewed', 'cuesReviewed', 'precision', 'reducedEffects']) if (profile[field] !== undefined) bool(profile[field]);
  if (profile.deviceId !== undefined) id(profile.deviceId);
  for (const field of ['narrationVolume', 'effectsVolume', 'musicVolume']) if (profile[field] !== undefined && (typeof profile[field] !== 'number' || !Number.isFinite(profile[field]) || profile[field] < 0 || profile[field] > 1)) fail();
  if (profile.missionMinutes !== undefined) { number(profile.missionMinutes, 5); if (!profile.missionMinutes) fail(); }
  if (profile.missionComposition !== undefined && !validComposition(profile.missionComposition)) fail('Invalid mission question composition.');
  if (profile.pageSpeech !== undefined) { const prefs = object(profile.pageSpeech); shape(prefs, 'hangar flight parent preflight mission results'); Object.values(prefs).forEach(bool); }
  if (profile.subjectMode !== undefined && !['mixed', ...subjects].includes(profile.subjectMode)) fail();
  if (profile.subjects !== undefined) {
    const settings = object(profile.subjects); shape(settings, 'enabled weights mathMax addition subtraction mathVisuals');
    if (settings.mathVisuals !== undefined) bool(settings.mathVisuals);
    shape(object(settings.enabled), 'words phonics math spelling'); shape(object(settings.weights), 'words phonics math spelling');
    for (const subject of subjects) {
      if (subject === 'spelling' && settings.enabled[subject] === undefined && settings.weights[subject] === undefined) continue;
      bool(settings.enabled[subject]); const weight = settings.weights[subject];
      if (typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0 || weight > 100) fail();
    }
    if (![5, 10].includes(settings.mathMax)) fail(); bool(settings.addition); bool(settings.subtraction);
  }
  const phonics = list(raw.phonics ?? starter.proposedPhonicsItems.map(item => ({ id: item.id, soundId: item.soundId,
    parentLabel: item.parentLabel, allowedGraphemes: item.allowedGraphemes, enabled: false, audioRef: null, approved: false })), 1000).map(object);
  unique(phonics, 'id');
  for (const sound of phonics) { shape(sound, 'id profileId soundId parentLabel allowedGraphemes enabled audioRef approved'); if (sound.profileId === undefined) sound.profileId = profile.id; validatePhonics(sound as PhonicsItem); }
  const soundIds = new Set(phonics.map(sound => sound.id));
  const factIds = new Set([...mathFacts(10, 'addition'), ...mathFacts(10, 'subtraction')].map(fact => fact.id));
  const words = list(raw.words, 5000).map(word => validateWord(word, profile.timezone));
  if (words.some(word => word.profileId !== profile.id) || phonics.some(sound => sound.profileId !== profile.id)) fail('Content belongs to a different profile.');
  unique(words, 'id'); unique(words, 'normalizedText');
  const wordIds = new Set(words.map(word => word.id));
  if (words.some(word => soundIds.has(word.id) || factIds.has(word.id)) || phonics.some(sound => factIds.has(sound.id))) fail('Content IDs must be distinct between subjects.');
  const sessions = list(raw.sessions).map(object);
  unique(sessions, 'id');
  for (const session of sessions) {
    shape(session, 'id profileId playSessionId seed plannedSubjects activeDurationMs plannedDurationMs plannedQuestionCount plannedComposition startedAt endedAt endReason completedPromptCount');
    if (session.playSessionId !== undefined) id(session.playSessionId);
    if (session.profileId !== profile.id || !list(session.plannedSubjects, subjects.length).length
      || session.plannedSubjects.some((subject: string) => !subjects.includes(subject as any))
      || new Set(session.plannedSubjects).size !== session.plannedSubjects.length) fail();
    number(session.seed, 0xffffffff); duration(session.activeDurationMs); number(session.completedPromptCount);
    if (session.plannedDurationMs !== undefined) number(session.plannedDurationMs, 300000);
    if (session.plannedQuestionCount !== undefined) {
      number(session.plannedQuestionCount, 100);
      if (session.plannedQuestionCount < 1 || session.completedPromptCount > session.plannedQuestionCount) fail();
    }
    if (session.plannedComposition !== undefined && (!validComposition(session.plannedComposition)
      || session.plannedComposition.some((block: any) => !session.plannedSubjects.includes(block.subject))
      || session.plannedComposition.reduce((sum: number, block: any) => sum + block.questions, 0) !== session.plannedQuestionCount)) fail('Invalid session question plan.');
    stamp(session.startedAt); if (session.endedAt !== null) stamp(session.endedAt);
    if (session.endReason !== null) text(session.endReason, 80);
  }
  const sessionIds = new Set(sessions.map(session => session.id));
  const events = list(raw.events).map(object); unique(events, 'eventId'); const decisions = new Set();
  for (const event of events) {
    shape(event, 'eventId profileId deviceId sessionId promptId contentId subject phase attemptIndex choice firstChoice priorHelp replayCount inputMode outcome timestamp activeMs spelling');
    id(event.deviceId); id(event.promptId); text(event.phase, 30); stamp(event.timestamp); duration(event.activeMs);
    number(event.attemptIndex); number(event.replayCount); bool(event.firstChoice); bool(event.priorHelp);
    const contentValid = event.subject === 'words' || event.subject === 'spelling' ? wordIds.has(event.contentId) : event.subject === 'phonics' ? soundIds.has(event.contentId) : event.subject === 'math' && factIds.has(event.contentId);
    if (!contentValid || event.profileId !== profile.id || !sessionIds.has(event.sessionId)) fail('Broken practice reference in backup.');
    if (event.choice !== null) text(event.choice, 12);
    if (!['keyboard', 'touch', 'precision', 'system'].includes(event.inputMode)
      || !['independent_correct', 'independent_incorrect', 'assisted_correct', 'assisted_incorrect', 'modeled_completion', 'user_skipped', 'mission_end_unanswered', 'interrupted', 'timed_out'].includes(event.outcome)) fail();
    if (event.outcome.startsWith('independent_') && (!event.firstChoice || event.priorHelp || event.attemptIndex !== 0)) fail('Independent evidence cannot contain assistance or retries.');
    if (event.subject === 'spelling') {
      const spelling = object(event.spelling), word = words.find(word => word.id === event.contentId)!;
      shape(spelling, 'correctPrefix mistakes timeouts timeLimitMs'); text(spelling.correctPrefix, 12);
      number(spelling.mistakes); number(spelling.timeouts); number(spelling.timeLimitMs, 360000);
      if (!spelling.timeLimitMs || !word.normalizedText.startsWith(spelling.correctPrefix)) fail('Invalid spelling progress.');
      if (['independent_correct', 'assisted_correct', 'modeled_completion'].includes(event.outcome)
        && (spelling.correctPrefix !== word.normalizedText || event.choice !== word.normalizedText)) fail('An incomplete spelling cannot earn a star.');
      if (event.outcome === 'independent_correct' && (spelling.mistakes || spelling.timeouts)) fail('Spelling retries cannot become independent evidence.');
      if (event.outcome === 'timed_out' && (event.choice !== null || event.firstChoice || !spelling.timeouts)) fail('Invalid spelling timeout.');
    } else if (event.spelling !== undefined || event.outcome === 'timed_out') fail('Spelling history must stay separate from recognition.');
    const key = JSON.stringify([event.sessionId, event.promptId, event.attemptIndex]);
    if (decisions.has(key)) fail('Duplicate practice decision in backup.'); decisions.add(key);
  }
  const grants = list(raw.grants).map(object); unique(grants, 'grantKey');
  const completed = new Set(events.filter(event => ['independent_correct', 'assisted_correct', 'modeled_completion'].includes(event.outcome))
    .map(event => JSON.stringify([event.profileId, event.sessionId, event.promptId])));
  for (const grant of grants) {
    shape(grant, 'grantKey profileId sessionId promptId stars createdAt'); stamp(grant.createdAt);
    if (grant.profileId !== profile.id || grant.stars !== 1 || grant.grantKey !== JSON.stringify([profile.id, grant.sessionId, grant.promptId]) || !completed.has(grant.grantKey)) fail('Invalid reward ledger in backup.');
  }
  const inventory = object(raw.inventory); shape(inventory, 'profileId lifetimeStars starAdjustment salvage loadout progressionVersion ownedParts ownedCosmetics'); number(inventory.lifetimeStars);
  if (inventory.starAdjustment !== undefined && (!Number.isSafeInteger(inventory.starAdjustment) || inventory.lifetimeStars !== grants.length + inventory.starAdjustment)) fail('Invalid reward ledger balance in backup.');
  if (inventory.salvage !== undefined) number(inventory.salvage);
  if (inventory.progressionVersion !== undefined) { number(inventory.progressionVersion); if (inventory.progressionVersion > progressionVersion) fail('Unsupported ship progression version.'); }
  if (inventory.ownedParts !== undefined) {
    const parts = list(inventory.ownedParts, 64), known = new Set((Object.keys(equipment) as LoadoutSlot[]).flatMap(slot => equipment[slot].map(item => `${slot}:${item.id}`))), seen = new Set<string>();
    for (const part of parts) { text(part, 40); if (!known.has(part) || seen.has(part)) fail('Invalid owned ship part in backup.'); seen.add(part); }
  }
  if (inventory.ownedCosmetics !== undefined) {
    const parts = list(inventory.ownedCosmetics, 64), seen = new Set<string>();
    const known = new Set((Object.keys(equipment) as LoadoutSlot[]).filter(isCosmeticSlot).flatMap(slot => equipment[slot].map(item => `${slot}:${item.id}`)));
    for (const part of parts) { text(part, 40); if (seen.has(part) || !known.has(part)) fail('Invalid cosmetic ownership in backup.'); seen.add(part); }
  }
  if (inventory.progressionVersion === progressionVersion && (inventory.ownedParts === undefined || inventory.ownedCosmetics === undefined)) fail('Missing ship ownership in backup.');
  if (inventory.profileId !== profile.id) fail('Inventory does not match the backed-up profile.');
  const migratedInventory = normalizeInventory(inventory as Inventory);
  if (inventory.loadout !== undefined) { const outfit = object(inventory.loadout); shape(outfit, 'hull wings trail paint weapon decal map power');
    validateLoadout(outfit as any, migratedInventory.lifetimeStars, migratedInventory.ownedParts, migratedInventory.salvage, migratedInventory.ownedCosmetics); }
  const playLogs = list(raw.playLogs ?? [], 10000).map(object); unique(playLogs, 'id');
  for (const log of playLogs) {
    shape(log, 'id profileId playSessionId startedAt updatedAt endedAt menuDurationMs missionDurationMs salvageDurationMs missionCount');
    if (log.playSessionId !== undefined) id(log.playSessionId);
    if (log.profileId !== profile.id) fail(); stamp(log.startedAt); stamp(log.updatedAt); if (log.endedAt !== null) stamp(log.endedAt);
    duration(log.menuDurationMs); duration(log.missionDurationMs); if (log.salvageDurationMs === undefined) log.salvageDurationMs = 0;
    duration(log.salvageDurationMs); number(log.missionCount, 10000);
  }
  const salvageAwards = list(raw.salvageAwards ?? []).map(object); unique(salvageAwards, 'id');
  for (const award of salvageAwards) {
    shape(award, 'id profileId createdAt amount');
    if (award.profileId !== profile.id || award.amount !== 1) fail('Invalid Salvage ledger.'); stamp(award.createdAt);
  }
  const audio = list(raw.audio, 2000).map(object); unique(audio, 'id');
  for (const asset of audio) {
    shape(asset, 'id wordId mimeType hash transcript approved path');
    if (!wordIds.has(asset.wordId) && !soundIds.has(asset.wordId) || !audioTypes.includes(asset.mimeType)) fail('Invalid recording reference or media type.');
    text(asset.hash, 64); if (!/^[a-f0-9]{64}$/.test(asset.hash)) fail();
    text(asset.transcript, 80); bool(asset.approved); text(asset.path, 100);
    if ((words.find(word => word.id === asset.wordId)?.normalizedText ?? phonics.find(sound => sound.id === asset.wordId)?.soundId) !== asset.transcript) fail('Recording transcript does not match its content.');
  }
  for (const word of words) if (word.audioRef) {
    const builtin = recordings.find(clip => clip.id === word.audioRef && clip.transcript === word.normalizedText);
    const uploaded = audio.find(asset => asset.id === word.audioRef && asset.wordId === word.id);
    if (!builtin && !uploaded || word.audioStatus === 'approved_recording' && uploaded && !uploaded.approved) fail('Missing or unapproved recording in backup.');
  }
  for (const sound of phonics) if (sound.audioRef) {
    const asset = audio.find(asset => asset.id === sound.audioRef && asset.wordId === sound.id);
    if (!asset || sound.approved && !asset.approved) fail('Missing or unapproved phonics recording.');
  }
  return { profile, words, events, grants, sessions, playLogs, salvageAwards, inventory: migratedInventory, audio, phonics,
    ...(syncRecords ? { syncRecords } : {}) } as any;
}

export async function encodeBackup(snapshot: SaveSnapshot): Promise<Blob> {
  const files: Record<string, Uint8Array> = {};
  const audio = [];
  for (const [index, asset] of snapshot.audio.entries()) {
    const path = `audio/${index}.bin`, bytes = new Uint8Array(await asset.blob.arrayBuffer());
    if (bytes.length < 12 || bytes.length > AUDIO_LIMIT || await sha256(bytes) !== asset.hash) fail('An uploaded recording failed its size or checksum check.');
    files[path] = bytes; const { blob: _blob, ...metadata } = asset; audio.push({ ...metadata, path });
  }
  const data = { ...snapshot, audio }; validateRecords(data);
  files['save.json'] = strToU8(JSON.stringify(data));
  files['manifest.json'] = strToU8(JSON.stringify({ format: 'wordship-backup', version: snapshot.syncRecords ? 5 : 4, databaseVersion: snapshot.syncRecords ? 6 : 5,
    exportedAt: new Date().toISOString(), saveHash: await sha256(files['save.json']), bundledAudio: recordings.map(clip => ({ id: clip.id, hash: clip.sha256 })) }));
  if (Object.values(files).reduce((sum, bytes) => sum + bytes.length, 0) > BACKUP_LIMIT) fail('Full backups must be under 100 MB.');
  // Store entries without compression: predictable memory use and no decompression bombs.
  const blob = new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' });
  if (blob.size > BACKUP_LIMIT) fail('Full backups must be under 100 MB.');
  return blob;
}

export async function decodeBackup(file: Blob): Promise<SaveSnapshot> {
  if (file.size > BACKUP_LIMIT) fail('Full backups must be under 100 MB.');
  let files: Record<string, Uint8Array>; let total = 0; const paths = new Set<string>();
  try { files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter(entry) {
    if (!/^(manifest\.json|save\.json|audio\/[0-9]+\.bin)$/.test(entry.name) || paths.has(entry.name)
      || entry.compression !== 0 || entry.size !== entry.originalSize || paths.size >= 2002) fail('Use an unmodified WordShip ZIP backup.');
    paths.add(entry.name); total += entry.originalSize;
    if (total > BACKUP_LIMIT || entry.originalSize > (entry.name.startsWith('audio/') ? AUDIO_LIMIT : BACKUP_LIMIT)) fail('Backup entry exceeds the size limit.');
    return true;
  } }); } catch (error) { throw new Error(error instanceof Error ? error.message : 'Could not read the ZIP backup.'); }
  if (!files['manifest.json'] || !files['save.json'] || files['manifest.json'].length > JSON_LIMIT) fail('Backup manifest is missing or too large.');
  const manifest = object(json(files['manifest.json'])); shape(manifest, 'format version databaseVersion exportedAt saveHash bundledAudio');
  if (manifest.format !== 'wordship-backup' || !(manifest.version === 1 && manifest.databaseVersion === 3 || manifest.version === 2 && manifest.databaseVersion === 4 || [3, 4].includes(manifest.version) && manifest.databaseVersion === 5 || manifest.version === 5 && manifest.databaseVersion === 6)) fail('Unsupported full backup version.');
  stamp(manifest.exportedAt);
  if (await sha256(files['save.json']) !== manifest.saveHash) fail('Backup data checksum failed.');
  for (const clip of list(manifest.bundledAudio, 100)) if (!recordings.some(known => known.id === clip.id && known.sha256 === clip.hash)) fail('This backup needs a different bundled audio pack.');
  const data = validateRecords(object(json(files['save.json'])));
  const used = new Set(['manifest.json', 'save.json']); const audio: AudioAsset[] = [];
  for (const asset of data.audio) {
    const bytes = files[asset.path];
    if (!bytes || used.has(asset.path) || bytes.length < 12 || bytes.length > AUDIO_LIMIT || await sha256(bytes) !== asset.hash) fail('A recording is missing, too large, or has a failed checksum.');
    used.add(asset.path); const { path: _path, ...metadata } = asset;
    audio.push({ ...metadata, blob: new Blob([new Uint8Array(bytes).buffer], { type: asset.mimeType }) } as AudioAsset);
  }
  if (Object.keys(files).some(path => !used.has(path))) fail('Unexpected file in backup.');
  return { ...data, audio } as SaveSnapshot;
}

export function wordConflicts(existing: Word[], incoming: Word[]): Word[] {
  return incoming.filter(word => {
    const current = existing.find(item => item.normalizedText === word.normalizedText);
    return current && ['introducedDate', 'priority', 'active'].some(field => current[field as keyof Word] !== word[field as keyof Word]);
  });
}
