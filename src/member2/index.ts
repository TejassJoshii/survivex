import type { Member2Transport } from '../services/member2Bridge';
import type { Incident, SyncQueueItem } from '../shared/contracts';

/**
 * Member 2 starter transport stub.
 * Replace sendSyncItem with Member 2's real network API / WebSocket / Firebase call,
 * then enable it inside `src/integrations/registerMembers.ts`.
 */
export const member2TransportStub: Member2Transport = {
  async sendSyncItem(_item: SyncQueueItem, _fullIncident: Incident) {
    // Throw while unconfigured so Member 1 keeps incidents safely in `queued_offline`
    // and never falsely reports them as delivered.
    throw new Error('Member 2 remote transport not connected yet');
  }
};
