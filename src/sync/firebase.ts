import { getApps, initializeApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { firebaseWebConfig } from '../auth/firebaseConfig';

let firestore: Firestore | undefined;
export function getFirebaseFirestore(): Firestore {
  if (firestore) return firestore;
  if (!firebaseWebConfig) throw new Error('Cloud sync is not configured.');
  const app = getApps().find(candidate => candidate.name === 'wordship') ?? initializeApp(firebaseWebConfig, 'wordship');
  firestore = getFirestore(app);
  return firestore;
}

export function setFirebaseFirestoreForTests(value?: Firestore): void { firestore = value; }
