import { useEffect, useMemo, useRef, useState } from 'react';
import { FlightDeck } from '../game/FlightDeck';
import { AudioPreview } from '../audio/preview';
import { IndexedDBProfileRepository, newProfile, type Profile } from '../storage/repository';

export function App() {
  const repository = useMemo(() => new IndexedDBProfileRepository(), []);
  const audio = useMemo(() => new AudioPreview(), []);
  const audioGeneration = useRef(0);
  const [profile, setProfile] = useState<Profile>(() => newProfile());
  const [wordCount, setWordCount] = useState(0);
  const [saveState, setSaveState] = useState('Loading local save…');
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [flying, setFlying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [audioState, setAudioState] = useState('Choose a preview to check your sound.');
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let active = true;
    void repository.load().then(result => {
      if (!active) return;
      setProfile(result.profile); setWordCount(result.words.length);
      setSaveState('Local save loaded'); setLoaded(true);
    }).catch(() => {
      if (active) { setSaveState('Storage unavailable. Your edits are kept here; retry Save settings.'); setLoaded(true); }
    });
    const refreshVoices = () => { if (active) setVoices(audio.voices()); };
    refreshVoices();
    if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    const interrupt = () => {
      if (!document.hidden) return;
      audioGeneration.current++;
      audio.cancel(); setPlaying(false);
      setAudioState('Sound paused in the background. Preview again when ready.');
    };
    document.addEventListener('visibilitychange', interrupt);
    return () => {
      active = false; audioGeneration.current++; audio.cancel();
      if ('speechSynthesis' in window) speechSynthesis.removeEventListener('voiceschanged', refreshVoices);
      document.removeEventListener('visibilitychange', interrupt);
      // Keep the shared StrictMode repository connection reusable; no active writes are abandoned.
    };
  }, [repository, audio]);

  const voice = voices.find(entry => entry.voiceURI === profile.voiceURI);

  async function save() {
    setSaving(true); setSaveState('Saving…');
    try {
      const existing = await repository.load();
      await repository.saveProfile({
        ...existing.profile, nickname: profile.nickname, voiceURI: profile.voiceURI,
        remoteVoiceConsent: profile.remoteVoiceConsent, sampleReviewed: profile.sampleReviewed,
      });
      setWordCount(existing.words.length);
      setSaveState('Settings saved on this device');
    }
    catch { setSaveState('Could not save. Your edits are still here; try Save settings again.'); }
    finally { setSaving(false); }
  }

  async function preview(kind: 'file' | 'voice') {
    const generation = ++audioGeneration.current;
    setPlaying(true); setAudioState('Playing “class”…');
    try {
      if (kind === 'file') await audio.playSample();
      else if (voice) await audio.speak(voice, profile.remoteVoiceConsent);
      else throw new Error('Choose an available voice first.');
      if (audioGeneration.current === generation) setAudioState('Preview finished. Check that “class” sounded clear.');
    } catch (error) {
      if (audioGeneration.current === generation) setAudioState(error instanceof Error ? error.message : 'Audio unavailable.');
    } finally { if (audioGeneration.current === generation) setPlaying(false); }
  }

  function stopFlight() {
    audioGeneration.current++; audio.cancel(); setPlaying(false);
    setFlying(false); setPaused(false);
  }

  return <div className="app-shell">
    <header className="masthead">
      <a className="brand" href="#main"><span className="brand-mark" aria-hidden="true">✦</span><span>WORD<span>SHIP</span><small>ARCADE LEARNING</small></span></a>
      <span className="build-tag">FLIGHT DECK · FIRST BUILD</span>
    </header>
    <main id="main" className="deck-layout">
      <section className="briefing">
        <p className="eyebrow"><span className="status-dot" /> ALL PILOTS WELCOME</p>
        <h1>A little practice.<br /><em>A big adventure.</em></h1>
        <p className="intro">Your ship starts here. Check the controls, hear a word, and get ready for your first adventure.</p>
        <div className="launch-card">
          <span className="eyebrow">01 / FLIGHT CHECK</span>
          <h2>Meet your Scout</h2>
          <p>Fly with WASD or arrow keys. On a phone, touch and drag anywhere in the flight area.</p>
          <div className="controls-legend"><kbd>W A S D</kbd><span>or</span><kbd>↑ ← ↓ →</kbd><span>or drag</span></div>
          {!flying ? <button className="button primary" disabled={!loaded} onClick={() => { setFlying(true); setPaused(false); }}>Launch flight check <span aria-hidden="true">↗</span></button>
            : <p className="flight-notice">Flight check is running. Use the controls beneath the flight area to pause or finish.</p>}
          <p className="fine-print">An untimed flight check. Word missions are coming next.</p>
        </div>
        <section className="setup-card" aria-labelledby="sound-heading">
          <span className="eyebrow">02 / SOUND CHECK</span>
          <h2 id="sound-heading">Listen before launch</h2>
          <p>Our saved sample says “class.” It was made with a Windows speech voice and needs your review.</p>
          <button className="button secondary" disabled={playing} onClick={() => void preview('file')}>▶ Play saved sample</button>
          <label className="check-label"><input type="checkbox" checked={profile.sampleReviewed} onChange={event => setProfile({ ...profile, sampleReviewed: event.target.checked })} />I listened and the sample is clear.</label>
          <label className="field-label" htmlFor="voice">Device voice</label>
          <select id="voice" value={profile.voiceURI} onChange={event => setProfile({ ...profile, voiceURI: event.target.value })}>
            <option value="">{voices.length ? 'Choose an English voice' : 'No English voices available'}</option>
            {voices.map(entry => <option key={entry.voiceURI} value={entry.voiceURI}>{entry.name} ({entry.localService ? 'local' : 'remote'})</option>)}
          </select>
          <label className="check-label"><input type="checkbox" checked={profile.remoteVoiceConsent} onChange={event => setProfile({ ...profile, remoteVoiceConsent: event.target.checked })} />Allow a remote device voice to process preview text.</label>
          <button className="button secondary" disabled={playing || !voice || (!voice.localService && !profile.remoteVoiceConsent)} onClick={() => void preview('voice')}>▶ Preview device voice</button>
          <p className="feedback" role="status">{audioState}</p>
          <p className="fine-print">Voice availability varies by device. Offline speech still needs a device test.</p>
        </section>
        <section className="setup-card" aria-labelledby="save-heading">
          <span className="eyebrow">03 / YOUR HANGAR</span>
          <h2 id="save-heading">Make yourself at home</h2>
          <label className="field-label" htmlFor="nickname">Pilot nickname (optional)</label>
          <input id="nickname" maxLength={30} placeholder="Your pilot name" value={profile.nickname} disabled={!loaded || saving} onChange={event => setProfile({ ...profile, nickname: event.target.value })} />
          <button className="button secondary" disabled={!loaded || saving} onClick={() => void save()}>Save settings</button>
          <p className="feedback" role="status">{saveState}</p>
          <p className="fine-print">{wordCount} starter words in this browser. Saves stay on this device.</p>
        </section>
      </section>
      <aside className="visual-deck" aria-label="Ship flight preview">
        <div className="deck-heading"><span><span className="status-dot" /> STARFIELD</span><span>SCOUT 01</span></div>
        {flying ? <FlightDeck paused={paused || playing} onPause={() => setPaused(true)} /> : <div className="hangar-preview">
          <div className="planet" /><div className="orbit" />
          <div className="scout-illustration" aria-hidden="true"><div className="scout-wing left" /><div className="scout-wing right" /><div className="scout-body" /><div className="scout-window" /><div className="scout-engine" /></div>
          <div className="hangar-title"><span className="eyebrow">YOUR FIRST SHIP</span><strong>The Scout</strong><span>Small ship. Endless possibilities.</span></div>
        </div>}
        <div className="deck-footer">{flying
          ? <div className="button-row"><button className="button primary" onClick={() => setPaused(value => !value)}>{paused ? 'Resume flight' : 'Pause flight'}</button><button className="button secondary" onClick={stopFlight}>Finish check</button></div>
          : <><span>MOVE · LISTEN · EXPLORE</span><span>✦</span></>}
        </div>
      </aside>
    </main>
    <footer className="site-footer"><span>WORDSHIP / A FAMILY ARCADE ADVENTURE</span><span>Built for practice. Made for play.</span></footer>
  </div>;
}
