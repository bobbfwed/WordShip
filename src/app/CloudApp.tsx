import { useEffect, useMemo, useRef, useState } from 'react';
import { App } from './App';
import { IndexedDBProfileRepository } from '../storage/repository';
import type { AuthProviderAdapter, AuthState } from '../auth/AuthProviderAdapter';
import { initialAuthState } from '../auth/AuthProviderAdapter';
import type { SyncEngine } from '../sync/SyncEngine';
import type { SyncEngineStatus } from '../sync/SyncStatus';
import type { SaveSnapshot } from '../storage/backups';
import { withMissionEditLock } from '../storage/editLock';

export type AppCloudBridge = { profileId: string; safe: boolean; canSwitch: boolean; refresh: () => Promise<void>; prepareSwitch: () => Promise<void> };
export type LinkPreview = { uid: string; localStars: number; localWords: number; cloudStars: number; cloudWords: number; profileId: string };
export type CloudUi = {
  ownerUid: string | null; linkedProfileId: string | null; auth: AuthProviderAdapter | null; authState: AuthState; syncState: SyncEngineStatus;
  childStatus: string; busy: boolean; error: string; preview: LinkPreview | null;
  review: (profileId: string) => Promise<void>; connect: (merge: boolean) => Promise<void>;
  localOnly: () => Promise<void>; signOut: () => Promise<void>; syncNow: () => Promise<void>;
};

const namespaceKey = 'wordship-cloud-namespace';
export function accountDatabaseName(uid: string): string { return `wordship-account-${encodeURIComponent(uid)}`; }
function readNamespace(): string | null {
  try { const uid = localStorage.getItem(namespaceKey); return uid && uid.length <= 128 ? uid : null; }
  catch { return null; }
}

export function CloudApp() {
  const [ownerUid, setOwnerUid] = useState<string | null>(readNamespace);
  const [linkedProfileId, setLinkedProfileId] = useState<string | null>(null);
  const [auth, setAuth] = useState<AuthProviderAdapter | null>(null);
  const [authState, setAuthState] = useState(initialAuthState);
  const [syncState, setSyncState] = useState<SyncEngineStatus>({ status: 'signedOut', pending: 0 });
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [preview, setPreview] = useState<LinkPreview | null>(null);
  const pendingSnapshot = useRef<SaveSnapshot | null>(null);
  const bridge = useRef<AppCloudBridge | null>(null);
  const engine = useRef<SyncEngine | null>(null);
  const accountSwitchAttempt = useRef('');
  const repository = useMemo(() => ownerUid
    ? new IndexedDBProfileRepository(accountDatabaseName(ownerUid), () => new Date(), { ownerUid, playerId: 'primary' })
    : new IndexedDBProfileRepository(), [ownerUid]);
  const latestUid = useRef<string | null>(null);
  latestUid.current = authState.currentUser?.uid ?? null;

  useEffect(() => {
    let active = true, adapter: AuthProviderAdapter | undefined, unsubscribe: (() => void) | undefined;
    void import('../auth/WebGoogleAuthProvider').then(({ WebGoogleAuthProvider }) => {
      if (!active) return;
      adapter = new WebGoogleAuthProvider(); setAuth(adapter);
      unsubscribe = adapter.subscribe(state => { if (active) setAuthState(state); });
    }).catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; unsubscribe?.(); adapter?.dispose(); };
  }, []);

  useEffect(() => {
    let active = true, current: SyncEngine | undefined;
    engine.current = null;
    setSyncState({ status: 'signedOut', pending: 0 });
    if (!ownerUid) return;
    void repository.syncStatus(ownerUid).then(status => {
      if (active) setSyncState({ status: 'signedOut', ...status });
    }).catch(reason => { if (active) setError(String(reason)); });
    if (authState.status !== 'signedIn' || authState.currentUser?.uid !== ownerUid) return () => { active = false; };
    void Promise.all([import('../sync/SyncEngine'), import('../sync/FirebaseRemoteStore')]).then(([{ SyncEngine }, { FirebaseRemoteStore }]) => {
      if (!active || latestUid.current !== ownerUid) return;
      current = new SyncEngine({ ownerUid, repository, remote: new FirebaseRemoteStore(),
        isSafeToReceive: () => active && latestUid.current === ownerUid && (bridge.current?.safe ?? false),
        onReceived: async () => { if (active && bridge.current?.safe) await bridge.current.refresh(); },
        onStatus: status => { if (active) setSyncState(status); } });
      engine.current = current; current.start();
    }).catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; current?.stop(); if (engine.current === current) engine.current = null; };
  }, [repository, ownerUid, authState.status, authState.currentUser?.uid]);

  useEffect(() => repository.syncChanges(kind => {
    if (kind && kind !== 'playLogs') engine.current?.requestSync();
  }), [repository]);

  useEffect(() => {
    let active = true;
    if (!ownerUid) setLinkedProfileId(null);
    else void repository.syncLinkedProfileId().then(id => { if (active) setLinkedProfileId(id ?? null); })
      .catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, [repository, ownerUid, syncState.status]);

  async function action(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError('');
    try { await work(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not change cloud saves. Your local save is retained.'); }
    finally { setBusy(false); }
  }
  async function changeNamespace(uid: string | null) {
    await bridge.current?.prepareSwitch();
    engine.current?.stop(); engine.current = null;
    // Fail before remount if this installation cannot retain the selected namespace.
    if (uid) localStorage.setItem(namespaceKey, uid); else localStorage.removeItem(namespaceKey);
    bridge.current = null; setPreview(null); pendingSnapshot.current = null; setOwnerUid(uid);
  }
  async function review(profileId: string) { await action(async () => {
    const uid = auth?.getCurrentUser()?.uid;
    if (!uid) throw new Error('Sign in to Google before reviewing the account connection.');
    const snapshot = await repository.snapshot(profileId);
    const { FirebaseRemoteStore } = await import('../sync/FirebaseRemoteStore');
    const remote = new FirebaseRemoteStore(undefined, { fullScan: true }), words = new Set<string>(), grants = new Set<string>();
    await remote.scan(uid, new AbortController().signal, async page => {
      if (auth?.getCurrentUser()?.uid !== uid) throw new Error('The Google account changed. Review the connection again.');
      for (const record of page) {
        if (record.playerId !== 'primary') continue;
        if (record.kind === 'wordOps' && typeof record.payload.wordKey === 'string') words.add(record.payload.wordKey);
        if (record.kind === 'rewardGrants') grants.add(record.id);
      }
    });
    pendingSnapshot.current = snapshot;
    setPreview({ uid, profileId, localStars: snapshot.inventory.lifetimeStars, localWords: snapshot.words.length, cloudStars: grants.size, cloudWords: words.size });
  }); }
  async function connect(merge: boolean) { await action(async () => {
    const uid = auth?.getCurrentUser()?.uid;
    if (!uid || uid !== preview?.uid) throw new Error('Review the connection for the currently signed-in account first.');
    if (ownerUid === uid) return;
    if (ownerUid && merge) throw new Error('Open the local guest save before importing. Account saves are kept separate.');
    await withMissionEditLock(async () => {
      const target = new IndexedDBProfileRepository(accountDatabaseName(uid), () => new Date(), { ownerUid: uid, playerId: 'primary' });
      try {
        await target.load();
        if (merge) {
          if (!pendingSnapshot.current || pendingSnapshot.current.profile.id !== preview.profileId) throw new Error('Review this pilot again before merging.');
          await bridge.current?.prepareSwitch();
          await target.syncImportGuestSnapshot(await repository.snapshot(preview.profileId));
        } else await target.syncBootstrap();
      } finally { await target.close(); }
      if (auth?.getCurrentUser()?.uid !== uid) throw new Error('Account changed. The imported save is retained under its original account.');
      await changeNamespace(uid);
    });
  }); }
  const localOnly = () => action(async () => { if (ownerUid) await changeNamespace(null); });
  const signOut = () => action(async () => {
    engine.current?.stop(); engine.current = null;
    await auth?.signOut();
    if (ownerUid) await changeNamespace(null);
  });
  const childStatus = syncState.status === 'synced' ? 'Synced'
    : syncState.status === 'syncing' ? 'Syncing'
    : syncState.status === 'pending' ? 'Saved on this device · upload waiting'
    : syncState.status === 'waiting' ? 'Uploads saved · cloud updates waiting'
    : syncState.status === 'unavailable' ? 'Saved on this device · sync unavailable'
    : syncState.status === 'attention' ? 'Parent help needed' : 'Saved on this device';
  const cloud: CloudUi = { ownerUid, linkedProfileId, auth, authState, syncState, childStatus, busy, error, preview,
    review, connect, localOnly, signOut, syncNow: () => action(async () => {
      if (!engine.current) throw new Error('Connect this save to the signed-in account before syncing.');
      await engine.current.syncNow();
    }) };
  return <App key={ownerUid ?? 'guest'} repository={repository} cloud={cloud} onBridge={value => {
    const becameSafe = value.safe && !bridge.current?.safe;
    bridge.current = value;
    if (becameSafe) engine.current?.requestSync();
    const authenticatedUid = authState.status === 'signedIn' ? authState.currentUser?.uid : undefined;
    if (ownerUid && authenticatedUid && authenticatedUid !== ownerUid && value.canSwitch && !busy) {
      const transition = `${ownerUid}|${authenticatedUid}`;
      if (accountSwitchAttempt.current !== transition) {
        accountSwitchAttempt.current = transition;
        void action(() => changeNamespace(null));
      }
    }
  }} />;
}
