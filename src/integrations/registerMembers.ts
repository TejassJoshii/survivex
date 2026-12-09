import { registerMember2Transport } from '../services/member2Bridge';
import { registerMember3Service } from '../services/member3Bridge';
import { member3ServiceStub } from '../member3';

/**
 * Single integration entry point connecting Member 1, Member 2, and Member 3.
 *
 * When Member 2 implements `src/member2/index.ts`, register their transport or full service here:
 *   registerMember2Transport(member2Transport);
 *   // OR: registerMember2Service(member2IncidentService);
 *
 * When Member 3 implements `src/member3/index.ts`, register their ShelterService here:
 *   registerMember3Service(member3Service);
 */
export function initializeMemberIntegrations(): void {
  // Leave transport null until Member 2's backend is configured so offline SOS stays queued honestly.
  registerMember2Transport(null);

  if (member3ServiceStub) {
    registerMember3Service(member3ServiceStub);
  }
}
