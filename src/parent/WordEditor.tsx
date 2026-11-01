import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AudioPreview } from '../audio/preview';
import { missionCues } from '../audio/words';
import { parseWords } from '../learning/words';
import { eligibleFirstChoice } from '../learning/review';
import type { AudioAsset, PlayLog, PracticeEvent, Session } from '../learning/records';
import { IndexedDBProfileRepository, type Profile, type Word, type ResetCategories } from '../storage/repository';
import { BackupPanel } from './BackupPanel';
import { SubjectSettingsPanel, SubjectEvidence, PhonicsPanel } from './SubjectPanel';
import type { PhonicsItem } from '../learning/challenges';
import { ProfilePanel } from './ProfilePanel';
import { PacingPanel } from './PacingPanel';
import { MissionReadinessPanel } from './MissionReadinessPanel';
import { WordRow } from './WordRow';
import { WordReadThrough, type ReadThroughProgress } from '../audio/wordReadThrough';
import { localWordNarrator } from '../audio/wordNarrator';
import './parent-navigation.css';
import { ParentSection } from './ParentSection';
import './parent-sections.css';

type Props = { repository: IndexedDBProfileRepository; profile: Profile; words: Word[]; assets: AudioAsset[];
  section: string | null; onSelectSection: (section: string | null) => void;
  cloudOwnerUid?: string;
  cloudSettings?: ReactNode;
  deviceSettings?: ReactNode;
  sounds: PhonicsItem[]; events: PracticeEvent[]; sessions: Session[]; playLogs: PlayLog[]; profiles: Profile[];
  stars: number; salvage: number; ownedParts?: string[]; voices: SpeechSynthesisVoice[]; onRefresh: () => Promise<void>; onBack: () => void;
  onNavigationBusyChange?: (busy: boolean) => void;
  onSelectProfile: (id: string) => Promise<void>; onCreateProfile: (name: string) => Promise<void>;
  onSetCounts: (counts: { stars: number; salvage: number }) => Promise<void>; onResetProgress: (categories: ResetCategories) => Promise<void>;
  onBeforeRestore: () => Promise<void>; onAfterRestore: () => void };

export function WordEditor(props: Props) {
  const { section, onSelectSection: setSection } = props;
  const [paste, setPaste] = useState('');
  const [status, setStatus] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);
  const [readThrough, setReadThrough] = useState<ReadThroughProgress | null>(null);
  const [readThroughWordIds, setReadThroughWordIds] = useState<string[]>([]);
  const [readThroughNotice, setReadThroughNotice] = useState('');
  const [autoRead, setAutoRead] = useState<{ generation: number; profileId: string; texts: string[];
    voice: SpeechSynthesisVoice; consent: boolean; requireSavedVoice: boolean } | null>(null);
  const reader = useMemo(() => new WordReadThrough(), []);
  const currentProfileId = useRef(props.profile.id);
  currentProfileId.current = props.profile.id;
  const importGeneration = useRef(0);
  const startedRead = useRef(0);
  useEffect(() => {
    setReadThrough(null); setReadThroughWordIds([]); setReadThroughNotice('');
    return () => { importGeneration.current++; reader.cancel(); };
  }, [reader, props.profile.id]);
  useEffect(() => {
    reader.cancel();
    setReadThrough(current => current?.phase === 'reading'
      ? { ...current, phase: 'error', error: 'Voice settings or backup state changed. Press Read added words again to continue.' } : current);
  }, [reader, props.profile.voiceURI, props.profile.remoteVoiceConsent, transferBusy]);
  useEffect(() => {
    if (!autoRead || transferBusy || autoRead.profileId !== props.profile.id
      || autoRead.generation !== importGeneration.current || startedRead.current === autoRead.generation
      || autoRead.requireSavedVoice && props.profile.voiceURI !== autoRead.voice.voiceURI) return;
    startedRead.current = autoRead.generation;
    void reader.read(autoRead.texts, autoRead.voice, autoRead.consent, setReadThrough);
  }, [autoRead, props.profile.id, props.profile.voiceURI, reader, transferBusy]);
  useEffect(() => { props.onNavigationBusyChange?.(busy || transferBusy); }, [busy, transferBusy, props.onNavigationBusyChange]);
  useEffect(() => () => props.onNavigationBusyChange?.(false), [props.onNavigationBusyChange]);
  const [restoreGeneration, setRestoreGeneration] = useState(0);
  const [settings, setSettings] = useState(props.profile);
  const previousProfile = useRef(props.profile);
  useEffect(() => {
    const previous = previousProfile.current;
    previousProfile.current = props.profile;
    if (previous.id !== props.profile.id) { setSettings(props.profile); return; }
    // The device panel saves these preferences immediately. Merge only fields
    // it changed, preserving other unsaved parent settings.
    const patch: Partial<Profile> = {};
    for (const field of ['voiceURI', 'remoteVoiceConsent', 'sampleReviewed'] as const) {
      if (previous[field] !== props.profile[field]) Object.assign(patch, { [field]: props.profile[field] });
    }
    if (Object.keys(patch).length) setSettings(current => ({ ...current, ...patch }));
  }, [props.profile]);
  const settingsVersion = useRef(0);
  const [cuesPreviewed, setCuesPreviewed] = useState(false);
  const previewAudio = useMemo(() => new AudioPreview(), []);
  useEffect(() => () => previewAudio.cancel(), [previewAudio]);
  const parsed = useMemo(() => parseWords(paste), [paste]);
  const existing = new Set(props.words.map(word => word.normalizedText));
  const additions = parsed.accepted.filter(word => !existing.has(word));
  const profileEvents = props.events.filter(event => event.profileId === props.profile.id);
  const firstChoices = profileEvents.filter(eligibleFirstChoice);

  async function importWords() {
    const profile = props.profile, generation = ++importGeneration.current;
    reader.cancel(); setReadThrough(null); setReadThroughNotice(''); setReadThroughWordIds([]);
    setBusy(true);
    try {
      const added = await props.repository.importWordsWithResult(paste, profile.timezone, profile.id);
      // Use the saved game narrator. With no available saved voice, choose a
      // local English narrator; adding words never grants remote consent.
      let voice = props.voices.find(candidate => candidate.voiceURI === profile.voiceURI);
      let voiceNotice = '';
      let requireSavedVoice = true;
      if (!voice) {
        voice = localWordNarrator(props.voices);
        if (voice) {
          try {
            await props.repository.updatePreferences({ voiceURI: voice.voiceURI }, profile.id);
            voiceNotice = `Using ${voice.name} for word speech on this device.`;
          } catch { requireSavedVoice = false; voiceNotice = 'The reading voice could not be saved. Choose and save a word voice before playing.'; }
        }
      }
      await props.onRefresh();
      if (generation !== importGeneration.current || currentProfileId.current !== profile.id) return;
      setPaste(''); setStatus(`Added ${added.length} words. Existing dates and history were preserved.`);
      const texts = added.map(word => word.pronunciationOverride || word.displayText);
      setReadThroughWordIds(added.map(word => word.id)); setReadThroughNotice(voiceNotice);
      // Start after React observes the saved voice, so the voice-change effect
      // cannot interrupt the first word during its own setup.
      if (texts.length && voice && (voice.localService || profile.remoteVoiceConsent)) {
        setAutoRead({ generation, profileId: profile.id, texts, voice, consent: profile.remoteVoiceConsent, requireSavedVoice });
      } else if (texts.length) setReadThroughNotice(voice && !voice.localService
        ? 'Words saved and approved. Allow remote voice consent or choose a local word voice to hear them.'
        : 'Words saved and approved. No local English voice is available. Choose and save an available word voice to hear them.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save. Your pasted words are still here.'); }
    finally { if (generation === importGeneration.current) setBusy(false); }
  }

  function stopReadThrough() {
    importGeneration.current++; reader.cancel(); setReadThrough(null);
    setReadThroughNotice('Reading stopped. Your added words remain saved and approved.');
  }

  function replayReadThrough() {
    const voice = props.voices.find(candidate => candidate.voiceURI === props.profile.voiceURI);
    if (!voice || !voice.localService && !props.profile.remoteVoiceConsent) {
      setReadThroughNotice('Choose and save an available word voice before reading these words again.'); return;
    }
    setReadThroughNotice('');
    const words = readThroughWordIds.flatMap(id => {
      const word = props.words.find(candidate => candidate.id === id);
      return word ? [word.pronunciationOverride || word.displayText] : [];
    });
    void reader.read(words, voice, props.profile.remoteVoiceConsent, setReadThrough);
  }

  function changeSettings(next: Profile) {
    settingsVersion.current++;
    setSettings(next); setStatus('Unsaved parent settings. Save to keep your changes.');
  }

  async function saveSettings() {
    const version = settingsVersion.current;
    setBusy(true);
    try {
      await props.repository.saveProfile({ ...settings, id: props.profile.id, nickname: props.profile.nickname, pageSpeech: props.profile.pageSpeech });
      await props.onRefresh();
      setStatus(settingsVersion.current === version ? 'Parent settings saved.' : 'Unsaved parent settings. Save to keep your changes.');
    }
    catch { setStatus('Could not save. Your settings are still here; try again.'); }
    finally { setBusy(false); }
  }

  async function saveWordVoice() {
    setBusy(true); setVoiceStatus('');
    try {
      await props.repository.updatePreferences({ voiceURI: settings.voiceURI, remoteVoiceConsent: settings.remoteVoiceConsent }, props.profile.id);
      await props.onRefresh(); setVoiceStatus('Word voice saved. Words are approved by default; preview any pronunciation you want to check.');
    } catch { setVoiceStatus('Could not save the word voice. Try again.'); }
    finally { setBusy(false); }
  }

  async function previewCues() {
    setBusy(true); setCuesPreviewed(false); setStatus('Playing the three mission cues…');
    try { for (const cue of missionCues) await previewAudio.playFile(cue.path); setCuesPreviewed(true); setStatus('Cues finished. Approve if each instruction sounded clear.'); }
    catch { setStatus('Cue preview did not finish. Try again.'); }
    finally { setBusy(false); }
  }

  return <main className="parent-page" data-speech-ignore>
    <nav className="parent-navigation" aria-label="Parent area navigation">
      <button className="parent-navigation-back" type="button" disabled={transferBusy || busy} onClick={props.onBack} aria-label="Back to hangar">
        <span aria-hidden="true">←</span><span>Back to hangar</span>
      </button>
      <span className="parent-navigation-title">Parent area</span>
    </nav>
    <div className="parent-heading"><h1>Words for the next adventure.</h1></div>
    <div className="parent-sections">
      <ParentSection id="words" title="Words" selected={section} onSelect={setSection}>
        <fieldset disabled={transferBusy}>
    <section className="parent-panel" aria-labelledby="paste-heading">
      <h2 id="paste-heading">Paste this week’s words</h2>
      <label className="field-label" htmlFor="word-paste">One word per line, or separate with commas, semicolons, or tabs.</label>
      <textarea id="word-paste" value={paste} onChange={event => setPaste(event.target.value)} placeholder="class&#10;black&#10;plug" rows={4} />
      <p>{additions.length} new · {parsed.accepted.length - additions.length} already present</p>
      {parsed.accepted.length > 0 && <p className="paste-preview">Preview: {parsed.accepted.join(', ')}</p>}
      {parsed.rejected.length > 0 && <p role="alert">Not added: {parsed.rejected.join(', ')}. Use single English words up to 12 characters; internal apostrophes and hyphens are allowed.</p>}
      <button className="button primary" disabled={busy || !additions.length || parsed.rejected.length > 0} onClick={() => void importWords()}>Add previewed words</button>
      <p>New words are approved automatically and read aloud after adding. Flag a pronunciation for review in its word settings if it sounds wrong.</p>
      <div className="word-read-through" role="status" aria-live="polite">
        {readThrough?.phase === 'reading' && <p>Reading {readThrough.completed + 1} of {readThrough.total}: <strong>{readThrough.word}</strong></p>}
        {readThrough?.phase === 'complete' && <p>Finished reading all {readThrough.total} added words.</p>}
        {readThrough?.phase === 'error' && <p>Reading stopped at {readThrough.word} ({readThrough.completed} of {readThrough.total} finished). {readThrough.error} Your words remain saved.</p>}
        {readThroughNotice && <p>{readThroughNotice}</p>}
      </div>
      {readThrough?.phase === 'reading'
        ? <button className="button secondary" onClick={stopReadThrough}>Stop reading</button>
        : readThroughWordIds.length > 0 && <button className="button secondary" disabled={busy} onClick={replayReadThrough}>Read added words again</button>}
    </section>
    <section aria-labelledby="word-list-heading"><h2 id="word-list-heading">Your words · {props.words.length}</h2>
      <p>Words are approved by default. Preview any word here; open its settings to adjust or flag a pronunciation. Starter files use Microsoft David device speech, not human recordings or phonics clips.</p>
      <div className="parent-panel" id="word-audio-settings">
        <label className="field-label" htmlFor="parent-voice">Whole-word device voice</label>
        <select id="parent-voice" value={settings.voiceURI} onChange={event => { setVoiceStatus(''); changeSettings({ ...settings, voiceURI: event.target.value }); }}>
          <option value="">Use approved recordings</option>
          {settings.voiceURI && !props.voices.some(voice => voice.voiceURI === settings.voiceURI) && <option value={settings.voiceURI}>Saved voice unavailable on this device</option>}
          {props.voices.map(voice => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} ({voice.localService ? 'local' : 'remote'})</option>)}
        </select>
        <label className="check-label"><input type="checkbox" checked={settings.remoteVoiceConsent} onChange={event => { setVoiceStatus(''); changeSettings({ ...settings, remoteVoiceConsent: event.target.checked }); }} />Allow remote device speech to process word text. Recordings stay local.</label>
        <button className="button secondary" disabled={busy} onClick={() => void saveWordVoice()}>Save word voice</button>
        <p role="status" className="feedback">{voiceStatus}</p>
        <p>Adding words reads them aloud using this voice. Each word’s preview is on its row. Uploaded whole-word recordings still need a preview and approval.</p>
        {settings.voiceURI && !props.voices.some(voice => voice.voiceURI === settings.voiceURI) && <p role="alert">The saved voice is unavailable on this device. Choose an available voice and save it here.</p>}
        <p className="fine-print">The selected voice speaks throughout the game, including reviewed words with recordings. Saving the word voice keeps other unsaved parent settings for you to save separately.</p>
      </div>
      {props.words.map(word => <WordRow key={`${restoreGeneration}:${word.id}`} {...props} word={word} selectedVoiceURI={settings.voiceURI} remoteVoiceConsent={settings.remoteVoiceConsent} />)}
    </section>
        </fieldset>
      </ParentSection>
      <ParentSection id="missions" title="Missions" selected={section} onSelect={setSection}>
        <fieldset disabled={transferBusy}>
    <MissionReadinessPanel profile={props.profile} words={props.words} sounds={props.sounds} assets={props.assets} voices={props.voices} />
    <SubjectSettingsPanel profile={settings} onChange={changeSettings} />
        </fieldset>
      </ParentSection>
      <ParentSection id="controls" title="Controls and sound" selected={section} onSelect={setSection}>
        <fieldset disabled={transferBusy}>
    <section className="parent-panel" aria-labelledby="settings-heading">
      <h2 id="settings-heading">Controls and sound</h2>
      <p>Recorded-word missions use short Windows voice cues: “Find,” “Let’s try that one again. Find,” and “Let’s learn.”</p>
      <button className="button secondary" disabled={busy} onClick={() => void previewCues()}>Preview mission cues</button>
      <label className="check-label"><input type="checkbox" disabled={!cuesPreviewed && !settings.cuesReviewed} checked={settings.cuesReviewed ?? false} onChange={event => changeSettings({ ...settings, cuesReviewed: event.target.checked })} />I listened and the mission cues are clear.</label>
      <label className="check-label"><input type="checkbox" checked={settings.precision ?? false} onChange={event => changeSettings({ ...settings, precision: event.target.checked })} />Precision controls: tap/click a pod to command capture.</label>
      <label className="check-label"><input type="checkbox" checked={settings.reducedEffects ?? matchMedia('(prefers-reduced-motion: reduce)').matches} onChange={event => changeSettings({ ...settings, reducedEffects: event.target.checked })} />Reduced effects: calmer engine, fewer particles, no shake.</label>
      <label className="check-label"><input type="checkbox" checked={settings.screenShake ?? !matchMedia('(prefers-reduced-motion: reduce)').matches} onChange={event => changeSettings({ ...settings, screenShake: event.target.checked })} />Brief screen shake after enemy damage during combat. Reduced effects always disables shake.</label>
      {(['narrationVolume', 'effectsVolume', 'musicVolume'] as const).map((key, index) => <label className="volume-label" key={key}>{['Narration', 'Effects', 'Music'][index]}<input aria-label={`${['Narration', 'Effects', 'Music'][index]} volume`} type="range" min={0} max={1} step={.05} value={settings[key] ?? [1, .35, .12][index]} onChange={event => changeSettings({ ...settings, [key]: Number(event.target.value) })} /></label>)}
      <p className="fine-print">Turning narration off prevents audio-dependent missions from launching.</p>
    </section>
        </fieldset>
      </ParentSection>
      <ParentSection id="profiles" title="Profiles and reports" selected={section} onSelect={setSection}>
        <fieldset disabled={transferBusy}>
    <ProfilePanel profiles={props.profiles} profile={props.profile} sessions={props.sessions} playLogs={props.playLogs} events={profileEvents}
      words={props.words} stars={props.stars} salvage={props.salvage} repository={props.repository} onSelect={props.onSelectProfile}
      onCreate={props.onCreateProfile} onRefresh={props.onRefresh} onSetCounts={props.onSetCounts} onResetProgress={props.onResetProgress} />
    <p>Changes apply to the next mission. Re-pasting a word keeps its age and practice history. Archive words instead of deleting their evidence.</p>
    <div className="parent-summary"><span>First picks: <strong>{firstChoices.filter(event => event.outcome === 'independent_correct').length} of {firstChoices.length}</strong></span><span>Completed with help: <strong>{profileEvents.filter(event => event.outcome === 'assisted_correct').length}</strong></span><span>Teaching completions: <strong>{profileEvents.filter(event => event.outcome === 'modeled_completion').length}</strong></span></div>
    <SubjectEvidence events={profileEvents} sounds={props.sounds} words={props.words} />
    <PacingPanel profileId={props.profile.id} sessions={props.sessions} events={props.events} stars={props.stars} ownedParts={props.ownedParts} />
    <p className="fine-print">These are game selections and practice observations, not a reading diagnosis.</p>
        </fieldset>
      </ParentSection>
      <ParentSection id="sounds" title="Letter sounds" selected={section} onSelect={setSection}>
        <fieldset disabled={transferBusy}>
    <PhonicsPanel key={restoreGeneration} sounds={props.sounds} assets={props.assets} repository={props.repository} preview={previewAudio} onRefresh={props.onRefresh} />
        </fieldset>
      </ParentSection>
      {props.deviceSettings && <ParentSection id="device" title="Device and pilot settings" selected={section} onSelect={setSection}><fieldset disabled={transferBusy || busy}>{props.deviceSettings}</fieldset></ParentSection>}
      {props.cloudSettings && <ParentSection id="cloud" title="Cloud sync" selected={section} onSelect={setSection}>{props.cloudSettings}</ParentSection>}
      <ParentSection id="backups" title="Backups and transfer" selected={section} onSelect={setSection}>
    <BackupPanel repository={props.repository} words={props.words} profile={props.profile} onRefresh={props.onRefresh} cloudOwnerUid={props.cloudOwnerUid}
      onBeforeRestore={props.onBeforeRestore} onAfterRestore={props.onAfterRestore}
      onBusy={setTransferBusy} onMerged={() => setRestoreGeneration(value => value + 1)}
      onRestored={profile => { setSettings(profile); setRestoreGeneration(value => value + 1); }} />
      </ParentSection>
    </div>
    <div className="parent-save-bar"><button className="button primary" disabled={busy || transferBusy} onClick={() => void saveSettings()}>Save parent settings</button><p role="status" className="feedback">{status}</p></div>
  </main>;
}
