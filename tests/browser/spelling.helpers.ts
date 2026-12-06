import { openParentSection } from './parent.helpers';
import { expect, type Page } from '@playwright/test';
import { withoutNarratorClips } from './voice.helpers';

export async function seedSpelling(page: Page, options: { word?: string; recording?: boolean; configured?: boolean; mixed?: boolean; composition?: Array<{ subject: string; questions: number }> } = {}) {
  await withoutNarratorClips(page); // These checks control device-voice timing and failures.
  await page.addInitScript(({ recording }) => {
    const state = window as any;
    state.spellingSpeech = { log: [], delay: 40, fail: false };
    state.spellingTones = []; state.spellingClips = [];
    const voice = { voiceURI: 'spelling-local', name: 'Spelling local', lang: 'en-US', localService: true, default: true };
    let timer: ReturnType<typeof setTimeout>;
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => recording ? [] : [voice] });
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => clearTimeout(timer) });
    Object.defineProperty(speechSynthesis, 'speak', { value: (utterance: SpeechSynthesisUtterance) => {
      state.spellingSpeech.log.push({ text: utterance.text, rate: utterance.rate, voice: utterance.voice?.voiceURI });
      timer = setTimeout(() => state.spellingSpeech.fail ? utterance.onerror?.(new Event('error') as SpeechSynthesisErrorEvent)
        : utterance.onend?.(new Event('end') as SpeechSynthesisEvent), state.spellingSpeech.delay);
    } });
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const oscillator = create.call(this), start = oscillator.start.bind(oscillator);
      oscillator.start = (when?: number) => { state.spellingTones.push(oscillator.frequency.value); start(when); };
      return oscillator;
    };
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio { constructor(src?: string) { super(src); state.spellingClips.push(this); } };
  }, { recording: options.recording ?? false });
  await page.goto('/'); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
  await page.evaluate(async options => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'words'], 'readwrite'), profile = tx.objectStore('profiles').get('local-player');
      profile.onsuccess = () => tx.objectStore('profiles').put({ ...profile.result, precision: true, cuesReviewed: false,
        subjectMode: options.mixed ? 'mixed' : options.configured === false ? 'words' : 'spelling',
        voiceURI: options.recording ? '' : 'spelling-local', narrationVolume: 1, effectsVolume: .4,
        subjects: { enabled: { words: true, phonics: false, math: true, spelling: options.configured !== false },
          weights: { words: .6, phonics: .2, math: .2, spelling: 1 }, mathMax: 5, addition: true, subtraction: true, mathVisuals: false },
        missionComposition: options.configured === false ? undefined : options.composition ?? [{ subject: 'spelling', questions: 1 }],
        pageSpeech: { hangar: false, parent: false, preflight: false, mission: false, results: false } });
      const words = tx.objectStore('words').getAll();
      words.onsuccess = () => words.result.forEach(word => tx.objectStore('words').put({ ...word, active: word.normalizedText === 'rug',
        normalizedText: word.normalizedText === 'rug' ? options.word ?? 'rug' : word.normalizedText,
        displayText: word.normalizedText === 'rug' ? options.word ?? 'rug' : word.displayText,
        audioRef: options.recording ? `bundled-word-${word.normalizedText}` : null,
        audioStatus: options.recording ? 'approved_recording' : 'approved_tts:spelling-local' }));
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  }, options);
  await page.reload(); await expect(page.getByText('Local save loaded', { exact: true })).toBeVisible();
}

export async function launchSpelling(page: Page, mixed = false) {
  await page.getByRole('button', { name: 'Play mission', exact: false }).click();
  await page.getByRole('button', { name: mixed ? 'Start mixed mission' : 'Start spelling mission', exact: true }).click();
  await expect(page.getByTestId('word-mission')).toHaveAttribute('data-subject', 'spelling', { timeout: 10000 });
  await expect(page.getByTestId('spelling-input')).toHaveJSProperty('readOnly', false);
}

export async function openSpellingParent(page: Page) {
  const hold = page.getByRole('button', { name: 'Parent area · hold 3 seconds' }); await hold.focus(); await page.keyboard.down('Space');
  await expect(page.getByRole('heading', { name: 'Words for the next adventure.' })).toBeVisible({ timeout: 4500 }); await page.keyboard.up('Space');
  await openParentSection(page, 'missions');
}

export async function spellingSave(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('wordship'); request.onsuccess = () => resolve(request.result); });
    const read = (store: string) => new Promise<any[]>(resolve => { const request = db.transaction(store).objectStore(store).getAll(); request.onsuccess = () => resolve(request.result); });
    const [events, grants, sessions, profiles, inventory] = await Promise.all(['events', 'grants', 'sessions', 'profiles', 'inventory'].map(read));
    // IndexedDB getAll is ordered by UUID, not by the child's attempts.
    events.sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.attemptIndex - b.attemptIndex);
    db.close(); return { events, grants, sessions, profile: profiles[0], inventory: inventory[0] };
  });
}

export async function finishSpelling(page: Page) {
  await page.getByRole('button', { name: 'Finish now', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Nice collecting', exact: false })).toBeVisible({ timeout: 10000 });
}
