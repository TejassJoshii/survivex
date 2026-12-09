import type { CommandDataService } from '../shared/contracts';
import { getFirestoreInstance, isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreCommandAdapter } from './firestoreAdapter';
import { localSharedDb } from './localSharedDb';

export type SharedBackendMode = 'firestore' | 'local_indexeddb_broadcast';

let cachedFirestoreAdapter: CommandDataService | null = null;

export function getSharedBackendMode(): SharedBackendMode {
  return isFirebaseConfigured() ? 'firestore' : 'local_indexeddb_broadcast';
}

export function getSharedDatabaseService(): CommandDataService {
  if (typeof window !== 'undefined' && window.__AEGIS_MEMBER2_COMMAND__) {
    return window.__AEGIS_MEMBER2_COMMAND__;
  }

  if (isFirebaseConfigured()) {
    const db = getFirestoreInstance();
    if (db) {
      if (!cachedFirestoreAdapter) {
        cachedFirestoreAdapter = createFirestoreCommandAdapter(db);
      }
      return cachedFirestoreAdapter;
    }
  }

  return localSharedDb;
}
