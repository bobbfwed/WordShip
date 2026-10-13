import { useState } from 'react';
import { AudioPreview } from '../audio/preview';
import type { PhonicsItem } from '../learning/challenges';
import { missionComposition, missionEstimate, questionSequence, selectedSubjects, subjectNames, subjects, subjectSettings, validComposition, type MissionBlock } from '../learning/subjects';
import { eligibleFirstChoice } from '../learning/review';
import { recentConfusions } from '../learning/confusions';
import type { AudioAsset, PracticeEvent } from '../learning/records';
import type { IndexedDBProfileRepository, Profile, Word } from '../storage/repository';

export function SubjectSettingsPanel({ profile, onChange }: { profile: Profile; onChange: (profile: Profile) => void }) {
  const settings = subjectSettings(profile.subjects);
  const composition = missionComposition(profile.missionComposition);
  const update = (blocks: MissionBlock[]) => { if (validComposition(blocks)) onChange({ ...profile, missionComposition: blocks }); };
  const move = (index: number, direction: number) => {
    const blocks = [...composition]; [blocks[index], blocks[index + direction]] = [blocks[index + direction], blocks[index]]; update(blocks);
  };
  const sequence = questionSequence(composition, selectedSubjects('mixed', settings)), count = sequence.length;
  return <section className="parent-panel"><h2>Mission subjects</h2>
    <p>Choose how many questions to play and their order. New blocks start as Words, so choose Spelling in the block’s Subject menu. Retries stay on the same question. Save parent settings below.</p>
    {subjects.map(subject => <div className="subject-setting" key={subject}>
      <label className="check-label"><input type="checkbox" aria-label={`Enable ${subjectNames[subject]}`} checked={settings.enabled[subject] && settings.weights[subject] > 0}
        onChange={event => onChange({ ...profile, subjects: { ...settings, enabled: { ...settings.enabled, [subject]: event.target.checked }, weights: { ...settings.weights, [subject]: event.target.checked ? Math.max(1, settings.weights[subject]) : settings.weights[subject] } } })} />{subjectNames[subject]}</label>
    </div>)}
    <ol className="mission-composition">{composition.map((block, index) => <li key={index}>
      <label>Subject<select aria-label={`Block ${index + 1} subject`} value={block.subject} onChange={event => update(composition.map((item, i) => i === index ? { ...item, subject: event.target.value as MissionBlock['subject'] } : item))}>
        {subjects.map(subject => <option key={subject} value={subject}>{subjectNames[subject]}</option>)}</select></label>
      <label>Questions<input type="number" aria-label={`Block ${index + 1} questions`} min={1} max={50} value={block.questions}
        onChange={event => update(composition.map((item, i) => i === index ? { ...item, questions: Number(event.target.value) } : item))} /></label>
      <button className="button secondary" aria-label={`Move block ${index + 1} earlier`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
      <button className="button secondary" aria-label={`Move block ${index + 1} later`} disabled={index === composition.length - 1} onClick={() => move(index, 1)}>↓</button>
      <button className="button secondary" aria-label={`Remove block ${index + 1}`} disabled={composition.length === 1} onClick={() => update(composition.filter((_, i) => i !== index))}>Remove</button>
    </li>)}</ol>
    <button className="button secondary" disabled={composition.length >= 20 || composition.reduce((sum, block) => sum + block.questions, 0) >= 100}
      onClick={() => update([...composition, { subject: 'words', questions: 1 }])}>Add question block</button>
    <p>{count} enabled questions · {missionEstimate(count, sequence.filter(subject => subject === 'spelling').length)}. Up to 100 questions in 20 blocks; disabled subjects are skipped.</p>
    <p>Spelling uses the same active, approved words. Add a Spelling block anywhere in the mission order. Players get 25 seconds to start typing after the prompt, then a fresh 15 seconds after each letter press. Replay, Help and pauses stop the timer. A timeout keeps correct letters for another attempt. Completed spelling words give two extra seconds of drone combat.</p>
    <label className="field-label" htmlFor="math-range">Math range</label><select id="math-range" value={settings.mathMax}
      onChange={event => onChange({ ...profile, subjects: { ...settings, mathMax: Number(event.target.value) as 5 | 10 } })}><option value="10">0–10</option><option value="5">0–5</option></select>
    {(['addition', 'subtraction'] as const).map(operation => <label className="check-label" key={operation}><input type="checkbox" aria-label={`Enable ${operation}`} checked={settings[operation]}
      onChange={event => onChange({ ...profile, subjects: { ...settings, [operation]: event.target.checked } })} />{operation === 'addition' ? 'Addition' : 'Subtraction'}</label>)}
    <label className="check-label"><input type="checkbox" checked={settings.mathVisuals !== false} onChange={event => onChange({ ...profile, subjects: { ...settings, mathVisuals: event.target.checked } })} />Counting visuals (guided math)</label>
    <p className="fine-print">Counting shapes count as guided practice. Turn them off for independent mental arithmetic. If all subjects are disabled, missions wait for setup. Math stays within this range even after ship upgrades.</p>
  </section>;
}

export function SubjectEvidence({ events, sounds, words }: { events: PracticeEvent[]; sounds: PhonicsItem[]; words: Word[] }) {
  return <section className="parent-panel"><h2>Practice by subject</h2><div className="evidence-table"><table><thead><tr><th>Subject</th><th>Independent first attempts</th><th>Guided completions</th><th>Teaching / copy</th></tr></thead>
    <tbody>{subjects.map(subject => { const rows = events.filter(event => event.subject === subject), first = rows.filter(eligibleFirstChoice);
      return <tr key={subject}><th>{subjectNames[subject]}</th><td>{first.filter(event => event.outcome === 'independent_correct').length} / {first.length}</td><td>{rows.filter(event => event.outcome === 'assisted_correct').length}</td><td>{rows.filter(event => event.outcome === 'modeled_completion').length}</td></tr>; })}</tbody></table></div>
    <details><summary>Sound, math and spelling evidence</summary>{[...new Set(events.filter(event => event.subject !== 'words').map(event => JSON.stringify([event.subject, event.contentId])))].map(key => {
      const [subject, id] = JSON.parse(key) as [string, string];
      const rows = events.filter(event => event.subject === subject && event.contentId === id), first = rows.filter(eligibleFirstChoice), confusions = recentConfusions(rows);
      const parts = id.split(':');
      const label = subject === 'spelling' ? `Spelling: ${words.find(word => word.id === id)?.displayText ?? 'archived word'}`
        : sounds.find(sound => sound.id === id)?.parentLabel ?? `${parts[2]} ${parts[1] === 'addition' ? '+' : '−'} ${parts[3]}`;
      return <p key={key}><strong>{label}</strong>: first attempts {first.filter(event => event.outcome === 'independent_correct').length} / {first.length}; helped {rows.filter(event => event.outcome === 'assisted_correct').length}; teaching {rows.filter(event => event.outcome === 'modeled_completion').length}.{subject === 'spelling' ? ` Wrong letters: ${rows.filter(event => event.outcome.endsWith('incorrect')).length}; timeouts: ${rows.filter(event => event.outcome === 'timed_out').length}.` : ` Recent first-pick confusions: ${confusions.map(item => `${item.choice} (${item.count})`).join(', ') || 'none'}.`}</p>;
    })}</details><p className="fine-print">Recognition, sound matching, spelling and individual ordered math facts keep separate histories. Help, teaching and retries never become independent evidence.</p>
  </section>;
}

export function PhonicsPanel({ sounds, assets, repository, preview, onRefresh }: { sounds: PhonicsItem[]; assets: AudioAsset[];
  repository: IndexedDBProfileRepository; preview: AudioPreview; onRefresh: () => Promise<void> }) {
  return <section className="parent-panel"><h2>Reviewed letter sounds</h2>
    <p>Upload actual spoken sounds, then listen and approve their letter mappings. Whole-word recordings and letter names are unsuitable. Check stop consonants for an added vowel and vowels against your family's instruction and dialect.</p>
    {sounds.map(sound => <SoundRow key={sound.id} sound={sound} assets={assets} repository={repository} preview={preview} onRefresh={onRefresh} />)}
  </section>;
}
function SoundRow({ sound, assets, repository, preview, onRefresh }: { sound: PhonicsItem; assets: AudioAsset[]; repository: IndexedDBProfileRepository; preview: AudioPreview; onRefresh: () => Promise<void> }) {
  const [draft, setDraft] = useState(sound), [mapping, setMapping] = useState(sound.allowedGraphemes.join(', '));
  const [busy, setBusy] = useState(false), [reviewed, setReviewed] = useState(false), [message, setMessage] = useState('');
  const asset = assets.find(asset => asset.id === draft.audioRef);
  const mapped = () => ({ ...draft, allowedGraphemes: mapping.split(',').map(text => text.trim().toLowerCase()).filter(Boolean) });
  async function action(operation: () => Promise<void>) {
    setBusy(true); try { await operation(); await onRefresh(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save. Your edits are still here.'); } finally { setBusy(false); }
  }
  return <details className="word-row" onToggle={event => { if (!event.currentTarget.open) preview.cancel(); }}><summary><strong>{sound.parentLabel}</strong><span>{draft.enabled && draft.approved ? 'enabled · reviewed' : 'needs setup or disabled'}</span></summary>
    <label className="field-label">Valid letters (comma separated)<input disabled={busy} aria-label={`${sound.soundId} valid letters`} value={mapping} onChange={event => { setMapping(event.target.value); setReviewed(false); }} /></label>
    <label className="field-label">Upload sound recording (under 5 MB)<input type="file" aria-label={`Upload ${sound.soundId} sound`} accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/ogg,audio/webm" disabled={busy} onChange={event => {
      const file = event.target.files?.[0]; if (file) { setReviewed(false); void action(async () => { await repository.uploadSound(mapped(), file); const current = (await repository.phonicsItems()).find(item => item.id === sound.id)!; setDraft(current); setMessage('Recording saved. Preview before approving.'); }); }
    }} /></label>
    <div className="button-row"><button className="button secondary" disabled={busy || !asset?.blob} onClick={() => void action(async () => {
      setReviewed(false); const url = URL.createObjectURL(asset!.blob!); try { await preview.playFile(url); setReviewed(true); setMessage('Preview finished. Approve only if the sound and every letter mapping are correct.'); } finally { URL.revokeObjectURL(url); }
    })}>Preview {sound.soundId} sound</button>
    <button className="button primary" disabled={busy || !reviewed} onClick={() => void action(async () => { const item = mapped(); await repository.approveSound(item); setDraft({ ...item, enabled: true, approved: true }); setReviewed(false); setMessage('Sound and mapping approved and enabled.'); })}>Approve {sound.soundId} sound + letters</button>
    <button className="button secondary" disabled={busy} onClick={() => void action(async () => { const item = { ...mapped(), enabled: false, approved: false }; await repository.savePhonics(item); setDraft(item); setReviewed(false); setMessage('Mapping saved disabled; preview and approve to enable.'); })}>Save mapping disabled</button>
    <button className="button secondary" disabled={busy || !draft.approved || mapping !== draft.allowedGraphemes.join(', ')} onClick={() => void action(async () => { const item = { ...draft, enabled: !draft.enabled }; await repository.savePhonics(item); setDraft(item); setMessage(item.enabled ? 'Sound enabled.' : 'Sound disabled. History kept.'); })}>{draft.enabled ? 'Disable' : 'Enable'} {sound.soundId}</button></div><p role="status">{message}</p>
  </details>;
}
