import { useState } from 'react';
import { decodeBackup, decodeWords, encodeBackup, encodeWords, wordConflicts, type SaveSnapshot, type WordPack } from '../storage/backups';
import type { IndexedDBProfileRepository, Profile, Word } from '../storage/repository';
import { ProfileImage } from '../profiles/ProfileImage';

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BackupPanel({ repository, words, profile, cloudOwnerUid, onRefresh, onBusy, onRestored, onMerged, onBeforeRestore, onAfterRestore }: {
  cloudOwnerUid?: string;
  repository: IndexedDBProfileRepository; words: Word[]; profile: Profile;
  onRefresh: () => Promise<void>; onBusy: (busy: boolean) => void; onRestored: (profile: Profile) => void;
  onMerged: () => void;
  onBeforeRestore: () => Promise<void>; onAfterRestore: () => void;
}) {
  const [busy, setBusy] = useState(false), [status, setStatus] = useState('');
  const [pack, setPack] = useState<WordPack | null>(null), [backup, setBackup] = useState<SaveSnapshot | null>(null);
  const [confirmed, setConfirmed] = useState(false), [policy, setPolicy] = useState<'keep' | 'imported'>('keep');
  const conflicts = pack ? wordConflicts(words, pack.words) : [];
  async function operation(action: () => Promise<void>, locked = false) {
    setBusy(true); onBusy(true);
    try {
      if (locked) {
        if (!navigator.locks) throw new Error('This browser cannot coordinate save transfers. Use localhost or HTTPS in a current browser.');
        await navigator.locks.request('wordship-play', { ifAvailable: true }, async lock => {
          if (!lock) throw new Error('Finish the mission in the other tab before transferring saves.');
          await action();
        });
      } else await action();
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not complete the transfer. Your current save is unchanged.'); }
    finally { setBusy(false); onBusy(false); }
  }
  async function exportFile(full: boolean) {
    await operation(async () => {
      const saved = await repository.snapshot();
      const blob = full ? await encodeBackup(saved) : encodeWords(saved.words);
      downloadBlob(blob, full ? 'wordship-full-backup.zip' : 'wordship-word-list.json');
      setStatus('Download requested. Check your Downloads folder before relying on the backup.');
    }, true);
  }
  function preview(file: File, full: boolean) {
    setPack(null); setBackup(null); setConfirmed(false); setStatus('Checking the selected file…');
    void operation(async () => {
      if (full) setBackup(await decodeBackup(file)); else setPack(await decodeWords(file, profile.timezone));
      setStatus('File checked. Review the preview before importing.');
    });
  }
  return <section className="parent-panel" aria-labelledby="backup-heading">
    <h2 id="backup-heading">Backups and manual transfer</h2>
    <p>Word-list JSON merges homework without replacing your ship or practice history. Full ZIP includes the selected profile’s image, settings, words, history, rewards, outfit, and uploaded recordings. Optional Google sync is configured separately in Cloud Sync; recordings and profile images travel through ZIP backups.</p>
    <div className="button-row"><button className="button secondary" disabled={busy} onClick={() => void exportFile(false)}>Export word list JSON</button>
      <button className="button secondary" disabled={busy} onClick={() => void exportFile(true)}>Export full backup ZIP</button></div>
    <label className="field-label" htmlFor="word-list-import">Preview word-list JSON (under 5 MB)</label>
    <input id="word-list-import" type="file" accept=".json,application/json" disabled={busy} onChange={event => { const file = event.target.files?.[0]; if (file) preview(file, false); event.target.value = ''; }} />
    {pack && <div className="import-preview" aria-label="Word import preview">
      <p>{pack.words.length} words in file · {pack.words.filter(word => !words.some(current => current.normalizedText === word.normalizedText)).length} new · {conflicts.length} metadata conflicts.</p>
      <p>Words: {pack.words.map(word => word.displayText).join(', ') || 'none'}</p>
      {conflicts.length > 0 && <><p>Different dates, priorities, or active settings: {conflicts.map(word => word.displayText).join(', ')}.</p>
        <label htmlFor="conflict-policy">Existing words</label><select id="conflict-policy" value={policy} onChange={event => setPolicy(event.target.value as typeof policy)}>
          <option value="keep">Keep existing dates, priorities and active settings</option><option value="imported">Use imported dates, priorities and active settings</option>
        </select></>}
      <p>Existing IDs, creation dates, audio approvals, and practice history stay intact. Uploaded audio transfers only in a full ZIP. New device-voice words need pronunciation review.</p>
      <button className="button primary" disabled={busy} onClick={() => void operation(async () => {
        const count = await repository.mergeWordPack(pack.words, policy === 'imported');
        await onRefresh(); onMerged(); setPack(null); setStatus(`Imported ${count} new words. Ship progress and practice history were preserved.`);
      }, true)}>Merge previewed word list</button>
    </div>}
    <label className="field-label" htmlFor="full-backup-import">Preview full ZIP backup (under 100 MB)</label>
    <input id="full-backup-import" type="file" accept=".zip,application/zip" disabled={busy} onChange={event => { const file = event.target.files?.[0]; if (file) preview(file, true); event.target.value = ''; }} />
    {backup && <div className="import-preview" aria-label="Full restore preview">
      <ProfileImage avatar={backup.profile.avatar} profileId={backup.profile.id} label="Backed-up pilot profile image" />
      <p>Restore {backup.profile.nickname || 'local pilot'}: {backup.words.length} words · {backup.events.length} practice events · {backup.inventory.lifetimeStars} Adventure Stars · {backup.inventory.salvage ?? 0} Salvage · {backup.audio.length} uploaded recordings.</p>
      <p>{cloudOwnerUid ? 'This merges the backup into the connected child. Existing earned records stay saved and matching reward IDs count once.' : 'This replaces the selected profile, including its image and progress.'} Other child profiles stay saved. Export this profile’s current full backup above first if you want to keep it. Device voices may need to be selected again on a different device.</p>
      {cloudOwnerUid && backup.profile.cloudOwnerUid && backup.profile.cloudOwnerUid !== cloudOwnerUid && <p>This backup came from a different cloud account. Confirming transfers these records into the currently connected account; it does not sign in as the backup owner.</p>}
      <label className="check-label"><input type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)} />{cloudOwnerUid ? 'Merge this backup with the selected cloud child.' : 'Replace the selected profile with this backup.'}</label>
      <button className="button primary" disabled={busy || !confirmed} onClick={() => void operation(async () => {
        await onBeforeRestore();
        try { await repository.replaceSnapshot(backup); setBackup(null); setConfirmed(false); }
        finally { onAfterRestore(); }
        const restoredProfile = (await repository.load()).profile;
        await onRefresh(); onRestored(restoredProfile); setStatus(cloudOwnerUid ? 'Backup merged. Existing and imported earned progress are retained.' : 'Full backup restored. Your saved history, ship, and recordings are ready.');
      }, true)}>{cloudOwnerUid ? 'Merge save with previewed backup' : 'Replace save with previewed backup'}</button>
    </div>}
    <p className="feedback" role="status">{status}</p>
  </section>;
}
