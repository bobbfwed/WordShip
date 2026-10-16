import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import type { Profile } from '../storage/repository';
import type { WordMission } from '../learning/mission';
import { AudioPreview } from './preview';
import { UiIcon } from '../app/UiIcon';
import './page-speech.css';

export type SpeechPage = keyof NonNullable<Profile['pageSpeech']>;
export type PageSpeechHandle = { announceTitle: () => Promise<void> };
type Props = {
  page: SpeechPage; title: string; profile: Profile; voices: SpeechSynthesisVoice[];
  onToggle: (page: SpeechPage, enabled: boolean) => void; ready?: boolean;
  mission?: WordMission; compact?: boolean; ref?: Ref<PageSpeechHandle>;
};

function labelFor(element: Element): string {
  const explicit = element.getAttribute('data-speech') || element.getAttribute('aria-label');
  if (explicit) return explicit;
  if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)
    return Array.from(element.labels ?? []).map(label => label.textContent).join(' ');
  if (element instanceof HTMLImageElement) return element.alt;
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"], input, select, textarea').forEach(child => child.remove());
  return copy.textContent ?? '';
}

export function PageSpeech(props: Props) {
  const audio = useMemo(() => new AudioPreview(), []);
  const current = useRef(props); current.current = props;
  const [status, setStatus] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const candidate = useRef<Element | null>(null);
  const generation = useRef(0);
  const titleRequest = useRef<{ key: string; done: Promise<void> } | undefined>(undefined);
  const enabled = props.page !== 'parent' && props.profile.pageSpeech?.[props.page] !== false;
  const voice = props.profile.voiceURI ? props.voices.find(entry => entry.voiceURI === props.profile.voiceURI)
    : props.voices.find(entry => entry.localService && entry.default) ?? props.voices.find(entry => entry.localService);
  const voiceRef = useRef(voice); voiceRef.current = voice;
  const key = `${props.page}:${props.title}:${voice?.voiceURI ?? ''}:${enabled}:${props.profile.remoteVoiceConsent}:${props.ready !== false}`;

  const stop = useCallback(() => {
    generation.current++;
    clearTimeout(timer.current); candidate.current = null;
    audio.cancel();
    current.current.mission?.pause('page-speech', false);
  }, [audio]);

  const read = useCallback(async (text: string, element?: Element, promptId?: string) => {
    const { profile, page, mission, ready } = current.current;
    const selected = voiceRef.current;
    if (ready === false || page === 'parent' || profile.pageSpeech?.[page] === false || document.hidden
      || element?.closest('[data-speech-ignore], [data-pod-id], .answer-pod')) return;
    if (promptId !== undefined && mission?.snapshot().promptId !== promptId) return;
    if (!selected) { setStatus('No available voice. Choose a device voice in the Parent area.'); return; }
    if (!selected.localService && !profile.remoteVoiceConsent) {
      setStatus('This voice needs remote speech consent in the Parent area.'); return;
    }
    // Required game instructions and explicit pronunciation previews own the audio first.
    if (audio.otherAudioActive || mission?.snapshot().speaking) {
      if (element && candidate.current === element && element.isConnected)
        timer.current = setTimeout(() => void read(text, element, promptId), 150);
      return;
    }
    stop();
    candidate.current = element ?? null;
    const attempt = generation.current;
    mission?.pause('page-speech', true);
    setStatus('');
    try { await audio.speak(selected, profile.remoteVoiceConsent, text, profile.narrationVolume ?? 1); }
    catch { if (attempt === generation.current) setStatus('Press Hear title to try speech again.'); }
    finally { if (attempt === generation.current) mission?.pause('page-speech', false); }
  }, [audio, stop]);

  const announceTitle = useCallback(() => {
    if (titleRequest.current?.key === key) return titleRequest.current.done;
    const done = read(current.current.title);
    titleRequest.current = { key, done };
    return done;
  }, [key, read]);
  useImperativeHandle(props.ref, () => ({ announceTitle }), [announceTitle]);

  useEffect(() => {
    stop();
    if (enabled && props.ready !== false) void announceTitle();
    return () => { stop(); titleRequest.current = undefined; };
  }, [announceTitle, enabled, props.ready, stop]);

  useEffect(() => {
    const pick = (target: EventTarget | null): Element | null => {
      if (!(target instanceof Element) || target.closest('[data-speech-ignore], [data-pod-id], .answer-pod')) return null;
      const control = target.closest('button, a, label, summary, input, select, textarea');
      if (control) return control;
      if (target.closest('[aria-hidden="true"]')) return null;
      return target.closest('[data-speech], h1, h2, h3, p, li, img, strong, em, span, small, kbd, [aria-label]:not(.mission-canvas):not(.page-speech)');
    };
    const queue = (element: Element | null) => {
      if (element === candidate.current) return;
      stop(); candidate.current = element;
      if (!element || !enabled) return;
      const text = labelFor(element).replace(/\s+/g, ' ').trim().slice(0, 500);
      const promptId = current.current.mission?.snapshot().promptId;
      if (!text) return;
      timer.current = setTimeout(() => {
        if (candidate.current === element && element.isConnected) void read(text, element, promptId);
      }, 400);
    };
    const pointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || event.buttons) return;
      queue(event.target instanceof Element && event.target.closest('.mission-canvas') ? null : pick(event.target));
    };
    const focus = (event: FocusEvent) => queue(pick(event.target));
    const leave = (event: PointerEvent) => { if (!event.relatedTarget) queue(null); };
    const visibility = () => { if (document.hidden) stop(); };
    document.addEventListener('pointermove', pointer);
    document.addEventListener('pointerout', leave);
    document.addEventListener('focusin', focus);
    document.addEventListener('pointerdown', stop, true);
    document.addEventListener('keydown', stop, true);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', stop);
    return () => {
      document.removeEventListener('pointermove', pointer);
      document.removeEventListener('pointerout', leave);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('pointerdown', stop, true);
      document.removeEventListener('keydown', stop, true);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', stop); stop();
    };
  }, [enabled, read, stop]);

  if (props.page === 'parent') return null;
  return <aside className={`page-speech${props.compact ? ' page-speech-compact' : ''}`} aria-label="Page reading controls">
    <span className={props.compact ? 'page-speech-title sr-only' : undefined}>{props.title}</span>
    <button type="button" className="button secondary" aria-label={`Page speech: ${enabled ? 'On' : 'Off'}`} aria-pressed={enabled}
      title="Read this page title and hovered labels. Game word prompts stay on."
      onClick={() => { stop(); props.onToggle(props.page, !enabled); }}>{props.compact ? <UiIcon name={enabled ? 'sound' : 'soundOff'} size={18} /> : `Page speech: ${enabled ? 'On' : 'Off'}`}</button>
    <button type="button" className="button secondary" aria-label="Hear title" title="Hear title" disabled={!enabled || props.ready === false}
      onClick={() => void read(props.title)}>{props.compact ? <UiIcon name="replay" size={18} /> : 'Hear title'}</button>
    {status && enabled && <small className={props.compact ? 'sr-only' : undefined} role="status">{status}</small>}
  </aside>;
}
