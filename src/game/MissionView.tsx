import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { WordMission, type MissionSnapshot } from '../learning/mission';
import type { WordAudio } from '../audio/words';
import type { Profile } from '../storage/repository';
import type { WordScene } from './scenes/WordScene';
import { PageSpeech, type PageSpeechHandle, type SpeechPage } from '../audio/PageSpeech';
import type { Loadout } from '../learning/progression';
import { subjectNames } from '../learning/subjects';
import { MathCounters } from './MathCounters';
import { SpellingPanel } from './SpellingPanel';
import { spellingCharacter } from '../learning/spelling';
import { attachMobileViewport } from '../platform/mobileViewport';
import './damage-feedback.css';
import { UiIcon } from '../app/UiIcon';
import './child-game.css';

export type MissionRun = { mission: WordMission; audio: WordAudio; release: () => void; profile: Profile; loadout: Loadout };

export function MissionView({ run, profile, voices, onToggleSpeech, onFinished }: {
  run: MissionRun; profile: Profile; voices: SpeechSynthesisVoice[];
  onToggleSpeech: (page: SpeechPage, enabled: boolean) => void;
  onFinished: (snapshot: MissionSnapshot) => void;
}) {
  const root = useRef<HTMLDivElement>(null), surface = useRef<HTMLDivElement>(null);
  const scene = useRef<WordScene | undefined>(undefined);
  const userPause = useRef(false);
  const reader = useRef<PageSpeechHandle>(null);
  const callback = useRef(onFinished); callback.current = onFinished;
  const [state, setState] = useState(() => run.mission.snapshot());
  const [sceneError, setSceneError] = useState('');
  const [layoutError, setLayoutError] = useState('');
  const [damageVisible, setDamageVisible] = useState(false);
  useEffect(() => {
    if (!state.combatDamageCount) return;
    setDamageVisible(true);
    const timer = setTimeout(() => setDamageVisible(false), 900);
    return () => clearTimeout(timer);
  }, [state.combatDamageCount]);
  const starCounter = useRef<HTMLSpanElement>(null);
  const [displayStars, setDisplayStars] = useState(state.stars);
  const [starFlight, setStarFlight] = useState<{ count: number; startX: number; startY: number; endX: number; endY: number; reduced: boolean } | null>(null);
  useEffect(() => {
    if (!starFlight) return;
    const timer = setTimeout(() => { setDisplayStars(starFlight.count); setStarFlight(null); }, starFlight.reduced ? 160 : 650);
    return () => clearTimeout(timer);
  }, [starFlight]);

  useEffect(() => {
    let disposed = false, finished = false, earnedStars = run.mission.snapshot().stars;
    let teardown: (() => void) | undefined;
    const rootElement = root.current!, element = surface.current!;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const detachViewport = attachMobileViewport();
    const unsubscribe = run.mission.subscribe(snapshot => {
      if (disposed) return;
      if (snapshot.stars > earnedStars) {
        earnedStars = snapshot.stars;
        const box = element.querySelector('canvas')?.getBoundingClientRect() ?? element.getBoundingClientRect();
        const counter = starCounter.current?.getBoundingClientRect();
        const endX = counter ? counter.left + counter.width / 2 : box.right, endY = counter ? counter.top + counter.height / 2 : box.top;
        const reduced = Boolean(run.profile.reducedEffects) || matchMedia('(prefers-reduced-motion: reduce)').matches;
        setStarFlight({ count: snapshot.stars, startX: reduced ? endX : box.left + Number(element.dataset.shipX ?? 360) / 720 * box.width,
          startY: reduced ? endY : box.top + Number(element.dataset.shipY ?? 1080) / 1280 * box.height, endX, endY, reduced });
      }
      setState(snapshot);
      run.audio.setPaused(snapshot.paused);
      if (snapshot.phase === 'ended' && !finished) { finished = true; callback.current(snapshot); }
    });
    const visibility = () => run.mission.pause('background', document.hidden);
    const blur = () => run.mission.pause('focus', true);
    const focus = () => { run.mission.pause('focus', false); if (!run.mission.snapshot().paused) void run.audio.unlock().catch(() => {}); };
    const focusOut = (event: FocusEvent) => {
      // Native focusout precedes focusin. A microtask can run between them and
      // disable the destination button, so inspect the destination directly.
      if (event.relatedTarget instanceof Node && rootElement.contains(event.relatedTarget)) return;
      if (!disposed) blur();
    };
    const key = (event: KeyboardEvent) => {
      if (!rootElement.contains(document.activeElement)) return;
      if (event.key === 'Escape') { event.preventDefault(); userPause.current = !userPause.current; run.mission.pause('user', userPause.current); }
      const current = run.mission.snapshot();
      if (current.subject === 'spelling' && current.phase !== 'burst') {
        if (event.altKey && event.key.toLowerCase() === 'r' && !event.repeat) { event.preventDefault(); run.mission.replay(); }
        else if (document.activeElement === element && !event.altKey && !event.ctrlKey && !event.metaKey && !event.isComposing
          && (event.key === 'Backspace' || spellingCharacter(event.key))) {
          event.preventDefault(); if (!event.repeat) void run.mission.typeSpelling(event.key);
        }
        return; // R, Shift and WASD are typing keys during spelling, not flight shortcuts.
      }
      if (event.key.toLowerCase() === 'r' && !event.repeat) { event.preventDefault(); element.focus(); run.mission.replay(); }
      if (event.key === 'Shift' && !event.repeat) { element.focus(); run.mission.power(); }
      if (document.activeElement === element && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(event.key)) event.preventDefault();
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', blur); window.addEventListener('focus', focus);
    rootElement.addEventListener('focusin', focus); rootElement.addEventListener('focusout', focusOut);
    document.addEventListener('keydown', key);
    visibility();
    void Promise.all([import('phaser'), import('./scenes/WordScene')]).then(([{ default: Phaser }, module]) => {
      if (disposed) return;
      const systemReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const flight = new module.WordScene(element, run.mission, run.audio, run.profile.precision ?? false,
        systemReduced || (run.profile.reducedEffects ?? false),
        () => { if (!disposed) {
          // The page introduction finishes before the first required word instruction.
          void (reader.current?.announceTitle() ?? Promise.resolve()).then(() => {
            if (!disposed) { element.focus({ preventScroll: true }); void run.mission.start(); }
          });
        } },
        () => { if (!disposed) { setSceneError('An art asset could not load. Finish now and try again.'); run.mission.pause('assets', true); } },
        message => { if (!disposed) setLayoutError(message); }, run.loadout,
        !systemReduced && (run.profile.screenShake ?? true));
      scene.current = flight;
      const game = new Phaser.Game({
        type: Phaser.AUTO, parent: element, width: 720, height: 1280, pixelArt: true, roundPixels: true,
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        input: { windowEvents: false, keyboard: { target: element, capture: [] } }, scene: flight, audio: { noAudio: true },
      });
      const capture = (event: PointerEvent) => {
        if (!(event.target instanceof HTMLCanvasElement) || event.button !== 0) return;
        element.focus({ preventScroll: true }); event.target.setPointerCapture(event.pointerId);
      };
      const cancel = () => { userPause.current = true; run.mission.pause('user', true); };
      const power = (event: MouseEvent) => { event.preventDefault(); run.mission.power(); };
      element.addEventListener('pointerdown', capture); element.addEventListener('pointercancel', cancel);
      element.addEventListener('contextmenu', power);
      teardown = () => {
        element.removeEventListener('pointerdown', capture); element.removeEventListener('pointercancel', cancel);
        element.removeEventListener('contextmenu', power); game.destroy(true); scene.current = undefined;
      };
    }).catch(() => { if (!disposed) { setSceneError('The mission could not load. Finish now and try again.'); run.mission.pause('assets', true); } });
    return () => {
      disposed = true; unsubscribe(); teardown?.();
      detachViewport();
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', blur); window.removeEventListener('focus', focus);
      rootElement.removeEventListener('focusin', focus); rootElement.removeEventListener('focusout', focusOut);
      document.removeEventListener('keydown', key);
      // StrictMode replays effects before async scene boot; final disposal is owned by the App.
    };
  }, [run]);

  useEffect(() => {
    if (state.subject === 'spelling' && state.phase === 'burst') surface.current?.focus({ preventScroll: true });
  }, [state.subject, state.phase]);

  const choices = ['choice', 'assist'].includes(state.phase);
  const showDamage = damageVisible && ['burst', 'rescue'].includes(state.phase);
  const blocked = state.paused && !run.mission.pageSpeechOnlyPause;
  const onlySubject = run.mission.session.plannedSubjects.length === 1 ? run.mission.session.plannedSubjects[0] : undefined;
  const title = onlySubject === 'words' ? 'Word mission' : onlySubject === 'spelling' ? 'Spelling mission' : 'Mission';
  const banner = state.phase === 'loading' ? 'Preparing your ship…'
    : state.phase === 'feedback' ? `${state.subject === 'spelling' ? 'Spelled' : 'Collected'} ${state.target?.displayText}!`
    : state.phase === 'burst' ? 'Battle!'
    : state.phase === 'rescue' ? 'Safe!'
    : ['landing', 'ended'].includes(state.phase) ? 'Heading home…'
    : state.subject === 'math' ? state.instruction
    : state.revealed ? `Let’s learn: ${state.target?.displayText ?? ''}`
    : state.subject === 'spelling' ? state.instruction
    : state.attempt > 0 ? 'Let’s try that one again.' : state.instruction;

  return <div className="mission-shell child-mission" ref={root} data-testid="word-mission" data-phase={state.phase} data-subject={state.subject} data-combat-damage-count={state.combatDamageCount}>
    <header className="mission-hud"><div className="mission-stats"><span aria-label={`${state.shields} shields`} className={`shields${showDamage ? ' shields-damaged' : ''}`}>{'◆'.repeat(state.shields)}{'◇'.repeat(3 - state.shields)}</span><span className="mission-time" aria-label={`${state.completedQuestions} of ${state.totalQuestions} questions completed`}>{state.completedQuestions}/{state.totalQuestions}</span><span ref={starCounter} className="mission-stars" aria-live="polite" aria-label={`${displayStars} Adventure Stars this mission`}>✦ {displayStars}</span></div><div className="mission-toolbar"><PageSpeech compact ref={reader} page="mission" title={title} profile={profile} voices={voices} onToggle={onToggleSpeech} mission={run.mission} /><button className="button secondary" aria-label={blocked ? 'Resume' : 'Pause'} onClick={() => { userPause.current = !blocked; run.mission.pause('user', userPause.current); if (!userPause.current) surface.current?.focus(); }}><UiIcon name={blocked ? 'play' : 'pause'} /></button></div></header>
    {starFlight && <span key={starFlight.count} className={`collected-star ${starFlight.reduced ? 'calm-star' : ''}`} aria-hidden="true" data-speech-ignore data-testid="collected-star"
      style={{ left: starFlight.startX, top: starFlight.startY, '--star-dx': `${starFlight.endX - starFlight.startX}px`, '--star-dy': `${starFlight.endY - starFlight.startY}px` } as CSSProperties}>✦</span>}
    <div className="mission-banner" aria-live="polite"><span aria-hidden="true">{state.speaking ? '♫' : '✦'}</span><strong>{banner}</strong><small className="subject-badge">{subjectNames[state.subject]}{state.modeled ? ' · Teaching practice' : ''}{state.effect ? ` · ${state.effect === 'shield' ? 'Shield bubble' : state.effect === 'slow' ? 'Slow field' : 'Pickup magnet'} active` : ''}</small></div>
    <main className="mission-field">
      {showDamage && <span className="damage-notice" role="status" data-speech-ignore>Enemy hit · Shield lost</span>}
      <div className="mission-canvas" ref={surface} tabIndex={0} role="group" aria-label={state.subject === 'spelling' && state.phase !== 'burst'
        ? 'Your ship waits while you type the word. Use the spelling input.' : 'Fly your ship with WASD, arrow keys, or relative drag.'} data-testid="mission-flight" />
      {state.subject === 'spelling' && state.spelling && !['burst', 'rescue', 'landing', 'ended'].includes(state.phase)
        && <SpellingPanel mission={run.mission} state={state} blocked={blocked} />}
      {choices && !layoutError && state.options.map(word => <button key={`${state.promptId}:${state.attempt}:${word.id}`} type="button"
        className={`answer-pod ${state.revealed && word.id === state.target?.id ? 'modeled-pod' : ''}`}
        data-pod-id={word.id} data-choice-count={state.options.length} data-testid="answer-pod" data-speech-ignore tabIndex={run.profile.precision ? 0 : -1}
        style={{ ...scene.current?.podStyle(word.id), pointerEvents: run.profile.precision ? 'auto' : 'none' }}
        onClick={() => { scene.current?.commandCapture(word.id); surface.current?.focus(); }}><span>{word.displayText}</span></button>)}
      {blocked && <div className="mission-notice"><strong>{layoutError ? 'More room for your words' : 'Taking a break'}</strong><span>{layoutError || 'Resume when you’re ready.'}</span><button className="button secondary" onClick={() => void run.mission.end()}>Finish now</button></div>}
      {(state.audioError || state.saveError || sceneError) && <div className="mission-notice" role="alert"><p>{state.audioError || state.saveError || sceneError}</p>{state.audioError && <button className="button primary" onClick={() => { surface.current?.focus({ preventScroll: true }); run.mission.replay(); }}>Replay audio</button>}{state.saveError && <button className="button primary" onClick={() => { surface.current?.focus({ preventScroll: true }); void run.mission.retrySave(); }}>Retry saving</button>}<button className="button secondary" onClick={() => void run.mission.end()}>Finish now</button></div>}
      {state.phase === 'rescue' && <div className="rescue-label">RESCUE / ALL PARTS SAFE</div>}
      {['announce', 'choice', 'assist'].includes(state.phase) && !state.revealed && state.mathVisuals && state.subject === 'math'
        && state.target && 'fact' in state.target && <MathCounters fact={state.target.fact} />}
      {choices && state.revealed && state.subject === 'math' && state.target && 'fact' in state.target && <div className="math-support" aria-label={`Counting help: ${state.target.fact.answer}`}>
        <strong>{state.instruction.replace('?', String(state.target.fact.answer))}</strong>
        <div className="ten-frame">{Array.from({ length: 10 }, (_, i) => <span key={i} className={i < (state.target && 'fact' in state.target ? state.target.fact.answer : 0) ? 'filled' : ''} aria-hidden="true" />)}</div>
        <span className="sr-only">{state.target.fact.answer} counting dots · guided practice</span>
      </div>}
    </main>
    <footer className="mission-controls"><button className="button secondary" aria-label="Replay" disabled={!['announce', 'choice', 'assist', 'feedback'].includes(state.phase) || blocked} onClick={() => { surface.current?.focus(); run.mission.replay(); }}><UiIcon name="replay" /></button><button className="button secondary" aria-label="Help" disabled={!choices || blocked} onClick={() => { surface.current?.focus(); run.mission.help(); }}><UiIcon name="help" /></button><button className="button primary" aria-label={state.queuedPower ? 'Power queued' : `Power ${state.power}/3`} disabled={state.power < 3 || blocked} onClick={() => { surface.current?.focus(); run.mission.power(); }}><UiIcon name="power" /><span aria-hidden="true">{state.power}/3</span></button><button className="button secondary" aria-label="Finish now" onClick={() => void run.mission.end()}><UiIcon name="home" /></button></footer>
  </div>;
}
