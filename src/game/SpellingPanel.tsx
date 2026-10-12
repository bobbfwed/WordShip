import { useEffect, useRef } from 'react';
import type { WordMission, MissionSnapshot } from '../learning/mission';
import { spellingCharacter } from '../learning/spelling';

export function SpellingPanel({ mission, state, blocked }: { mission: WordMission; state: MissionSnapshot; blocked: boolean }) {
  const field = useRef<HTMLInputElement>(null);
  const spelling = state.spelling!;
  const enabled = mission.inputEnabled && ['choice', 'assist'].includes(state.phase) && !spelling.timedOut;
  useEffect(() => { if (enabled) field.current?.focus({ preventScroll: true }); }, [enabled, state.promptId]);
  const seconds = Math.ceil(spelling.remainingMs / 1000);
  return <section className="spelling-panel" data-testid="spelling-panel" data-speech-ignore aria-label="Spelling practice">
    <div className="spelling-status"><strong>{state.phase === 'saving' ? 'Saving your progress…' : spelling.timedOut ? 'Your letters are safe' : state.speaking ? 'Listen to your word…' : 'Type what you heard'}</strong>
      <span data-testid="spelling-timer" aria-label={`${seconds} seconds left`}>{seconds}s</span></div>
    <progress aria-label="Spelling time remaining" value={spelling.remainingMs} max={spelling.timeLimitMs} />
    <p className="spelling-budget">6 seconds per letter · {spelling.totalLetters} letters · {spelling.timeLimitMs / 1000} seconds</p>
    <div className="spelling-letters" aria-hidden="true">{Array.from({ length: spelling.totalLetters }, (_, index) =>
      <span key={index} className={index < spelling.correctPrefix.length ? 'filled' : ''}>{spelling.correctPrefix[index] ?? '·'}</span>)}</div>
    <label htmlFor="spelling-input" className="field-label">Type the word</label>
    <input ref={field} id="spelling-input" data-testid="spelling-input" type="text" inputMode="text" value={spelling.correctPrefix}
      autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} readOnly={!enabled}
      aria-describedby="spelling-feedback spelling-keyboard-help" placeholder="Start typing…"
      onPaste={event => event.preventDefault()} onDrop={event => event.preventDefault()}
      onKeyDown={event => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
        if (event.key !== 'Backspace' && !spellingCharacter(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        if (!event.repeat && mission.inputEnabled) void mission.typeSpelling(event.key);
      }}
      onChange={event => {
        if (!mission.inputEnabled) return;
        const value = event.target.value.toLowerCase().replaceAll('’', "'");
        if (value.startsWith(spelling.correctPrefix) && value.length === spelling.correctPrefix.length + 1)
          void mission.typeSpelling(value.at(-1)!);
        else if (value === spelling.correctPrefix.slice(0, -1)) void mission.typeSpelling('Backspace');
      }} />
    <p id="spelling-feedback" className={spelling.lastMistake ? 'spelling-error' : 'spelling-feedback'} role="status">
      {spelling.lastMistake ? `“${spelling.lastMistake}” isn’t the next letter. Try another letter.`
        : spelling.timedOut ? 'Time for a breather. Try this word again when you’re ready.'
        : state.phase === 'feedback' ? 'Word complete! Adventure Star earned.' : 'Correct letters stay. Keep going!'}</p>
    {spelling.timedOut && <button className="button primary" disabled={blocked || Boolean(state.saveError)} onClick={() => {
      // Keep focus inside the mission before this button disappears during the prompt.
      field.current?.focus({ preventScroll: true }); mission.retrySpelling();
    }}>Try this word again</button>}
    <p id="spelling-keyboard-help" className="fine-print">Backspace undoes a letter. Use Replay to hear the word again; Help shows its spelling.</p>
  </section>;
}
