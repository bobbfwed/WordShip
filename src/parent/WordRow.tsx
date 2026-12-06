import { useEffect, useMemo, useRef, useState } from 'react';
import defaults from '../../default-config.json';
import { AudioPreview } from '../audio/preview';
import { fallbackVoice, libraryClipFor, recordingFor, starterRecordings, isWordPronunciationApproved, wordAudioFile } from '../audio/words';
import { weightFactors, type Priority } from '../learning/words';
import { eligibleFirstChoice, summarizePractice } from '../learning/review';
import type { AudioAsset, PracticeEvent } from '../learning/records';
import { IndexedDBProfileRepository, localDate, type Profile, type Word } from '../storage/repository';
import { recentConfusions, totalReplays } from '../learning/confusions';
import './WordRow.css';

export type WordRowProps = { repository: IndexedDBProfileRepository; profile: Profile; word: Word; assets: AudioAsset[];
  events: PracticeEvent[]; voices: SpeechSynthesisVoice[]; onRefresh: () => Promise<void>; selectedVoiceURI: string; remoteVoiceConsent: boolean };

type PreviewKind = 'recording' | 'tts' | 'library';

export function WordRow(props: WordRowProps) {
  const [draft, setDraft] = useState(props.word), [status, setStatus] = useState('');
  const [previewed, setPreviewed] = useState<{ kind: PreviewKind; fingerprint: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const latestSavedWord = useRef(props.word), audio = useMemo(() => new AudioPreview(), []), mounted = useRef(true), previewRun = useRef(0), previewing = useRef(false);
  const voice = props.selectedVoiceURI ? props.voices.find(entry => entry.voiceURI === props.selectedVoiceURI) : fallbackVoice(props.profile, props.voices);
  const voiceSelectionSaved = props.selectedVoiceURI === props.profile.voiceURI && props.remoteVoiceConsent === props.profile.remoteVoiceConsent;
  const bundle = starterRecordings.find(asset => asset.transcript === draft.normalizedText);
  const uploaded = Boolean(draft.audioRef && !draft.audioRef.startsWith('bundled-word-'));
  const recording = recordingFor(draft, props.assets, false) ?? (uploaded ? undefined : bundle?.path);
  const asset = props.assets.find(entry => entry.id === draft.audioRef);
  const library = libraryClipFor(draft);
  const sourceId = draft.audioRef?.startsWith('bundled-word-') ? draft.audioRef : draft.audioRef ?? bundle?.id ?? 'none';
  const fingerprint = JSON.stringify([props.profile.id, draft.id, draft.normalizedText, draft.displayText, draft.pronunciationOverride ?? '', sourceId, asset?.hash,
    props.selectedVoiceURI, props.remoteVoiceConsent, voice?.lang, voice?.localService, voiceSelectionSaved]);
  const currentFingerprint = useRef(fingerprint); currentFingerprint.current = fingerprint;
  function cancelPreview() { previewRun.current++; audio.cancel(); setPreviewed(null); if (previewing.current) { previewing.current = false; setBusy(false); setStatus('Preview changed. Listen again before approving.'); } }
  useEffect(() => { cancelPreview(); }, [fingerprint, recording]);
  useEffect(() => { if (JSON.stringify(latestSavedWord.current) !== JSON.stringify(props.word)) { latestSavedWord.current = props.word; setDraft(props.word); setPreviewed(null); audio.cancel(); } }, [props.word, audio]);
  const events = props.events.filter(event => event.profileId === props.profile.id && event.subject === 'words' && event.contentId === draft.id);
  const practice = summarizePractice(events, props.profile.timezone), today = localDate(new Date(), props.profile.timezone), factors = weightFactors(draft, today, practice), confusions = recentConfusions(events);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; previewRun.current++; audio.cancel(); }; }, [audio]);
  async function save(word = draft) { setBusy(true); try { await props.repository.saveWord(word); setDraft(word); latestSavedWord.current = word; await props.onRefresh(); setStatus('Word saved.'); } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save. Edits are still here.'); } finally { setBusy(false); } }
  async function preview(kind: PreviewKind) {
    const run = ++previewRun.current; previewing.current = true; const stillCurrent = () => mounted.current && run === previewRun.current && fingerprint === currentFingerprint.current;
    setBusy(true); setPreviewed(null); setStatus('Playing preview…'); let url: string | undefined;
    try { if (kind === 'library' && library) await audio.say(draft.displayText, undefined, false);
      else if (kind === 'recording' && recording) { url = typeof recording === 'string' ? recording : URL.createObjectURL(recording); await audio.playFile(url); }
      else if (kind === 'tts' && voice && voiceSelectionSaved) await audio.speak(voice, props.remoteVoiceConsent, draft.pronunciationOverride || draft.displayText);
      else throw new Error('Choose a device voice, save the selection and consent, then preview again.');
      if (stillCurrent()) { setPreviewed({ kind, fingerprint }); setStatus('Preview finished. Approve only if the pronunciation is clear.'); }
    } catch (error) { if (stillCurrent()) setStatus(error instanceof Error ? error.message : 'Preview failed.'); }
    finally { if (url?.startsWith('blob:')) URL.revokeObjectURL(url); if (stillCurrent()) { previewing.current = false; setBusy(false); } }
  }
  async function approve() {
    if (!previewed || previewed.fingerprint !== fingerprint) return;
    if (previewed.kind === 'recording' && draft.audioRef && !draft.audioRef.startsWith('bundled-word-')) { setBusy(true); try { await props.repository.approveAudio(draft); setDraft({ ...draft, audioStatus: 'approved_recording' }); await props.onRefresh(); setStatus('Recording approved.'); } catch { setStatus('Could not save approval. Try again.'); } finally { setBusy(false); } }
    else if (previewed.kind === 'recording' && bundle) await save({ ...draft, audioRef: bundle.id, audioStatus: 'approved_recording' });
    else if (previewed.kind === 'tts' && voice) await save({ ...draft, audioRef: null, audioStatus: `approved_tts:${voice.voiceURI}` });
    else if (previewed.kind === 'library') await save({ ...draft, audioStatus: 'approved_tts:library' });
    setPreviewed(null);
  }
  async function upload(file: File) { setBusy(true); setPreviewed(null); try { await props.repository.saveAudio(draft, file); const current = (await props.repository.snapshot(props.profile.id)).words.find(word => word.id === draft.id); if (!current) throw new Error('Reload this profile before reviewing the recording.'); setDraft(current); await props.onRefresh(); setStatus('Recording saved. Preview it, then approve the pronunciation.'); } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save the recording.'); } finally { setBusy(false); } }
  // Preview what the game will play: a parent recording, else the narrator library, else the device voice.
  const sayable = Boolean(wordAudioFile(draft, props.assets) || fallbackVoice(props.profile, props.voices));
  const approved = isWordPronunciationApproved(draft) && sayable;
  const needsApproval = !approved;
  const previewKind: PreviewKind = uploaded && recording ? 'recording' : library ? 'library' : recording && !props.selectedVoiceURI ? 'recording' : 'tts';
  const canPreview = previewKind === 'library' ? true : previewKind === 'tts' ? Boolean(voice && voiceSelectionSaved && (voice.localService || props.remoteVoiceConsent)) : Boolean(recording);
  const sourceLabel = previewKind === 'library' ? 'WordShip voice' : previewKind === 'recording' ? (uploaded ? 'Your recording' : 'Starter recording') : 'Device voice';
  return <article className={`word-row ${approved ? 'is-approved' : 'needs-review'}`}>
    <details className="word-row-editor" onToggle={event => { if (!event.currentTarget.open) cancelPreview(); }}><summary><strong>{draft.displayText}</strong><span><span className="word-row-state">{approved ? 'Approved' : 'Needs pronunciation review'}</span> · {sourceLabel} · {practice.status}</span></summary>
      <div className="word-fields">
        <label>Introduced date<input type="date" aria-label={`${draft.normalizedText} introduced date`} max={today} value={draft.introducedDate} onChange={event => setDraft({ ...draft, introducedDate: event.target.value })} /></label>
        <label>Practice priority<select aria-label={`${draft.normalizedText} priority`} value={draft.priority} onChange={event => setDraft({ ...draft, priority: event.target.value as Priority })}>{['rare', 'normal', 'focus', 'paused'].map(priority => <option key={priority} value={priority}>{priority}</option>)}</select></label>
        <label className="check-label"><input type="checkbox" aria-label={`${draft.normalizedText} active`} checked={draft.active} onChange={event => setDraft({ ...draft, active: event.target.checked })} />Active (uncheck to archive)</label>
        <label>Display case<input aria-label={`${draft.normalizedText} display case`} value={draft.displayText} maxLength={12} onChange={event => setDraft({ ...draft, displayText: event.target.value })} /></label>
        <label>Pronunciation override for device speech<input aria-label={`${draft.normalizedText} pronunciation override`} value={draft.pronunciationOverride ?? ''} maxLength={80} onChange={event => { setPreviewed(null); setDraft({ ...draft, pronunciationOverride: event.target.value, audioStatus: 'needs_review' }); }} /></label>
        <label className="check-label"><input type="checkbox" aria-label={`${draft.normalizedText} needs pronunciation review`} checked={!isWordPronunciationApproved(draft)} onChange={event => { setPreviewed(null); setDraft({ ...draft, audioStatus: event.target.checked ? 'needs_review' : 'approved_tts:default' }); }} />Needs pronunciation review</label>
      </div>
      <p>{factors.age} days old · relative weight {factors.weight.toFixed(2)}: age ×{factors.recency}, priority ×{factors.priority}, practice need ×{factors.need}, due review ×{factors.reviewDue}.</p>
      <p>{practice.reviewDueAt ? `Review ${practice.reviewDueAt <= today ? 'due' : 'scheduled'}: ${practice.reviewDueAt}. Review interval: ${defaults.scheduling.reviewIntervalsDays[practice.reviewStage]} days.` : 'No review date yet.'} Last target practice: {practice.lastPracticedAt ? localDate(new Date(practice.lastPracticedAt), props.profile.timezone) : 'none'}.</p>
      <p className="fine-print">Weights apply after audio approval. Every fifth new target reserves older content when available; recent targets are avoided where the list allows. Readiness needs five correct in the last six eligible first picks across three missions and two local days. Help and teaching do not advance reviews.</p>
      <div className="button-row"><button className="button secondary" disabled={busy} onClick={() => void save()}>Save {draft.normalizedText}</button>
        {recording && <button className="button secondary" disabled={busy} onClick={() => void preview('recording')}>Preview recording</button>}
        {props.selectedVoiceURI && recording && <button className="button primary" disabled={busy || previewed?.kind !== 'recording' || previewed.fingerprint !== fingerprint} onClick={() => void approve()}>Approve recording</button>}
        {voice && <button className="button secondary" disabled={busy || !voiceSelectionSaved || (!voice.localService && !props.remoteVoiceConsent)} onClick={() => void preview('tts')}>Preview voice</button>}
      </div>
      {(!voice || !voiceSelectionSaved || (!voice.localService && !props.remoteVoiceConsent)) && <p>{!voiceSelectionSaved ? 'Save the word voice before previewing.' : !props.selectedVoiceURI ? 'Choose a device voice for this word, or upload a recording.' : !voice ? 'The saved voice is unavailable on this device.' : 'Choose a local voice or allow remote device speech.'}</p>}
      <label className="field-label">Upload a whole-word recording (under 5 MB)<input aria-label={`Upload ${draft.normalizedText} recording`} type="file" accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/ogg,audio/webm" disabled={busy} onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); }} /></label>
      <p>First picks: {practice.independentCorrect} of {practice.eligibleFirstChoices}. Completed with help: {practice.assistedCompletions}. Teaching: {practice.teachingCompletions}. Unanswered or interrupted: {practice.unanswered}.</p><p>Replay requests: {totalReplays(events)} across recorded prompts.</p>
      <p>Recent first-pick confusions (last 30 eligible first picks): {confusions.length ? confusions.map(item => `${item.choice} (${item.count})`).join(', ') : 'none recorded'}. These may reflect movement or a selection slip as well as reading difficulty.</p>
      {events.length > 0 && <details><summary>Recent practice selections</summary><ul>{events.slice(-10).reverse().map(event => <li key={event.eventId}>{new Intl.DateTimeFormat('en-US', { timeZone: props.profile.timezone, dateStyle: 'short', timeStyle: 'short' }).format(new Date(event.timestamp))} · {event.outcome.replaceAll('_', ' ')} · {event.choice ?? 'unanswered'} · {event.inputMode} · {event.replayCount} replays</li>)}</ul></details>}
    </details>
    <div className="word-row-actions">
      <button className="button secondary" aria-label={`Preview ${draft.normalizedText} ${previewKind === 'tts' ? 'voice' : previewKind === 'library' ? 'narrator' : 'recording'}`} disabled={busy || !canPreview} onClick={() => void preview(previewKind)}>Preview</button>
      {needsApproval && <button className="button primary" aria-label={`Approve ${draft.normalizedText} pronunciation`} disabled={busy || !previewed || previewed.fingerprint !== fingerprint} onClick={() => void approve()}>Approve</button>}
    </div>
    <p className="feedback" role="status">{status}</p>
    {(!canPreview && !sayable) && <p className="word-row-setup">Choose and save an available word voice, or use an approved recording. <button type="button" className="button secondary" onClick={() => { const select = document.getElementById('parent-voice'); select?.scrollIntoView({ block: 'center' }); select?.focus({ preventScroll: true }); }}>Voice settings</button></p>}
  </article>;
}
