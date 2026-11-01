import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { UiIcon } from '../app/UiIcon';
import { createPlayLock, matchesPlayLock, matchesRecovery, parsePlayLock, PLAY_LOCK_KEY, recoveryQuestion, type PlayLockRecord } from './playLock';
import './play-lock.css';

type LockContext = { mobile: boolean; locked: boolean; dialogOpen: boolean; requestSetup: () => void; requestUnlock: () => void; activate: (code: string) => Promise<void> };
const Context = createContext<LockContext>({ mobile: false, locked: false, dialogOpen: false, requestSetup() {}, requestUnlock() {}, async activate() {} });
export const useMobilePlayLock = () => useContext(Context);
function readLock(): PlayLockRecord | null {
  try { return parsePlayLock(localStorage.getItem(PLAY_LOCK_KEY)); } catch { return null; }
}
export function MobilePlayLock({ children }: { children: ReactNode }) {
  const mobile = matchMedia('(any-pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
  const [record, setRecord] = useState<PlayLockRecord | null>(() => mobile ? readLock() : null);
  const active = useRef(record); active.current = record;
  const [dialogOpen, setDialogOpen] = useState(false), [code, setCode] = useState(''), [status, setStatus] = useState('');
  const [setupOpen, setSetupOpen] = useState(false), [activating, setActivating] = useState(false);
  const [recovery, setRecovery] = useState(false), [answer, setAnswer] = useState(''), [checking, setChecking] = useState(false);
  const [question, setQuestion] = useState(recoveryQuestion);
  const dialog = useRef<HTMLDivElement>(null);
  const requestUnlock = () => { setSetupOpen(false); setCode(''); setAnswer(''); setStatus(''); setRecovery(false); setQuestion(recoveryQuestion()); setDialogOpen(true); };
  const requestSetup = () => { if (!mobile) return; if (readLock()) requestUnlock(); else setSetupOpen(true); };
  const modalOpen = setupOpen || dialogOpen;
  function release() {
    try { localStorage.removeItem(PLAY_LOCK_KEY); } catch { /* The in-memory release and one-hour deadline still apply. */ }
    active.current = null; setRecord(null); setDialogOpen(false); setCode(''); setAnswer('');
  }
  useEffect(() => {
    if (!mobile) return;
    const refresh = () => {
      const next = readLock();
      setRecord(previous => previous?.hash === next?.hash && previous?.expiresAt === next?.expiresAt ? previous : next);
      if (!next) { setDialogOpen(false); try { localStorage.removeItem(PLAY_LOCK_KEY); } catch { /* Storage can be unavailable. */ } }
    };
    const interval = window.setInterval(refresh, 1000);
    window.addEventListener('storage', refresh); window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(interval); window.removeEventListener('storage', refresh); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [mobile]);
  useEffect(() => {
    if (!modalOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector('input')?.focus();
    return () => { const field = document.querySelector<HTMLElement>('[data-testid="mission-flight"], [data-testid="flight-area"]'); (field ?? previous)?.focus({ preventScroll: true }); };
  }, [modalOpen, recovery]);
  async function activate(value: string) {
    if (!mobile) throw new Error('Play lock is available on mobile devices.');
    if (readLock()) throw new Error('Unlock the current play lock first.');
    setActivating(true);
    try {
      // Fullscreen is optional and can be left using system controls. It never serves as the lock.
      const fullscreen = document.documentElement.requestFullscreen?.().catch(() => {});
      const next = await createPlayLock(value);
      localStorage.setItem(PLAY_LOCK_KEY, JSON.stringify(next)); setRecord(next); await fullscreen;
    } finally { setActivating(false); }
  }
  async function unlock() {
    const current = active.current;
    if (!current || !parsePlayLock(JSON.stringify(current))) { release(); return; }
    setChecking(true); setStatus('');
    try {
      const matches = recovery ? matchesRecovery(answer, question.answer) : await matchesPlayLock(current, code);
      if (active.current?.hash !== current.hash) return;
      if (matches) release(); else setStatus(recovery ? 'That answer is not correct. Try again.' : 'That code is not correct. Try again.');
    } catch { setStatus('Could not check the code. Try the recovery question.'); }
    finally { setChecking(false); }
  }
  return <Context.Provider value={{ mobile, locked: Boolean(record), dialogOpen: modalOpen, requestSetup, requestUnlock, activate }}>
    <div className={`play-lock-content${record ? ' play-lock-active' : ''}`}>{children}</div>
    {record && <div className="play-lock-bar" data-speech-ignore><span><UiIcon name="lock" size={18} />Play locked</span><button className="button secondary" onClick={requestUnlock}>Unlock</button></div>}
    {modalOpen && (setupOpen || record) && <div className="play-lock-shade" data-speech-ignore><div ref={dialog} className="play-lock-dialog" role="dialog" aria-modal="true" aria-labelledby="unlock-title" onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); if (!activating) { setDialogOpen(false); setSetupOpen(false); } }
      if (event.key === 'Tab') {
        const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')];
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }}><h2 id="unlock-title">{setupOpen ? 'Lock play' : 'Unlock play'}</h2>{setupOpen ? <><p>Choose a four-digit code. You can recover it with a math question, and the game lock releases after one hour.</p><PlayLockCodeForm canLock={!activating} onLocked={() => setSetupOpen(false)} onCancel={() => setSetupOpen(false)} /><p className="fine-print">Android screen pinning is needed to block Home and app switching. Instructions are in Parent → Device and pilot settings.</p></> : <><p>Use your four-digit code, or answer the recovery question. Unlimited attempts. WordShip releases this lock after one hour.</p>
      <form onSubmit={event => { event.preventDefault(); void unlock(); }}>
        {recovery ? <><p><strong>{question.text}</strong></p><label>Value of x<input aria-label="Recovery answer" inputMode="numeric" autoComplete="off" value={answer} onChange={event => setAnswer(event.target.value)} /></label></>
          : <label>Four-digit code<input aria-label="Unlock code" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} /></label>}
        <p role="status">{status}</p><div className="button-row"><button className="button primary" disabled={checking}>Unlock play</button><button className="button secondary" type="button" onClick={() => { setRecovery(value => !value); setStatus(''); }}>{recovery ? 'Use code' : 'Forgot code?'}</button><button className="button secondary" type="button" onClick={() => setDialogOpen(false)}>Keep playing</button></div>
      </form><p className="fine-print">Android screen pinning uses your phone’s own unlock code and must be ended separately.</p></>}
    </div></div>}
  </Context.Provider>;
}

function PlayLockCodeForm({ onLocked, canLock, onCancel }: { onLocked: () => void; canLock: boolean; onCancel?: () => void }) {
  const lock = useMobilePlayLock();
  const [code, setCode] = useState(''), [confirmation, setConfirmation] = useState(''), [status, setStatus] = useState(''), [busy, setBusy] = useState(false);
  const valid = canLock && !busy && /^\d{4}$/.test(code) && code === confirmation;
  return <form onSubmit={event => {
    event.preventDefault(); if (!valid) return;
    setBusy(true); setStatus(''); void lock.activate(code).then(() => { setCode(''); setConfirmation(''); onLocked(); }).catch(error => setStatus(error instanceof Error ? error.message : 'Could not set play lock.')).finally(() => setBusy(false));
  }}>
    <label>Set four-digit code<input aria-label="Set play lock code" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} /></label>
    <label>Confirm four-digit code<input aria-label="Confirm play lock code" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={confirmation} onChange={event => setConfirmation(event.target.value.replace(/\D/g, ''))} /></label>
    <div className="button-row"><button className="button primary" disabled={!valid}>Lock play</button>{onCancel && <button className="button secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>}</div><p role="status">{status}</p>
  </form>;
}

export function MobilePlayLockSettings({ onLocked, canLock }: { onLocked: () => void; canLock: boolean }) {
  const lock = useMobilePlayLock();
  if (!lock.mobile) return null;
  return <section className="parent-panel" aria-labelledby="play-lock-title" data-speech-ignore><h2 id="play-lock-title">Mobile play lock</h2>
    <p>Protects WordShip’s Parent and App controls with a four-digit code. Releases after one hour, including time asleep or away. A recovery algebra question is available at any time; it is a convenience, not proof of age.</p>
    <p>To stop Home, app switching or closing, also enable Android screen pinning. WordShip alone cannot block the phone’s system controls.</p>
    <PlayLockCodeForm canLock={canLock} onLocked={onLocked} />
    <details><summary>Android screen pinning instructions</summary><ol><li>In Android Settings, search for “App pinning” or “Pin app” and enable it, including the option to require your phone’s PIN to unpin.</li><li>Open the installed WordShip app, open Android’s recent apps view, tap WordShip’s app icon and choose Pin.</li><li>To leave, use your phone’s unpin gesture and its own device PIN. WordShip’s recovery question and one-hour release do not turn off Android pinning.</li></ol><a href="https://support.google.com/android/answer/9455138?hl=en" target="_blank" rel="noreferrer">Android pinning guide</a></details>
  </section>;
}
