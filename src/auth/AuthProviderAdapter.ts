export type AuthLifecycleStatus = 'unconfigured' | 'initializing' | 'signedOut' | 'signedIn' | 'redirecting' | 'error';

export type AuthUser = {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
};

export type AuthState = { status: AuthLifecycleStatus; currentUser: AuthUser | null; error: string | null };

export type GoogleButtonOptions = {
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  width?: number;
};

/** Auth surface consumed by parent UI. Local play must remain independent of its status. */
export interface AuthProviderAdapter {
  getStatus(): AuthState;
  getCurrentUser(): AuthUser | null;
  subscribe(listener: (state: AuthState) => void): () => void;
  renderGoogleButton(container: HTMLElement, options?: GoogleButtonOptions): Promise<() => void>;
  redirect(): Promise<void>;
  signOut(): Promise<void>;
  dispose(): void;
}

export const initialAuthState: AuthState = { status: 'unconfigured', currentUser: null, error: null };
