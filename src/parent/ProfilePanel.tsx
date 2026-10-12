import { useEffect, useMemo, useState } from 'react';
import type { PlayLog, PracticeEvent, Session } from '../learning/records';
import type { Profile, Word, IndexedDBProfileRepository } from '../storage/repository';
import { ProfileImage } from '../profiles/ProfileImage';
import { ProfileImagePicker } from './ProfileImagePicker';

export type ProfilePanelProps = {
  profiles: Profile[]; profile: Profile; sessions: Session[]; playLogs: PlayLog[]; events: PracticeEvent[]; words: Word[];
  stars: number; salvage: number; repository: IndexedDBProfileRepository;
  onSelect: (id: string) => Promise<void>; onCreate: (name: string) => Promise<void>;
  onRefresh: () => Promise<void>; onSetStars: (value: number) => Promise<void>; onSetSalvage: (value: number) => Promise<void>;
};

const correct = new Set(['independent_correct', 'assisted_correct', 'modeled_completion']);
const wrong = new Set(['independent_incorrect', 'assisted_incorrect']);
const duration = (ms: number) => {
  const minutes = Math.floor(ms / 60000), seconds = Math.floor(ms / 1000) % 60;
  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
};

export function ProfilePanel(props: ProfilePanelProps) {
  const [name, setName] = useState(''), [stars, setStars] = useState(String(props.stars)), [salvage, setSalvage] = useState(String(props.salvage));
  const [busy, setBusy] = useState(false), [status, setStatus] = useState('');
  useEffect(() => { setStars(String(props.stars)); setSalvage(String(props.salvage)); }, [props.stars, props.salvage, props.profile.id]);
  const reports = useMemo(() => props.sessions.filter(session => session.endedAt)
    .sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? '')).slice(0, 30).map(session => {
      const events = props.events.filter(event => event.sessionId === session.id);
      const wordEvents = events.filter(event => event.subject === 'words');
      const newWords = new Set(wordEvents.filter(event => event.outcome === 'modeled_completion').map(event => event.contentId));
      const reinforced = new Set(wordEvents.filter(event => correct.has(event.outcome) && !newWords.has(event.contentId)).map(event => event.contentId));
      const newAttempts = wordEvents.filter(event => newWords.has(event.contentId));
      const oldAttempts = wordEvents.filter(event => !newWords.has(event.contentId));
      const rightCount = events.filter(event => correct.has(event.outcome)).length;
      const wrongCount = events.filter(event => wrong.has(event.outcome)).length;
      const elapsed = session.endedAt ? Math.max(0, Date.parse(session.endedAt) - Date.parse(session.startedAt)) : session.activeDurationMs;
      return { session, newWords: newWords.size, reinforced: reinforced.size, newRight: newAttempts.filter(event => correct.has(event.outcome)).length,
        newWrong: newAttempts.filter(event => wrong.has(event.outcome)).length, oldRight: oldAttempts.filter(event => correct.has(event.outcome)).length,
        oldWrong: oldAttempts.filter(event => wrong.has(event.outcome)).length, rightCount, wrongCount, elapsed };
    }), [props.sessions, props.events]);

  async function act(label: string, action: () => Promise<void>) {
    setBusy(true); setStatus('Saving…');
    try { await action(); await props.onRefresh(); setStatus(label); }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save this profile change.'); }
    finally { setBusy(false); }
  }
  function reset(kind: 'wordCollection' | 'learningHistory' | 'adventureProgress' | 'salvageProgress', label: string) {
    if (!window.confirm(`${label} for ${props.profile.nickname || 'this pilot'}? This only affects the selected profile.`)) return;
    void act(`${label} reset.`, () => props.repository.resetProfile({ [kind]: true }));
  }

  return <section className="parent-panel profile-panel" aria-labelledby="profiles-heading">
    <h2 id="profiles-heading">Child profiles and progress</h2>
    <p>Each profile keeps its own word list, practice history, ship, and rewards on this device.</p>
    <label className="field-label" htmlFor="active-child-profile">Selected child</label>
    <div className="selected-profile"><ProfileImage avatar={props.profile.avatar} profileId={props.profile.id} label={`${props.profile.nickname || 'Selected pilot'} profile image`} />
    <select id="active-child-profile" value={props.profile.id} disabled={busy} onChange={event => void act('Profile selected.', () => props.onSelect(event.target.value))}>
      {props.profiles.map((profile, index) => <option key={profile.id} value={profile.id}>{profile.nickname || `Pilot ${index + 1}`}</option>)}
    </select></div>
    <form className="button-row" onSubmit={event => { event.preventDefault(); if (name.trim()) void act('New profile created.', () => props.onCreate(name)); }}>
      <label className="field-label" htmlFor="new-child-name">Add a child profile</label>
      <input id="new-child-name" maxLength={30} value={name} onChange={event => setName(event.target.value)} placeholder="Pilot name (optional)" />
      <button className="button secondary" type="submit" disabled={busy}>Create profile</button>
    </form>
    <ProfileImagePicker profile={props.profile} repository={props.repository} disabled={busy} onRefresh={props.onRefresh} onBusyChange={setBusy} />
    <div className="profile-count-controls">
      <label className="field-label" htmlFor="profile-adventure-stars">Set Adventure Stars</label>
      <input id="profile-adventure-stars" type="number" min="0" max="100000" value={stars} onChange={event => setStars(event.target.value)} />
      <label className="field-label" htmlFor="profile-salvage">Set Salvage</label>
      <input id="profile-salvage" type="number" min="0" max="100000" value={salvage} onChange={event => setSalvage(event.target.value)} />
      <button className="button secondary" disabled={busy} onClick={() => void act('Collection counts saved.', async () => {
        await props.onSetStars(Number(stars)); await props.onSetSalvage(Number(salvage));
      })}>Save collection counts</button>
    </div>
    <div className="button-row profile-resets">
      <button className="button secondary" disabled={busy} onClick={() => reset('learningHistory', 'Practice history and session reports')}>Reset learning history</button>
      <button className="button secondary" disabled={busy} onClick={() => reset('wordCollection', 'Word list and learning history')}>Reset word collection</button>
      <button className="button secondary" disabled={busy} onClick={() => reset('adventureProgress', 'Adventure Star progress')}>Reset Adventure Stars</button>
      <button className="button secondary" disabled={busy} onClick={() => reset('salvageProgress', 'Salvage and cosmetic collection')}>Reset Salvage collection</button>
    </div>
    <p className="feedback" role="status">{status}</p>
    <h3>Play sessions</h3>
    <p>{props.words.length} words in this profile’s collection.</p>
    {props.playLogs.length ? <ul className="session-report-list">{[...props.playLogs].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 30).map(log =>
      <li key={log.id}><strong>{new Date(log.startedAt).toLocaleString()}</strong> · {duration(log.menuDurationMs + log.missionDurationMs + (log.salvageDurationMs ?? 0))} total · {log.missionCount} learning missions · {duration(log.menuDurationMs)} in menus · {duration(log.missionDurationMs)} on learning missions · {duration(log.salvageDurationMs ?? 0)} on Salvage Run</li>)}</ul> : <p>No play sessions recorded yet.</p>}
    <h3>Learning missions</h3>
    {reports.length ? <ul className="session-report-list">{reports.map(report =>
      <li key={report.session.id}><strong>{new Date(report.session.startedAt).toLocaleString()}</strong> · {report.elapsed ? duration(report.elapsed) : 'duration unavailable'} · {report.session.completedPromptCount} questions ({report.rightCount} right, {report.wrongCount} wrong) · {report.newWords} new words learned ({report.newRight} right, {report.newWrong} wrong attempts) · {report.reinforced} familiar words reinforced ({report.oldRight} right, {report.oldWrong} wrong attempts)</li>)}</ul> : <p>No completed missions recorded yet.</p>}
  </section>;
}
