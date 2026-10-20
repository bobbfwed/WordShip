import { useEffect, useMemo, useState } from 'react';
import type { PlayLog, PracticeEvent, Session } from '../learning/records';
import type { Profile, Word, IndexedDBProfileRepository, ResetCategories } from '../storage/repository';
import { ProfileImage } from '../profiles/ProfileImage';
import { ProfileImagePicker } from './ProfileImagePicker';
import { reportForPlayLog, summarizeSessionEvents } from '../learning/sessionReports';
import { withMissionEditLock } from '../storage/editLock';
import './SessionReports.css';

export type ProfilePanelProps = {
  profiles: Profile[]; profile: Profile; sessions: Session[]; playLogs: PlayLog[]; events: PracticeEvent[]; words: Word[];
  stars: number; salvage: number; repository: IndexedDBProfileRepository;
  onSelect: (id: string) => Promise<void>; onCreate: (name: string) => Promise<void>;
  onRefresh: () => Promise<void>; onSetCounts: (counts: { stars: number; salvage: number }) => Promise<void>; onResetProgress: (categories: ResetCategories) => Promise<void>;
};

const duration = (ms: number) => {
  const minutes = Math.floor(ms / 60000), seconds = Math.floor(ms / 1000) % 60;
  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
};

export function ProfilePanel(props: ProfilePanelProps) {
  const [name, setName] = useState(''), [stars, setStars] = useState(String(props.stars)), [salvage, setSalvage] = useState(String(props.salvage));
  const [busy, setBusy] = useState(false), [status, setStatus] = useState('');
  const formatDate = (stamp: string) => new Intl.DateTimeFormat('en-US', { timeZone: props.profile.timezone, dateStyle: 'medium' }).format(new Date(stamp));
  const formatTime = (stamp: string) => new Intl.DateTimeFormat('en-US', { timeZone: props.profile.timezone, timeStyle: 'short' }).format(new Date(stamp));
  const [nickname, setNickname] = useState(props.profile.nickname);
  useEffect(() => setNickname(props.profile.nickname), [props.profile.nickname, props.profile.id]);
  useEffect(() => { setStars(String(props.stars)); setSalvage(String(props.salvage)); }, [props.stars, props.salvage, props.profile.id]);
  const reports = useMemo(() => [...props.sessions]
    .sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? '')).slice(0, 30).map(session => {
      const events = props.events.filter(event => event.sessionId === session.id);
      const elapsed = session.endedAt ? Math.max(0, Date.parse(session.endedAt) - Date.parse(session.startedAt)) : session.activeDurationMs;
      return { session, ...summarizeSessionEvents(events, props.events), elapsed };
    }), [props.sessions, props.events]);

  async function act(label: string, action: () => Promise<void>, lock = false) {
    setBusy(true); setStatus('Saving…');
    try { if (lock) await withMissionEditLock(action); else await action(); await props.onRefresh(); setStatus(label); }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save this profile change.'); }
    finally { setBusy(false); }
  }
  function reset(kind: 'wordCollection' | 'learningHistory' | 'adventureProgress' | 'salvageProgress', label: string) {
    const effects = {
      wordCollection: 'Restore the seven starter words and clear practice history and session reports. Saved sounds, ship rewards and profile image are kept.',
      learningHistory: 'Clear practice history and session reports. Words, sounds, ship rewards and profile image are kept.',
      adventureProgress: 'Set Adventure Stars to zero and clear map, weapon and burst upgrades. Salvage cosmetics and the profile image are kept.',
      salvageProgress: 'Set Salvage to zero and clear cosmetic ship upgrades. Adventure maps, weapons, abilities and the profile image are kept.',
    };
    if (!window.confirm(`${label} for ${props.profile.nickname || 'this pilot'}? ${effects[kind]} Other profiles are unchanged.`)) return;
    void act(`${label} reset.`, () => props.onResetProgress({ [kind]: true }), true);
  }

  return <section className="parent-panel profile-panel" aria-labelledby="profiles-heading">
    <h2 id="profiles-heading">Child profiles and progress</h2>
    <p>Each profile keeps its own word list, practice history, ship, and rewards on this device.</p>
    <label className="field-label" htmlFor="active-child-profile">Selected child</label>
    <div className="selected-profile"><ProfileImage avatar={props.profile.avatar} profileId={props.profile.id} label={`${props.profile.nickname || 'Selected pilot'} profile image`} />
    <select id="active-child-profile" value={props.profile.id} disabled={busy} onChange={event => void act('Profile selected.', () => props.onSelect(event.target.value))}>
      {props.profiles.map((profile, index) => <option key={profile.id} value={profile.id}>{profile.nickname || `Pilot ${index + 1}`}</option>)}
    </select></div>
    <label className="field-label" htmlFor="rename-child-profile">Pilot name</label><input id="rename-child-profile" maxLength={30} value={nickname} disabled={busy} onChange={event => setNickname(event.target.value)} />
    <button className="button secondary" disabled={busy} onClick={() => void act('Pilot name saved.', () => props.repository.renameProfile(props.profile.id, nickname))}>Save pilot name</button>
    <form className="button-row" onSubmit={event => { event.preventDefault(); void act('New profile created.', () => props.onCreate(name)); }}>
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
        if (!stars.trim() || !salvage.trim()) throw new Error('Enter both collection counts.');
        await props.onSetCounts({ stars: Number(stars), salvage: Number(salvage) });
      }, true)}>Save collection counts</button><p>Lowering a count keeps earned upgrades. Use the reset buttons to clear an upgrade collection.</p>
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
    {props.playLogs.length ? <ul className="session-report-list">{[...props.playLogs].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 30).map(log => {
      const report = reportForPlayLog(log, props.sessions, props.events);
      const elapsed = log.menuDurationMs + log.missionDurationMs + (log.salvageDurationMs ?? 0);
      return <li key={log.id}><details className="session-report"><summary><span className="session-report-date-time"><span className="session-report-date">{formatDate(log.startedAt)}</span><time dateTime={log.startedAt}>{formatTime(log.startedAt)}</time></span><span className="session-report-length">{log.endedAt ? duration(elapsed) : `In progress · ${duration(elapsed)} so far`}</span></summary>
        <div className="session-report-details"><p>{report.missionCount} learning missions · {duration(log.menuDurationMs)} in menus · {duration(log.missionDurationMs)} on learning missions ({duration(report.activeDurationMs)} active) · {duration(log.salvageDurationMs ?? 0)} on Salvage Run</p><Evidence report={report} /></div></details></li>;
    })}</ul> : <p>No play sessions recorded yet.</p>}
    <h3>Learning missions</h3>
    {reports.length ? <ul className="session-report-list">{reports.map(report =>
      <li key={report.session.id}><details className="session-report"><summary><span className="session-report-date-time"><span className="session-report-date">{formatDate(report.session.startedAt)}</span><time dateTime={report.session.startedAt}>{formatTime(report.session.startedAt)}</time></span><span className="session-report-length">{report.session.endedAt ? duration(report.elapsed) : `Unfinished · ${duration(report.session.activeDurationMs)} so far`}</span></summary>
        <div className="session-report-details"><p>{duration(report.session.activeDurationMs)} active · {report.session.completedPromptCount} questions completed</p><Evidence report={report} /></div></details></li>)}</ul> : <p>No missions recorded yet.</p>}
  </section>;
}

function Evidence({ report }: { report: ReturnType<typeof summarizeSessionEvents> }) {
  return <div className="session-evidence"><p>{report.newWords} new words introduced ({report.newRight} right, {report.newWrong} wrong attempts, {report.newModeled} modeled) · {report.reinforced} familiar words reinforced ({report.oldRight} right, {report.oldWrong} wrong attempts, {report.oldModeled} modeled)</p>
    <p>Spelling: {report.spelledWords} words completed · {report.spellingMistakes} wrong letters · {report.spellingTimeouts} timeouts</p>
    <p>Independent: {report.independentRight} right, {report.independentWrong} wrong · Guided: {report.assistedRight} right, {report.assistedWrong} wrong · {report.modeled} modeled completions · {report.skipped} skipped · {report.unanswered} unanswered/interrupted · {report.replays} replays</p></div>;
}
