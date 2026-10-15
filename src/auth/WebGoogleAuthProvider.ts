import { GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithRedirect, signOut as firebaseSignOut } from 'firebase/auth';
import { getFirebaseAuthSession } from './AuthSession';
import { firebaseWebConfig, googleWebClientId } from './firebaseConfig';
import { initialAuthState, type AuthProviderAdapter, type AuthState, type AuthUser, type GoogleButtonOptions } from './AuthProviderAdapter';

type GoogleCredentialResponse = { credential?: string; select_by?: string; error?: string };
type GoogleButtonConfiguration = {
  type: 'standard'; theme?: string; size?: string; text?: string; shape?: string; width?: number;
};
type GoogleIdentityApi = {
  initialize(config: {
    client_id: string; callback(response: GoogleCredentialResponse): void;
    use_fedcm_for_button: boolean; button_auto_select: boolean;
  }): void;
  renderButton(element: HTMLElement, options: GoogleButtonConfiguration): void;
  cancel(): void;
};
declare global { interface Window { google?: { accounts?: { id?: GoogleIdentityApi } } } }

let googleLibraryPromise: Promise<GoogleIdentityApi> | undefined;
function loadGoogleIdentity(): Promise<GoogleIdentityApi> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  googleLibraryPromise ??= new Promise<GoogleIdentityApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-wordship-gis]');
    const script = existing ?? document.createElement('script');
    const timeout = window.setTimeout(() => reject(new Error('Google sign-in took too long to load. Check your connection and try again.')), 12_000);
    const done = () => {
      window.clearTimeout(timeout);
      if (window.google?.accounts?.id) resolve(window.google.accounts.id);
      else reject(new Error('Google sign-in did not initialize.'));
    };
    const failed = () => { window.clearTimeout(timeout); reject(new Error('Google sign-in could not load. Check your connection and try again.')); };
    script.addEventListener('load', done, { once: true });
    script.addEventListener('error', failed, { once: true });
    if (!existing) {
      script.src = 'https://accounts.google.com/gsi/client'; script.async = true; script.defer = true;
      script.dataset.wordshipGis = 'true'; document.head.append(script);
    }
  }).catch(error => {
    document.querySelector('script[data-wordship-gis]')?.remove();
    googleLibraryPromise = undefined;
    throw error;
  });
  return googleLibraryPromise;
}

function userView(user: import('firebase/auth').User | null): AuthUser | null {
  return user ? { uid: user.uid, displayName: user.displayName, email: user.email, photoURL: user.photoURL } : null;
}

/** Browser GIS button adapter. GIS yields an ID token which is exchanged for Firebase Auth. */
export class WebGoogleAuthProvider implements AuthProviderAdapter {
  private state: AuthState = initialAuthState;
  private readonly listeners = new Set<(state: AuthState) => void>();
  private unsubscribeAuth?: () => void;
  private disposed = false;

  constructor() { void this.initialize(); }

  getStatus(): AuthState { return this.state; }
  getCurrentUser(): AuthUser | null { return this.state.currentUser; }
  subscribe(listener: (state: AuthState) => void): () => void {
    this.listeners.add(listener); listener(this.state);
    return () => this.listeners.delete(listener);
  }

  private update(state: AuthState): void {
    if (this.disposed) return;
    this.state = state;
    for (const listener of this.listeners) listener(state);
  }

  private async initialize(): Promise<void> {
    try {
      this.update({ ...this.state, status: 'initializing', error: null });
      const session = await getFirebaseAuthSession();
      if (this.disposed) return;
      if (!session) { this.update(initialAuthState); return; }
      const { getRedirectResult } = await import('firebase/auth');
      if (this.disposed) return;
      let redirectError: string | null = null;
      try { await getRedirectResult(session.auth); }
      catch (error) { redirectError = error instanceof Error ? error.message : 'Google redirect sign-in failed.'; }
      if (this.disposed) return;
      this.unsubscribeAuth = onAuthStateChanged(session.auth, user => this.update({
        status: user ? 'signedIn' : redirectError ? 'error' : 'signedOut', currentUser: userView(user), error: user ? null : redirectError,
      }), error => this.update({ status: 'error', currentUser: this.state.currentUser, error: error.message }));
    } catch (error) {
      this.update({ status: 'error', currentUser: null, error: error instanceof Error ? error.message : 'Firebase sign-in is unavailable.' });
    }
  }

  async renderGoogleButton(container: HTMLElement, options: GoogleButtonOptions = {}): Promise<() => void> {
    if (!googleWebClientId) throw new Error('Set VITE_GOOGLE_WEB_CLIENT_ID to enable Google sign-in.');
    let active = true;
    try {
      const session = await getFirebaseAuthSession();
      if (!active || this.disposed || !container.isConnected) return () => {};
      if (!session) throw new Error('Set the VITE_FIREBASE_* values to enable cloud sync. Local play remains available.');
      this.update({ ...this.state, status: 'initializing', error: null });
      const google = await loadGoogleIdentity();
      if (!active || this.disposed || !container.isConnected) return () => {};
      google.initialize({
        client_id: googleWebClientId,
        use_fedcm_for_button: true,
        button_auto_select: false,
        callback: response => {
          if (!active || this.disposed || !container.isConnected) return;
          if (!response.credential) {
            if (response.error) this.update({ status: 'error', currentUser: this.state.currentUser, error: response.error });
            return;
          }
          void signInWithCredential(session.auth, GoogleAuthProvider.credential(response.credential))
            .catch(error => this.update({ status: 'error', currentUser: this.state.currentUser, error: error instanceof Error ? error.message : 'Google sign-in failed.' }));
        },
      });
      google.renderButton(container, {
        type: 'standard', theme: options.theme ?? 'outline', size: options.size ?? 'large',
        text: options.text ?? 'continue_with', shape: options.shape ?? 'rectangular', ...(options.width ? { width: options.width } : {}),
      });
      if (!active || this.disposed || !container.isConnected) { google.cancel(); return () => {}; }
      if (!this.state.currentUser) this.update({ status: 'signedOut', currentUser: null, error: null });
      return () => { active = false; container.replaceChildren(); google.cancel(); };
    } catch (error) {
      if (!active || this.disposed) return () => {};
      this.update({ status: 'error', currentUser: this.state.currentUser, error: error instanceof Error ? error.message : 'Google sign-in is unavailable.' });
      throw error;
    }
  }

  async redirect(): Promise<void> {
    const session = await getFirebaseAuthSession();
    if (!session) throw new Error('Set Firebase web configuration before using redirect sign-in.');
    if (!firebaseWebConfig || typeof location === 'undefined' || firebaseWebConfig.authDomain !== location.hostname) {
      throw new Error('Google redirect sign-in requires Firebase authDomain to match the app hostname. GIS sign-in can still be used when its web client is configured.');
    }
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      this.update({ ...this.state, status: 'redirecting', error: null });
      await signInWithRedirect(session.auth, provider);
    } catch (error) {
      this.update({ status: 'error', currentUser: this.state.currentUser, error: error instanceof Error ? error.message : 'Google redirect sign-in failed.' });
      throw error;
    }
  }

  async signOut(): Promise<void> {
    const session = await getFirebaseAuthSession();
    if (!session) return;
    try { await firebaseSignOut(session.auth); }
    catch (error) {
      this.update({ status: 'error', currentUser: this.state.currentUser, error: error instanceof Error ? error.message : 'Sign out failed.' });
      throw error;
    }
  }

  dispose(): void { this.disposed = true; this.unsubscribeAuth?.(); this.listeners.clear(); }
}
