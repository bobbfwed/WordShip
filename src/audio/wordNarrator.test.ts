import { describe, expect, it } from 'vitest';
import { localWordNarrator } from './wordNarrator';

const voice = (lang: string, localService = true, isDefault = false) => ({ lang, localService, default: isDefault }) as SpeechSynthesisVoice;
describe('automatic local word narrator', () => {
  it('prefers US content pronunciation over alphabetically earlier English variants, including Android locale names', () => {
    const australia = voice('en_AU'), us = voice('en_US');
    expect(localWordNarrator([australia, voice('en_GB'), us])).toBe(us);
  });
  it('falls back to the default local English voice and never selects a remote service or another language', () => {
    const localDefault = voice('en-GB', true, true);
    expect(localWordNarrator([voice('en-US', false), voice('fr-FR'), voice('en-AU'), localDefault])).toBe(localDefault);
    expect(localWordNarrator([voice('en-US', false), voice('fr-FR')])).toBeUndefined();
  });
});
