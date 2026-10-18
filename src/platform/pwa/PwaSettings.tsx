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
  const applyingUpdate = useRef(false), reloadPending = useRef(false), reloadStarted = useRef(false);
  const cancelUpdateAttempt = useRef<(() => void) | null>(null);
  const cancelUpdateCheck = useRef<(() => void) | null>(null);
  const registrationPromise = useRef<Promise<ServiceWorkerRegistration | null> | null>(null);
  const updateCheckId = useRef(0);
  currentPermission.current = canUpdate;
  useEffect(() => { mounted.current = true; return () => {
    mounted.current = false; reloadPending.current = false; cancelUpdateAttempt.current?.(); cancelUpdateAttempt.current = null;
    cancelUpdateCheck.current?.(); cancelUpdateCheck.current = null;
  }; }, []);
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
      let observedInstalling: ServiceWorker | null = null;
      const updateWaiting = () => setUpdateReady(Boolean(registration?.waiting));
      const workerChanged = () => setControlled(Boolean(navigator.serviceWorker.controller));
      const updateFound = () => {
        observedInstalling?.removeEventListener('statechange', updateWaiting);
        observedInstalling = registration?.installing ?? null;
        observedInstalling?.addEventListener('statechange', updateWaiting);
      };
      navigator.serviceWorker.addEventListener('controllerchange', workerChanged);
      const pendingRegistration = navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
        updateViaCache: 'none',
      }).then(value => {
        if (disposed) return value;
        registration = value;
        workerChanged(); updateWaiting();
        value.addEventListener('updatefound', updateFound);
        updateFound();
        return value;
      }).catch(() => {
        if (!disposed) setUpdateMessage('Offline support could not start in this browser.');
        return null;
      });
      registrationPromise.current = pendingRegistration;
      return () => {
        disposed = true;
        navigator.serviceWorker.removeEventListener('controllerchange', workerChanged);
        registration?.removeEventListener('updatefound', updateFound);
        observedInstalling?.removeEventListener('statechange', updateWaiting);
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
  }, []);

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

  const checkingUpdate = useRef(false);
  const checkForUpdates = useCallback(async () => {
    if (!('serviceWorker' in navigator) || checkingUpdate.current || applyingUpdate.current) return;
    checkingUpdate.current = true;
    const checkId = ++updateCheckId.current;
    const isCurrent = () => mounted.current && updateCheckId.current === checkId;
    let registration: ServiceWorkerRegistration | undefined;
    const installingRef: { current: ServiceWorker | null } = { current: null };
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let resolveDeadline: (() => void) | undefined;
    let finishInstall: (() => void) | undefined;
    let settled = false;
    const finished = new Promise<void>(resolve => { finishInstall = resolve; });
    const timedOut = new Promise<void>(resolve => { resolveDeadline = resolve; });
    const finish = () => { if (!settled) { settled = true; finishInstall?.(); } };
    const cleanup = () => {
      if (deadline) clearTimeout(deadline);
      registration?.removeEventListener('updatefound', onUpdateFound);
      installingRef.current?.removeEventListener('statechange', inspect);
      installingRef.current = null;
      if (cancelUpdateCheck.current === cancel) cancelUpdateCheck.current = null;
    };
    const cancel = () => {
      if (updateCheckId.current !== checkId) return;
      updateCheckId.current++;
      cleanup(); finish(); checkingUpdate.current = false; resolveDeadline?.();
    };
    const inspect = () => {
      if (!isCurrent() || !registration) return;
      if (registration.waiting) {
        setUpdateReady(true);
        setUpdateMessage('An update is ready. It will wait until you are in the hangar.');
        finish();
      } else if (installingRef.current?.state === 'activated') {
        setUpdateReady(false);
        setUpdateMessage('WordShip is up to date.');
        finish();
      } else if (installingRef.current?.state === 'redundant') {
        setUpdateReady(false);
        setUpdateMessage('The update could not be downloaded. Your current app copy remains available.');
        finish();
      } else if (installingRef.current?.state === 'installed') {
        setUpdateMessage('Finishing the update check...');
      } else if (installingRef.current) {
        setUpdateMessage('Downloading an update...');
      }
    };
    const onUpdateFound = () => {
      installingRef.current?.removeEventListener('statechange', inspect);
      installingRef.current = registration?.installing ?? null;
      installingRef.current?.addEventListener('statechange', inspect);
      inspect();
    };
    const onTimeout = () => {
      if (!isCurrent()) return;
      setUpdateReady(Boolean(registration?.waiting));
      setUpdateMessage('The update check timed out. Your current app copy remains available. Try again when online.');
      cleanup(); finish(); checkingUpdate.current = false; updateCheckId.current++; resolveDeadline?.();
    };

    setUpdateMessage('Checking for an update...');
    cancelUpdateCheck.current = cancel;
    deadline = setTimeout(onTimeout, 30000);
    try {
      const lookup = (async () => {
        const bootstrap = await registrationPromise.current;
        if (bootstrap) return bootstrap;
        const existing = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
        if (existing || !import.meta.env.PROD) return existing;
        // Initial registration may have failed offline. A later check can retry
        // preparation of the offline copy without requiring a page refresh.
        return navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
          scope: import.meta.env.BASE_URL, updateViaCache: 'none',
        });
      })();
      const lookupResult = await Promise.race([
        lookup.then(value => ({ value })),
        timedOut.then(() => ({ timedOut: true as const })),
      ]);
      if ('timedOut' in lookupResult) return;
      const value = 'value' in lookupResult ? lookupResult.value : null;
      if (!isCurrent()) return;
      registration = value ?? undefined;
      if (!registration) {
        setUpdateReady(false);
        setUpdateMessage('No app update registration was found.');
        return;
      }
      registration.addEventListener('updatefound', onUpdateFound);
      onUpdateFound();
      const updateResult = await Promise.race([
        registration.update().then(() => false),
        timedOut.then(() => true),
      ]);
      if (updateResult) return;
      if (!isCurrent()) return;
      inspect();
      if (registration.waiting) return;
      if (installingRef.current) {
        if (installingRef.current.state === 'activated' || installingRef.current.state === 'redundant') inspect();
        else {
          setUpdateMessage('Downloading an update...');
          const installResult = await Promise.race([finished.then(() => false), timedOut.then(() => true)]);
          if (installResult) return;
        }
      } else {
        setUpdateReady(false);
        setUpdateMessage('WordShip is up to date.');
      }
    } catch {
      if (isCurrent()) {
        setUpdateMessage(navigator.onLine
          ? 'Could not check for updates. Your current app copy remains available.'
          : 'Offline. Your current app copy remains available.');
      }
    } finally {
      if (updateCheckId.current === checkId) {
        cleanup();
        checkingUpdate.current = false;
      }
    }
  }, []);
  const applyUpdate = useCallback(() => {
    if (!currentPermission.current || applyingUpdate.current || !('serviceWorker' in navigator)) return;
    cancelUpdateCheck.current?.();
    applyingUpdate.current = true;
    if (!navigator.locks) {
      setUpdateMessage('This browser cannot check whether another tab has an active mission. Close other WordShip tabs before updating.');
      applyingUpdate.current = false;
      return;
    }
    void navigator.locks.request('wordship-play', { ifAvailable: true }, async lock => {
      if (!lock) { setUpdateMessage('A mission is active in another tab. Finish it before applying the update.'); return; }
      const registration = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
      const target = registration?.waiting;
      if (!target) { setUpdateReady(false); setUpdateMessage('The update is no longer waiting.'); return; }
      if (!mounted.current || !currentPermission.current) return;
      setUpdateMessage('Preparing the update…');
      await new Promise<void>(resolve => {
        let settled = false, timeout: ReturnType<typeof setTimeout> | undefined;
        const removeWorkerListeners = () => {
          target.removeEventListener('statechange', checkActivated);
          navigator.serviceWorker.removeEventListener('controllerchange', checkActivated);
        };
        const cleanup = () => {
          if (timeout) clearTimeout(timeout);
          removeWorkerListeners(); document.removeEventListener('visibilitychange', onVisibility);
          if (cancelUpdateAttempt.current === cancel) cancelUpdateAttempt.current = null;
        };
        const finish = (activated: boolean) => {
          if (settled) return;
          settled = true; removeWorkerListeners();
          if (!activated) {
            cleanup();
            if (mounted.current) setUpdateMessage('Update activation was not confirmed. Try again from the hangar.');
            resolve(); return;
          }
          if (timeout) clearTimeout(timeout);
          setUpdateReady(false); setUpdateMessage('Update applied. Loading the new copy…');
          reloadPending.current = true;
          onVisibility();
        };
        const reloadWhenVisible = () => {
          if (!reloadPending.current || document.visibilityState !== 'visible') return;
          if (!mounted.current || !currentPermission.current || reloadStarted.current) { cleanup(); reloadPending.current = false; resolve(); return; }
          cleanup(); reloadPending.current = false; reloadStarted.current = true;
          window.location.reload(); resolve();
        };
        const onVisibility = () => reloadWhenVisible();
        const checkActivated = () => {
          if (target.state === 'activated' && registration?.active === target && navigator.serviceWorker.controller === target) finish(true);
        };
        const cancel = () => { if (!settled || reloadPending.current) { settled = true; cleanup(); reloadPending.current = false; resolve(); } };
        cancelUpdateAttempt.current = cancel;
        target.addEventListener('statechange', checkActivated);
        navigator.serviceWorker.addEventListener('controllerchange', checkActivated);
        document.addEventListener('visibilitychange', onVisibility);
        timeout = setTimeout(() => finish(false), 20000);
        try {
          target.postMessage({ type: 'WORDSHIP_ACTIVATE_UPDATE' });
          checkActivated();
        } catch { finish(false); }
      });
    }).catch(() => { if (mounted.current) setUpdateMessage('Could not safely apply this update. Try again from the hangar.'); })
      .finally(() => { applyingUpdate.current = false; });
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
