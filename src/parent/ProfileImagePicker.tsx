import { useEffect, useState } from 'react';
import { avatarColors, avatarShapes, defaultAvatar, readProfileImage, type BadgeAvatar, type ProfileAvatar } from '../profiles/avatars';
import { ProfileImage } from '../profiles/ProfileImage';
import type { IndexedDBProfileRepository, Profile } from '../storage/repository';

export function ProfileImagePicker({ profile, repository, disabled, onRefresh, onBusyChange }: {
  profile: Profile; repository: IndexedDBProfileRepository; disabled: boolean;
  onRefresh: () => Promise<void>; onBusyChange: (busy: boolean) => void;
}) {
  const [draft, setDraft] = useState<ProfileAvatar>(() => profile.avatar ?? defaultAvatar(profile.id));
  const [busy, setBusy] = useState(false), [status, setStatus] = useState(''), [error, setError] = useState('');
  const savedImage = JSON.stringify(profile.avatar ?? defaultAvatar(profile.id));
  useEffect(() => { setDraft(profile.avatar ?? defaultAvatar(profile.id)); setError(''); }, [profile.id, savedImage]);
  const badge = draft.kind === 'badge' ? draft : defaultAvatar(profile.id);

  function choose(patch: Partial<BadgeAvatar>) { setDraft({ ...badge, ...patch }); setError(''); setStatus('Preview ready. Save to use this image.'); }
  function working(value: boolean) { setBusy(value); onBusyChange(value); }
  async function upload(file: File) {
    working(true); setError(''); setStatus('Checking image…');
    try { setDraft(await readProfileImage(file)); setStatus('Upload preview ready. Save to use this image.'); }
    catch (reason) { setStatus(''); setError(reason instanceof Error ? reason.message : 'Could not read this image.'); }
    finally { working(false); }
  }
  async function save() {
    working(true); setError(''); setStatus('Saving profile image…');
    try { await repository.updateProfileAvatar(profile.id, draft); await onRefresh(); setStatus('Profile image saved on this device.'); }
    catch (reason) { setStatus(''); setError(reason instanceof Error ? reason.message : 'Could not save. Your preview is still here; try again.'); }
    finally { working(false); }
  }

  return <fieldset className="profile-image-picker" disabled={disabled || busy}>
    <legend>Profile image</legend>
    <div className="profile-image-preview"><ProfileImage avatar={draft} profileId={profile.id} label="Profile image preview" />
      <p>Make a pilot badge, or upload your own image. This preview applies to {profile.nickname || 'the selected pilot'} when saved.</p></div>
    <div className="avatar-shapes" role="group" aria-label="Badge shape">{avatarShapes.map(shape => <button type="button" key={shape.id}
      className="avatar-choice" aria-label={`${shape.name} badge`} aria-pressed={draft.kind === 'badge' && draft.shape === shape.id} onClick={() => choose({ shape: shape.id })}>
      <ProfileImage avatar={{ ...badge, shape: shape.id }} profileId={profile.id} label={shape.name} /><span>{shape.name}</span>
    </button>)}</div>
    <div className="avatar-colors" role="group" aria-label="Badge color">{avatarColors.map(color => <button type="button" key={color.id}
      className="avatar-color" aria-label={`${color.name} badge color`} aria-pressed={draft.kind === 'badge' && draft.color === color.id} onClick={() => choose({ color: color.id })}>
      <span style={{ backgroundColor: color.value }} /><span>{color.name}</span>
    </button>)}</div>
    <label className="field-label" htmlFor="profile-badge-letter">Badge letter</label>
    <select id="profile-badge-letter" value={badge.letter} onChange={event => choose({ letter: event.target.value })}>
      {Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ').map(letter => <option key={letter} value={letter}>{letter}</option>)}
    </select>
    <label className="field-label" htmlFor="profile-image-file">Upload custom profile PNG</label>
    <p id="profile-image-requirements">PNG only, exactly <strong>128 × 128 pixels</strong>, up to <strong>128 KB</strong>. Export a static, 8-bit RGB or RGBA image without interlacing. Transparency is allowed.</p>
    <input id="profile-image-file" type="file" accept="image/png,.png" aria-describedby="profile-image-requirements" onChange={event => {
      const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file);
    }} />
    <div className="button-row"><button type="button" className="button primary" onClick={() => void save()}>Save profile image</button>
      <button type="button" className="button secondary" onClick={() => { setDraft(defaultAvatar(profile.id)); setError(''); setStatus('Default badge preview ready. Save to use it.'); }}>Use default badge</button></div>
    <p className="feedback" role="status">{status}</p>{error && <p className="avatar-error" role="alert">{error}</p>}
  </fieldset>;
}
