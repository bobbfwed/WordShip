import { useEffect, useRef, useState } from 'react';
import type { CloudUi } from '../app/CloudApp';
import type { IndexedDBProfileRepository } from '../storage/repository';
import { encodeBackup } from '../storage/backups';
import { downloadBlob } from './BackupPanel';
import type { SyncRecord } from '../sync/types';
import { withMissionEditLock } from '../storage/editLock';

export function CloudSyncSettings({ cloud, repository, profileId, words, stars }: {
  cloud: CloudUi; repository: IndexedDBProfileRepository; profileId: string; words: number; stars: number;
}) {
  const googleButton = useRef<HTMLDivElement>(null);
  const [showGoogle, setShowGoogle] = useState(false), [notice, setNotice] = useState('');
  const [confirmMerge, setConfirmMerge] = useState(false), [confirmSignout, setConfirmSignout] = useState(false);
  const [history, setHistory] = useState<SyncRecord[]>([]);
  const user = cloud.authState.currentUser;
  useEffect(() => {
    if (!showGoogle || !cloud.auth || !googleButton.current) return;
    let active = true, cleanup: (() => void) | undefined;
    void cloud.auth.renderGoogleButton(googleButton.current).then(dispose => {
      if (active) cleanup = dispose; else dispose();
    }).catch(reason => { if (active) setNotice(reason instanceof Error ? reason.message : 'Google sign-in could not load. Try the browser redirect.'); });
    return () => { active = false; cleanup?.(); };
  }, [showGoogle, cloud.auth]);
  useEffect(() => { setConfirmMerge(false); }, [cloud.preview]);
  async function exportBackup() {
    try { await withMissionEditLock(async () => { downloadBlob(await encodeBackup(await repository.snapshot(profileId)), 'wordship-full-backup.zip'); }); setNotice('Backup download requested. Check your Downloads folder.'); }
    catch (reason) { setNotice(reason instanceof Error ? reason.message : 'Backup could not be exported.'); }
  }
  const sameAccount = Boolean(user && cloud.ownerUid === user.uid);
  const localSibling = Boolean(cloud.ownerUid && cloud.linkedProfileId && cloud.linkedProfileId !== profileId);
  const connected = sameAccount && !localSibling;
  const status = localSibling ? 'Saved on this device · this child is not linked' : cloud.syncState.status === 'attention' ? 'Sync needs attention'
    : cloud.syncState.status === 'syncing' ? 'Syncing…'
      : cloud.syncState.status === 'synced' ? 'Synced'
        : cloud.ownerUid ? `Saved offline · ${cloud.syncState.pending} changes waiting` : 'Sign in to sync';
  return <section className="parent-panel cloud-settings" aria-labelledby="cloud-heading" data-speech-ignore>
    <h2 id="cloud-heading">Cloud Sync</h2>
    <p>Connect your Google account to keep words, ships, and progress in sync across devices. Playing on this device does not require sign-in.</p>
    <p>Account: <strong>{user ? user.email ?? user.displayName ?? 'Google account' : 'Not connected'}</strong></p>
    {cloud.ownerUid && !sameAccount && <p>This offline save belongs to a previously connected account. Sign in to that account to upload its pending progress. Other Google accounts use separate saves.</p>}
    {localSibling && <p>This child is saved only on this device. Cloud Sync is linked to the account’s primary child; select that child to review its status.</p>}
    <p role="status">{status}</p>
    <p>Last confirmed cloud sync: {cloud.syncState.lastSyncedAt ? new Date(cloud.syncState.lastSyncedAt).toLocaleString() : 'Not yet confirmed'} · {cloud.syncState.pending} pending local entries.</p>
    {cloud.authState.status === 'unconfigured' && <p>Google sign-in needs Firebase project configuration. Local play and ZIP backups are available. See docs/FIREBASE_SETUP.md.</p>}
    {!user && cloud.authState.status !== 'unconfigured' && <div className="button-row">
      <button className="button secondary" disabled={cloud.busy} onClick={() => setShowGoogle(true)}>Connect Google</button>
      <button className="button secondary" disabled={cloud.busy} onClick={() => { void cloud.auth?.redirect().catch(reason => setNotice(String(reason))); }}>Continue with Google in browser</button>
    </div>}
    {showGoogle && !user && <div ref={googleButton} aria-label="Official Google sign-in button" />}
    {user && !sameAccount && <button className="button secondary" disabled={cloud.busy} onClick={() => void cloud.review(profileId)}>Review cloud connection</button>}
    {cloud.preview && !sameAccount && <div className="import-preview" aria-label="Cloud association preview">
      <p>This pilot: {cloud.preview.localWords} words · {cloud.preview.localStars} Adventure Stars. Cloud: approximately {cloud.preview.cloudWords} words · {cloud.preview.cloudStars} earned Adventure Stars before parent adjustments.</p>
      <p>Unique earned progress will be combined. Existing local guest saves remain on this device. The initial cloud account contains one child; other local child profiles stay separate.</p>
      {!cloud.ownerUid && <label className="check-label"><input type="checkbox" checked={confirmMerge} onChange={event => setConfirmMerge(event.target.checked)} />Merge this device’s selected pilot with this Google account.</label>}
      <div className="button-row"><button className="button primary" disabled={cloud.busy || !confirmMerge || Boolean(cloud.ownerUid)} onClick={() => void cloud.connect(true)}>Confirm merge and connect</button>
        <button className="button secondary" disabled={cloud.busy} onClick={() => void cloud.connect(false)}>Open this account’s save</button></div>
    </div>}
    <div className="button-row">
      {connected && <button className="button secondary" disabled={cloud.busy} onClick={() => void cloud.syncNow()}>Sync now</button>}
      <button className="button secondary" disabled={cloud.busy} onClick={() => void exportBackup()}>Export selected pilot ZIP</button>
      <button className="button secondary" disabled={cloud.busy} onClick={() => void cloud.localOnly()}>Not now (play on this device)</button>
    </div>
    {user && <><label className="check-label"><input type="checkbox" checked={confirmSignout} onChange={event => setConfirmSignout(event.target.checked)} />I understand {cloud.syncState.pending} pending changes stay in this account’s local save until I sign in again.</label>
      <button className="button secondary" disabled={cloud.busy || !confirmSignout} onClick={() => void cloud.signOut()}>Sign out</button></>}
    <p>Words, settings and progress synchronize. Uploaded recordings remain on each device; re-import or approve supported audio on a new device. Device voices also need checking there. Downloads apply in menus after leaving this editor.</p>
    <p>This trusted device can access the connected household’s private data. Pilot nicknames and profile images remain local. No ads or analytics are enabled. Export backups here; cloud removal currently uses the parent’s Firebase console (see setup instructions).</p>
    {cloud.ownerUid && !localSibling && <details><summary>Recent parent changes and conflicting choices</summary>
      <p>Changes use a deterministic logical order. This order cannot tell which disconnected edit happened later in real time. To choose a different value, edit the word, setting or ship slot again; the previous operations remain saved.</p>
      <button className="button secondary" onClick={() => { void repository.syncConflictHistory().then(records => setHistory(records.slice(-50).reverse())).catch(reason => setNotice(String(reason))); }}>Load recent changes</button>
      <ul>{history.map(record => <li key={record.id}>{String(record.payload.wordKey ?? record.payload.slot ?? record.payload.field ?? record.kind)}: {JSON.stringify(record.payload.value ?? record.payload.action)} · {record.deviceId.slice(0, 8)}</li>)}</ul>
    </details>}
    {(notice || cloud.error || cloud.authState.error || cloud.syncState.error) && <p role="alert">{cloud.error || cloud.syncState.error || cloud.authState.error || notice}</p>}
    <span className="fine-print">Selected local pilot: {words} words · {stars} Adventure Stars.</span>
  </section>;
}
