import { unzlibSync } from 'fflate';

export const avatarShapes = [
  { id: 'starburst', name: 'Starburst', path: 'M48 8H80V32H104V48H120V80H96V104H80V120H48V96H24V80H8V48H32V24H48Z' },
  { id: 'shield', name: 'Shield', path: 'M16 16H112V72H104V88H88V104H72V120H56V104H40V88H24V72H16Z' },
  { id: 'comet', name: 'Comet', path: 'M8 8H32V24H56V32H88V40H104V56H120V88H104V104H88V120H56V104H40V88H32V56H24V32H8Z' },
  { id: 'planet', name: 'Pixel planet', path: 'M40 16H88V24H104V40H112V56H128V72H112V88H104V104H88V112H40V104H24V88H16V72H0V56H16V40H24V24H40Z' },
  { id: 'diamond', name: 'Diamond', path: 'M56 8H72V24H88V40H104V56H120V72H104V88H88V104H72V120H56V104H40V88H24V72H8V56H24V40H40V24H56Z' },
  { id: 'rocket', name: 'Rocket', path: 'M56 8H72V24H88V40H96V88H112V112H80V104H48V112H16V88H32V40H40V24H56Z' },
] as const;
export const avatarColors = [
  { id: 'mint', name: 'Mint', value: '#7AE5D1' }, { id: 'sky', name: 'Sky blue', value: '#8ED8FF' },
  { id: 'violet', name: 'Violet', value: '#C4ACFF' }, { id: 'rose', name: 'Rose', value: '#FFA4CC' },
  { id: 'amber', name: 'Amber', value: '#FACB70' }, { id: 'coral', name: 'Coral', value: '#FFAA89' },
  { id: 'lime', name: 'Lime', value: '#C5EB81' }, { id: 'silver', name: 'Silver', value: '#D3DFEF' },
] as const;
export type BadgeAvatar = { kind: 'badge'; shape: typeof avatarShapes[number]['id']; color: typeof avatarColors[number]['id']; letter: string };
export type ProfileAvatar = BadgeAvatar | { kind: 'upload'; dataUrl: string };
export const PROFILE_IMAGE_SIZE = 128, PROFILE_IMAGE_LIMIT = 128 * 1024;
const prefix = 'data:image/png;base64,';
const invalid = (message = 'Choose a static 128 × 128 PNG, 8-bit RGB or RGBA, without interlacing, up to 128 KB.'): never => { throw new Error(message); };

export function defaultAvatar(profileId: string): BadgeAvatar {
  const hash = Array.from(profileId).reduce((value, letter) => (value * 31 + letter.charCodeAt(0)) >>> 0, 0);
  return { kind: 'badge', shape: avatarShapes[hash % avatarShapes.length].id, color: avatarColors[Math.floor(hash / 6) % avatarColors.length].id, letter: 'A' };
}

const crcTable = Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc(bytes: Uint8Array): number {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

// Validate the actual PNG bytes, CRCs, dimensions and bounded pixel stream before storing or restoring it.
export function validateProfilePng(bytes: Uint8Array): void {
  if (bytes.length > PROFILE_IMAGE_LIMIT || bytes.length < 57 || ![137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) invalid();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), chunks: Uint8Array[] = [];
  let offset = 8, channels = 0, finished = false, dataEnded = false;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset), end = offset + 12 + length;
    if (end > bytes.length) invalid();
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (!/^[A-Za-z]{4}$/.test(type)) invalid();
    if (crc(bytes.subarray(offset + 4, end - 4)) !== view.getUint32(end - 4)) invalid('The PNG is damaged. Export it again before uploading.');
    if (offset === 8 && type !== 'IHDR') invalid();
    if (type === 'IHDR') {
      if (offset !== 8 || length !== 13 || view.getUint32(offset + 8) !== PROFILE_IMAGE_SIZE || view.getUint32(offset + 12) !== PROFILE_IMAGE_SIZE
        || bytes[offset + 16] !== 8 || ![2, 6].includes(bytes[offset + 17]) || bytes[offset + 18] !== 0 || bytes[offset + 19] !== 0 || bytes[offset + 20] !== 0) invalid();
      channels = bytes[offset + 17] === 6 ? 4 : 3;
    } else if (type === 'acTL') invalid('Animated PNGs are not supported. Choose a single static image.');
    else if (type === 'IDAT') { if (dataEnded) invalid(); chunks.push(bytes.subarray(offset + 8, end - 4)); }
    else if (type === 'IEND') { if (length || end !== bytes.length) invalid(); finished = true; break; }
    else { if (chunks.length) dataEnded = true; if (type === 'PLTE' && (chunks.length || !length || length % 3 || length > 768)) invalid(); if (!/^[a-z]/.test(type) && type !== 'PLTE') invalid(); }
    offset = end;
  }
  if (!finished || !channels || !chunks.length) invalid();
  const compressed = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let at = 0; for (const chunk of chunks) { compressed.set(chunk, at); at += chunk.length; }
  const expected = PROFILE_IMAGE_SIZE * (PROFILE_IMAGE_SIZE * channels + 1);
  let pixels: Uint8Array;
  try { pixels = unzlibSync(compressed, { out: new Uint8Array(expected + 1) }); } catch { return invalid('The PNG pixel data is damaged. Export it again before uploading.'); }
  if (pixels.length !== expected) invalid();
  let a = 1, b = 0;
  for (const byte of pixels) { a = (a + byte) % 65521; b = (b + a) % 65521; }
  const zlib = new DataView(compressed.buffer);
  if (compressed.length < 6 || zlib.getUint32(compressed.length - 4) !== ((b << 16 | a) >>> 0)) invalid();
  for (let row = 0; row < PROFILE_IMAGE_SIZE; row++) if (pixels[row * (PROFILE_IMAGE_SIZE * channels + 1)] > 4) invalid();
}

export function validateAvatar(value: unknown): ProfileAvatar {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Invalid profile image.');
  const avatar = value as Record<string, unknown>;
  if (avatar.kind === 'badge') {
    if (Object.keys(avatar).some(key => !['kind', 'shape', 'color', 'letter'].includes(key))
      || !avatarShapes.some(shape => shape.id === avatar.shape) || !avatarColors.some(color => color.id === avatar.color)
      || typeof avatar.letter !== 'string' || !/^[A-Z]$/.test(avatar.letter)) invalid('Choose a badge shape, color and one letter from A to Z.');
    return { kind: 'badge', shape: avatar.shape as BadgeAvatar['shape'], color: avatar.color as BadgeAvatar['color'], letter: avatar.letter as string };
  }
  if (avatar.kind !== 'upload' || Object.keys(avatar).some(key => !['kind', 'dataUrl'].includes(key)) || typeof avatar.dataUrl !== 'string'
    || avatar.dataUrl.length > prefix.length + Math.ceil(PROFILE_IMAGE_LIMIT / 3) * 4 || !avatar.dataUrl.startsWith(prefix)) invalid();
  const encoded = (avatar.dataUrl as string).slice(prefix.length);
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) invalid();
  let raw: string; try { raw = atob(encoded); } catch { return invalid(); }
  validateProfilePng(Uint8Array.from(raw, letter => letter.charCodeAt(0)));
  return { kind: 'upload', dataUrl: avatar.dataUrl as string };
}

export async function readProfileImage(file: Blob): Promise<ProfileAvatar> {
  if (file.size > PROFILE_IMAGE_LIMIT || (file.type && file.type !== 'image/png')) invalid();
  const bytes = new Uint8Array(await file.arrayBuffer());
  validateProfilePng(bytes);
  let raw = ''; for (const byte of bytes) raw += String.fromCharCode(byte);
  return { kind: 'upload', dataUrl: prefix + btoa(raw) };
}
