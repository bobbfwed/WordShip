import { useState } from 'react';
import { AudioPreview } from '../audio/preview';
import type { PhonicsItem } from '../learning/challenges';
import { subjectNames, subjects, subjectSettings } from '../learning/subjects';
import { eligibleFirstChoice } from '../learning/review';
import { recentConfusions } from '../learning/confusions';
import type { AudioAsset, PracticeEvent } from '../learning/records';
import type { IndexedDBProfileRepository, Profile } from '../storage/repository';

export function SubjectSettingsPanel({ profile, onChange }: { profile: Profile; onChange: (profile: Profile) => void }) {
  const settings = subjectSettings(profile.subjects);
  return <section className="parent-panel"><h2>Mission subjects</h2>
    <p>Mixed missions use short blocks, normally 60% words, 20% sounds and 20% math. Enabled weights are rescaled to fill the mission. Save parent settings below.</p>
    {subjects.map(subject => <div className="subject-setting" key={subject}>
      <label className="check-label"><input type="checkbox" aria-label={`Enable ${subjectNames[subject]}`} checked={settings.enabled[subject]}
        onChange={event => onChange({ ...profile, subjects: { ...settings, enabled: { ...settings.enabled, [subject]: event.target.checked } } })} />{subjectNames[subject]}</label>
      <label>Relative weight<input type="number" aria-label={`${subjectNames[subject]} weight`} min="0" max="100" step="0.1" value={settings.weights[subject]}
        onChange={event => onChange({ ...profile, subjects: { ...settings, weights: { ...settings.weights, [subject]: Math.max(0, Math.min(100, Number(event.target.value))) } } })} /></label>
    </div>)}
    <label className="field-label" htmlFor="math-range">Math range</label><select id="math-range" value={settings.mathMax}
      onChange={event => onChange({ ...profile, subjects: { ...settings, mathMax: Number(event.target.value) as 5 | 10 } })}><option value="10">0–10</option><option value="5">0–5</option></select>
    {(['addition', 'subtraction'] as const).map(operation => <label className="check-label" key={operation}><input type="checkbox" aria-label={`Enable ${operation}`} checked={settings[operation]}
      onChange={event => onChange({ ...profile, subjects: { ...settings, [operation]: event.target.checked } })} />{operation === 'addition' ? 'Addition' : 'Subtraction'}</label>)}
    <p className="fine-print">A zero weight disables that subject. If all subjects are disabled, missions wait for setup. Math stays within this range even after ship upgrades.</p>
  </section>;
}

export function SubjectEvidence({ events, sounds }: { events: PracticeEvent[]; sounds: PhonicsItem[] }) {
  return <section className="parent-panel"><h2>Practice by subject</h2><div className="evidence-table"><table><thead><tr><th>Subject</th><th>Independent first picks</th><th>With help</th><th>Teaching</th></tr></thead>
    <tbody>{subjects.map(subject => { const rows = events.filter(event => event.subject === subject), first = rows.filter(eligibleFirstChoice);
      return <tr key={subject}><th>{subjectNames[subject]}</th><td>{first.filter(event => event.outcome === 'independent_correct').length} / {first.length}</td><td>{rows.filter(event => event.outcome === 'assisted_correct').length}</td><td>{rows.filter(event => event.outcome === 'modeled_completion').length}</td></tr>; })}</tbody></table></div>
    <details><summary>Sound and math fact evidence</summary>{[...new Set(events.filter(event => event.subject !== 'words').map(event => event.contentId))].map(id => {
      const rows = events.filter(event => event.contentId === id), first = rows.filter(eligibleFirstChoice), confusions = recentConfusions(rows);
      const parts = id.split(':');
      const label = sounds.find(sound => sound.id === id)?.parentLabel ?? `${parts[2]} ${parts[1] === 'addition' ? '+' : '−'} ${parts[3]}`;
      return <p key={id}><strong>{label}</strong>: first picks {first.filter(event => event.outcome === 'independent_correct').length} / {first.length}; helped {rows.filter(event => event.outcome === 'assisted_correct').length}; teaching {rows.filter(event => event.outcome === 'modeled_completion').length}. Recent first-pick confusions: {confusions.map(item => `${item.choice} (${item.count})`).join(', ') || 'none'}.</p>;
    })}</details><p className="fine-print">Recognition, sound matching and individual ordered math facts keep separate histories. Help, teaching and retries never become independent evidence.</p>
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
