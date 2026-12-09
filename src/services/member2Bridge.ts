import type {
  DeliveryState,
  Incident,
  IncidentDataService,
  IncidentUpdateListener,
  LifeGuardTriagePayload,
  SyncBatchResult,
  SyncOperation,
  SyncQueueItem
} from '../shared/contracts';
import { generateId } from './deviceContext';
import { idbStore } from './idbStore';

export interface Member2Transport {
  sendSyncItem(item: SyncQueueItem, fullIncident: Incident): Promise<{
    acknowledged: boolean;
    responderAssignedUnit?: string;
    responderEtaMinutes?: number;
    responderNotes?: string;
    rescueStatus?: Incident['rescueStatus'];
  }>;
}

const listeners = new Set<IncidentUpdateListener>();
let customMember2Service: IncidentDataService | null = null;
let remoteTransport: Member2Transport | null = null;

function isDeviceOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

function getBackoffIso(attempts: number): string {
  const delayMs = Math.min(300000, 5000 * Math.pow(2, Math.max(0, attempts - 1)));
  return new Date(Date.now() + delayMs).toISOString();
}

async function notifyListeners(): Promise<void> {
  const incidents = await idbStore.listIncidents();
  for (const listener of listeners) {
    listener(incidents);
  }
}

async function enqueueOperation(
  incident: Incident,
  operation: SyncOperation,
  payload: Partial<Incident> & { id: string }
): Promise<SyncQueueItem> {
  const item: SyncQueueItem = {
    queueId: generateId('SYNC'),
    incidentId: incident.id,
    operation,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
    nextRetryAt: new Date().toISOString(),
    status: 'pending'
  };
  await idbStore.saveSyncItem(item);
  return item;
}

function resolveOfflineSafeState(current?: DeliveryState): DeliveryState {
  if (!isDeviceOnline()) {
    return 'queued_offline';
  }
  if (!remoteTransport) {
    // Even if browser reports online, without a confirmed Member 2 server transport ACK,
    // NEVER report an SOS as delivered.
    return 'queued_offline';
  }
  return current === 'delivered_to_server' || current === 'acknowledged_by_responder'
    ? current
    : 'queued_offline';
}

export const defaultMember2LocalAdapter: IncidentDataService = {
  async submitIncident(incident: Incident): Promise<Incident> {
    const initial: Incident = {
      ...incident,
      deliveryState: resolveOfflineSafeState(incident.deliveryState),
      updatedAt: new Date().toISOString()
    };

    await idbStore.saveIncident(initial);
    await enqueueOperation(initial, 'create', initial);
    await notifyListeners();

    if (isDeviceOnline() && remoteTransport) {
      await this.flushSyncQueue();
      const refreshed = await idbStore.getIncident(initial.id);
      return refreshed ?? initial;
    }

    return initial;
  },

  async updateIncident(id: string, patch: Partial<Incident>): Promise<Incident> {
    const existing = await idbStore.getIncident(id);
    if (!existing) {
      throw new Error(`Incident ${id} not found in local store`);
    }

    const updated: Incident = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
      deliveryState: resolveOfflineSafeState(existing.deliveryState)
    };

    await idbStore.saveIncident(updated);
    await enqueueOperation(updated, 'update', { ...patch, id: existing.id });
    await notifyListeners();

    if (isDeviceOnline() && remoteTransport) {
      await this.flushSyncQueue();
      const refreshed = await idbStore.getIncident(id);
      return refreshed ?? updated;
    }

    return updated;
  },

  async attachLifeGuardTriage(
    incidentId: string,
    triage: LifeGuardTriagePayload
  ): Promise<Incident> {
    const existing = await idbStore.getIncident(incidentId);
    if (!existing) {
      throw new Error(`Incident ${incidentId} not found for LifeGuard triage attachment`);
    }

    const escalatedScore = Math.max(existing.severityScore, triage.severityScore);
    const escalatedSeverity =
      escalatedScore >= 8
        ? 'critical'
        : escalatedScore >= 6
          ? 'high'
          : escalatedScore >= 4
            ? 'moderate'
            : 'low';

    const updated: Incident = {
      ...existing,
      severityScore: escalatedScore,
      severity: escalatedSeverity,
      lifeguardTriage: triage,
      updatedAt: new Date().toISOString(),
      deliveryState: resolveOfflineSafeState(existing.deliveryState)
    };

    await idbStore.saveIncident(updated);
    await enqueueOperation(updated, 'escalate_triage', {
      id: updated.id,
      severity: updated.severity,
      severityScore: updated.severityScore,
      lifeguardTriage: triage
    });
    await notifyListeners();

    if (isDeviceOnline() && remoteTransport) {
      await this.flushSyncQueue();
      const refreshed = await idbStore.getIncident(incidentId);
      return refreshed ?? updated;
    }

    return updated;
  },

  async relayBlackoutIncident(
    incident: Incident,
    relayedByDeviceId: string
  ): Promise<Incident> {
    const existing = await idbStore.getIncident(incident.id);
    const relayed: Incident = {
      ...(existing ?? incident),
      ...incident,
      sourceChannel: 'blackout_qr_relay',
      relayedByDeviceId,
      deliveryState: resolveOfflineSafeState(existing?.deliveryState),
      updatedAt: new Date().toISOString()
    };

    await idbStore.saveIncident(relayed);
    await enqueueOperation(relayed, 'relay_blackout', relayed);
    await notifyListeners();

    if (isDeviceOnline() && remoteTransport) {
      await this.flushSyncQueue();
      const refreshed = await idbStore.getIncident(relayed.id);
      return refreshed ?? relayed;
    }

    return relayed;
  },

  async getIncidentById(id: string): Promise<Incident | undefined> {
    return idbStore.getIncident(id);
  },

  async listIncidents(): Promise<Incident[]> {
    return idbStore.listIncidents();
  },

  async getSyncQueue(): Promise<SyncQueueItem[]> {
    return idbStore.listSyncItems();
  },

  async flushSyncQueue(): Promise<SyncBatchResult> {
    const queue = await idbStore.listSyncItems();
    const pending = queue.filter((item) => item.status === 'pending' || item.status === 'failed');

    if (!isDeviceOnline() || !remoteTransport) {
      return {
        processed: 0,
        succeeded: 0,
        failed: 0,
        offlineBlocked: true
      };
    }

    let processed = 0;
    let succeeded = 0;
    let failed = 0;

    for (const item of pending) {
      const incident = await idbStore.getIncident(item.incidentId);
      if (!incident) {
        await idbStore.deleteSyncItem(item.queueId);
        continue;
      }

      processed += 1;
      await idbStore.saveSyncItem({ ...item, status: 'in_flight' });
      await idbStore.saveIncident({
        ...incident,
        deliveryState: 'syncing',
        syncAttempts: incident.syncAttempts + 1,
        lastSyncAttemptAt: new Date().toISOString()
      });
      await notifyListeners();

      try {
        const ack = await remoteTransport.sendSyncItem(item, incident);
        if (!ack.acknowledged) {
          throw new Error('Server did not confirm incident acknowledgment');
        }

        const nextDeliveryState: DeliveryState = ack.responderAssignedUnit
          ? 'acknowledged_by_responder'
          : 'delivered_to_server';

        await idbStore.saveIncident({
          ...incident,
          deliveryState: nextDeliveryState,
          rescueStatus: ack.rescueStatus ?? incident.rescueStatus,
          assignedUnit: ack.responderAssignedUnit ?? incident.assignedUnit,
          responderEtaMinutes: ack.responderEtaMinutes ?? incident.responderEtaMinutes,
          responderNotes: ack.responderNotes ?? incident.responderNotes,
          syncAttempts: incident.syncAttempts + 1,
          lastSyncAttemptAt: new Date().toISOString(),
          lastError: undefined,
          updatedAt: new Date().toISOString()
        });
        await idbStore.deleteSyncItem(item.queueId);
        succeeded += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Network sync failed';
        const attempts = item.attempts + 1;
        await idbStore.saveSyncItem({
          ...item,
          attempts,
          status: 'failed',
          nextRetryAt: getBackoffIso(attempts),
          lastError: message
        });
        await idbStore.saveIncident({
          ...incident,
          deliveryState: isDeviceOnline() ? 'failed' : 'queued_offline',
          syncAttempts: incident.syncAttempts + 1,
          lastSyncAttemptAt: new Date().toISOString(),
          lastError: message
        });
        failed += 1;
      }
    }

    await notifyListeners();
    return {
      processed,
      succeeded,
      failed,
      offlineBlocked: false
    };
  },

  subscribeToIncidents(listener: IncidentUpdateListener): () => void {
    listeners.add(listener);
    void idbStore.listIncidents().then((list) => listener(list));
    return () => {
      listeners.delete(listener);
    };
  }
};

export function registerMember2Service(service: IncidentDataService | null): void {
  customMember2Service = service;
}

export function registerMember2Transport(transport: Member2Transport | null): void {
  remoteTransport = transport;
}

export function getMember2Service(): IncidentDataService {
  if (typeof window !== 'undefined' && window.__AEGIS_MEMBER2_SERVICE__) {
    return window.__AEGIS_MEMBER2_SERVICE__;
  }
  return customMember2Service ?? defaultMember2LocalAdapter;
}

/**
 * Helper used only when Member 2 pushes a confirmed responder update into local state.
 */
export async function applyResponderUpdate(
  incidentId: string,
  update: Pick<
    Incident,
    'rescueStatus' | 'assignedUnit' | 'responderEtaMinutes' | 'responderNotes' | 'deliveryState'
  >
): Promise<Incident | undefined> {
  const existing = await idbStore.getIncident(incidentId);
  if (!existing) return undefined;
  const merged: Incident = {
    ...existing,
    ...update,
    updatedAt: new Date().toISOString()
  };
  await idbStore.saveIncident(merged);
  await notifyListeners();
  return merged;
}
