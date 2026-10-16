import { useEffect, useRef } from 'react';
import type { WordMission, MissionSnapshot } from '../learning/mission';
import { spellingCharacter } from '../learning/spelling';
import { UiIcon } from '../app/UiIcon';

export function SpellingPanel({ mission, state, blocked }: { mission: WordMission; state: MissionSnapshot; blocked: boolean }) {
  const field = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const lastCompositionInput = useRef<string | undefined>(undefined);
  const spelling = state.spelling!;
  const enabled = mission.inputEnabled && ['choice', 'assist'].includes(state.phase) && !spelling.timedOut;
  // Keep Android IMEs attached while an incorrect-letter event is being
  // persisted. Input handlers remain gated by `enabled`/mission.inputEnabled,
  // so characters typed during the save are discarded and the prefix restored.
  const editableDuringMistakeSave = state.phase === 'saving' && Boolean(spelling.lastMistake)
    && !state.paused && !state.saveError && !state.audioError && !state.speaking && !spelling.timedOut;
  const fieldEditable = enabled || editableDuringMistakeSave;
  const liveInputState = useRef({ mission, enabled, prefix: spelling.correctPrefix });
  liveInputState.current = { mission, enabled, prefix: spelling.correctPrefix };
  useEffect(() => {
    if (!enabled || !field.current) return;
    field.current.focus({ preventScroll: true });
    field.current.scrollIntoView({ block: 'nearest' });
  }, [enabled, state.promptId]);
  useEffect(() => {
    const input = field.current, panel = input?.closest<HTMLElement>('.spelling-panel');
    if (!input || !panel || !('ResizeObserver' in window)) return;
    let frame = 0;
    const revealInput = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (document.activeElement !== input) return;
        const bounds = panel.getBoundingClientRect(), answer = input.getBoundingClientRect();
        const top = bounds.top + panel.clientTop, bottom = top + panel.clientHeight;
        // Scroll only this panel: scrolling the document can make a mobile
        // browser pan its visual viewport again while the keyboard is opening.
        if (answer.bottom > bottom) panel.scrollTop += answer.bottom - bottom;
        else if (answer.top < top) panel.scrollTop -= top - answer.top;
      });
    };
    const observer = new ResizeObserver(revealInput);
    observer.observe(panel);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, []);
  useEffect(() => {
    const input = field.current;
    if (!input) return;
    const onBeforeInput = (event: InputEvent) => {
      const isCompositionInput = event.isComposing || event.inputType.includes('Composition') || composing.current;
      // Composition updates must reach `input`: Samsung's keyboard reports
      // them with insertCompositionText and a noncancelable beforeinput.
      if (isCompositionInput || event.inputType === 'deleteCompositionText') return;
      if (!event.cancelable) return;
      event.preventDefault();
      const current = liveInputState.current;
      if (!current.enabled || !current.mission.inputEnabled) return;
      if (event.inputType === 'deleteContentBackward') { void current.mission.typeSpelling('Backspace'); return; }
      if (event.inputType !== 'insertText' || !event.data || event.data.length !== 1) return;
      const character = spellingCharacter(event.data);
      if (character) void current.mission.typeSpelling(character);
    };
    const onInput = (event: Event) => {
      // Fallback for browsers that emit input without a cancelable beforeinput.
      const native = event as InputEvent;
      const rendered = liveInputState.current;
      const missionPrefix = rendered.mission.snapshot().spelling?.correctPrefix ?? rendered.prefix;
      const current = { ...rendered, prefix: missionPrefix, enabled: rendered.enabled && rendered.mission.inputEnabled };
      const value = input.value;
      const normalizedValue = value.toLowerCase();
      const isCompositionInput = composing.current || native.isComposing
        || native.inputType === 'insertCompositionText' || native.inputType === 'insertFromComposition';
      if (current.enabled) {
        // Samsung reports deleting the final composing character as an empty
        // insertCompositionText, rather than deleteContentBackward.
        const compositionDeletion = native.inputType === 'insertCompositionText' && !native.data
          && current.prefix.length > 0 && value === current.prefix.slice(0, -1);
        if (compositionDeletion) {
          lastCompositionInput.current = undefined;
          void current.mission.typeSpelling('Backspace');
        } else if (native.inputType === 'insertText' || native.inputType === 'insertCompositionText'
          || native.inputType === 'insertFromComposition') {
          // Compare the full DOM value against the latest accepted prefix.
          // Some IMEs put the entire composing string in InputEvent.data, so
          // only a one-character suffix may be submitted at a time.
          if (normalizedValue.startsWith(current.prefix)) {
            const suffix = normalizedValue.slice(current.prefix.length);
            if (suffix.length === 1) {
              const signature = `${current.prefix}\u0000${normalizedValue}`;
              if (!isCompositionInput || lastCompositionInput.current !== signature) {
                if (isCompositionInput) lastCompositionInput.current = signature;
                const character = spellingCharacter(suffix);
                if (character) void current.mission.typeSpelling(character);
              }
            }
          }
        } else if ((native.inputType === 'deleteContentBackward' || native.inputType === 'deleteCompositionText')
          && value === current.prefix.slice(0, -1)) {
          void current.mission.typeSpelling('Backspace');
        }
      }
      // Mission mutates its snapshot before its async persistence work begins.
      input.value = current.mission.snapshot().spelling?.correctPrefix ?? current.prefix;
    };
    input.addEventListener('beforeinput', onBeforeInput);
    input.addEventListener('input', onInput);
    return () => {
      input.removeEventListener('beforeinput', onBeforeInput);
      input.removeEventListener('input', onInput);
    };
  }, []);
  const seconds = Math.ceil(spelling.remainingMs / 1000);
  return <section className="spelling-panel" data-testid="spelling-panel" data-speech-ignore aria-label="Spelling practice">
    <div className="spelling-status"><strong><UiIcon name={state.speaking ? 'sound' : spelling.timedOut ? 'replay' : 'spelling'} /><span className="sr-only">{state.phase === 'saving' ? 'Saving your progress…' : spelling.timedOut ? 'Your letters are safe' : state.speaking ? 'Listen to your word…' : 'Type what you heard'}</span></strong>
      <span data-testid="spelling-timer" aria-label={`${seconds} seconds left`}>{seconds}s</span></div>
    <progress aria-label="Spelling time remaining" value={spelling.remainingMs} max={spelling.timeLimitMs} />
    <p className="spelling-budget sr-only">25 seconds to start · 15 seconds after each letter press · {spelling.totalLetters} letters</p>
    <div className="spelling-letters" aria-hidden="true">{Array.from({ length: spelling.totalLetters }, (_, index) =>
      <span key={index} className={index < spelling.correctPrefix.length ? 'filled' : ''}>{spelling.correctPrefix[index] ?? '·'}</span>)}</div>
    <label htmlFor="spelling-input" className="field-label">Type</label>
    <input ref={field} id="spelling-input" data-testid="spelling-input" type="text" inputMode="text" enterKeyHint="done"
      value={spelling.correctPrefix} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
      readOnly={!fieldEditable} aria-label="Spelling answer input" aria-describedby="spelling-feedback spelling-keyboard-help"
      data-1p-ignore="true" data-lpignore="true" placeholder="Start typing…"
      onChange={() => { /* Native input listeners validate and route keyboard entry. */ }}
      onCompositionStart={() => { composing.current = true; lastCompositionInput.current = undefined; }}
      onCompositionEnd={event => { composing.current = false; event.currentTarget.value = mission.snapshot().spelling?.correctPrefix ?? spelling.correctPrefix; }}
      onPaste={event => event.preventDefault()} onDrop={event => event.preventDefault()} onDragOver={event => event.preventDefault()}
      onKeyDown={event => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing || composing.current) return;
        if (event.key !== 'Backspace' && !spellingCharacter(event.key)) return;
        event.stopPropagation();
        // Let the browser produce beforeinput/input; these paths handle the
        // entry once and also cover soft keyboards without a keydown event.
        if (event.repeat) event.preventDefault();
      }} />
    <p id="spelling-feedback" className={spelling.lastMistake ? 'spelling-error' : 'spelling-feedback'} role="status">
      <span aria-hidden="true">{spelling.lastMistake ? `“${spelling.lastMistake}”` : <UiIcon name={spelling.timedOut ? 'replay' : 'check'} />}</span>
      <span className="sr-only">{spelling.lastMistake ? `“${spelling.lastMistake}” isn’t the next letter. Try another letter.`
        : spelling.timedOut ? 'Time for a breather. Try this word again when you’re ready.'
        : state.phase === 'feedback' ? 'Word complete! Adventure Star earned.' : 'Correct letters stay. Keep going!'}</span></p>
    {spelling.timedOut && <button className="button primary" disabled={blocked || Boolean(state.saveError)} onClick={() => {
      field.current?.focus({ preventScroll: true }); mission.retrySpelling();
    }} aria-label="Try this word again"><UiIcon name="replay" /></button>}
    <p id="spelling-keyboard-help" className="fine-print">Backspace undoes a letter. Use Replay to hear the word again; Help shows its spelling.</p>
  </section>;
}
