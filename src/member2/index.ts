export { getFirestoreInstance, isFirebaseConfigured } from './firebaseConfig';
export { createFirestoreCommandAdapter } from './firestoreAdapter';
export {
  computeTriageRecommendation,
  detectDuplicateIncidents,
  evaluateDelayAlerts,
  inferPriority,
  priorityToRank,
  recommendResourcesForIncident,
  sortIncidentsByPriority
} from './intelligenceEngine';
export {
  clearCommandStoreForTests,
  localSharedDb,
  mergeIncidentWithConflictResolution
} from './localSharedDb';
export { buildSeedIncidents, SEED_BROADCASTS, SEED_RESOURCES } from './seedData';
export {
  getSharedBackendMode,
  getSharedDatabaseService,
  type SharedBackendMode
} from './sharedDatabaseService';
