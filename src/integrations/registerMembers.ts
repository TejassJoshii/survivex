import { getSharedDatabaseService } from '../member2';
import { member3ServiceStub } from '../member3';
import { registerMember2Service } from '../services/member2Bridge';
import { registerMember3Service } from '../services/member3Bridge';

/**
 * Single integration entry point connecting Member 1, Member 2, and Member 3.
 * Wires Member 2's shared CommandDataService (Firestore when configured, or
 * IndexedDB + BroadcastChannel real-time sync locally) into Member 1's bridge.
 */
export function initializeMemberIntegrations(): void {
  const sharedDb = getSharedDatabaseService();
  registerMember2Service(sharedDb);
  if (typeof window !== 'undefined') {
    window.__AEGIS_MEMBER2_COMMAND__ = sharedDb;
  }

  if (member3ServiceStub) {
    registerMember3Service(member3ServiceStub);
  }
}
