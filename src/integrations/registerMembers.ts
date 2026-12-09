import { getSharedDatabaseService } from '../member2';
import { shelterGridService } from '../member3';
import { registerMember2Service } from '../services/member2Bridge';
import { registerMember3Service } from '../services/member3Bridge';

/**
 * Single integration entry point connecting Member 1, Member 2, and Member 3.
 * Wires Member 2's CommandDataService and Member 3's ShelterGridService into
 * Member 1's bridges.
 */
export function initializeMemberIntegrations(): void {
  const sharedDb = getSharedDatabaseService();
  registerMember2Service(sharedDb);
  registerMember3Service(shelterGridService);

  if (typeof window !== 'undefined') {
    window.__AEGIS_MEMBER2_COMMAND__ = sharedDb;
    window.__AEGIS_MEMBER3_GRID__ = shelterGridService;
  }
}
