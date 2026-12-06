import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlightDeck } from '../game/FlightDeck';
import { MobilePlayLockSettings, useMobilePlayLock } from '../platform/MobilePlayLock';
import { AudioPreview } from '../audio/preview';
import { IndexedDBProfileRepository, newProfile, localDate, type Profile, type Word, type ResetCategories } from '../storage/repository';
import { WordAudio, libraryClipFor } from '../audio/words';
import { missionClips, warmVoiceCache } from '../audio/voiceLibrary';
import { WordMission, type MissionSnapshot } from '../learning/mission';
import type { AudioAsset, PlayLog, PracticeEvent, Session } from '../learning/records';
import { MissionView, type MissionRun } from '../game/MissionView';
import { WordEditor } from '../parent/WordEditor';
import { HoldButton } from './HoldButton';
import { PageSpeech, type SpeechPage } from '../audio/PageSpeech';
import { canonicalItemId, earnedRewards, mapName, resolveLoadout, shipName, type Loadout } from '../learning/progression';
import { ProgressRail, ShipBuilder } from './ShipBuilder';
import { MapPreview, ModularShip } from '../expansion/ModularShip';
import { TrailPreview } from './PartPreview';
import { combatBurstDuration, missionComposition, missionEstimate, questionSequence, selectedSubjects, subjectNames, subjectSettings, subjects, type Subject, type SubjectMode } from '../learning/subjects';
import type { PhonicsItem } from '../learning/challenges';
import { readinessMessage, subjectReadiness } from '../learning/readiness';
import { ProfileImage } from '../profiles/ProfileImage';
import './preflight.css';
import { PlayTimeTracker, type PlayTimeState } from '../platform/playTime';
import { PwaSettings } from '../platform/pwa/PwaSettings';
import { CloudSyncSettings } from '../parent/CloudSyncSettings';
import type { CloudUi, AppCloudBridge } from './CloudApp';
import { UiIcon } from './UiIcon';
import './child-shell.css';
import { previousRoute, routeFromHistory, routeState, type ChildRoute } from '../platform/navigation/browserNavigation';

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
  const playLock = useMobilePlayLock();
  const lockRef = useRef(playLock); lockRef.current = playLock;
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
  const [systemReduced, setSystemReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReduced(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const reducedEffects = systemReduced || Boolean(profile.reducedEffects);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [wordCount, setWordCount] = useState(0);
  const [saveState, setSaveState] = useState('Loading local save…');
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [flying, setFlying] = useState(false);
  const [salvageRun, setSalvageRun] = useState(false);
  const [salvagePending, setSalvagePending] = useState(false);
  const [salvageFailed, setSalvageFailed] = useState(false);
  const salvageFailedIds = useRef(new Set<string>());
  const [startingSalvage, setStartingSalvage] = useState(false), [salvageStartError, setSalvageStartError] = useState('');
  const [paused, setPaused] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const voice = voices.find(entry => entry.voiceURI === profile.voiceURI);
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
  const [screen, setScreen] = useState<ChildRoute>('hangar');
  const [parentSection, setParentSection] = useState<string | null>(null);
  const screenRef = useRef<ChildRoute>(screen);
  const navigationBusy = useRef(false);
  const reportNavigationBusy = useCallback((busy: boolean) => { navigationBusy.current = busy; }, []);
  const runRef = useRef<MissionRun | null>(null);
  const flightRef = useRef({ flying: false, salvageRun: false, startingSalvage: false, salvagePending: false });
  const launchingRef = useRef(false);
  const returningFromParentForward = useRef(false);
  function navigateScreen(next: ChildRoute) {
    if (playLock.locked && (next === 'parent' || next === 'appsettings')) { playLock.requestUnlock(); return; }
    if (screenRef.current === 'parent' && navigationBusy.current && next !== 'parent') return;
    if (next !== screenRef.current) {
      const state = routeState(next);
      if (screenRef.current === 'hangar') window.history.pushState(state, '', window.location.href);
      else window.history.replaceState(state, '', window.location.href);
    }
    screenRef.current = next; setScreen(next);
  }
  function navigateBack() {
    if (screenRef.current === 'hangar' || (screenRef.current === 'parent' && navigationBusy.current)) return;
    window.history.back();
  }

  useEffect(() => {
    // Relaunches and updates retain the established hangar entry behavior.
    // Do not restore a Parent route or an in-memory result without its state.
    window.history.replaceState(routeState('hangar'), '', window.location.href);
    const onPopState = (event: PopStateEvent) => {
      if (returningFromParentForward.current) { returningFromParentForward.current = false; return; }
      const target = routeFromHistory(event.state);
      const current = screenRef.current;
      const mission = runRef.current;
      const flight = flightRef.current;
      if (launchingRef.current || flight.startingSalvage) stopFlight();
      if (mission) {
        mission.mission.pause('user', true);
        window.history.pushState(routeState(current), '', window.location.href);
        return;
      }
      if (flight.flying || flight.salvageRun) {
        if (flight.salvagePending) {
          window.history.pushState(routeState(current), '', window.location.href);
          return;
        }
        setPaused(true);
        window.history.pushState(routeState(current), '', window.location.href);
        return;
      }
      if (current === 'parent' && navigationBusy.current && target !== 'parent') {
        window.history.pushState(routeState('parent'), '', window.location.href);
        return;
      }
      if (target === 'appsettings' && lockRef.current.locked) {
        lockRef.current.requestUnlock(); window.history.pushState(routeState(current), '', window.location.href); return;
      }
      if (target === 'parent') {
        // Forward must never grant the three-second Parent hold.
        returningFromParentForward.current = true;
        window.history.back();
        return;
      }
      if (current === 'hangar' && target === 'hangar') {
        // Reloading a gated page or applying an update may leave a second
        // hangar entry. Skip it so Back still reaches the preceding site.
        window.history.back(); return;
      }
      if (target && current !== 'hangar' && target !== 'hangar') {
        // Browser Back follows the same logical parent as the visible Back control.
        const parent = previousRoute(current);
        window.history.replaceState(routeState(parent), '', window.location.href);
        screenRef.current = parent; setScreen(parent);
        return;
      }
      if (target) { screenRef.current = target; setScreen(target); }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [run, setRun] = useState<MissionRun | null>(null);
  screenRef.current = screen; runRef.current = run;
  flightRef.current = { flying, salvageRun, startingSalvage, salvagePending: salvagePending || salvageFailed };
  const [result, setResult] = useState<MissionSnapshot | null>(null);
  const [resultRewardPage, setResultRewardPage] = useState(0);
  const [resultPreviousParts, setResultPreviousParts] = useState<string[]>([]);
  const [launchError, setLaunchError] = useState('');
  const [launching, setLaunching] = useState(false);
  launchingRef.current = launching;
  const [playSession, setPlaySession] = useState<PlaySession>(readPlaySession);
  const idleForUpdate = !run && !salvageRun && !flying && !launching && !startingSalvage && !saving;
  const safeForCloud = loaded && progressReady && idleForUpdate;
  latestTimeState.current = { profileId: profile.id, playSessionId: playSession.id, activity: screen === 'parent' ? 'parent' : run ? 'mission' : salvageRun ? 'salvage' : 'menu', missionCount: playSession.played };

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
  const settings = subjectSettings(profile.subjects), mode = profile.subjectMode ?? 'mixed';
  // Keep the narrator clips this pilot will hear available offline.
  const voiceClipKey = loaded ? [settings.addition || settings.subtraction, ...enabled.map(word => libraryClipFor(word) ?? '')].join('|') : '';
  useEffect(() => {
    if (!voiceClipKey) return;
    const [math, ...clips] = voiceClipKey.split('|');
    const timer = setTimeout(() => warmVoiceCache([...missionClips(math === 'true'), ...clips.filter(Boolean)]), 3000);
    return () => clearTimeout(timer);
  }, [voiceClipKey]);
  const composition = missionComposition(profile.missionComposition);
  const configuredMixedSubjects = selectedSubjects('mixed', settings).filter(subject => composition.some(block => block.subject === subject));
  const modeSelection = mode === 'mixed' ? mixedSelection ?? configuredMixedSubjects
    : selectedSubjects(mode, settings).filter(subject => composition.some(block => block.subject === subject));
  const validForMode = mode === 'mixed' ? configuredMixedSubjects : selectedSubjects(mode, settings).filter(subject => composition.some(block => block.subject === subject));
  const selected = (availableOverride ?? modeSelection).filter(subject => validForMode.includes(subject));
  const invalidMixedSubjects = mode === 'mixed' && mixedSelection
    ? mixedSelection.filter(subject => !validForMode.includes(subject)) : [];
  const questionCount = questionSequence(composition, selected).length;
  const spellingQuestions = questionSequence(composition, selected).filter(subject => subject === 'spelling').length;
  const durationEstimate = missionEstimate(questionCount, spellingQuestions, Math.max(1, ...enabled.map(word => word.normalizedText.length)));
  const enabledSounds = sounds.filter(sound => sound.enabled);
  const readiness = Object.fromEntries(subjects.map(subject => [subject,
    subjectReadiness(subject, words, sounds, assets, profile, voices, profile.subjects)])) as Record<Subject, ReturnType<typeof subjectReadiness>>;
  const available = selected.filter(subject => readiness[subject].ready);
  const canLaunch = progressReady && selected.length > 0 && invalidMixedSubjects.length === 0 && selected.every(subject => readiness[subject].ready);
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

  function openParent() { if (playLock.locked) { playLock.requestUnlock(); return; } if (salvagePending || salvageFailed) return; stopFlight(); setAvailableOverride(null); setMixedSelection(null); setParentSection(null); navigateScreen('parent'); void refresh().catch(() => setSaveState('Could not refresh the parent area. Reload to read saved progress.')); }

  function updatePreferences(patch: Partial<Pick<Profile, 'voiceURI' | 'remoteVoiceConsent' | 'pageSpeech' | 'subjectMode'>>) {
    const owner = profile.id;
    const merge = (value: Profile): Profile => ({ ...value, ...patch,
      pageSpeech: { ...value.pageSpeech, ...patch.pageSpeech } });
    setProfile(merge);
    preferenceWrites.current = preferenceWrites.current.then(() => repository.updatePreferences(patch, owner))
      .catch(() => setSaveState('Could not save voice or page speech. Try your choice again.'));
  }
  const toggleSpeech = (page: SpeechPage, value: boolean) => updatePreferences({ pageSpeech: { [page]: value } });
  const reader = (page: SpeechPage, title: string, compact = false) => <PageSpeech key={page} page={page} title={title}
    profile={profile} voices={voices} onToggle={toggleSpeech} ready={loaded} compact={compact} />;

  const deviceSettings = <div className="parent-device-settings" data-speech-ignore>
    <section className="setup-card" aria-labelledby="sound-heading">
      <h2 id="sound-heading">Listen before launch</h2>
      <p>WordShip’s narrator says over 1,500 early-reader words, every mission instruction and every math question, and sounds the same on every device.</p>
      <button className="button secondary" disabled={playing} onClick={() => void preview('file')}>▶ Play narrator sample</button>
      <label className="field-label" htmlFor="voice">Backup device voice</label>
      <select id="voice" value={profile.voiceURI} disabled={!loaded} onChange={event => updatePreferences({ voiceURI: event.target.value })}>
        <option value="">Automatic (a local English voice)</option>
        {voices.map(entry => <option key={entry.voiceURI} value={entry.voiceURI}>{entry.name} ({entry.localService ? 'local' : 'remote'})</option>)}
      </select>
      <p className="fine-print">The device voice only says added words that are not in the narrator’s library, and screen labels the narrator has no clip for. Your choice saves automatically; a voice this device lacks falls back to a local one.</p>
      <label className="check-label"><input type="checkbox" disabled={!loaded} checked={profile.remoteVoiceConsent} onChange={event => updatePreferences({ remoteVoiceConsent: event.target.checked })} />Allow a remote device voice to process preview text and game narration.</label>
      <button className="button secondary" disabled={playing || !voice || (!voice.localService && !profile.remoteVoiceConsent)} onClick={() => void preview('voice')}>▶ Preview device voice</button>
      <p className="feedback" role="status">{audioState}</p>
      <p className="fine-print">Voice availability varies by device. Offline speech still needs a device test.</p>
    </section>
    <section className="setup-card" aria-labelledby="save-heading">
      <h2 id="save-heading">Pilot settings</h2>
      <label className="field-label" htmlFor="nickname">Pilot nickname (optional)</label>
      <input id="nickname" maxLength={30} placeholder="Your pilot name" value={profile.nickname} disabled={!loaded || saving} onChange={event => setProfile({ ...profile, nickname: event.target.value })} />
      <button className="button secondary" disabled={!loaded || saving} onClick={() => void save()}>Save settings</button>
      <p className="feedback" role="status">{saveState}</p>
      <p className="fine-print">{wordCount} words saved in this browser. {cloud.ownerUid ? 'Cloud sync keeps a separate save for this account.' : 'Connect Google in the Parent area to sync this pilot.'}</p>
      <button className="button secondary" onClick={newPlaySession}>New play session</button>
    </section>
  </div>;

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
          combatBurstMs: combatBurstDuration(playSession.missions), playSessionId: playSession.id });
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
    setResultPreviousParts(ownedParts); setResultRewardPage(0); setRun(null); setResult(snapshot); navigateScreen('results');
    void refresh().catch(() => setSaveState('Could not refresh the hangar. Reload to read your saved progress.'));
  }

  useEffect(() => {
    let active = true;
    setLoaded(false); setLoadError(false); setSaveState('Loading local save…');
    void refresh().then(() => { if (active) { setSaveState('Local save loaded'); setLoaded(true); } }).catch(() => {
      if (active) { setSaveState('Your saved game could not be opened. Try loading it again.'); setLoadError(true); }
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
  }, [repository, audio, loadAttempt]);

  useEffect(() => {
    if (loaded && !trackingSuspended.current) queueTime(timeTracker.transition(latestTimeState.current));
  }, [loaded, profile.id, playSession.id, playSession.played, Boolean(run), salvageRun, screen]);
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
      if (kind === 'file') await audio.say('class', undefined, false, profile.narrationVolume ?? 1);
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
      if (latestTimeState.current.profileId !== owner) return inventory.salvage ?? 0;
      salvageFailedIds.current.delete(id); setSalvageFailed(salvageFailedIds.current.size > 0);
      setSalvage(inventory.salvage ?? 0); setOwnedCosmetics(inventory.ownedCosmetics ?? []);
      return inventory.salvage ?? 0;
    } catch (error) { salvageFailedIds.current.add(id); setSalvageFailed(true); setSaveState('Salvage could not be saved. Retry saving before leaving this run.'); throw error; }
  }

  if (!loaded && loadError && screen === 'appsettings') return <main className="child-screen app-settings-screen">
    <header className="child-toolbar"><button className="icon-button" aria-label="Back to save recovery" onClick={navigateBack}><UiIcon name="back" /></button><strong>App</strong></header>
    <section className="app-settings-content"><PwaSettings canUpdate={idleForUpdate} compact /></section>
  </main>;
  if (!loaded) return <main className="child-screen storage-loading-screen" aria-busy={!loadError}>
    <section className="storage-loading-content" role={loadError ? 'alert' : 'status'}>
      <UiIcon name={loadError ? 'help' : 'flight'} size={64} />
      <h1>{loadError ? 'Save unavailable' : 'Loading your ship…'}</h1>
      {loadError && <><p>Your saved game could not be opened.</p><button className="button primary" aria-label="Retry loading save" onClick={() => setLoadAttempt(value => value + 1)}><UiIcon name="replay" />Try again</button><button className="icon-button" aria-label="App settings" onClick={() => navigateScreen('appsettings')}><UiIcon name="settings" /></button></>}
    </section>
  </main>;
  if (run) return <MissionView run={run} profile={profile} voices={voices} onToggleSpeech={toggleSpeech} onFinished={finish} salvageCount={salvage} onSalvage={awardSalvage} />;
  if (screen === 'parent') return <div className="app-shell"><WordEditor key={profile.id} repository={repository} profile={profile} words={words} assets={assets} sounds={sounds}
    section={parentSection} onSelectSection={setParentSection}
    events={events} sessions={sessions} playLogs={playLogs} profiles={profiles} stars={stars} salvage={salvage} voices={voices} onRefresh={refresh}
    ownedParts={ownedParts} onBack={navigateBack} onNavigationBusyChange={reportNavigationBusy} onSelectProfile={selectProfile} onCreateProfile={createProfile}
    onSetCounts={async values => { await repository.setCollectionCounts(values, profile.id); }} onResetProgress={resetProgress}
    cloudOwnerUid={cloud.linkedProfileId === profile.id ? cloud.ownerUid ?? undefined : undefined}
    onBeforeRestore={beforeProfileRestore} onAfterRestore={afterProfileRestore} deviceSettings={<>{deviceSettings}<MobilePlayLockSettings canLock={idleForUpdate && !navigationBusy.current} onLocked={() => navigateScreen('hangar')} /></>}
    cloudSettings={<CloudSyncSettings cloud={cloud} repository={repository} profileId={profile.id} words={words.length} stars={stars} />} /></div>;
  if (screen === 'preflight') return <main className="child-screen preflight-screen">
    <header className="child-toolbar"><button className="icon-button" aria-label="Back to hangar" onClick={() => { stopFlight(); navigateBack(); }}><UiIcon name="home" /></button><strong>Ready?</strong><div className="toolbar-actions">{reader('preflight', 'Ready to collect?', true)}<HoldButton compact onOpen={openParent} /></div></header>
    <section className="preflight-content" aria-label="Choose mission subjects">
      <h1 className="sr-only">Ready to collect?</h1>
      <div className="subject-tiles" role="group" aria-label="Mission subject">
        <button type="button" className="subject-tile" disabled={launching} aria-pressed={mode === 'mixed'} onClick={() => chooseMode('mixed')}><UiIcon name="collection" size={30} /><span>Mixed</span></button>
        {subjects.map(subject => {
          const permitted = settings.enabled[subject] && settings.weights[subject] > 0 && composition.some(block => block.subject === subject);
          const icon = subject === 'words' ? 'words' : subject === 'phonics' ? 'phonics' : subject === 'math' ? 'math' : 'spelling';
          return <button key={subject} type="button" className="subject-tile" disabled={launching || !permitted} aria-pressed={mode === subject} onClick={() => chooseMode(subject)}><UiIcon name={icon} size={30} /><span>{subjectNames[subject]}</span></button>;
        })}
      </div>
      {mode === 'mixed' && <section className="mixed-picker-compact" role="group" aria-label="Choose what to practice">
        {subjects.map(subject => {
          const permitted = settings.enabled[subject] && settings.weights[subject] > 0 && composition.some(block => block.subject === subject);
          const icon = subject === 'words' ? 'words' : subject === 'phonics' ? 'phonics' : subject === 'math' ? 'math' : 'spelling';
          return <label key={subject} className={`mixed-chip${selected.includes(subject) ? ' is-selected' : ''}${!permitted ? ' is-disabled' : ''}`}>
            <input type="checkbox" aria-label={`Include ${subjectNames[subject]}`} checked={selected.includes(subject)} disabled={launching || !permitted} onChange={event => toggleMixedSubject(subject, event.target.checked)} />
            <UiIcon name={icon} size={22} /><span>{subjectNames[subject]}</span>
          </label>;
        })}
        <button type="button" className="button secondary reset-subjects" disabled={launching} onClick={() => { setAvailableOverride(null); setMixedSelection(configuredMixedSubjects); }}>All</button>
      </section>}
      <div className="mission-summary">
        <span><strong>{questionCount} questions</strong></span><span><strong>{durationEstimate}</strong></span>
        <div className="mission-order" aria-label="Question order"><span className="sr-only">Mission order: {composition.filter(block => selected.includes(block.subject)).map(block => `${block.questions} ${subjectNames[block.subject].toLowerCase()}`).join(' → ')}.</span>{selected.map(subject => <span key={subject}><UiIcon name={subject === 'phonics' ? 'phonics' : subject} size={20} />{composition.filter(block => block.subject === subject).reduce((sum, block) => sum + block.questions, 0)}</span>)}</div>
      </div>
      {(selected.some(subject => !readiness[subject].ready) || invalidMixedSubjects.length > 0) && <p className="preflight-alert" role="alert">
        <UiIcon name="parent" size={18} /> Parent review needed.
        <span className="sr-only">{selected.filter(subject => !readiness[subject].ready).map(subject => readinessMessage(subject, readiness[subject])).join(' ')}
          {selected.filter(subject => !readiness[subject].ready).flatMap(subject => readiness[subject].words).length > 0
            ? ` Words needing review: ${[...new Set(selected.filter(subject => !readiness[subject].ready).flatMap(subject => readiness[subject].words.map(word => word.displayText)))].join(', ')}.` : ''}
          {invalidMixedSubjects.length > 0 ? ` Mission setup changed for ${invalidMixedSubjects.map(subject => subjectNames[subject]).join(' and ')}. Ask a parent to review the subject order.` : ''}
          Hold Parent area for 3 seconds to review these requirements.
        </span>
      </p>}
      {!selected.length && <p className="preflight-alert" role="alert">Choose a subject, or ask a parent to set up questions.</p>}
      {wordOnly && enabled.length === 1 && <p className="preflight-note">Teaching practice · one word</p>}
      {!availableOverride && available.length > 0 && available.length < selected.length && <button className="button secondary" aria-label={`Continue with ${available.map(subject => subjectNames[subject]).join(' + ')} only`} disabled={launching} onClick={() => setAvailableOverride(available)}>Continue with ready subjects</button>}
      <p className="preflight-note sr-only">{selected.some(subject => subject !== 'spelling') ? profile.precision ? 'Tap a pod to steer.' : 'Use touch and drag or the arrow keys.' : 'Listen and type each word.'} Pause or finish whenever you need.</p>
    </section>
    <footer className="child-bottom-actions"><button className="button primary launch-button" aria-label={launching ? 'Preparing mission' : wordOnly && enabled.length === 1 ? 'Start teaching practice' : selected.length > 1 || (!selected.length && mode === 'mixed') ? 'Start mixed mission' : selected[0] === 'math' ? 'Start math mission' : selected[0] === 'phonics' ? 'Start sound mission' : selected[0] === 'spelling' ? 'Start spelling mission' : 'Start word mission'} disabled={!canLaunch || launching} onClick={() => void launch()}><UiIcon name="play" size={30} />{launching ? 'Preparing…' : 'Start mission'}</button>{launchError && <p role="alert">{launchError}</p>}</footer>
  </main>;
  if (screen === 'results' && result) return <main className="child-screen results-screen">
    <header className="child-toolbar"><button className="icon-button" aria-label="Back to hangar" onClick={navigateBack}><UiIcon name="home" /></button><strong>Mission complete</strong><div className="toolbar-actions">{reader('results', `Nice collecting${profile.nickname ? `, ${profile.nickname}` : ''}!`, true)}<HoldButton compact onOpen={openParent} /></div></header>
    <div className="result-hero"><div className="result-ship-frame"><MapPreview id={loadout.map} /><ModularShip className="result-ship" loadout={loadout} label={`Your ${shipName(loadout)} ship`} /></div><h1>Nice collecting{profile.nickname ? `, ${profile.nickname}` : ''}!</h1><p className="earned-stars"><UiIcon name="star" size={26} /> {result.stars} Adventure Stars</p><p className="result-balance">{result.lifetimeStars} total Adventure Stars</p></div>
    {(() => { const rewards = earnedRewards(result.lifetimeStars - result.stars, result.lifetimeStars, resultPreviousParts), pageSize = 2, pageCount = Math.max(1, Math.ceil(rewards.length / pageSize));
      return <div className="result-reward-pager"><div className="result-rewards">{rewards.slice(resultRewardPage * pageSize, (resultRewardPage + 1) * pageSize).map(reward => <p className="unlock-reveal" key={reward.stars}><span aria-hidden="true">{reward.icon}</span> Unlocked: {reward.name}!</p>)}</div>{pageCount > 1 && <div className="reward-page-controls"><button className="button secondary" disabled={resultRewardPage === 0} aria-label="Previous unlocks" onClick={() => setResultRewardPage(value => Math.max(0, value - 1))}><UiIcon name="previous" size={18} />Previous</button><span>{resultRewardPage + 1} / {pageCount}</span><button className="button secondary" disabled={resultRewardPage >= pageCount - 1} aria-label="Next unlocks" onClick={() => setResultRewardPage(value => Math.min(pageCount - 1, value + 1))}>Next<UiIcon name="next" size={18} /></button></div>}</div>;
    })()}
    <ProgressRail stars={result.lifetimeStars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} loadout={loadout} reduced={reducedEffects} compact />
    <footer className="child-bottom-actions"><button className="button secondary" onClick={navigateBack}>Done · Back to hangar</button><button className="button primary" onClick={() => navigateScreen('preflight')}>Play again</button></footer>
  </main>;

  const childHeader = (title: string) => <header className="child-toolbar"><button className="icon-button" aria-label="Back to hangar" disabled={salvagePending || salvageFailed} onClick={() => { if (salvagePending || salvageFailed) return; stopFlight(); navigateBack(); }}><UiIcon name="home" /></button><strong>{title}</strong><div className="toolbar-actions">{reader(screen === 'activities' ? 'flight' : 'hangar', title, true)}<button className="icon-button" aria-label="App settings" disabled={salvagePending || salvageFailed || flying || salvageRun} onClick={() => { if (startingSalvage) stopFlight(); navigateScreen('appsettings'); }}><UiIcon name="settings" /></button><HoldButton compact onOpen={openParent} /></div></header>;
  if (screen === 'builder') return <div className="builder-shell">{reader('hangar', 'Build your ship', true)}
    <ShipBuilder loadout={loadout} stars={stars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} ready={progressReady}
      reduced={reducedEffects} effectsVolume={profile.effectsVolume} onEquip={equip} onBack={navigateBack} />
  </div>;
  if (screen === 'activities') return <main className="child-screen activities-screen">
    {childHeader(flying || salvageRun ? salvageRun ? 'Salvage Run' : 'Flight Check' : 'Activities')}
    {flying || salvageRun ? <><section className="child-flight-area" aria-label={salvageRun ? 'Salvage Run' : 'Flight check'}><FlightDeck loadout={loadout} audio={salvageAudio.current} reduced={reducedEffects} paused={paused || playing} onPause={() => setPaused(true)} salvageMode={salvageRun} salvageCount={salvage} onSalvage={awardSalvage} onSavingChange={setSalvagePending} /></section><footer className="child-bottom-actions"><button className="button secondary" onClick={() => setPaused(value => !value)}><UiIcon name={paused ? 'play' : 'pause'} />{paused ? 'Resume flight' : 'Pause flight'}</button><button className="button primary" disabled={salvagePending || salvageFailed} onClick={stopFlight}>Finish {salvageRun ? 'Salvage Run' : 'Flight check'}</button></footer>{salvageStartError && <p role="alert">{salvageStartError}</p>}</>
      : <div className="activity-grid"><button className="activity-card" aria-label="Launch flight check" disabled={!loaded || startingSalvage} onClick={() => { setFlying(true); setPaused(false); }}><UiIcon name="flight" size={42} /><strong>Flight check</strong><span>Practice steering</span><UiIcon name="next" /></button><button className="activity-card" aria-label="Play Salvage Run" disabled={!loaded || startingSalvage} onClick={() => void startSalvage()}><UiIcon name="salvage" size={42} /><strong>{startingSalvage ? 'Preparing…' : 'Salvage Run'}</strong><span>Shoot alien ships · {salvage} salvage</span><UiIcon name="next" /></button>{salvageStartError && <p role="alert">{salvageStartError}</p>}</div>}
  </main>;
  if (screen === 'collection') return <main className="child-screen collection-screen">
    {childHeader('Collection')}
    <section className="collection-hero"><div className="collection-stat"><UiIcon name="star" size={34} /><strong>{stars}</strong><span>Adventure Stars</span></div><div className="collection-stat"><UiIcon name="salvage" size={34} /><strong>{salvage}</strong><span>Salvage</span></div></section>
    <ProgressRail stars={stars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} loadout={loadout} reduced={reducedEffects} compact />
    <footer className="child-bottom-actions"><button className="button secondary" onClick={() => navigateScreen('activities')}><UiIcon name="salvage" />Activities</button><button className="button primary" onClick={() => navigateScreen('builder')}><UiIcon name="build" />Build your ship</button></footer>
  </main>;
  if (screen === 'appsettings') return <main className="child-screen app-settings-screen">
    {childHeader('App')}
    <section className="app-settings-content"><PwaSettings canUpdate={safeForCloud} compact /><p className="fine-print">Voice and profile options are in the Parent area.</p></section>
  </main>;

  return <main className="child-screen hangar-screen">
    <p className="sr-only" role="status" data-speech-ignore>{saveState}</p>
    <header className="child-toolbar hangar-toolbar"><div className="hangar-brand"><span className="brand-mark" aria-hidden="true">✦</span><strong>WORD<span>SHIP</span></strong></div><div className="toolbar-actions">{reader('hangar', 'WordShip hangar', true)}<button className="icon-button" aria-label="App settings" onClick={() => navigateScreen('appsettings')}><UiIcon name="settings" /></button><HoldButton compact onOpen={openParent} /></div></header>
    {loaded && progressReady && <div className="cloud-menu-status" role="status" data-speech-ignore><UiIcon name="check" size={16} /><span className="sr-only">{cloud.ownerUid && cloud.linkedProfileId !== profile.id ? 'Saved on this device' : cloud.childStatus}</span></div>}
    <section className="hangar-main">
      <div className={`hangar-sky${reducedEffects ? ' reduced-preview' : ''}`}><MapPreview id={loadout.map} /><div className="hangar-planet" /><div className="hangar-glow" /><div className={`hangar-ship${reducedEffects ? ' reduced-preview' : ''}`}><TrailPreview id={loadout.trail} reduced={reducedEffects} /><ModularShip loadout={loadout} label={`Your ${shipName(loadout)} ship`} /></div>
        <div className="hangar-caption"><ProfileImage avatar={profile.avatar} profileId={profile.id} label={`${profile.nickname || 'Current pilot'} profile image`} /><span><strong>{profile.nickname || 'Pilot'}</strong><small>{shipName(loadout)} · {mapName(loadout)}</small></span></div>
      </div>
      <div className="hangar-actions"><button className="button primary hangar-play" aria-label="Play mission" disabled={!loaded || !progressReady || salvagePending} onClick={() => { stopFlight(); navigateScreen('preflight'); }}><UiIcon name="play" size={40} /><span>Play</span></button><button className="button secondary hangar-build" aria-label="Build your ship" disabled={startingSalvage} onClick={() => navigateScreen('builder')}><UiIcon name="build" size={33} /><span>Build</span></button></div>
      <nav className="hangar-menu" aria-label="More activities"><button className="menu-tile" onClick={() => navigateScreen('activities')}><UiIcon name="flight" /><span>Activities</span></button><button className="menu-tile" onClick={() => navigateScreen('collection')}><UiIcon name="collection" /><span>Collection</span></button></nav>
    </section>
  </main>;
}
