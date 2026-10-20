/** Content is US English. Keep an explicit saved choice; this is only a setup fallback. */
export function localWordNarrator(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const local = voices.filter(voice => voice.localService && voice.lang.toLowerCase().startsWith('en'));
  return local.find(voice => voice.lang.replaceAll('_', '-').toLowerCase() === 'en-us')
    ?? local.find(voice => voice.default) ?? local[0];
}
