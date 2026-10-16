import { useCallback, useEffect, useRef, useState } from 'react';
import './pwa-settings.css';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

type StorageReport = {
  persisted: boolean | null;
  usage: number | null;
  quota: number | null;
};

export type PwaStatus = {
  supported: boolean;
  controlled: boolean;
  online: boolean;
  updateReady: boolean;
  updateMessage: string;
  installAvailable: boolean;
  installed: boolean;
  storage: StorageReport;
  install: () => Promise<void>;
  checkForUpdates: () => Promise<void>;
  applyUpdate: () => void;
};

export function usePwaStatus({ canUpdate }: { canUpdate: boolean }): PwaStatus {
  const currentPermission = useRef(canUpdate), mounted = useRef(true);
  currentPermission.current = canUpdate;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [supported, setSupported] = useState(false);
  const [controlled, setControlled] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [updateReady, setUpdateReady] = useState(false);
  const [updateMessage, setUpdateMessage] = useState('');
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [storage, setStorage] = useState<StorageReport>({ persisted: null, usage: null, quota: null });

  useEffect(() => {
    const goOnline = () => setOnline(true), goOffline = () => setOnline(false);
    const installedHandler = () => { setInstalled(true); setInstallPrompt(null); };
    const promptHandler = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('appinstalled', installedHandler);
    window.addEventListener('beforeinstallprompt', promptHandler);
    setInstalled(window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);

    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      setSupported(true);
      let registration: ServiceWorkerRegistration | undefined;
      let disposed = false;
      const updateWaiting = () => setUpdateReady(Boolean(registration?.waiting));
      const workerChanged = () => setControlled(Boolean(navigator.serviceWorker.controller));
      const onMessage = (event: MessageEvent) => {
        if (event.data?.type !== 'WORDSHIP_UPDATE_ACTIVATED') return;
        setUpdateMessage('Update is active. Reload this hangar to use the new copy.');
      };
      navigator.serviceWorker.addEventListener('controllerchange', workerChanged);
      navigator.serviceWorker.addEventListener('message', onMessage);
      void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
        updateViaCache: 'none',
      }).then(value => {
        if (disposed) return;
        registration = value;
        workerChanged(); updateWaiting();
        value.addEventListener('updatefound', () => {
          const installing = value.installing;
          installing?.addEventListener('statechange', updateWaiting);
        });
      }).catch(() => setUpdateMessage('Offline support could not start in this browser.'));
      return () => {
        disposed = true;
        navigator.serviceWorker.removeEventListener('controllerchange', workerChanged);
        navigator.serviceWorker.removeEventListener('message', onMessage);
        window.removeEventListener('online', goOnline);
        window.removeEventListener('offline', goOffline);
        window.removeEventListener('appinstalled', installedHandler);
        window.removeEventListener('beforeinstallprompt', promptHandler);
      };
    }

    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('appinstalled', installedHandler);
      window.removeEventListener('beforeinstallprompt', promptHandler);
    };
  }, [canUpdate]);

  useEffect(() => {
    let cancelled = false;
    const storageManager = navigator.storage;
    if (!storageManager) return;
    void (async () => {
      let persisted: boolean | null = null;
      try { persisted = await storageManager.persist(); } catch { /* A browser may deny or omit this request. */ }
      let usage: number | null = null, quota: number | null = null;
      try {
        const estimate = await storageManager.estimate();
        usage = estimate.usage ?? null; quota = estimate.quota ?? null;
      } catch { /* Estimates are optional and do not affect local saving. */ }
      if (!cancelled) setStorage({ persisted, usage, quota });
    })();
    return () => { cancelled = true; };
  }, []);

  const install = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === 'accepted') setInstalled(true);
    setInstallPrompt(null);
  }, [installPrompt]);

  const checkForUpdates = useCallback(async () => {
    if (!('serviceWorker' in navigator)) return;
    setUpdateMessage('Checking for an update…');
    try {
      const registration = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
      await registration?.update();
      setUpdateReady(Boolean(registration?.waiting));
      if (!registration?.waiting) setUpdateMessage('WordShip is up to date.');
      else setUpdateMessage('An update is ready. It will wait until you are in the hangar.');
    } catch {
      setUpdateMessage('Could not check while offline. Your current app copy remains available.');
    }
  }, []);

  const applyUpdate = useCallback(() => {
    if (!currentPermission.current || !('serviceWorker' in navigator)) return;
    if (!navigator.locks) {
      setUpdateMessage('This browser cannot check whether another tab has an active mission. Close other WordShip tabs before updating.');
      return;
    }
    let didActivate = false;
    const activated = new Promise<void>(resolve => {
      const onMessage = (event: MessageEvent) => {
        if (event.data?.type !== 'WORDSHIP_UPDATE_ACTIVATED') return;
        didActivate = true;
        navigator.serviceWorker.removeEventListener('message', onMessage);
        resolve();
      };
      navigator.serviceWorker.addEventListener('message', onMessage);
      void navigator.locks.request('wordship-play', { ifAvailable: true }, async lock => {
        if (!lock) {
          navigator.serviceWorker.removeEventListener('message', onMessage);
          setUpdateMessage('A mission is active in another tab. Finish it before applying the update.');
          resolve(); return;
        }
        const registration = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
        if (!registration?.waiting) {
          navigator.serviceWorker.removeEventListener('message', onMessage);
          setUpdateReady(false); setUpdateMessage('The update is no longer waiting.'); resolve(); return;
        }
        setUpdateMessage('Preparing the update…');
        if (!mounted.current || !currentPermission.current) {
          navigator.serviceWorker.removeEventListener('message', onMessage); resolve(); return;
        }
        registration.waiting.postMessage({ type: 'WORDSHIP_ACTIVATE_UPDATE' });
        let deadline: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([activated, new Promise<void>(done => { deadline = setTimeout(done, 15000); })]);
        clearTimeout(deadline);
        if (!didActivate) {
          navigator.serviceWorker.removeEventListener('message', onMessage);
          if (mounted.current) setUpdateMessage('Update activation was not confirmed. Try again from the hangar.');
          resolve();
        }
      }).catch(() => {
        navigator.serviceWorker.removeEventListener('message', onMessage);
        setUpdateMessage('Could not safely apply this update. Try again from the hangar.');
        resolve();
      });
    });
    void activated.then(() => {
      if (didActivate && mounted.current && currentPermission.current && document.visibilityState === 'visible' && navigator.serviceWorker.controller) window.location.reload();
    });
  }, [canUpdate]);

  return { supported, controlled, online, updateReady, updateMessage, installAvailable: Boolean(installPrompt),
    installed, storage, install, checkForUpdates, applyUpdate };
}

function formatBytes(value: number | null) {
  if (value === null) return 'not reported';
  return value < 1024 * 1024 ? `${Math.round(value / 1024)} KB` : `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

// Offline preparation starts on every launch, independently of the settings menu.
// This instance never activates a waiting update; that remains an idle-menu action.
export function PwaBootstrap() {
  usePwaStatus({ canUpdate: false });
  return null;
}

export function PwaSettings({ canUpdate, compact = false }: { canUpdate: boolean; compact?: boolean }) {
  const pwa = usePwaStatus({ canUpdate });
  const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent);

  if (compact) return <section className="pwa-settings pwa-settings-compact" aria-label="WordShip app settings">
    <p role="status">{pwa.updateMessage || (pwa.online ? 'Online' : 'Offline')}</p>
    {!pwa.installed && <div>{pwa.installAvailable
      ? <button type="button" className="button primary" onClick={() => void pwa.install()}>Install WordShip</button>
      : <p>{appleMobile ? 'Safari → Share → Add to Home Screen' : 'Chrome → ⋮ → Add to home screen'}</p>}</div>}
    {pwa.supported && <div className="button-row">
      <button type="button" className="button secondary" disabled={!pwa.online} onClick={() => void pwa.checkForUpdates()}>Check for updates</button>
      {pwa.updateReady && <button type="button" className="button primary" disabled={!canUpdate} onClick={pwa.applyUpdate}>Apply update</button>}
    </div>}
  </section>;

  return <section className="pwa-settings" aria-labelledby="pwa-settings-heading">
    <div className="pwa-settings-heading">
      <div><span className="eyebrow">OFFLINE & THIS DEVICE</span><h2 id="pwa-settings-heading">WordShip app settings</h2></div>
      <span className={`pwa-connectivity ${pwa.online ? 'is-online' : 'is-offline'}`} role="status">
        {pwa.online ? 'Online' : 'Offline · saved on this device'}
      </span>
    </div>
    <p>The app files, included artwork, and recordings bundled with WordShip are cached for offline play after they finish loading while online.</p>
    <p>Imported recordings stay in this browser on this device. Device voices depend on the voice installed here; remote voices need an internet connection.</p>

    <div className="pwa-storage" aria-live="polite">
      <strong>Local storage</strong>
      <span>{pwa.storage.persisted === true ? 'Browser marked this app’s storage persistent.' :
        pwa.storage.persisted === false ? 'Browser did not grant persistent storage; it may clear site data when device space is low.' : 'Checking the browser’s storage protection…'}</span>
      <span>Approximate site storage: {formatBytes(pwa.storage.usage)} used of {formatBytes(pwa.storage.quota)}.</span>
      <span>Keep using Export backup in the Parent area for an extra copy of progress and recordings.</span>
    </div>

    <div className="pwa-install">
      <strong>{pwa.installed ? 'WordShip is installed' : 'Add WordShip to your home screen'}</strong>
      {pwa.installAvailable && !pwa.installed
        ? <button type="button" className="button secondary" onClick={() => void pwa.install()}>Install WordShip</button>
        : <p>{appleMobile
          ? 'In Safari, open Share, then choose Add to Home Screen.'
          : 'In your browser’s menu or address bar, choose Install app or Add to home screen when offered.'}</p>}
    </div>

    <div className="pwa-update">
      <strong>App updates</strong>
      <span>{pwa.updateMessage || (pwa.supported ? pwa.controlled ? 'Offline copy is active in this tab.' : 'Offline copy is being prepared for the next launch.' : 'This browser does not support offline app updates.')}</span>
      {pwa.supported && <div className="button-row">
        <button type="button" className="button secondary" disabled={!pwa.online} onClick={() => void pwa.checkForUpdates()}>Check for updates</button>
        {pwa.updateReady && <button type="button" className="button primary" disabled={!canUpdate} title={canUpdate ? undefined : 'Updates are applied from the hangar.'} onClick={pwa.applyUpdate}>Apply update</button>}
      </div>}
    </div>
  </section>;
}
