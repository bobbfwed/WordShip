import { useEffect, useMemo, useRef, useState } from 'react';
import { FlightDeck } from '../game/FlightDeck';
import { AudioPreview } from '../audio/preview';
import { IndexedDBProfileRepository, newProfile, localDate, type Profile, type Word, type ResetCategories } from '../storage/repository';
import { WordAudio, audioEligible, recordingFor, soundEligible } from '../audio/words';
import { WordMission, type MissionSnapshot } from '../learning/mission';
import type { AudioAsset, PlayLog, PracticeEvent, Session } from '../learning/records';
import { MissionView, type MissionRun } from '../game/MissionView';
import { WordEditor } from '../parent/WordEditor';
import { HoldButton } from './HoldButton';
import { PageSpeech, type SpeechPage } from '../audio/PageSpeech';
import { canonicalItemId, earnedRewards, mapName, resolveLoadout, shipName, nextCosmetic, type Loadout } from '../learning/progression';
import { ProgressRail, ShipBuilder } from './ShipBuilder';
import { MapPreview, ModularShip } from '../expansion/ModularShip';
import { TrailPreview } from './PartPreview';
import { missionComposition, missionEstimate, questionSequence, selectedSubjects, subjectNames, subjectSettings, subjects, type Subject, type SubjectMode } from '../learning/subjects';
import type { PhonicsItem } from '../learning/challenges';
import { ProfileImage } from '../profiles/ProfileImage';
import './preflight.css';
import { PlayTimeTracker, type PlayTimeState } from '../platform/playTime';
import { PwaSettings } from '../platform/pwa/PwaSettings';
import { CloudSyncSettings } from '../parent/CloudSyncSettings';
import type { CloudUi, AppCloudBridge } from './CloudApp';

type PlaySession = { id: string; missions: number; played: number; completed: string[] };
function readPlaySession(): PlaySession {
  try {
    const saved = JSON.parse(sessionStorage.getItem('wordship-play-session') ?? 'null');
    if (saved && typeof saved.id === 'string' && Number.isSafeInteger(saved.missions) && saved.missions >= 0 && saved.missions <= 500
      && (saved.played === undefined || Number.isSafeInteger(saved.played) && saved.played >= saved.missions && saved.played <= 10000)
      && Array.isArray(saved.completed) && saved.completed.length <= 500 && saved.completed.every((id: unknown) => typeof id === 'string'))
      return { id: saved.id, missions: saved.missions, played: saved.played ?? saved.missions, completed: saved.completed };
  } catch { /* A malformed temporary session starts fresh; permanent stars remain in IndexedDB. */ }
  const fresh = { id: crypto.randomUUID(), missions: 0, played: 0, completed: [] };
  try { sessionStorage.setItem('wordship-play-session', JSON.stringify(fresh)); } catch { /* Continue with in-memory session progress. */ }
  return fresh;
}

export function App({ repository, cloud, onBridge }: { repository: IndexedDBProfileRepository; cloud: CloudUi; onBridge: (bridge: AppCloudBridge) => void }) {
  const audio = useMemo(() => new AudioPreview(), []);
  const audioGeneration = useRef(0);
  const preferenceWrites = useRef<Promise<void>>(Promise.resolve());
  const timeTracker = useMemo(() => new PlayTimeTracker(), []);
  const trackingWrites = useRef<Promise<void>>(Promise.resolve());
  const failedTimeWrites = useRef<PlayLog[]>([]);
  const trackingSuspended = useRef(false);
  const salvageRelease = useRef<(() => void) | undefined>(undefined);
  const salvageAudio = useRef<WordAudio | undefined>(undefined);
  const salvageStartGeneration = useRef(0);
  const launchGeneration = useRef(0);
  const preparingMissionAudio = useRef<WordAudio | undefined>(undefined);
  const preparingMissionRelease = useRef<(() => void) | undefined>(undefined);
  const latestTimeState = useRef<PlayTimeState>({ profileId: 'local-player', playSessionId: '', activity: 'menu', missionCount: 0 });
  const [profile, setProfile] = useState<Profile>(() => newProfile());
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [wordCount, setWordCount] = useState(0);
  const [saveState, setSaveState] = useState('Loading local save…');
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [flying, setFlying] = useState(false);
  const [salvageRun, setSalvageRun] = useState(false);
  const [salvagePending, setSalvagePending] = useState(false);
  const [startingSalvage, setStartingSalvage] = useState(false), [salvageStartError, setSalvageStartError] = useState('');
  const [paused, setPaused] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [audioState, setAudioState] = useState('Choose a preview to check your sound.');
  const [playing, setPlaying] = useState(false);
  const [words, setWords] = useState<Word[]>([]);
  const [assets, setAssets] = useState<AudioAsset[]>([]);
  const [events, setEvents] = useState<PracticeEvent[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [playLogs, setPlayLogs] = useState<PlayLog[]>([]);
  const [sounds, setSounds] = useState<PhonicsItem[]>([]);
  const [availableOverride, setAvailableOverride] = useState<Subject[] | null>(null);
  const [mixedSelection, setMixedSelection] = useState<Subject[] | null>(null);
  const [stars, setStars] = useState(0);
  const [salvage, setSalvage] = useState(0);
  const [ownedParts, setOwnedParts] = useState<string[]>([]);
  const [ownedCosmetics, setOwnedCosmetics] = useState<string[]>([]);
  const [loadout, setLoadout] = useState<Loadout>(() => resolveLoadout(undefined, 0));
  const [progressReady, setProgressReady] = useState(false);
  const [screen, setScreen] = useState<'hangar' | 'builder' | 'parent' | 'preflight' | 'results'>('hangar');
  const [run, setRun] = useState<MissionRun | null>(null);
  const [result, setResult] = useState<MissionSnapshot | null>(null);
  const [resultPreviousParts, setResultPreviousParts] = useState<string[]>([]);
  const [launchError, setLaunchError] = useState('');
  const [launching, setLaunching] = useState(false);
  const [playSession, setPlaySession] = useState<PlaySession>(readPlaySession);
  const safeForCloud = !run && !salvageRun && !flying && !launching && !startingSalvage && !saving;
  latestTimeState.current = { profileId: profile.id, playSessionId: playSession.id, activity: run ? 'mission' : salvageRun ? 'salvage' : 'menu', missionCount: playSession.played };

  function queueTime(deltas: PlayLog[]) {
    if (!deltas.length && !failedTimeWrites.current.length) return;
    trackingWrites.current = trackingWrites.current.then(async () => {
      const pending = [...failedTimeWrites.current.splice(0), ...deltas];
      for (let i = 0; i < pending.length; i++) {
        try {
          const log = await repository.recordPlayTime(pending[i]);
          if (latestTimeState.current.profileId === log.profileId) setPlayLogs(current => [...current.filter(entry => entry.id !== log.id), log]);
        } catch { failedTimeWrites.current.push(...pending.slice(i)); setSaveState('Session time could not be saved. Retrying while this tab stays open.'); break; }
      }
    });
  }

  function updatePlaySession(update: (current: PlaySession) => PlaySession) {
    setPlaySession(current => {
      const next = update(current);
      try { sessionStorage.setItem('wordship-play-session', JSON.stringify(next)); } catch { setSaveState('Temporary arcade progress could not be saved in this tab.'); }
      return next;
    });
  }

  function newPlaySession() {
    const fresh = { id: crypto.randomUUID(), missions: 0, played: 0, completed: [] };
    try { sessionStorage.setItem('wordship-play-session', JSON.stringify(fresh)); } catch { /* In-memory session still works. */ }
    setPlaySession(fresh);
  }

  async function refresh() {
    if (!trackingSuspended.current) queueTime(timeTracker.tick());
    await trackingWrites.current;
    await preferenceWrites.current;
    const saved = await repository.load();
    const [progress, clips, sounds, profileList] = await Promise.all([repository.progress(saved.profile.id), repository.audioAssets(saved.profile.id), repository.phonicsItems(saved.profile.id), repository.listProfiles()]);
    setProfile(saved.profile); setWords(saved.words); setWordCount(saved.words.length);
    setProfiles(profileList); setEvents(progress.events); setSessions(progress.sessions); setPlayLogs(progress.playLogs);
    setStars(progress.inventory.lifetimeStars); setSalvage(progress.inventory.salvage ?? 0); setOwnedParts(progress.inventory.ownedParts ?? []);
    setOwnedCosmetics(progress.inventory.ownedCosmetics ?? []); setAssets(clips);
    setSounds(sounds);
    setLoadout(resolveLoadout(progress.inventory.loadout, progress.inventory.lifetimeStars, progress.inventory.ownedParts,
      progress.inventory.salvage ?? 0, progress.inventory.ownedCosmetics)); setProgressReady(true);
  }

  async function selectProfile(profileId: string) {
    if (!(await repository.listProfiles()).some(entry => entry.id === profileId)) return;
    trackingSuspended.current = true; queueTime(timeTracker.close()); await trackingWrites.current;
    try { setMixedSelection(null); setAvailableOverride(null); repository.activateProfile(profileId); setProgressReady(false); stopFlight(); await refresh(); newPlaySession(); }
    finally { trackingSuspended.current = false; }
  }

  async function createProfile(nickname: string) {
    const created = await repository.createProfile(nickname);
    await refresh(); await selectProfile(created.id);
  }

  async function equip(loadout: Loadout) {
    const inventory = await repository.equipLoadout(loadout, profile.id);
    setStars(inventory.lifetimeStars); setSalvage(inventory.salvage ?? 0); setOwnedParts(inventory.ownedParts ?? []); setOwnedCosmetics(inventory.ownedCosmetics ?? []);
    setLoadout(resolveLoadout(inventory.loadout, inventory.lifetimeStars, inventory.ownedParts, inventory.salvage ?? 0, inventory.ownedCosmetics));
  }

  const enabled = words.filter(word => word.active && word.priority !== 'paused');
  const unready = enabled.filter(word => !audioEligible(word, assets, profile, voices));
  const needsCues = !profile.voiceURI && enabled.some(word => recordingFor(word, assets)) && !profile.cuesReviewed;
  const settings = subjectSettings(profile.subjects), mode = profile.subjectMode ?? 'mixed';
  const composition = missionComposition(profile.missionComposition);
  const configuredMixedSubjects = selectedSubjects('mixed', settings).filter(subject => composition.some(block => block.subject === subject));
  const modeSelection = mode === 'mixed' ? mixedSelection ?? configuredMixedSubjects
    : selectedSubjects(mode, settings).filter(subject => composition.some(block => block.subject === subject));
  const validForMode = mode === 'mixed' ? configuredMixedSubjects : selectedSubjects(mode, settings).filter(subject => composition.some(block => block.subject === subject));
  const selected = (availableOverride ?? modeSelection).filter(subject => validForMode.includes(subject));
  const questionCount = questionSequence(composition, selected).length;
  const spellingQuestions = questionSequence(composition, selected).filter(subject => subject === 'spelling').length;
  const durationEstimate = missionEstimate(questionCount, spellingQuestions, Math.max(1, ...enabled.map(word => word.normalizedText.length)));
  const enabledSounds = sounds.filter(sound => sound.enabled);
  const readiness: Record<Subject, boolean> = {
    words: enabled.length > 0 && unready.length === 0 && !needsCues && (profile.narrationVolume ?? 1) > 0,
    spelling: enabled.length > 0 && unready.length === 0 && (profile.narrationVolume ?? 1) > 0,
    phonics: enabledSounds.length > 0 && enabledSounds.every(sound => soundEligible(sound, assets)) && (profile.narrationVolume ?? 1) > 0,
    math: settings.addition || settings.subtraction,
  };
  const available = selected.filter(subject => readiness[subject]);
  const canLaunch = progressReady && selected.length > 0 && selected.every(subject => readiness[subject]);
  const wordOnly = selected.length === 1 && selected[0] === 'words';
  function chooseMode(mode: SubjectMode) {
    setAvailableOverride(null);
    if (mode === 'mixed') setMixedSelection(configuredMixedSubjects);
    updatePreferences({ subjectMode: mode });
  }
  function toggleMixedSubject(subject: Subject, included: boolean) {
    setAvailableOverride(null);
    const base = selected;
    setMixedSelection(included ? (base.includes(subject) ? base : [...base, subject]) : base.filter(item => item !== subject));
  }

  function openParent() { if (salvagePending) return; stopFlight(); setAvailableOverride(null); setMixedSelection(null); setScreen('parent'); void refresh().catch(() => setSaveState('Could not refresh the parent area. Reload to read saved progress.')); }

  function updatePreferences(patch: Partial<Pick<Profile, 'voiceURI' | 'remoteVoiceConsent' | 'pageSpeech' | 'subjectMode'>>) {
    const owner = profile.id;
    const merge = (value: Profile): Profile => ({ ...value, ...patch,
      pageSpeech: { ...value.pageSpeech, ...patch.pageSpeech } });
    setProfile(merge);
    preferenceWrites.current = preferenceWrites.current.then(() => repository.updatePreferences(patch, owner))
      .catch(() => setSaveState('Could not save voice or page speech. Try your choice again.'));
  }
  const toggleSpeech = (page: SpeechPage, value: boolean) => updatePreferences({ pageSpeech: { [page]: value } });
  const reader = (page: SpeechPage, title: string) => <PageSpeech key={page} page={page} title={title}
    profile={profile} voices={voices} onToggle={toggleSpeech} ready={loaded} />;

  async function launch() {
    if (!canLaunch || launching) return;
    setLaunching(true); setLaunchError('');
    const generation = ++launchGeneration.current;
    let wordAudio: WordAudio | undefined, release: (() => void) | undefined;
    try {
      // Resume during the initiating gesture, before any storage or network await.
      wordAudio = new WordAudio(profile, voices, assets);
      preparingMissionAudio.current = wordAudio;
      const unlocked = wordAudio.unlock();
      void unlocked.catch(() => {}); // Keep an early audio rejection handled while acquiring the tab lock.
      if (!navigator.locks) throw new Error('This browser cannot coordinate local missions. Use a current browser on localhost or HTTPS.');
      release = await new Promise<() => void>((resolve, reject) => {
        void navigator.locks.request('wordship-play', { ifAvailable: true }, async lock => {
          if (!lock) { reject(new Error('A mission is already running in another tab. Finish it there before launching here.')); return; }
          await new Promise<void>(done => resolve(done));
        }).catch(reject);
      });
      preparingMissionRelease.current = release;
      if (generation !== launchGeneration.current) throw new DOMException('Mission launch cancelled.', 'AbortError');
      await unlocked; await preferenceWrites.current; await wordAudio.prepare(selected.includes('words') || selected.includes('spelling') ? enabled : [], selected.includes('words'));
      if (selected.includes('phonics')) await wordAudio.preparePhonics(enabledSounds);
      if (generation !== launchGeneration.current) throw new DOMException('Mission launch cancelled.', 'AbortError');
      const savedProfile = { ...profile, deviceId: profile.deviceId ?? crypto.randomUUID() };
      await repository.saveProfile(savedProfile); setProfile(savedProfile);
      const progress = await repository.progress();
      const outfit = resolveLoadout(progress.inventory.loadout, progress.inventory.lifetimeStars, progress.inventory.ownedParts, progress.inventory.salvage ?? 0, progress.inventory.ownedCosmetics);
      await wordAudio.prepareCombat(canonicalItemId('weapon', outfit.weapon), canonicalItemId('power', outfit.power ?? 'nova'));
      if (generation !== launchGeneration.current) throw new DOMException('Mission launch cancelled.', 'AbortError');
      const mission = new WordMission(enabled, savedProfile, repository, wordAudio, progress.events,
        progress.inventory.lifetimeStars, localDate(new Date(), profile.timezone), crypto.getRandomValues(new Uint32Array(1))[0],
        undefined, undefined, { subjects: selected, settings, phonics: enabledSounds, ability: outfit.power, composition,
          combatBurstMs: Math.min(8000, 3000 + Math.min(5, playSession.missions) * 1000), playSessionId: playSession.id });
      preparingMissionAudio.current = undefined; preparingMissionRelease.current = undefined;
      setRun({ mission, audio: wordAudio, release, profile: savedProfile,
        loadout: outfit });
      updatePlaySession(current => ({ ...current, played: Math.min(10000, current.played + 1) }));
    } catch (error) {
      wordAudio?.dispose(); release?.();
      if (preparingMissionAudio.current === wordAudio) preparingMissionAudio.current = undefined;
      if (preparingMissionRelease.current === release) preparingMissionRelease.current = undefined;
      if (generation === launchGeneration.current && !(error instanceof DOMException && error.name === 'AbortError'))
        setLaunchError(error instanceof Error ? error.message : 'Could not prepare the mission. Try again.');
    } finally { setLaunching(false); }
  }

  function finish(snapshot: MissionSnapshot) {
    if (!run) return;
    updatePlaySession(current => current.completed.includes(run.mission.session.id) || snapshot.completedQuestions === 0 || current.missions >= 500 ? current : {
      ...current, missions: current.missions + 1, completed: [...current.completed, run.mission.session.id],
    });
    run.mission.dispose(); run.audio.dispose(); run.release();
    setResultPreviousParts(ownedParts); setRun(null); setResult(snapshot); setScreen('results');
    void refresh().catch(() => setSaveState('Could not refresh the hangar. Reload to read your saved progress.'));
  }

  useEffect(() => {
    let active = true;
    void refresh().then(() => { if (active) { setSaveState('Local save loaded'); setLoaded(true); } }).catch(() => {
      if (active) { setSaveState('Storage unavailable. Your edits are kept here; retry Save settings.'); setLoaded(true); }
    });
    const refreshVoices = () => { if (active) setVoices(audio.voices()); };
    refreshVoices();
    if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    const interrupt = () => {
      if (!document.hidden) return;
      audioGeneration.current++;
      audio.cancel(); setPlaying(false);
      setAudioState('Sound paused in the background. Preview again when ready.');
    };
    document.addEventListener('visibilitychange', interrupt);
    return () => {
      active = false; audioGeneration.current++; audio.cancel();
      salvageRelease.current?.(); salvageRelease.current = undefined;
      salvageAudio.current?.dispose(); salvageAudio.current = undefined;
      salvageStartGeneration.current++;
      launchGeneration.current++;
      preparingMissionAudio.current?.dispose(); preparingMissionAudio.current = undefined;
      preparingMissionRelease.current?.(); preparingMissionRelease.current = undefined;
      if ('speechSynthesis' in window) speechSynthesis.removeEventListener('voiceschanged', refreshVoices);
      document.removeEventListener('visibilitychange', interrupt);
      // Keep the shared StrictMode repository connection reusable; no active writes are abandoned.
    };
  }, [repository, audio]);

  useEffect(() => {
    if (loaded && !trackingSuspended.current) queueTime(timeTracker.transition(latestTimeState.current));
  }, [loaded, profile.id, playSession.id, playSession.played, Boolean(run), salvageRun]);
  useEffect(() => {
    if (!loaded) return;
    const flush = () => { if (!trackingSuspended.current) queueTime(timeTracker.tick()); };
    const visibility = () => queueTime(timeTracker.setVisible(!document.hidden));
    const close = () => queueTime(timeTracker.close());
    const resume = () => { if (!trackingSuspended.current) queueTime(timeTracker.transition(latestTimeState.current)); };
    visibility();
    const timer = window.setInterval(flush, 1000);
    window.addEventListener('pagehide', close); window.addEventListener('pageshow', resume); document.addEventListener('visibilitychange', visibility);
    return () => { window.clearInterval(timer); window.removeEventListener('pagehide', close); window.removeEventListener('pageshow', resume); document.removeEventListener('visibilitychange', visibility); close(); };
  }, [repository, loaded]);

  async function resetProgress(categories: ResetCategories) {
    const resetsHistory = categories.learningHistory || categories.wordCollection;
    if (resetsHistory) { trackingSuspended.current = true; queueTime(timeTracker.close()); await trackingWrites.current; }
    try { if (failedTimeWrites.current.length) throw new Error('Session time is still waiting to save. Retry the reset once storage is available.'); await repository.resetProfile(categories, profile.id); }
    finally { if (resetsHistory) { newPlaySession(); trackingSuspended.current = false; } }
  }

  async function beforeProfileRestore() {
    trackingSuspended.current = true; queueTime(timeTracker.close()); await trackingWrites.current;
    if (failedTimeWrites.current.length) { afterProfileRestore(); throw new Error('Session time is still waiting to save. Retry the restore once storage is available.'); }
  }
  function afterProfileRestore() { newPlaySession(); trackingSuspended.current = false; }

  useEffect(() => {
    onBridge({ profileId: profile.id, safe: safeForCloud && screen !== 'parent' && screen !== 'builder', canSwitch: safeForCloud, refresh,
      prepareSwitch: async () => {
        if (!safeForCloud) throw new Error('Return to the hangar before changing cloud saves.');
        try { await beforeProfileRestore(); await preferenceWrites.current; }
        finally { trackingSuspended.current = false; queueTime(timeTracker.transition(latestTimeState.current)); }
      } });
  });

  const voice = voices.find(entry => entry.voiceURI === profile.voiceURI);

  async function save() {
    setSaving(true); setSaveState('Saving…');
    try {
      await preferenceWrites.current;
      const existing = await repository.load();
      await repository.saveProfile({
        ...existing.profile, nickname: profile.nickname, voiceURI: profile.voiceURI,
        remoteVoiceConsent: profile.remoteVoiceConsent, sampleReviewed: profile.sampleReviewed,
      });
      setWordCount(existing.words.length);
      setSaveState('Settings saved on this device');
    }
    catch { setSaveState('Could not save. Your edits are still here; try Save settings again.'); }
    finally { setSaving(false); }
  }

  async function preview(kind: 'file' | 'voice') {
    const generation = ++audioGeneration.current;
    setPlaying(true); setAudioState('Playing “class”…');
    try {
      if (kind === 'file') await audio.playSample();
      else if (voice) await audio.speak(voice, profile.remoteVoiceConsent);
      else throw new Error('Choose an available voice first.');
      if (audioGeneration.current === generation) setAudioState('Preview finished. Check that “class” sounded clear.');
    } catch (error) {
      if (audioGeneration.current === generation) setAudioState(error instanceof Error ? error.message : 'Audio unavailable.');
    } finally { if (audioGeneration.current === generation) setPlaying(false); }
  }

  function stopFlight() {
    launchGeneration.current++;
    preparingMissionAudio.current?.dispose(); preparingMissionAudio.current = undefined;
    preparingMissionRelease.current?.(); preparingMissionRelease.current = undefined;
    salvageStartGeneration.current++;
    salvageRelease.current?.(); salvageRelease.current = undefined;
    salvageAudio.current?.dispose(); salvageAudio.current = undefined;
    audioGeneration.current++; audio.cancel(); setPlaying(false);
    setFlying(false); setSalvageRun(false); setPaused(false);
  }

  async function startSalvage() {
    if (startingSalvage || salvageRun) return;
    setStartingSalvage(true); setSalvageStartError('');
    const generation = ++salvageStartGeneration.current;
    let preparedAudio: WordAudio | undefined;
    try {
      preparedAudio = new WordAudio(profile, voices, assets);
      salvageAudio.current = preparedAudio;
      const unlocked = preparedAudio.unlock();
      void unlocked.catch(() => {});
      if (!navigator.locks) throw new Error('Use a current browser on localhost or HTTPS to coordinate local play.');
      salvageRelease.current = await new Promise<() => void>((resolve, reject) => {
        void navigator.locks.request('wordship-play', { ifAvailable: true }, async lock => {
          if (!lock) { reject(new Error('Another tab is playing. Finish that mission or Salvage Run before starting here.')); return; }
          await new Promise<void>(release => resolve(release));
        }).catch(reject);
      });
      if (generation !== salvageStartGeneration.current) throw new DOMException('Salvage launch cancelled.', 'AbortError');
      await unlocked;
      await preparedAudio.prepareCombat(canonicalItemId('weapon', loadout.weapon), canonicalItemId('power', loadout.power ?? 'nova'));
      if (generation !== salvageStartGeneration.current) throw new DOMException('Salvage launch cancelled.', 'AbortError');
      salvageAudio.current = preparedAudio;
      setFlying(false); setPaused(false); setSalvageRun(true);
    } catch (error) {
      preparedAudio?.dispose(); salvageRelease.current?.(); salvageRelease.current = undefined;
      if (salvageAudio.current === preparedAudio) salvageAudio.current = undefined;
      if (generation === salvageStartGeneration.current && !(error instanceof DOMException && error.name === 'AbortError')) setSalvageStartError(error instanceof Error ? error.message : 'Could not start this run.');
    }
    finally { setStartingSalvage(false); }
  }

  async function awardSalvage(id: string) {
    const owner = profile.id;
    try {
      const inventory = await repository.awardSalvage(id, owner);
      if (latestTimeState.current.profileId !== owner) return;
      setSalvage(inventory.salvage ?? 0); setOwnedCosmetics(inventory.ownedCosmetics ?? []);
    } catch (error) { setSaveState('Salvage could not be saved. Retry saving before leaving this run.'); throw error; }
  }

  if (run) return <MissionView run={run} profile={profile} voices={voices} onToggleSpeech={toggleSpeech} onFinished={finish} />;
  if (screen === 'parent') return <div className="app-shell"><div className="parent-page" data-speech-ignore><CloudSyncSettings cloud={cloud} repository={repository} profileId={profile.id} words={words.length} stars={stars} /></div><WordEditor key={profile.id} repository={repository} profile={profile} words={words} assets={assets} sounds={sounds}
    events={events} sessions={sessions} playLogs={playLogs} profiles={profiles} stars={stars} salvage={salvage} voices={voices} onRefresh={refresh}
    onBack={() => setScreen('hangar')} onSelectProfile={selectProfile} onCreateProfile={createProfile}
    onSetCounts={async values => { await repository.setCollectionCounts(values, profile.id); }} onResetProgress={resetProgress}
    cloudOwnerUid={cloud.linkedProfileId === profile.id ? cloud.ownerUid ?? undefined : undefined}
    onBeforeRestore={beforeProfileRestore} onAfterRestore={afterProfileRestore} /></div>;
  if (screen === 'builder') return <div className="builder-shell">{reader('hangar', 'Build your ship')}
    <ShipBuilder loadout={loadout} stars={stars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} ready={progressReady}
      reduced={profile.reducedEffects ?? matchMedia('(prefers-reduced-motion: reduce)').matches} effectsVolume={profile.effectsVolume} onEquip={equip} onBack={() => setScreen('hangar')} />
  </div>;
  if (screen === 'preflight') return <main className="launch-page">
    {reader('preflight', 'Ready to collect?')}
    <p className="eyebrow">{selected.map(subject => subjectNames[subject]).join(' + ')} / {shipName(loadout)} / {mapName(loadout)}</p><h1>Ready to collect?</h1>
    <div className="button-row subject-modes" aria-label="Mission subject"><button className="button secondary" disabled={launching} aria-pressed={mode === 'mixed'} onClick={() => chooseMode('mixed')}>Mixed</button>
      {subjects.map(subject => <button key={subject} className="button secondary" disabled={launching || !settings.enabled[subject] || settings.weights[subject] <= 0 || !composition.some(block => block.subject === subject)} aria-pressed={mode === subject} onClick={() => chooseMode(subject)}>{subjectNames[subject]}</button>)}</div>
    {mode === 'mixed' && <section className="mixed-subject-picker" role="group" aria-labelledby="mixed-subject-heading">
      <div className="mixed-subject-picker-heading"><h2 id="mixed-subject-heading">Choose what to practice</h2>
        <button type="button" className="button secondary mixed-reset" disabled={launching} onClick={() => { setAvailableOverride(null); setMixedSelection(configuredMixedSubjects); }}>Include all</button></div>
      <div className="mixed-subject-options">{subjects.map(subject => {
        const included = selected.includes(subject);
        const hasBlock = composition.some(block => block.subject === subject);
        const permitted = settings.enabled[subject] && settings.weights[subject] > 0 && hasBlock;
        return <label className="mixed-subject-option" key={subject}>
          <input type="checkbox" checked={included} disabled={launching || !permitted} onChange={event => toggleMixedSubject(subject, event.target.checked)} />
          <span>Include {subjectNames[subject]}</span>
        </label>;
      })}</div>
    </section>}
    {selected.includes('words') && <p>Listen for the word. Fly into its pod and hold steady to collect. First introductions show you the word; later visits ask you to find it by listening.</p>}
    <p>{questionCount} questions · {durationEstimate}. Pause or finish whenever you need. Help is always welcome.</p>
    <p>Mission order: {composition.filter(block => selected.includes(block.subject)).map(block => `${block.questions} ${subjectNames[block.subject].toLowerCase()}`).join(' → ')}.</p>
    <p>{selected.some(subject => subject !== 'spelling') ? 'Fly into the matching answer pod to collect it. ' : ''}Lasers turn on for a short drone battle after each completed question.</p>
    {(selected.includes('words') || selected.includes('spelling')) && <><p>{enabled.length} active words · {enabled.length - unready.length} with approved audio</p>
      {unready.length > 0 && <p role="alert">A parent needs to review audio for: {unready.map(word => word.displayText).join(', ')}.</p>}
      {selected.includes('words') && needsCues && <p role="alert">Preview and approve the short mission cues in the parent area’s sound settings.</p>}
      {!enabled.length && <p role="alert">Add or enable at least one word in the parent area.</p>}</>}
    {selected.includes('phonics') && !readiness.phonics && <p role="alert">Sounds needs enabled, previewed and approved phoneme recordings in the parent area. No sound pack is supplied.</p>}
    {selected.includes('math') && <p>Math: addition/subtraction within 0–{settings.mathMax}. Equations remain visible; spoken math is optional.</p>}
    {selected.includes('math') && !readiness.math && <p role="alert">Enable addition or subtraction in the parent area.</p>}
    {selected.includes('spelling') && <p>Spelling: listen, then type the word one letter at a time. Correct letters stay; incorrect letters make a soft error sound. You get 25 seconds to start, then a fresh 15 seconds after each letter press. Replay and pauses stop the clock. A complete word earns one Adventure Star and two extra seconds of drone combat.</p>}
    {!selected.length && mode === 'mixed' && configuredMixedSubjects.length > 0 && <p role="alert">Choose one or more subjects to start a mission.</p>}
    {!selected.length && (mode !== 'mixed' || configuredMixedSubjects.length === 0) && <p role="alert">Add questions for an enabled subject in the parent area.</p>}
    {(profile.narrationVolume ?? 1) === 0 && selected.some(subject => subject !== 'math') && <p role="alert">Turn narration up before playing Words, Sounds or Spelling.</p>}
    {wordOnly && enabled.length === 1 && <p>This is teaching-only practice with one word. Listening recognition needs more choices.</p>}
    {!availableOverride && available.length > 0 && available.length < selected.length && <button className="button secondary" disabled={launching} onClick={() => setAvailableOverride(available)}>Continue with {available.map(subject => subjectNames[subject]).join(' + ')} only</button>}
    <p>{selected.some(subject => subject !== 'spelling') ? profile.precision ? 'Precision controls: tap or click a pod to command your ship. ' : 'Move with WASD, arrow keys, or touch and drag in the flight area. ' : ''}Replay repeats the instruction. Help shows you how.</p>
    <div className="button-row"><button className="button primary" disabled={!canLaunch || launching} onClick={() => void launch()}>{launching ? 'Preparing…' : !selected.length && mode === 'mixed' ? 'Start mixed mission' : wordOnly && enabled.length === 1 ? 'Start teaching practice' : selected.length > 1 ? 'Start mixed mission' : selected[0] === 'math' ? 'Start math mission' : selected[0] === 'phonics' ? 'Start sound mission' : selected[0] === 'spelling' ? 'Start spelling mission' : 'Start word mission'}</button><button className="button secondary" disabled={launching} onClick={() => setScreen('hangar')}>Back to hangar</button><HoldButton onOpen={openParent} /></div>
    {launchError && <p role="alert">{launchError}</p>}
  </main>;
  if (screen === 'results' && result) return <main className="launch-page results-page">
    {reader('results', `Nice collecting${profile.nickname ? `, ${profile.nickname}` : ''}!`)}
    <p className="eyebrow">HOME SAFE / {shipName(loadout)}</p><ModularShip className="result-ship" loadout={loadout} label={`Your ${shipName(loadout)} ship`} /><h1>Nice collecting{profile.nickname ? `, ${profile.nickname}` : ''}!</h1>
    <p className="earned-stars">✦ {result.stars} Adventure Stars</p><p>Your upgrades are safe. You have {result.lifetimeStars} lifetime Adventure Stars.</p>
    {earnedRewards(result.lifetimeStars - result.stars, result.lifetimeStars, resultPreviousParts).map(reward =>
      <p className="unlock-reveal" key={reward.stars}><span aria-hidden="true">{reward.icon}</span> Unlocked: {reward.name}! Try it in your hangar.</p>)}
    <ProgressRail stars={result.lifetimeStars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} loadout={loadout} />
    <div className="button-row"><button className="button primary" onClick={() => setScreen('hangar')}>Done · Back to hangar</button><button className="button secondary" onClick={() => setScreen('preflight')}>Play again</button></div>
  </main>;

  return <div className="app-shell">
    {reader(flying ? 'flight' : 'hangar', flying ? `Flight check. Meet your ${shipName(loadout)}.` : 'WordShip. A little practice. A big adventure.')}
    <header className="masthead">
      <a className="brand" href="#main"><span className="brand-mark" aria-hidden="true">✦</span><span>WORD<span>SHIP</span><small>ARCADE LEARNING</small></span></a>
      <div className="pilot-identity"><ProfileImage avatar={profile.avatar} profileId={profile.id} label={`${profile.nickname || 'Current pilot'} profile image`} /><span>{profile.nickname || 'Pilot'}<small>{mode === 'mixed' ? 'MIXED' : subjectNames[mode].toUpperCase()} / {shipName(loadout).toUpperCase()}</small></span></div>
    </header>
    {!flying && !salvageRun && loaded && progressReady && <div className="cloud-menu-status" role="status" data-speech-ignore>{cloud.ownerUid && cloud.linkedProfileId !== profile.id ? 'Saved on this device' : cloud.childStatus}</div>}
    <main id="main" className="deck-layout">
      <section className="briefing">
        <p className="eyebrow"><span className="status-dot" /> ALL PILOTS WELCOME</p>
        <h1>A little practice.<br /><em>A big adventure.</em></h1>
        <p className="intro">Listen. Collect. Light up the stars. Your next word adventure starts here.</p>
        <div className="launch-card mission-launch"><span className="eyebrow">{mode === 'mixed' ? 'MIXED' : subjectNames[mode].toUpperCase()} / {questionCount} QUESTIONS</span><h2>Let’s go, pilot.</h2><p>{mode === 'spelling' ? 'Listen and type your words. Power your ship. Bring every part home.' : 'Collect answer pods. Power your ship. Bring every part home.'}</p><button className="button primary" disabled={!loaded || !progressReady || salvagePending} onClick={() => { stopFlight(); setScreen('preflight'); }}>Play mission <span aria-hidden="true">↗</span></button><ProgressRail stars={stars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} loadout={loadout} /><HoldButton onOpen={openParent} /></div>
        <div className="launch-card">
          <span className="eyebrow">01 / FLIGHT CHECK</span>
          <h2>Meet your {shipName(loadout)}</h2>
          <p>Fly with WASD or arrow keys. On a phone, touch and drag anywhere in the flight area.</p>
          <div className="controls-legend"><kbd>W A S D</kbd><span>or</span><kbd>↑ ← ↓ →</kbd><span>or drag</span></div>
          {!flying && !salvageRun ? <button className="button primary" disabled={!loaded || startingSalvage} onClick={() => { setFlying(true); setPaused(false); }}>Launch flight check <span aria-hidden="true">↗</span></button>
            : <p className="flight-notice">{salvageRun ? 'Shoot the alien ships to collect Salvage.' : 'Flight check is running. Use the controls beneath the flight area to pause or finish.'}</p>}
          <p className="fine-print">An untimed flight check for trying the controls.</p>
        </div>
        <section className="setup-card" aria-labelledby="sound-heading">
          <span className="eyebrow">02 / SOUND CHECK</span>
          <h2 id="sound-heading">Listen before launch</h2>
          <p>Our saved sample says “class.” It was made with a Windows speech voice and needs your review.</p>
          <button className="button secondary" disabled={playing} onClick={() => void preview('file')}>▶ Play saved sample</button>
          <label className="check-label"><input type="checkbox" checked={profile.sampleReviewed} onChange={event => setProfile({ ...profile, sampleReviewed: event.target.checked })} />I listened and the sample is clear.</label>
          <label className="field-label" htmlFor="voice">Device voice</label>
          <select id="voice" value={profile.voiceURI} disabled={!loaded} onChange={event => updatePreferences({ voiceURI: event.target.value })}>
            <option value="">Use approved recordings for words</option>
            {voices.map(entry => <option key={entry.voiceURI} value={entry.voiceURI}>{entry.name} ({entry.localService ? 'local' : 'remote'})</option>)}
          </select>
          <p className="fine-print">Your choice saves automatically and speaks throughout the game. With recordings selected, page reading uses an available local English voice.</p>
          <label className="check-label"><input type="checkbox" disabled={!loaded} checked={profile.remoteVoiceConsent} onChange={event => updatePreferences({ remoteVoiceConsent: event.target.checked })} />Allow a remote device voice to process preview text and game narration.</label>
          <button className="button secondary" disabled={playing || !voice || (!voice.localService && !profile.remoteVoiceConsent)} onClick={() => void preview('voice')}>▶ Preview device voice</button>
          <p className="feedback" role="status">{audioState}</p>
          <p className="fine-print">Voice availability varies by device. Offline speech still needs a device test.</p>
        </section>
        <section className="setup-card" aria-labelledby="save-heading">
          <span className="eyebrow">03 / YOUR HANGAR</span>
          <h2 id="save-heading">Make yourself at home</h2>
          <label className="field-label" htmlFor="nickname">Pilot nickname (optional)</label>
          <input id="nickname" maxLength={30} placeholder="Your pilot name" value={profile.nickname} disabled={!loaded || saving} onChange={event => setProfile({ ...profile, nickname: event.target.value })} />
          <button className="button secondary" disabled={!loaded || saving} onClick={() => void save()}>Save settings</button>
          <p className="feedback" role="status">{saveState}</p>
          <p className="fine-print">{wordCount} words saved in this browser. {cloud.ownerUid ? 'Cloud sync keeps a separate save for this account.' : 'Connect Google in the Parent area to sync this pilot.'}</p>
        </section>
        {!flying && !salvageRun && <PwaSettings canUpdate={screen === 'hangar' && safeForCloud} />}
      </section>
      <aside className="visual-deck" aria-label="Ship flight preview">
        <div className="deck-heading"><span><span className="status-dot" /> {mapName(loadout).toUpperCase()}</span><span>{shipName(loadout).toUpperCase()}</span></div>
        {flying || salvageRun ? <FlightDeck loadout={loadout} audio={salvageAudio.current} reduced={profile.reducedEffects ?? matchMedia('(prefers-reduced-motion: reduce)').matches} paused={paused || playing} onPause={() => setPaused(true)} salvageMode={salvageRun} salvageCount={salvage} onSalvage={awardSalvage} onSavingChange={setSalvagePending} /> : <div className="hangar-preview">
          <MapPreview id={loadout.map} />
          <div className="planet" /><div className="orbit" />
          <div className="scout-illustration" aria-hidden="true"><TrailPreview id={loadout.trail} reduced={profile.reducedEffects ?? matchMedia('(prefers-reduced-motion: reduce)').matches} /><ModularShip loadout={loadout} /></div>
          <div className="hangar-title"><span className="eyebrow">YOUR EQUIPPED SHIP</span><strong>The {shipName(loadout)}</strong><span>Every part you earn stays yours.</span></div>
        </div>}
        <div className="deck-footer">{flying || salvageRun
          ? <div className="button-row"><button className="button primary" onClick={() => setPaused(value => !value)}>{paused ? 'Resume flight' : 'Pause flight'}</button><button className="button secondary" disabled={salvagePending} onClick={stopFlight}>Finish {salvageRun ? 'salvage run' : 'check'}</button></div>
          : <><span>MOVE · LISTEN · EXPLORE</span><span>✦</span></>}
        </div>
        {!flying && !salvageRun && <><section className="session-progress" aria-label="This play session's mission progress"><div><strong>THIS PLAY SESSION</strong><span>{playSession.missions} learning missions played</span><span>Battle length grows with missions played.</span></div><progress aria-label="Progress toward longer post-answer battles" value={playSession.missions} max={5} /><button className="button secondary" onClick={newPlaySession}>New play session</button>
          <p>{salvage} Salvage collected. Shoot alien ships between missions to unlock ship cosmetics. Next: {nextCosmetic(salvage, ownedCosmetics)?.name ?? 'all cosmetics collected'}.</p>
          <div className="button-row"><button className="button secondary" disabled={!loaded || startingSalvage} onClick={() => void startSalvage()}>{startingSalvage ? 'Preparing Salvage Run…' : 'Play Salvage Run'}</button><button className="button secondary" disabled={startingSalvage} onClick={() => setScreen('builder')}>Build your ship</button></div>{salvageStartError && <p role="alert">{salvageStartError}</p>}</section></>}
      </aside>
    </main>
    <footer className="site-footer"><span>WORDSHIP / A FAMILY ARCADE ADVENTURE</span><span>Built for practice. Made for play.</span></footer>
  </div>;
}
