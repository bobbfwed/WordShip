import { avatarColors, avatarShapes, defaultAvatar, type ProfileAvatar } from './avatars';

export function ProfileImage({ avatar, profileId, label, className = '' }: { avatar?: ProfileAvatar; profileId: string; label: string; className?: string }) {
  const image = avatar ?? defaultAvatar(profileId);
  if (image.kind === 'upload') return <img className={`profile-image ${className}`} src={image.dataUrl} width={128} height={128} alt={label} />;
  const shape = avatarShapes.find(shape => shape.id === image.shape)!, color = avatarColors.find(color => color.id === image.color)!;
  return <svg className={`profile-image ${className}`} viewBox="0 0 128 128" role="img" aria-label={label} shapeRendering="crispEdges">
    <path d={shape.path} fill={color.value} /><path d="M48 32H72V40H48Z" fill="#fff" opacity=".3" />
    <text x={64} y={84} textAnchor="middle" fill="#0A1830" fontFamily="system-ui, sans-serif" fontSize={52} fontWeight={900}>{image.letter}</text>
  </svg>;
}
