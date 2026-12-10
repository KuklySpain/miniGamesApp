import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, type User } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseConfigured = Boolean(config.apiKey && config.databaseURL);

let app: FirebaseApp | null = null;
let userPromise: Promise<User> | null = null;

export function db(): Database {
  app ??= initializeApp(config);
  return getDatabase(app);
}

/** Sesión anónima: sin email ni datos personales. Se conserva entre recargas. */
export function currentUser(): Promise<User> {
  if (!firebaseConfigured) return Promise.reject(new Error('firebase-no-configurado'));
  app ??= initializeApp(config);
  const auth = getAuth(app);
  userPromise ??= new Promise<User>((resolve, reject) => {
    const off = onAuthStateChanged(auth, (user) => {
      if (user) {
        off();
        resolve(user);
      }
    });
    signInAnonymously(auth).catch((e) => {
      off();
      userPromise = null;
      reject(e);
    });
  });
  return userPromise;
}
