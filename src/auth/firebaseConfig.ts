export type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  messagingSenderId?: string;
  measurementId?: string;
};

const env = import.meta.env;

/** Firebase web configuration is public client configuration. Never put service-account keys here. */
export const firebaseWebConfig: FirebaseWebConfig | null = (() => {
  const apiKey = env.VITE_FIREBASE_API_KEY;
  const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = env.VITE_FIREBASE_PROJECT_ID;
  const appId = env.VITE_FIREBASE_APP_ID;
  if (![apiKey, authDomain, projectId, appId].every(value => typeof value === 'string' && value.trim().length > 0)) return null;
  return {
    apiKey: apiKey!, authDomain: authDomain!, projectId: projectId!, appId: appId!,
    ...(env.VITE_FIREBASE_MESSAGING_SENDER_ID ? { messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID } : {}),
  };
})();

export const googleWebClientId: string | null =
  typeof env.VITE_GOOGLE_WEB_CLIENT_ID === 'string' && env.VITE_GOOGLE_WEB_CLIENT_ID.trim()
    ? env.VITE_GOOGLE_WEB_CLIENT_ID.trim()
    : null;

export const firebaseCloudSyncEnabled = Boolean(firebaseWebConfig);
