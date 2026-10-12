import { useEffect, useMemo, useRef, useState } from 'react';
import { FlightDeck } from '../game/FlightDeck';
import { AudioPreview } from '../audio/preview';
import { IndexedDBProfileRepository, newProfile, localDate, type Profile, type Word } from '../storage/repository';
import { WordAudio, audioEligible, recordingFor, soundEligible } from '../audio/words';
import { WordMission, type MissionSnapshot } from '../learning/mission';
import type { AudioAsset, PlayLog, PracticeEvent, Session } from '../learning/records';
import { MissionView, type MissionRun } from '../game/MissionView';
import { WordEditor } from '../parent/WordEditor';
import { HoldButton } from './HoldButton';
import { PageSpeech, type SpeechPage } from '../audio/PageSpeech';
import { earnedRewards, mapName, resolveLoadout, shipArt, shipName, nextCosmetic, type Loadout } from '../learning/progression';
import { ProgressRail, ShipBuilder } from './ShipBuilder';
import { missionComposition, missionEstimate, questionSequence, selectedSubjects, subjectNames, subjectSettings, type Subject, type SubjectMode } from '../learning/subjects';
import type { PhonicsItem } from '../learning/challenges';
import { ProfileImage } from '../profiles/ProfileImage';

type PlaySession = { id: string; missions: number; completed: string[] };
function readPlaySession(): PlaySession {
  try {
    const saved = JSON.parse(sessionStorage.getItem('wordship-play-session') ?? 'null');
    if (saved && typeof saved.id === 'string' && Number.isSafeInteger(saved.missions) && saved.missions >= 0 && saved.missions <= 500
      && Array.isArray(saved.completed) && saved.completed.length <= 500 && saved.completed.every((id: unknown) => typeof id === 'string')) return saved;
  } catch { /* A malformed temporary session starts fresh; permanent stars remain in IndexedDB. */ }
  const fresh = { id: crypto.randomUUID(), missions: 0, completed: [] };
  try { sessionStorage.setItem('wordship-play-session', JSON.stringify(fresh)); } catch { /* Continue with in-memory session progress. */ }
  return fresh;
}

export function App() {
  const repository = useMemo(() => new IndexedDBProfileRepository(), []);
  const audio = useMemo(() => new AudioPreview(), []);
  const audioGeneration = useRef(0);
  const preferenceWrites = useRef<Promise<void>>(Promise.resolve());
  const timeTracking = useRef<{ id: string; profileId: string; log: PlayLog; last: number } | null>(null);
  const latestTimeState = useRef({ profileId: 'local-player', playSessionId: '', mission: false, salvage: false, missionCount: 0 });
  const [profile, setProfile] = useState<Profile>(() => newProfile());
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [wordCount, setWordCount] = useState(0);
  const [saveState, setSaveState] = useState('Loading local save…');
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [flying, setFlying] = useState(false);
  const [salvageRun, setSalvageRun] = useState(false);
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
  const [stars, setStars] = useState(0);
  const [salvage, setSalvage] = useState(0);
  const [ownedParts, setOwnedParts] = useState<string[]>([]);
  const [ownedCosmetics, setOwnedCosmetics] = useState<string[]>([]);
  const [loadout, setLoadout] = useState<Loadout>(() => resolveLoadout(undefined, 0));
  const [progressReady, setProgressReady] = useState(false);
  const [screen, setScreen] = useState<'hangar' | 'builder' | 'parent' | 'preflight' | 'results'>('hangar');
  const [run, setRun] = useState<MissionRun | null>(null);
  const [result, setResult] = useState<MissionSnapshot | null>(null);
  const [launchError, setLaunchError] = useState('');
  const [launching, setLaunching] = useState(false);
  const [playSession, setPlaySession] = useState<PlaySession>(readPlaySession);
  latestTimeState.current = { profileId: profile.id, playSessionId: playSession.id, mission: Boolean(run), salvage: salvageRun, missionCount: playSession.missions };

  function updatePlaySession(update: (current: PlaySession) => PlaySession) {
    setPlaySession(current => {
      const next = update(current);
      try { sessionStorage.setItem('wordship-play-session', JSON.stringify(next)); } catch { setSaveState('Temporary arcade progress could not be saved in this tab.'); }
      return next;
    });
  }

  function newPlaySession() {
    const fresh = { id: crypto.randomUUID(), missions: 0, completed: [] };
    try { sessionStorage.setItem('wordship-play-session', JSON.stringify(fresh)); } catch { /* In-memory session still works. */ }
    setPlaySession(fresh);
  }

  async function refresh() {
    await preferenceWrites.current;
    const saved = await repository.load();
    const [progress, clips, sounds, profileList] = await Promise.all([repository.progress(saved.profile.id), repository.audioAssets(), repository.phonicsItems(), repository.listProfiles()]);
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
    repository.activateProfile(profileId); setProgressReady(false); stopFlight(); newPlaySession();
    await refresh();
  }

  async function createProfile(nickname: string) {
    const created = await repository.createProfile(nickname);
    await refresh(); await selectProfile(created.id);
  }

  async function equip(loadout: Loadout) {
    const inventory = await repository.equipLoadout(loadout);
    setStars(inventory.lifetimeStars); setSalvage(inventory.salvage ?? 0); setOwnedParts(inventory.ownedParts ?? []); setOwnedCosmetics(inventory.ownedCosmetics ?? []);
    setLoadout(resolveLoadout(inventory.loadout, inventory.lifetimeStars, inventory.ownedParts, inventory.salvage ?? 0, inventory.ownedCosmetics));
  }

  const enabled = words.filter(word => word.active && word.priority !== 'paused');
  const unready = enabled.filter(word => !audioEligible(word, assets, profile, voices));
  const needsCues = !profile.voiceURI && enabled.some(word => recordingFor(word, assets)) && !profile.cuesReviewed;
  const settings = subjectSettings(profile.subjects), mode = profile.subjectMode ?? 'mixed';
  const composition = missionComposition(profile.missionComposition);
  const requested = selectedSubjects(mode, settings).filter(subject => composition.some(block => block.subject === subject)), selected = availableOverride ?? requested;
  const questionCount = questionSequence(composition, selected).length;
  const enabledSounds = sounds.filter(sound => sound.enabled);
  const readiness: Record<Subject, boolean> = {
    words: enabled.length > 0 && unready.length === 0 && !needsCues && (profile.narrationVolume ?? 1) > 0,
    phonics: enabledSounds.length > 0 && enabledSounds.every(sound => soundEligible(sound, assets)) && (profile.narrationVolume ?? 1) > 0,
    math: settings.addition || settings.subtraction,
  };
  const available = requested.filter(subject => readiness[subject]);
  const canLaunch = progressReady && selected.length > 0 && selected.every(subject => readiness[subject]);
  const wordOnly = selected.length === 1 && selected[0] === 'words';
  function chooseMode(mode: SubjectMode) { setAvailableOverride(null); updatePreferences({ subjectMode: mode }); }

  function openParent() { stopFlight(); setAvailableOverride(null); setScreen('parent'); void refresh().catch(() => setSaveState('Could not refresh the parent area. Reload to read saved progress.')); }

  function updatePreferences(patch: Partial<Pick<Profile, 'voiceURI' | 'remoteVoiceConsent' | 'pageSpeech' | 'subjectMode'>>) {
    const merge = (value: Profile): Profile => ({ ...value, ...patch,
      pageSpeech: { ...value.pageSpeech, ...patch.pageSpeech } });
    setProfile(merge);
    preferenceWrites.current = preferenceWrites.current.then(() => repository.updatePreferences(patch))
      .catch(() => setSaveState('Could not save voice or page speech. Try your choice again.'));
  }
  const toggleSpeech = (page: SpeechPage, value: boolean) => updatePreferences({ pageSpeech: { [page]: value } });
  const reader = (page: SpeechPage, title: string) => <PageSpeech key={page} page={page} title={title}
    profile={profile} voices={voices} onToggle={toggleSpeech} ready={loaded} />;

  async function launch() {
    if (!canLaunch || launching) return;
    setLaunching(true); setLaunchError('');
    let wordAudio: WordAudio | undefined, release: (() => void) | undefined;
    try {
      // Resume during the initiating gesture, before any storage or network await.
      wordAudio = new WordAudio(profile, voices, assets);
      const unlocked = wordAudio.unlock();
      void unlocked.catch(() => {}); // Keep an early audio rejection handled while acquiring the tab lock.
      if (!navigator.locks) throw new Error('This browser cannot coordinate local missions. Use a current browser on localhost or HTTPS.');
      release = await new Promise<() => void>((resolve, reject) => {
        void navigator.locks.request('wordship-play', { ifAvailable: true }, async lock => {
          if (!lock) { reject(new Error('A mission is already running in another tab. Finish it there before launching here.')); return; }
          await new Promise<void>(done => resolve(done));
        }).catch(reject);
      });
      await unlocked; await preferenceWrites.current; await wordAudio.prepare(selected.includes('words') ? enabled : []);
      if (selected.includes('phonics')) await wordAudio.preparePhonics(enabledSounds);
      const savedProfile = { ...profile, deviceId: profile.deviceId ?? crypto.randomUUID() };
      await repository.saveProfile(savedProfile); setProfile(savedProfile);
      const progress = await repository.progress();
      const outfit = resolveLoadout(progress.inventory.loadout, progress.inventory.lifetimeStars, progress.inventory.ownedParts, progress.inventory.salvage ?? 0, progress.inventory.ownedCosmetics);
      const mission = new WordMission(enabled, savedProfile, repository, wordAudio, progress.events,
        progress.inventory.lifetimeStars, localDate(new Date(), profile.timezone), crypto.getRandomValues(new Uint32Array(1))[0],
        undefined, undefined, { subjects: selected, settings, phonics: enabledSounds, ability: outfit.power, composition,
          combatBurstMs: Math.min(8000, 3000 + Math.min(5, playSession.missions) * 1000), playSessionId: playSession.id });
      setRun({ mission, audio: wordAudio, release, profile: savedProfile,
        loadout: outfit });
    } catch (error) {
      wordAudio?.dispose(); release?.();
      setLaunchError(error instanceof Error ? error.message : 'Could not prepare the mission. Try again.');
    } finally { setLaunching(false); }
  }

  function finish(snapshot: MissionSnapshot) {
    if (!run) return;
    updatePlaySession(current => current.completed.includes(run.mission.session.id) || snapshot.completedQuestions === 0 || current.missions >= 500 ? current : {
      ...current, missions: current.missions + 1, completed: [...current.completed, run.mission.session.id],
    });
    run.mission.dispose(); run.audio.dispose(); run.release();
    setRun(null); setResult(snapshot); setScreen('results');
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
      if ('speechSynthesis' in window) speechSynthesis.removeEventListener('voiceschanged', refreshVoices);
      document.removeEventListener('visibilitychange', interrupt);
      // Keep the shared StrictMode repository connection reusable; no active writes are abandoned.
    };
  }, [repository, audio]);

  useEffect(() => {
    let pending = Promise.resolve();
    const flush = () => {
      pending = pending.then(async () => {
        if (!loaded) return;
        const latest = latestTimeState.current, id = JSON.stringify([latest.profileId, latest.playSessionId]);
        const now = performance.now(), nowIso = new Date().toISOString();
        let current = timeTracking.current;
        if (current && current.id !== id) {
          await repository.savePlayLog({ ...current.log, endedAt: nowIso, updatedAt: nowIso });
          current = null;
        }
        if (!current) {
          const saved = await repository.getPlayLog(id);
          current = { id, profileId: latest.profileId, last: now, log: saved ?? {
            id, profileId: latest.profileId, startedAt: nowIso, updatedAt: nowIso, endedAt: null,
            menuDurationMs: 0, missionDurationMs: 0, salvageDurationMs: 0, missionCount: 0,
          } };
          current.log = { ...current.log, endedAt: null };
          timeTracking.current = current;
        }
        const elapsed = document.hidden ? 0 : Math.max(0, now - current.last);
        current.last = now;
        current.log = { ...current.log, updatedAt: nowIso, endedAt: null, missionCount: Math.max(current.log.missionCount, latest.missionCount),
          menuDurationMs: current.log.menuDurationMs + (!latest.mission && !latest.salvage ? elapsed : 0),
          missionDurationMs: current.log.missionDurationMs + (latest.mission ? elapsed : 0),
          salvageDurationMs: (current.log.salvageDurationMs ?? 0) + (latest.salvage ? elapsed : 0) };
        await repository.savePlayLog(current.log);
      }).catch(() => setSaveState('Session time could not be saved. Other progress is still available.'));
    };
    const timer = window.setInterval(flush, 1000), visibility = () => { if (!document.hidden && timeTracking.current) timeTracking.current.last = performance.now(); flush(); };
    window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', visibility);
    return () => { window.clearInterval(timer); window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', visibility); flush(); };
  }, [repository, loaded]);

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
    audioGeneration.current++; audio.cancel(); setPlaying(false);
    setFlying(false); setSalvageRun(false); setPaused(false);
  }

  async function awardSalvage(id: string) {
    try {
      const inventory = await repository.awardSalvage(id);
      setSalvage(inventory.salvage ?? 0); setOwnedCosmetics(inventory.ownedCosmetics ?? []);
      setLoadout(current => resolveLoadout(current, inventory.lifetimeStars, inventory.ownedParts, inventory.salvage ?? 0, inventory.ownedCosmetics));
    } catch { setSaveState('Salvage could not be saved. Your other progress is still available.'); }
  }

  if (run) return <MissionView run={run} profile={profile} voices={voices} onToggleSpeech={toggleSpeech} onFinished={finish} />;
  if (screen === 'parent') return <div className="app-shell"><WordEditor key={profile.id} repository={repository} profile={profile} words={words} assets={assets} sounds={sounds}
    events={events} sessions={sessions} playLogs={playLogs} profiles={profiles} stars={stars} salvage={salvage} voices={voices} onRefresh={refresh}
    onBack={() => setScreen('hangar')} onSelectProfile={selectProfile} onCreateProfile={createProfile}
    onSetStars={async value => { await repository.setAdventureStars(value); }} onSetSalvage={async value => { await repository.setSalvage(value); }} /></div>;
  if (screen === 'builder') return <div className="builder-shell">{reader('hangar', 'Build your ship')}
    <ShipBuilder loadout={loadout} stars={stars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} ready={progressReady}
      reduced={profile.reducedEffects ?? matchMedia('(prefers-reduced-motion: reduce)').matches} onEquip={equip} onBack={() => setScreen('hangar')} />
  </div>;
  if (screen === 'preflight') return <main className="launch-page">
    {reader('preflight', 'Ready to collect?')}
    <p className="eyebrow">{selected.map(subject => subjectNames[subject]).join(' + ')} / {shipName(loadout)} / {mapName(loadout)}</p><h1>Ready to collect?</h1>
    <div className="button-row subject-modes" aria-label="Mission subject"><button className="button secondary" aria-pressed={mode === 'mixed'} onClick={() => chooseMode('mixed')}>Mixed</button>
      {(['words', 'phonics', 'math'] as const).map(subject => <button key={subject} className="button secondary" disabled={!settings.enabled[subject] || settings.weights[subject] <= 0 || !composition.some(block => block.subject === subject)} aria-pressed={mode === subject} onClick={() => chooseMode(subject)}>{subjectNames[subject]}</button>)}</div>
    <p>Listen for the word. Fly into its pod and hold steady to collect. First introductions show you the word; later visits ask you to find it by listening.</p>
    <p>{questionCount} questions · {missionEstimate(questionCount)}. Pause or finish whenever you need. Help is always welcome.</p>
    <p>Mission order: {composition.filter(block => selected.includes(block.subject)).map(block => `${block.questions} ${subjectNames[block.subject].toLowerCase()}`).join(' → ')}.</p>
    <p>Fly into the matching answer pod to collect it. Lasers turn on for a short drone battle after each completed question.</p>
    {selected.includes('words') && <><p>{enabled.length} active words · {enabled.length - unready.length} with approved audio</p>
      {unready.length > 0 && <p role="alert">A parent needs to review audio for: {unready.map(word => word.displayText).join(', ')}.</p>}
      {needsCues && <p role="alert">Preview and approve the short mission cues in the parent area’s sound settings.</p>}
      {!enabled.length && <p role="alert">Add or enable at least one word in the parent area.</p>}</>}
    {selected.includes('phonics') && !readiness.phonics && <p role="alert">Sounds needs enabled, previewed and approved phoneme recordings in the parent area. No sound pack is supplied.</p>}
    {selected.includes('math') && <p>Math: addition/subtraction within 0–{settings.mathMax}. Equations remain visible; spoken math is optional.</p>}
    {selected.includes('math') && !readiness.math && <p role="alert">Enable addition or subtraction in the parent area.</p>}
    {!selected.length && <p role="alert">Add questions for an enabled subject in the parent area.</p>}
    {(profile.narrationVolume ?? 1) === 0 && selected.some(subject => subject !== 'math') && <p role="alert">Turn narration up before playing Words or Sounds.</p>}
    {wordOnly && enabled.length === 1 && <p>This is teaching-only practice with one word. Listening recognition needs more choices.</p>}
    {!availableOverride && available.length > 0 && available.length < requested.length && <button className="button secondary" onClick={() => setAvailableOverride(available)}>Continue with {available.map(subject => subjectNames[subject]).join(' + ')} only</button>}
    <p>{profile.precision ? 'Precision controls: tap or click a pod to command your ship.' : 'Move with WASD, arrow keys, or touch and drag in the flight area.'} Replay repeats the instruction. Help shows you how.</p>
    <div className="button-row"><button className="button primary" disabled={!canLaunch || launching} onClick={() => void launch()}>{launching ? 'Preparing…' : wordOnly && enabled.length === 1 ? 'Start teaching practice' : selected.length > 1 ? 'Start mixed mission' : selected[0] === 'math' ? 'Start math mission' : selected[0] === 'phonics' ? 'Start sound mission' : 'Start word mission'}</button><button className="button secondary" disabled={launching} onClick={() => setScreen('hangar')}>Back to hangar</button><HoldButton onOpen={openParent} /></div>
    {launchError && <p role="alert">{launchError}</p>}
  </main>;
  if (screen === 'results' && result) return <main className="launch-page results-page">
    {reader('results', `Nice collecting${profile.nickname ? `, ${profile.nickname}` : ''}!`)}
    <p className="eyebrow">HOME SAFE / {shipName(loadout)}</p><img className="result-ship" src={shipArt(loadout)} alt={`Your ${shipName(loadout)} ship`} /><h1>Nice collecting{profile.nickname ? `, ${profile.nickname}` : ''}!</h1>
    <p className="earned-stars">✦ {result.stars} Adventure Stars</p><p>Your upgrades are safe. You have {result.lifetimeStars} lifetime Adventure Stars.</p>
    {earnedRewards(result.lifetimeStars - result.stars, result.lifetimeStars, ownedParts).map(reward =>
      <p className="unlock-reveal" key={reward.stars}><span aria-hidden="true">{reward.icon}</span> Unlocked: {reward.name}! Try it in your hangar.</p>)}
    <ProgressRail stars={result.lifetimeStars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} />
    <div className="button-row"><button className="button primary" onClick={() => setScreen('hangar')}>Done · Back to hangar</button><button className="button secondary" onClick={() => setScreen('preflight')}>Play again</button></div>
  </main>;

  return <div className="app-shell">
    {reader(flying ? 'flight' : 'hangar', flying ? `Flight check. Meet your ${shipName(loadout)}.` : 'WordShip. A little practice. A big adventure.')}
    <header className="masthead">
      <a className="brand" href="#main"><span className="brand-mark" aria-hidden="true">✦</span><span>WORD<span>SHIP</span><small>ARCADE LEARNING</small></span></a>
      <div className="pilot-identity"><ProfileImage avatar={profile.avatar} profileId={profile.id} label={`${profile.nickname || 'Current pilot'} profile image`} /><span>{profile.nickname || 'Pilot'}<small>{mode === 'mixed' ? 'MIXED' : subjectNames[mode].toUpperCase()} / {shipName(loadout).toUpperCase()}</small></span></div>
    </header>
    <main id="main" className="deck-layout">
      <section className="briefing">
        <p className="eyebrow"><span className="status-dot" /> ALL PILOTS WELCOME</p>
        <h1>A little practice.<br /><em>A big adventure.</em></h1>
        <p className="intro">Listen. Collect. Light up the stars. Your next word adventure starts here.</p>
        <div className="launch-card mission-launch"><span className="eyebrow">{mode === 'mixed' ? 'MIXED' : subjectNames[mode].toUpperCase()} / {questionCount} QUESTIONS</span><h2>Let’s go, pilot.</h2><p>Collect answer pods. Power your ship. Bring every part home.</p><button className="button primary" disabled={!loaded || !progressReady} onClick={() => { stopFlight(); setScreen('preflight'); }}>Play mission <span aria-hidden="true">↗</span></button><ProgressRail stars={stars} ownedParts={ownedParts} salvage={salvage} ownedCosmetics={ownedCosmetics} /><HoldButton onOpen={openParent} /></div>
        <div className="launch-card">
          <span className="eyebrow">01 / FLIGHT CHECK</span>
          <h2>Meet your {shipName(loadout)}</h2>
          <p>Fly with WASD or arrow keys. On a phone, touch and drag anywhere in the flight area.</p>
          <div className="controls-legend"><kbd>W A S D</kbd><span>or</span><kbd>↑ ← ↓ →</kbd><span>or drag</span></div>
          {!flying && !salvageRun ? <button className="button primary" disabled={!loaded} onClick={() => { setFlying(true); setPaused(false); }}>Launch flight check <span aria-hidden="true">↗</span></button>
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
          <p className="fine-print">{wordCount} starter words in this browser. Saves stay on this device.</p>
        </section>
      </section>
      <aside className="visual-deck" aria-label="Ship flight preview">
        <div className="deck-heading"><span><span className="status-dot" /> {mapName(loadout).toUpperCase()}</span><span>{shipName(loadout).toUpperCase()}</span></div>
        {flying || salvageRun ? <FlightDeck loadout={loadout} paused={paused || playing} onPause={() => setPaused(true)} salvageMode={salvageRun} onSalvage={awardSalvage} /> : <div className={`hangar-preview ${loadout.map === 'ice' ? 'ice-preview' : loadout.map === 'magma' ? 'magma-preview' : ''}`}>
          <div className="planet" /><div className="orbit" />
          <div className={`scout-illustration ${loadout.trail === 'gold' ? 'gold-engine' : loadout.trail === 'flare' ? 'flare-engine' : ''}`} aria-hidden="true"><img src={shipArt(loadout)} alt="" /><div className="scout-engine" /></div>
          <div className="hangar-title"><span className="eyebrow">YOUR EQUIPPED SHIP</span><strong>The {shipName(loadout)}</strong><span>Every part you earn stays yours.</span></div>
        </div>}
        <div className="deck-footer">{flying || salvageRun
          ? <div className="button-row"><button className="button primary" onClick={() => setPaused(value => !value)}>{paused ? 'Resume flight' : 'Pause flight'}</button><button className="button secondary" onClick={() => { stopFlight(); setSalvageRun(false); }}>Finish {salvageRun ? 'salvage run' : 'check'}</button></div>
          : <><span>MOVE · LISTEN · EXPLORE</span><span>✦</span></>}
        </div>
        {!flying && !salvageRun && <><section className="session-progress" aria-label="This play session's mission progress"><div><strong>THIS PLAY SESSION</strong><span>{playSession.missions} learning missions played</span><span>Battle length grows with missions played.</span></div><progress aria-label="Progress toward longer post-answer battles" value={playSession.missions} max={5} /><button className="button secondary" onClick={newPlaySession}>New play session</button>
          <p>{salvage} Salvage collected. Shoot alien ships between missions to unlock ship cosmetics. Next: {nextCosmetic(salvage, ownedCosmetics)?.name ?? 'all cosmetics collected'}.</p>
          <div className="button-row"><button className="button secondary" onClick={() => { setSalvageRun(true); setFlying(false); setPaused(false); }}>Play Salvage Run</button><button className="button secondary" onClick={() => setScreen('builder')}>Build your ship</button></div></section></>}
      </aside>
    </main>
    <footer className="site-footer"><span>WORDSHIP / A FAMILY ARCADE ADVENTURE</span><span>Built for practice. Made for play.</span></footer>
  </div>;
}
