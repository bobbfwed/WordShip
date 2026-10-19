import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import defaults from '../../default-config.json';
import { AudioPreview } from '../audio/preview';
import { recordingFor, starterRecordings, missionCues } from '../audio/words';
import { parseWords, weightFactors, type Priority } from '../learning/words';
import { eligibleFirstChoice, summarizePractice } from '../learning/review';
import type { AudioAsset, PlayLog, PracticeEvent, Session } from '../learning/records';
import { IndexedDBProfileRepository, localDate, type Profile, type Word, type ResetCategories } from '../storage/repository';
import { BackupPanel } from './BackupPanel';
import { recentConfusions, totalReplays } from '../learning/confusions';
import { SubjectSettingsPanel, SubjectEvidence, PhonicsPanel } from './SubjectPanel';
import type { PhonicsItem } from '../learning/challenges';
import { ProfilePanel } from './ProfilePanel';
import { PacingPanel } from './PacingPanel';
import { MissionReadinessPanel } from './MissionReadinessPanel';
import './parent-navigation.css';

type Props = { repository: IndexedDBProfileRepository; profile: Profile; words: Word[]; assets: AudioAsset[];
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
  const [paste, setPaste] = useState('');
  const [status, setStatus] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);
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
    setBusy(true);
    try {
      const added = await props.repository.importWords(paste, props.profile.timezone);
      await props.onRefresh(); setPaste(''); setStatus(`Added ${added} words. Existing dates and history were preserved.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save. Your pasted words are still here.'); }
    finally { setBusy(false); }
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
      await props.onRefresh(); setVoiceStatus('Word voice saved. Preview each new word, then approve its pronunciation.');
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
    {props.cloudSettings}
    <div className="parent-heading"><div><p className="eyebrow">PARENT AREA</p><h1>Words for the next adventure.</h1></div></div>
    <fieldset className="parent-form" disabled={transferBusy}>
    <ProfilePanel profiles={props.profiles} profile={props.profile} sessions={props.sessions} playLogs={props.playLogs} events={profileEvents}
      words={props.words} stars={props.stars} salvage={props.salvage} repository={props.repository} onSelect={props.onSelectProfile}
      onCreate={props.onCreateProfile} onRefresh={props.onRefresh} onSetCounts={props.onSetCounts} onResetProgress={props.onResetProgress} />
    <p>Changes apply to the next mission. Re-pasting a word keeps its age and practice history. Archive words instead of deleting their evidence.</p>
    <div className="parent-summary"><span>First picks: <strong>{firstChoices.filter(event => event.outcome === 'independent_correct').length} of {firstChoices.length}</strong></span><span>Completed with help: <strong>{profileEvents.filter(event => event.outcome === 'assisted_correct').length}</strong></span><span>Teaching completions: <strong>{profileEvents.filter(event => event.outcome === 'modeled_completion').length}</strong></span></div>
    <SubjectEvidence events={profileEvents} sounds={props.sounds} words={props.words} />
    <PacingPanel profileId={props.profile.id} sessions={props.sessions} events={props.events} stars={props.stars} ownedParts={props.ownedParts} />
    <MissionReadinessPanel profile={props.profile} words={props.words} sounds={props.sounds} assets={props.assets} voices={props.voices} />
    <SubjectSettingsPanel profile={settings} onChange={changeSettings} />
    <button className="button primary" disabled={busy} onClick={() => void saveSettings()}>Save parent settings</button>
    <p role="status" className="feedback">{status}</p>
    <PhonicsPanel key={restoreGeneration} sounds={props.sounds} assets={props.assets} repository={props.repository} preview={previewAudio} onRefresh={props.onRefresh} />
    <section className="parent-panel" aria-labelledby="paste-heading">
      <h2 id="paste-heading">Paste this week’s words</h2>
      <label className="field-label" htmlFor="word-paste">One word per line, or separate with commas, semicolons, or tabs.</label>
      <textarea id="word-paste" value={paste} onChange={event => setPaste(event.target.value)} placeholder="class&#10;black&#10;plug" rows={4} />
      <p>{additions.length} new · {parsed.accepted.length - additions.length} already present</p>
      {parsed.accepted.length > 0 && <p className="paste-preview">Preview: {parsed.accepted.join(', ')}</p>}
      {parsed.rejected.length > 0 && <p role="alert">Not added: {parsed.rejected.join(', ')}. Use single English words up to 12 characters; internal apostrophes and hyphens are allowed.</p>}
      <button className="button primary" disabled={busy || !additions.length || parsed.rejected.length > 0} onClick={() => void importWords()}>Add previewed words</button>
    </section>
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
    <section aria-labelledby="word-list-heading"><h2 id="word-list-heading">Your words · {props.words.length}</h2>
      <p>Preview and approve each word’s pronunciation. The starter files were synthesized with Microsoft David; they are not human recordings or phonics clips.</p>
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
        <p>For new words, choose a device voice, save it here, then open each word to preview and approve it. You can also upload, preview and approve a whole-word recording.</p>
        {settings.voiceURI && !props.voices.some(voice => voice.voiceURI === settings.voiceURI) && <p role="alert">The saved voice is unavailable on this device. Choose an available voice and save it here.</p>}
        <p className="fine-print">The selected voice speaks throughout the game, including reviewed words with recordings. Saving the word voice keeps other unsaved parent settings for you to save separately.</p>
      </div>
      {props.words.map(word => <WordRow key={`${restoreGeneration}:${word.id}`} {...props} word={word} selectedVoiceURI={settings.voiceURI} remoteVoiceConsent={settings.remoteVoiceConsent} />)}
    </section>
    </fieldset>
    {props.deviceSettings && <fieldset className="parent-device-settings" disabled={transferBusy}><legend>Device and pilot settings</legend>{props.deviceSettings}</fieldset>}
    <BackupPanel repository={props.repository} words={props.words} profile={props.profile} onRefresh={props.onRefresh} cloudOwnerUid={props.cloudOwnerUid}
      onBeforeRestore={props.onBeforeRestore} onAfterRestore={props.onAfterRestore}
      onBusy={setTransferBusy} onMerged={() => setRestoreGeneration(value => value + 1)}
      onRestored={profile => { setSettings(profile); setRestoreGeneration(value => value + 1); }} />
    <p className="fine-print">These are game selections and practice observations, not a reading diagnosis. Review readiness and frequency tuning are game heuristics.</p>
  </main>;
}

function WordRow(props: Props & { word: Word; selectedVoiceURI: string; remoteVoiceConsent: boolean }) {
  const [draft, setDraft] = useState(props.word);
  const [status, setStatus] = useState('');
  const [previewed, setPreviewed] = useState<{ kind: 'recording' | 'tts'; fingerprint: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const latestSavedWord = useRef(props.word);
  const audio = useMemo(() => new AudioPreview(), []);
  const mounted = useRef(true);
  const previewRun = useRef(0);
  const previewing = useRef(false);
  const voice = props.voices.find(entry => entry.voiceURI === props.selectedVoiceURI);
  const voiceSelectionSaved = props.selectedVoiceURI === props.profile.voiceURI && props.remoteVoiceConsent === props.profile.remoteVoiceConsent;
  const bundle = starterRecordings.find(asset => asset.transcript === draft.normalizedText);
  const uploaded = Boolean(draft.audioRef && !draft.audioRef.startsWith('bundled-word-'));
  const recording = recordingFor(draft, props.assets, false) ?? (uploaded ? undefined : bundle?.path);
  const asset = props.assets.find(entry => entry.id === draft.audioRef);
  const sourceId = draft.audioRef && draft.audioRef.startsWith('bundled-word-') ? draft.audioRef : draft.audioRef ?? bundle?.id ?? 'none';
  const fingerprint = JSON.stringify([props.profile.id, draft.id, draft.normalizedText, draft.displayText, draft.pronunciationOverride ?? '', sourceId, asset?.hash,
    props.selectedVoiceURI, props.remoteVoiceConsent, voice?.lang, voice?.localService, voiceSelectionSaved]);
  const currentFingerprint = useRef(fingerprint);
  currentFingerprint.current = fingerprint;
  function cancelPreview() {
    previewRun.current++;
    audio.cancel(); setPreviewed(null);
    if (previewing.current) { previewing.current = false; setBusy(false); setStatus('Preview changed. Listen again before approving.'); }
  }
  useEffect(() => { cancelPreview(); }, [fingerprint, recording]);
  useEffect(() => {
    if (JSON.stringify(latestSavedWord.current) !== JSON.stringify(props.word)) {
      latestSavedWord.current = props.word;
      setDraft(props.word); setPreviewed(null); audio.cancel();
    }
  }, [props.word, audio]);
  const events = props.events.filter(event => event.profileId === props.profile.id && event.subject === 'words' && event.contentId === draft.id);
  const practice = summarizePractice(events, props.profile.timezone);
  const today = localDate(new Date(), props.profile.timezone);
  const factors = weightFactors(draft, today, practice);
  const confusions = recentConfusions(events);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; previewRun.current++; audio.cancel(); };
  }, [audio]);

  async function save(word = draft) {
    setBusy(true);
    try { await props.repository.saveWord(word); setDraft(word); latestSavedWord.current = word; await props.onRefresh(); setStatus('Word saved.'); }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save. Edits are still here.'); }
    finally { setBusy(false); }
  }

  async function preview(kind: 'recording' | 'tts') {
    const run = ++previewRun.current;
    previewing.current = true;
    const stillCurrent = () => mounted.current && run === previewRun.current && fingerprint === currentFingerprint.current;
    setBusy(true); setPreviewed(null); setStatus('Playing preview…');
    let url: string | undefined;
    try {
      if (kind === 'recording' && recording) {
        url = typeof recording === 'string' ? recording : URL.createObjectURL(recording);
        await audio.playFile(url);
      } else if (kind === 'tts' && voice && voiceSelectionSaved) await audio.speak(voice, props.remoteVoiceConsent, draft.pronunciationOverride || draft.displayText);
      else throw new Error('Choose a device voice, save the selection and consent, then preview again.');
      if (stillCurrent()) { setPreviewed({ kind, fingerprint }); setStatus('Preview finished. Approve only if the pronunciation is clear.'); }
    } catch (error) { if (stillCurrent()) setStatus(error instanceof Error ? error.message : 'Preview failed.'); }
    finally {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
      if (stillCurrent()) { previewing.current = false; setBusy(false); }
    }
  }

  async function approve() {
    if (!previewed || previewed.fingerprint !== fingerprint) return;
    if (previewed.kind === 'recording' && draft.audioRef && !draft.audioRef.startsWith('bundled-word-')) {
      setBusy(true);
      try { await props.repository.approveAudio(draft); setDraft({ ...draft, audioStatus: 'approved_recording' }); await props.onRefresh(); setStatus('Recording approved.'); }
      catch { setStatus('Could not save approval. Try again.'); }
      finally { setBusy(false); }
    } else if (previewed.kind === 'recording' && bundle) await save({ ...draft, audioRef: bundle.id, audioStatus: 'approved_recording' });
    else if (previewed.kind === 'tts' && voice) await save({ ...draft, audioRef: null, audioStatus: `approved_tts:${voice.voiceURI}` });
    setPreviewed(null);
  }

  async function upload(file: File) {
    setBusy(true); setPreviewed(null);
    try {
      await props.repository.saveAudio(draft, file);
      const current = (await props.repository.snapshot(props.profile.id)).words.find(word => word.id === draft.id);
      if (!current) throw new Error('Reload this profile before reviewing the recording.');
      setDraft(current); await props.onRefresh(); setStatus('Recording saved. Preview it, then approve the pronunciation.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save the recording.'); }
    finally { setBusy(false); }
  }

  return <details className="word-row" onToggle={event => { if (!event.currentTarget.open) cancelPreview(); }}>
    <summary><strong>{draft.displayText}</strong><span>{draft.active ? draft.priority : 'archived'} · {practice.status} · {draft.audioStatus.startsWith('approved') ? 'audio reviewed' : 'needs audio review'}</span></summary>
    <div className="word-fields">
      <label>Introduced date<input type="date" aria-label={`${draft.normalizedText} introduced date`} max={today} value={draft.introducedDate} onChange={event => setDraft({ ...draft, introducedDate: event.target.value })} /></label>
      <label>Practice priority<select aria-label={`${draft.normalizedText} priority`} value={draft.priority} onChange={event => setDraft({ ...draft, priority: event.target.value as Priority })}>{['rare', 'normal', 'focus', 'paused'].map(priority => <option key={priority} value={priority}>{priority}</option>)}</select></label>
      <label className="check-label"><input type="checkbox" aria-label={`${draft.normalizedText} active`} checked={draft.active} onChange={event => setDraft({ ...draft, active: event.target.checked })} />Active (uncheck to archive)</label>
      <label>Display case<input aria-label={`${draft.normalizedText} display case`} value={draft.displayText} maxLength={12} onChange={event => setDraft({ ...draft, displayText: event.target.value })} /></label>
      <label>Pronunciation override for device speech<input aria-label={`${draft.normalizedText} pronunciation override`} value={draft.pronunciationOverride ?? ''} maxLength={80} onChange={event => { setPreviewed(null); setDraft({ ...draft, pronunciationOverride: event.target.value, audioStatus: 'needs_preview_or_approved_clip' }); }} /></label>
    </div>
    <p>{factors.age} days old · relative weight {factors.weight.toFixed(2)}: age ×{factors.recency}, priority ×{factors.priority}, practice need ×{factors.need}, due review ×{factors.reviewDue}.</p>
    <p>{practice.reviewDueAt ? `Review ${practice.reviewDueAt <= today ? 'due' : 'scheduled'}: ${practice.reviewDueAt}. Review interval: ${defaults.scheduling.reviewIntervalsDays[practice.reviewStage]} days.` : 'No review date yet.'} Last target practice: {practice.lastPracticedAt ? localDate(new Date(practice.lastPracticedAt), props.profile.timezone) : 'none'}.</p>
    <p className="fine-print">Weights apply after audio approval. Every fifth new target reserves older content when available; recent targets are avoided where the list allows. Weights are not guaranteed mission shares. Readiness needs five correct in the last six eligible first picks across three missions and two local days. Help and teaching do not advance reviews.</p>
    <div className="button-row">
      <button className="button secondary" disabled={busy} onClick={() => void save()}>Save {draft.normalizedText}</button>
      {recording && <button className="button secondary" disabled={busy} onClick={() => void preview('recording')}>Preview {draft.normalizedText} recording</button>}
      <button className="button secondary" disabled={busy || !voice || !voiceSelectionSaved || (!voice.localService && !props.remoteVoiceConsent)} onClick={() => void preview('tts')}>Preview {draft.normalizedText} voice</button>
      <button className="button primary" disabled={busy || !previewed || previewed.fingerprint !== fingerprint} onClick={() => void approve()}>Approve {draft.normalizedText} pronunciation</button>
    </div>
    {(!voice || !voiceSelectionSaved || (!voice.localService && !props.remoteVoiceConsent)) && <p>
      {!voiceSelectionSaved ? 'Save the word voice before previewing.' : !props.selectedVoiceURI ? 'Choose a device voice for this word, or upload a recording.' : !voice ? 'The saved voice is unavailable on this device.' : 'Choose a local voice or allow remote device speech.'}{' '}
      <button type="button" className="button secondary" onClick={() => { const select = document.getElementById('parent-voice'); select?.scrollIntoView({ block: 'center' }); select?.focus({ preventScroll: true }); }}>Voice settings</button>
    </p>}
    <label className="field-label">Upload a whole-word recording (under 5 MB)<input aria-label={`Upload ${draft.normalizedText} recording`} type="file" accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/ogg,audio/webm" disabled={busy} onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); }} /></label>
    <p className="feedback" role="status">{status}</p>
    <p>First picks: {practice.independentCorrect} of {practice.eligibleFirstChoices}. Completed with help: {practice.assistedCompletions}. Teaching: {practice.teachingCompletions}. Unanswered or interrupted: {practice.unanswered}.</p>
    <p>Replay requests: {totalReplays(events)} across recorded prompts.</p>
    <p>Recent first-pick confusions (last 30 eligible first picks): {confusions.length ? confusions.map(item => `${item.choice} (${item.count})`).join(', ') : 'none recorded'}. These may reflect movement or a selection slip as well as reading difficulty.</p>
    {events.length > 0 && <details><summary>Recent practice selections</summary><ul>{events.slice(-10).reverse().map(event => <li key={event.eventId}>{new Intl.DateTimeFormat('en-US', { timeZone: props.profile.timezone, dateStyle: 'short', timeStyle: 'short' }).format(new Date(event.timestamp))} · {event.outcome.replaceAll('_', ' ')} · {event.choice ?? 'unanswered'} · {event.inputMode} · {event.replayCount} replays</li>)}</ul></details>}
  </details>;
}
