// Shared Kokoro rendering for the generator and the review tool.
import { KokoroTTS } from 'kokoro-js';
import { phonemize } from 'phonemizer';
import { Mp3Encoder } from '@breezystack/lamejs';
import { createHash } from 'node:crypto';
import { toKokoro } from './phonemes.mjs';

export const VOICE = 'af_bella';
export const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
export const SAMPLE_RATE = 24000;
const BITRATE = 48;

// Pronunciation for one word or phrase: an approved override wins, otherwise
// espeak's American English converted to Kokoro symbols.
export async function phonemesFor(text, overrides = {}) {
  const override = overrides[text] ?? overrides[text.toLowerCase()];
  if (override?.phonemes) return override.phonemes;
  const spoken = /[.!?]$/.test(text) ? text : `${text}.`;
  return toKokoro((await phonemize(spoken, 'en-us')).join(' '));
}

// Remove the long silences Kokoro adds around a clip, keeping a short lead-in
// and enough tail for final stops such as the p in "chip", with gentle fades.
export function trimSilence(samples, rate = SAMPLE_RATE) {
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  const threshold = peak * .02, window = Math.round(rate * .01);
  const loud = index => { for (let j = index; j < Math.min(samples.length, index + window); j++) if (Math.abs(samples[j]) > threshold) return true; return false; };
  let start = 0; while (start < samples.length && !loud(start)) start += window;
  let end = samples.length - window; while (end > start && !loud(end)) end -= window;
  start = Math.max(0, start - Math.round(rate * .05));
  end = Math.min(samples.length, end + window + Math.round(rate * .2));
  const out = samples.slice(start, end), fade = Math.min(Math.round(rate * .008), Math.floor(out.length / 4));
  for (let i = 0; i < fade; i++) { out[i] *= i / fade; out[out.length - 1 - i] *= i / fade; }
  return out;
}

export function encodeMp3(samples, rate = SAMPLE_RATE) {
  const pcm = Int16Array.from(samples, value => Math.max(-32768, Math.min(32767, Math.round(value * 32767))));
  const encoder = new Mp3Encoder(1, rate, BITRATE), parts = [];
  for (let i = 0; i < pcm.length; i += 1152) { const chunk = encoder.encodeBuffer(pcm.subarray(i, i + 1152)); if (chunk.length) parts.push(Buffer.from(chunk)); }
  const tail = encoder.flush(); if (tail.length) parts.push(Buffer.from(tail));
  return Buffer.concat(parts);
}

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

let model;
export async function render(phonemes, { voice = VOICE, speed = 1 } = {}) {
  model ??= await KokoroTTS.from_pretrained(MODEL, { dtype: 'fp32', device: 'cpu' });
  const { input_ids } = model.tokenizer(phonemes, { truncation: true });
  const audio = await model.generate_from_ids(input_ids, { voice, speed });
  const samples = trimSilence(audio.audio, audio.sampling_rate);
  const mp3 = encodeMp3(samples, audio.sampling_rate);
  return { mp3, sha256: sha256(mp3), durationMs: Math.round(samples.length / audio.sampling_rate * 1000) };
}
