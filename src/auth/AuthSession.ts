import { firebaseWebConfig } from './firebaseConfig';

export type FirebaseAuthSession = {
  app: import('firebase/app').FirebaseApp;
  auth: import('firebase/auth').Auth;
};

let sessionPromise: Promise<FirebaseAuthSession | null> | undefined;

/** Lazily initializes Firebase so a missing project config never blocks local gameplay. */
export function getFirebaseAuthSession(): Promise<FirebaseAuthSession | null> {
  if (!firebaseWebConfig) return Promise.resolve(null);
  sessionPromise ??= (async () => {
    const [{ initializeApp, getApps }, { getAuth, setPersistence, browserLocalPersistence }] = await Promise.all([
      import('firebase/app'), import('firebase/auth'),
    ]);
    const app = getApps().find(candidate => candidate.name === 'wordship')
      ?? initializeApp(firebaseWebConfig, 'wordship');
    const auth = getAuth(app);
    await setPersistence(auth, browserLocalPersistence);
    return { app, auth };
  })().catch(error => {
    sessionPromise = undefined;
    throw error;
  });
  return sessionPromise;
}

export function resetFirebaseAuthSessionForTests(): void { sessionPromise = undefined; }
