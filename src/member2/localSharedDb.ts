import { generateId, isEffectiveOnline } from '../services/deviceContext';
import { idbStore } from '../services/idbStore';
import { pushLanMutation, subscribeLanSync, type LanSnapshot } from '../services/lanSyncClient';
import { haversineDistanceKm } from '../services/member3Bridge';
import type {
  AuthRole,
  CommandDataService,
  DeliveryState,
  EmergencyBroadcast,
  Incident,
  IncidentUpdateListener,
  LifeGuardTriagePayload,
  PriorityLevel,
  RescueStatus,
  ResourceUnit,
  ResponderMessage,
  SyncBatchResult,
  SyncOperation,
  SyncQueueItem
} from '../shared/contracts';
import { inferPriority, sortIncidentsByPriority } from './intelligenceEngine';
import { buildSeedIncidents, SEED_BROADCASTS, SEED_RESOURCES } from './seedData';

const COMMAND_DB_NAME = 'aegis_member2_command_db';
const COMMAND_DB_VERSION = 1;
const STORES = {
  RESOURCES: 'resources',
  MESSAGES: 'messages',
  BROADCASTS: 'broadcasts'
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

const BROADCAST_CHANNEL_NAME = 'aegis-realtime-sync';

const memoryStore = new Map<StoreName, Map<string, unknown>>([
  [STORES.RESOURCES, new Map()],
  [STORES.MESSAGES, new Map()],
  [STORES.BROADCASTS, new Map()]
]);

const incidentListeners = new Set<IncidentUpdateListener>();
const resourceListeners = new Set<(resources: ResourceUnit[]) => void>();
const messageListeners = new Set<(messages: ResponderMessage[]) => void>();
const broadcastListeners = new Set<(broadcasts: EmergencyBroadcast[]) => void>();

// Simple async lock chain to guarantee transactional resource assignment in single-tab / test races
let transactionLock: Promise<void> = Promise.resolve();
function withTransactionLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = transactionLock.then(fn, fn);
  transactionLock = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openCommandDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(COMMAND_DB_NAME, COMMAND_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.RESOURCES)) {
        db.createObjectStore(STORES.RESOURCES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.MESSAGES)) {
        db.createObjectStore(STORES.MESSAGES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.BROADCASTS)) {
        db.createObjectStore(STORES.BROADCASTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open Member 2 Command DB'));
  });
}

async function putCmdRecord<T extends { id: string }>(
  storeName: StoreName,
  record: T
): Promise<void> {
  if (!hasIndexedDB()) {
    memoryStore.get(storeName)?.set(record.id, structuredClone(record));
    return;
  }
  const db = await openCommandDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

async function getCmdRecord<T>(storeName: StoreName, id: string): Promise<T | undefined> {
  if (!hasIndexedDB()) {
    return memoryStore.get(storeName)?.get(id) as T | undefined;
  }
  const db = await openCommandDb();
  return new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? undefined);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

async function getAllCmdRecords<T>(storeName: StoreName): Promise<T[]> {
  if (!hasIndexedDB()) {
    return Array.from(memoryStore.get(storeName)?.values() ?? []) as T[];
  }
  const db = await openCommandDb();
  return new Promise<T[]>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

let channel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!channel) {
    channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.onmessage = (event) => {
      const topic = event.data?.topic as string | undefined;
      if (topic === 'incidents') void emitIncidents(false);
      if (topic === 'resources') void emitResources(false);
      if (topic === 'messages') void emitMessages(false);
      if (topic === 'broadcasts') void emitBroadcasts(false);
      if (topic === 'all') {
        void emitIncidents(false);
        void emitResources(false);
        void emitMessages(false);
        void emitBroadcasts(false);
      }
    };
  }
  return channel;
}

function postCrossTab(topic: 'incidents' | 'resources' | 'messages' | 'broadcasts' | 'all'): void {
  try {
    getChannel()?.postMessage({ topic, ts: Date.now() });
  } catch {
    // Ignore closed channel errors in tests
  }
}

async function ensureResourcesInitialized(): Promise<ResourceUnit[]> {
  const existing = await getAllCmdRecords<ResourceUnit>(STORES.RESOURCES);
  if (existing.length > 0) return existing;
  for (const unit of SEED_RESOURCES) {
    await putCmdRecord(STORES.RESOURCES, unit);
  }
  return SEED_RESOURCES;
}

let lanSubscribed = false;
function ensureMember2LanSync(): void {
  if (lanSubscribed) return;
  lanSubscribed = true;
  subscribeLanSync((snap: LanSnapshot) => {
    void (async () => {
      const incEntries = Object.values(snap.incidents) as Incident[];
      if (incEntries.length > 0) {
        for (const inc of incEntries) {
          const local = await idbStore.getIncident(inc.id);
          const localVer = local?.version ?? 0;
          const nextVer = inc.version ?? 0;
          if (!local || nextVer > localVer || inc.updatedAt > local.updatedAt) {
            await idbStore.saveIncident(inc);
          }
        }
        await emitIncidents(false, false);
      }

      const resEntries = Object.values(snap.resources) as ResourceUnit[];
      if (resEntries.length > 0) {
        for (const unit of resEntries) {
          const local = await getCmdRecord<ResourceUnit>(STORES.RESOURCES, unit.id);
          if (!local || unit.version > local.version || unit.updatedAt > local.updatedAt) {
            await putCmdRecord(STORES.RESOURCES, unit);
          }
        }
        await emitResources(false, false);
      }

      const msgEntries = Object.values(snap.messages) as ResponderMessage[];
      if (msgEntries.length > 0) {
        for (const msg of msgEntries) {
          await putCmdRecord(STORES.MESSAGES, msg);
        }
        await emitMessages(false, false);
      }

      const bcEntries = Object.values(snap.broadcasts) as EmergencyBroadcast[];
      if (bcEntries.length > 0) {
        for (const bc of bcEntries) {
          await putCmdRecord(STORES.BROADCASTS, bc);
        }
        await emitBroadcasts(false, false);
      }
    })();
  });
}

async function emitIncidents(broadcast = true, pushLan = true): Promise<void> {
  ensureMember2LanSync();
  const list = sortIncidentsByPriority(await idbStore.listIncidents());
  for (const listener of incidentListeners) listener(list);
  if (broadcast) postCrossTab('incidents');
  if (pushLan && isOnline()) void pushLanMutation({ incidents: list });
}

async function emitResources(broadcast = true, pushLan = true): Promise<void> {
  ensureMember2LanSync();
  const list = await ensureResourcesInitialized();
  for (const listener of resourceListeners) listener(list);
  if (broadcast) postCrossTab('resources');
  if (pushLan && isOnline()) void pushLanMutation({ resources: list });
}

async function emitMessages(broadcast = true, pushLan = true): Promise<void> {
  ensureMember2LanSync();
  const list = (await getAllCmdRecords<ResponderMessage>(STORES.MESSAGES)).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  for (const listener of messageListeners) listener(list);
  if (broadcast) postCrossTab('messages');
  if (pushLan && isOnline()) void pushLanMutation({ messages: list });
}

async function emitBroadcasts(broadcast = true, pushLan = true): Promise<void> {
  ensureMember2LanSync();
  const list = (await getAllCmdRecords<EmergencyBroadcast>(STORES.BROADCASTS)).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  for (const listener of broadcastListeners) listener(list);
  if (broadcast) postCrossTab('broadcasts');
  if (pushLan && isOnline()) void pushLanMutation({ broadcasts: list });
}

function isOnline(): boolean {
  return isEffectiveOnline();
}

async function enqueueSync(
  incident: Incident,
  operation: SyncOperation,
  payload: Partial<Incident> & { id: string }
): Promise<void> {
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
}

/**
 * Conflict-safe merge: preserves responder acknowledgments/assignments if already set,
 * while accepting higher severity scores and newer LifeGuard triage payloads.
 */
export function mergeIncidentWithConflictResolution(
  serverRecord: Incident | undefined,
  incoming: Incident
): Incident {
  if (!serverRecord) {
    const inferred = inferPriority(incoming);
    return {
      ...incoming,
      priority: incoming.priority ?? inferred.priority,
      version: incoming.version ?? 1
    };
  }

  const nextVersion = Math.max(serverRecord.version ?? 1, incoming.version ?? 1) + 1;
  const escalatedScore = Math.max(serverRecord.severityScore, incoming.severityScore);
  const escalatedSeverity =
    escalatedScore >= 8
      ? 'critical'
      : escalatedScore >= 6
        ? 'high'
        : escalatedScore >= 4
          ? 'moderate'
          : 'low';

  return {
    ...serverRecord,
    ...incoming,
    severityScore: escalatedScore,
    severity: escalatedSeverity,
    priority: serverRecord.confirmedPriority
      ? serverRecord.priority
      : incoming.priority ?? serverRecord.priority ?? inferPriority(incoming).priority,
    confirmedPriority: serverRecord.confirmedPriority || incoming.confirmedPriority,
    assignedUnit: serverRecord.assignedUnit ?? incoming.assignedUnit,
    assignedUnitId: serverRecord.assignedUnitId ?? incoming.assignedUnitId,
    responderEtaMinutes: serverRecord.responderEtaMinutes ?? incoming.responderEtaMinutes,
    acknowledgedAt: serverRecord.acknowledgedAt ?? incoming.acknowledgedAt,
    acknowledgedBy: serverRecord.acknowledgedBy ?? incoming.acknowledgedBy,
    lifeguardTriage: incoming.lifeguardTriage ?? serverRecord.lifeguardTriage,
    version: nextVersion,
    updatedAt: new Date().toISOString()
  };
}

export const localSharedDb: CommandDataService = {
  async submitIncident(incident: Incident): Promise<Incident> {
    const inferred = inferPriority(incident);
    const enriched: Incident = {
      ...incident,
      priority: incident.priority ?? inferred.priority,
      version: incident.version ?? 1,
      deliveryState: isOnline() ? 'delivered_to_server' : 'queued_offline',
      updatedAt: new Date().toISOString()
    };

    await idbStore.saveIncident(enriched);
    if (!isOnline()) {
      await enqueueSync(enriched, 'create', enriched);
    }
    await emitIncidents();
    return enriched;
  },

  async updateIncident(id: string, patch: Partial<Incident>): Promise<Incident> {
    const existing = await idbStore.getIncident(id);
    if (!existing) throw new Error(`Incident ${id} not found`);

    const merged = mergeIncidentWithConflictResolution(existing, {
      ...existing,
      ...patch,
      id: existing.id
    });
    const nextState: DeliveryState = isOnline()
      ? existing.deliveryState === 'acknowledged_by_responder'
        ? 'acknowledged_by_responder'
        : 'delivered_to_server'
      : 'queued_offline';

    const updated: Incident = { ...merged, deliveryState: nextState };
    await idbStore.saveIncident(updated);
    if (!isOnline()) {
      await enqueueSync(updated, 'update', { ...patch, id: existing.id });
    }
    await emitIncidents();
    return updated;
  },

  async attachLifeGuardTriage(
    incidentId: string,
    triage: LifeGuardTriagePayload
  ): Promise<Incident> {
    const existing = await idbStore.getIncident(incidentId);
    if (!existing) throw new Error(`Incident ${incidentId} not found`);

    const escalatedScore = Math.max(existing.severityScore, triage.severityScore);
    const candidate: Incident = {
      ...existing,
      severityScore: escalatedScore,
      lifeguardTriage: triage
    };
    const inferred = inferPriority(candidate);

    const updated: Incident = mergeIncidentWithConflictResolution(existing, {
      ...candidate,
      priority: existing.confirmedPriority ? existing.priority : inferred.priority,
      deliveryState: isOnline()
        ? existing.deliveryState === 'acknowledged_by_responder'
          ? 'acknowledged_by_responder'
          : 'delivered_to_server'
        : 'queued_offline'
    });

    await idbStore.saveIncident(updated);
    if (!isOnline()) {
      await enqueueSync(updated, 'escalate_triage', {
        id: updated.id,
        severity: updated.severity,
        severityScore: updated.severityScore,
        priority: updated.priority,
        lifeguardTriage: triage
      });
    }
    await emitIncidents();
    return updated;
  },

  async relayBlackoutIncident(
    incident: Incident,
    relayedByDeviceId: string
  ): Promise<Incident> {
    const existing = await idbStore.getIncident(incident.id);
    const relayed = mergeIncidentWithConflictResolution(existing, {
      ...incident,
      sourceChannel: 'blackout_qr_relay',
      relayedByDeviceId,
      deliveryState: isOnline() ? 'delivered_to_server' : 'queued_offline'
    });

    await idbStore.saveIncident(relayed);
    if (!isOnline()) {
      await enqueueSync(relayed, 'relay_blackout', relayed);
    }
    await emitIncidents();
    return relayed;
  },

  async getIncidentById(id: string): Promise<Incident | undefined> {
    return idbStore.getIncident(id);
  },

  async listIncidents(): Promise<Incident[]> {
    return sortIncidentsByPriority(await idbStore.listIncidents());
  },

  async getSyncQueue(): Promise<SyncQueueItem[]> {
    return idbStore.listSyncItems();
  },

  async flushSyncQueue(): Promise<SyncBatchResult> {
    if (!isOnline()) {
      return { processed: 0, succeeded: 0, failed: 0, offlineBlocked: true };
    }

    const queue = await idbStore.listSyncItems();
    const pending = queue.filter((q) => q.status === 'pending' || q.status === 'failed');

    let processed = 0;
    let succeeded = 0;
    const failed = 0;

    for (const item of pending) {
      const existing = await idbStore.getIncident(item.incidentId);
      if (!existing) {
        await idbStore.deleteSyncItem(item.queueId);
        continue;
      }

      processed += 1;
      const synced: Incident = {
        ...existing,
        deliveryState:
          existing.deliveryState === 'acknowledged_by_responder'
            ? 'acknowledged_by_responder'
            : 'delivered_to_server',
        syncAttempts: existing.syncAttempts + 1,
        lastSyncAttemptAt: new Date().toISOString(),
        lastError: undefined,
        updatedAt: new Date().toISOString()
      };
      await idbStore.saveIncident(synced);
      await idbStore.deleteSyncItem(item.queueId);
      succeeded += 1;
    }

    if (processed > 0) {
      await emitIncidents();
    }
    return { processed, succeeded, failed, offlineBlocked: false };
  },

  subscribeToIncidents(listener: IncidentUpdateListener): () => void {
    getChannel();
    ensureMember2LanSync();
    incidentListeners.add(listener);
    void this.listIncidents().then((list) => listener(list));
    return () => {
      incidentListeners.delete(listener);
    };
  },

  async listResources(): Promise<ResourceUnit[]> {
    return ensureResourcesInitialized();
  },

  subscribeToResources(listener: (resources: ResourceUnit[]) => void): () => void {
    getChannel();
    resourceListeners.add(listener);
    void this.listResources().then((list) => listener(list));
    return () => {
      resourceListeners.delete(listener);
    };
  },

  async listMessages(incidentId?: string): Promise<ResponderMessage[]> {
    const all = (await getAllCmdRecords<ResponderMessage>(STORES.MESSAGES)).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    return incidentId ? all.filter((m) => m.incidentId === incidentId) : all;
  },

  subscribeToMessages(listener: (messages: ResponderMessage[]) => void): () => void {
    getChannel();
    messageListeners.add(listener);
    void this.listMessages().then((list) => listener(list));
    return () => {
      messageListeners.delete(listener);
    };
  },

  async listBroadcasts(): Promise<EmergencyBroadcast[]> {
    return (await getAllCmdRecords<EmergencyBroadcast>(STORES.BROADCASTS)).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  subscribeToBroadcasts(listener: (broadcasts: EmergencyBroadcast[]) => void): () => void {
    getChannel();
    broadcastListeners.add(listener);
    void this.listBroadcasts().then((list) => listener(list));
    return () => {
      broadcastListeners.delete(listener);
    };
  },

  async acknowledgeIncident(incidentId: string, responderName: string): Promise<Incident> {
    const existing = await idbStore.getIncident(incidentId);
    if (!existing) throw new Error(`Incident ${incidentId} not found`);

    const now = new Date().toISOString();
    const updated: Incident = {
      ...existing,
      deliveryState: 'acknowledged_by_responder',
      acknowledgedAt: existing.acknowledgedAt ?? now,
      acknowledgedBy: existing.acknowledgedBy ?? responderName,
      version: (existing.version ?? 1) + 1,
      updatedAt: now
    };
    await idbStore.saveIncident(updated);
    await emitIncidents();
    return updated;
  },

  async confirmPriority(
    incidentId: string,
    priority: PriorityLevel,
    actorName: string
  ): Promise<Incident> {
    const existing = await idbStore.getIncident(incidentId);
    if (!existing) throw new Error(`Incident ${incidentId} not found`);

    const updated: Incident = {
      ...existing,
      priority,
      confirmedPriority: true,
      acknowledgedBy: existing.acknowledgedBy ?? actorName,
      acknowledgedAt: existing.acknowledgedAt ?? new Date().toISOString(),
      deliveryState: 'acknowledged_by_responder',
      version: (existing.version ?? 1) + 1,
      updatedAt: new Date().toISOString()
    };
    await idbStore.saveIncident(updated);
    await emitIncidents();
    return updated;
  },

  async dispatchResourceTransaction(
    incidentId: string,
    resourceId: string,
    actorName: string
  ): Promise<{ incident: Incident; resource: ResourceUnit }> {
    return withTransactionLock(async () => {
      await ensureResourcesInitialized();
      const [incident, resource] = await Promise.all([
        idbStore.getIncident(incidentId),
        getCmdRecord<ResourceUnit>(STORES.RESOURCES, resourceId)
      ]);

      if (!incident) throw new Error(`Incident ${incidentId} not found`);
      if (!resource) throw new Error(`Resource ${resourceId} not found`);
      if (resource.status !== 'available') {
        throw new Error(
          `Resource ${resource.name} is ${resource.status} (assigned to ${resource.assignedIncidentId ?? 'another incident'})`
        );
      }

      const distanceKm =
        incident.location.lat !== null && incident.location.lng !== null
          ? haversineDistanceKm(incident.location.lat, incident.location.lng, resource.lat, resource.lng)
          : 2.5;
      const etaMinutes = Math.max(2, Math.round(distanceKm * 2.5 + 2));
      const now = new Date().toISOString();

      const updatedResource: ResourceUnit = {
        ...resource,
        status: 'dispatched',
        assignedIncidentId: incident.id,
        etaMinutes,
        version: resource.version + 1,
        updatedAt: now
      };

      const updatedIncident: Incident = {
        ...incident,
        deliveryState: 'acknowledged_by_responder',
        rescueStatus: 'dispatched',
        assignedUnit: resource.name,
        assignedUnitId: resource.id,
        responderEtaMinutes: etaMinutes,
        acknowledgedBy: incident.acknowledgedBy ?? actorName,
        acknowledgedAt: incident.acknowledgedAt ?? now,
        responderNotes: `Dispatched ${resource.name} (ETA ${etaMinutes} min)`,
        version: (incident.version ?? 1) + 1,
        updatedAt: now
      };

      await putCmdRecord(STORES.RESOURCES, updatedResource);
      await idbStore.saveIncident(updatedIncident);
      await emitResources();
      await emitIncidents();

      return { incident: updatedIncident, resource: updatedResource };
    });
  },

  async reallocateResourceTransaction(
    targetIncidentId: string,
    resourceId: string,
    actorName: string
  ): Promise<{
    targetIncident: Incident;
    previousIncident?: Incident;
    resource: ResourceUnit;
  }> {
    return withTransactionLock(async () => {
      await ensureResourcesInitialized();
      const [target, resource] = await Promise.all([
        idbStore.getIncident(targetIncidentId),
        getCmdRecord<ResourceUnit>(STORES.RESOURCES, resourceId)
      ]);

      if (!target) throw new Error(`Target incident ${targetIncidentId} not found`);
      if (!resource) throw new Error(`Resource ${resourceId} not found`);
      if (resource.status === 'maintenance') {
        throw new Error(`Resource ${resource.name} is in maintenance and cannot be reallocated`);
      }
      if (resource.assignedIncidentId === target.id) {
        throw new Error(`Resource ${resource.name} is already assigned to ${target.id}`);
      }

      const now = new Date().toISOString();
      let updatedPrevious: Incident | undefined;

      if (resource.assignedIncidentId) {
        const prev = await idbStore.getIncident(resource.assignedIncidentId);
        if (prev) {
          updatedPrevious = {
            ...prev,
            rescueStatus: 'pending_dispatch',
            assignedUnit: undefined,
            assignedUnitId: undefined,
            responderEtaMinutes: undefined,
            wasDeallocatedFromUnit: resource.name,
            reallocationNote: `Unit ${resource.name} reallocated to higher-priority ${target.id}`,
            responderNotes: `⚠ Unit ${resource.name} reallocated to ${target.id} — awaiting replacement unit`,
            version: (prev.version ?? 1) + 1,
            updatedAt: now
          };
          await idbStore.saveIncident(updatedPrevious);
        }
      }

      const distanceKm =
        target.location.lat !== null && target.location.lng !== null
          ? haversineDistanceKm(target.location.lat, target.location.lng, resource.lat, resource.lng)
          : 2.5;
      const etaMinutes = Math.max(2, Math.round(distanceKm * 2.5 + 2));

      const updatedResource: ResourceUnit = {
        ...resource,
        status: 'dispatched',
        assignedIncidentId: target.id,
        etaMinutes,
        version: resource.version + 1,
        updatedAt: now
      };

      const updatedTarget: Incident = {
        ...target,
        deliveryState: 'acknowledged_by_responder',
        rescueStatus: 'dispatched',
        assignedUnit: resource.name,
        assignedUnitId: resource.id,
        responderEtaMinutes: etaMinutes,
        wasDeallocatedFromUnit: undefined,
        reallocationNote: updatedPrevious
          ? `Reallocated from ${updatedPrevious.id} by ${actorName}`
          : `Assigned by ${actorName}`,
        acknowledgedBy: target.acknowledgedBy ?? actorName,
        acknowledgedAt: target.acknowledgedAt ?? now,
        responderNotes: `Reallocated ${resource.name} (ETA ${etaMinutes} min)`,
        version: (target.version ?? 1) + 1,
        updatedAt: now
      };

      await putCmdRecord(STORES.RESOURCES, updatedResource);
      await idbStore.saveIncident(updatedTarget);
      await emitResources();
      await emitIncidents();

      return {
        targetIncident: updatedTarget,
        previousIncident: updatedPrevious,
        resource: updatedResource
      };
    });
  },

  async releaseResource(resourceId: string): Promise<ResourceUnit> {
    return withTransactionLock(async () => {
      const resource = await getCmdRecord<ResourceUnit>(STORES.RESOURCES, resourceId);
      if (!resource) throw new Error(`Resource ${resourceId} not found`);
      const updated: ResourceUnit = {
        ...resource,
        status: 'available',
        assignedIncidentId: undefined,
        etaMinutes: undefined,
        version: resource.version + 1,
        updatedAt: new Date().toISOString()
      };
      await putCmdRecord(STORES.RESOURCES, updated);
      await emitResources();
      return updated;
    });
  },

  async setResourceStatus(
    resourceId: string,
    status: ResourceUnit['status']
  ): Promise<ResourceUnit> {
    return withTransactionLock(async () => {
      await ensureResourcesInitialized();
      const resource = await getCmdRecord<ResourceUnit>(STORES.RESOURCES, resourceId);
      if (!resource) throw new Error(`Resource ${resourceId} not found`);
      const updated: ResourceUnit = {
        ...resource,
        status,
        assignedIncidentId: status === 'available' || status === 'maintenance' ? undefined : resource.assignedIncidentId,
        version: resource.version + 1,
        updatedAt: new Date().toISOString()
      };
      await putCmdRecord(STORES.RESOURCES, updated);
      await emitResources();
      return updated;
    });
  },

  async updateRescueStatus(
    incidentId: string,
    status: RescueStatus,
    notes?: string
  ): Promise<Incident> {
    const existing = await idbStore.getIncident(incidentId);
    if (!existing) throw new Error(`Incident ${incidentId} not found`);

    const now = new Date().toISOString();
    const updated: Incident = {
      ...existing,
      deliveryState: 'acknowledged_by_responder',
      rescueStatus: status,
      responderNotes: notes ?? existing.responderNotes,
      version: (existing.version ?? 1) + 1,
      updatedAt: now
    };
    await idbStore.saveIncident(updated);

    if (existing.assignedUnitId) {
      const unit = await getCmdRecord<ResourceUnit>(STORES.RESOURCES, existing.assignedUnitId);
      if (unit) {
        const nextUnitStatus =
          status === 'resolved' ? 'available' : status === 'arrived' ? 'on_scene' : 'dispatched';
        await putCmdRecord(STORES.RESOURCES, {
          ...unit,
          status: nextUnitStatus,
          assignedIncidentId: status === 'resolved' ? undefined : existing.id,
          etaMinutes: status === 'arrived' || status === 'resolved' ? 0 : unit.etaMinutes,
          version: unit.version + 1,
          updatedAt: now
        });
        await emitResources();
      }
    }

    await emitIncidents();
    return updated;
  },

  async sendResponderMessage(
    incidentId: string,
    senderRole: AuthRole,
    senderName: string,
    body: string
  ): Promise<ResponderMessage> {
    const msg: ResponderMessage = {
      id: generateId('MSG'),
      incidentId,
      senderRole,
      senderName,
      body: body.trim(),
      createdAt: new Date().toISOString()
    };
    await putCmdRecord(STORES.MESSAGES, msg);
    await emitMessages();
    return msg;
  },

  async mergeDuplicateIncident(primaryId: string, duplicateId: string): Promise<Incident> {
    const [primary, duplicate] = await Promise.all([
      idbStore.getIncident(primaryId),
      idbStore.getIncident(duplicateId)
    ]);
    if (!primary || !duplicate) {
      throw new Error('Both primary and duplicate incidents must exist to merge');
    }

    const now = new Date().toISOString();
    const mergedPrimary: Incident = {
      ...primary,
      peopleCount: (primary.peopleCount ?? 1) + (duplicate.peopleCount ?? 0),
      injuredCount: Math.max(primary.injuredCount ?? 0, duplicate.injuredCount ?? 0),
      severityScore: Math.max(primary.severityScore, duplicate.severityScore),
      lifeguardTriage: primary.lifeguardTriage ?? duplicate.lifeguardTriage,
      responderNotes: `${primary.responderNotes ? `${primary.responderNotes} | ` : ''}Merged duplicate ${duplicate.id}`,
      version: (primary.version ?? 1) + 1,
      updatedAt: now
    };

    const closedDuplicate: Incident = {
      ...duplicate,
      mergedIntoIncidentId: primary.id,
      rescueStatus: 'resolved',
      responderNotes: `Merged into ${primary.id}`,
      version: (duplicate.version ?? 1) + 1,
      updatedAt: now
    };

    await idbStore.saveIncident(mergedPrimary);
    await idbStore.saveIncident(closedDuplicate);
    await emitIncidents();
    return mergedPrimary;
  },

  async publishBroadcast(
    broadcast: Omit<EmergencyBroadcast, 'id' | 'createdAt' | 'active'>
  ): Promise<EmergencyBroadcast> {
    const created: EmergencyBroadcast = {
      ...broadcast,
      id: generateId('BC'),
      createdAt: new Date().toISOString(),
      active: true
    };
    await putCmdRecord(STORES.BROADCASTS, created);
    await emitBroadcasts();
    return created;
  },

  async deactivateBroadcast(broadcastId: string): Promise<void> {
    const existing = await getCmdRecord<EmergencyBroadcast>(STORES.BROADCASTS, broadcastId);
    if (!existing) return;
    await putCmdRecord(STORES.BROADCASTS, { ...existing, active: false });
    await emitBroadcasts();
  },

  async seedDemoScenario(): Promise<void> {
    await ensureResourcesInitialized();
    for (const inc of buildSeedIncidents()) {
      const existing = await idbStore.getIncident(inc.id);
      if (!existing) {
        await idbStore.saveIncident(inc);
      }
    }
    for (const bc of SEED_BROADCASTS) {
      const existing = await getCmdRecord<EmergencyBroadcast>(STORES.BROADCASTS, bc.id);
      if (!existing) {
        await putCmdRecord(STORES.BROADCASTS, bc);
      }
    }
    await emitIncidents();
    await emitResources();
    await emitBroadcasts();
    postCrossTab('all');
  },

  async simulateResourceShortageScenario(): Promise<{
    criticalIncident: Incident;
    lowerPriorityIncidents: Incident[];
  }> {
    await ensureResourcesInitialized();
    const now = new Date().toISOString();

    const low1: Incident = {
      id: generateId('INC-LOW'),
      createdAt: now,
      updatedAt: now,
      category: 'medical',
      severity: 'low',
      severityScore: 3,
      priority: 'P4_LOW',
      confirmedPriority: true,
      isSilent: false,
      description: '[SIMULATED] Minor sprain & dehydration check at Kothrud bus bay',
      location: { lat: 18.508, lng: 73.81, accuracyMeters: 15, capturedAt: now, source: 'manual' },
      deliveryState: 'delivered_to_server',
      rescueStatus: 'pending_dispatch',
      sourceChannel: 'citizen_portal',
      originDeviceId: 'SIM-LOW-1',
      syncAttempts: 1,
      version: 1
    };

    const low2: Incident = {
      id: generateId('INC-MOD'),
      createdAt: now,
      updatedAt: now,
      category: 'medical',
      severity: 'moderate',
      severityScore: 4,
      priority: 'P3_MODERATE',
      confirmedPriority: true,
      isSilent: false,
      description: '[SIMULATED] Moderate heat exhaustion standby at Shivaji Nagar',
      location: { lat: 18.53, lng: 73.848, accuracyMeters: 15, capturedAt: now, source: 'manual' },
      deliveryState: 'delivered_to_server',
      rescueStatus: 'pending_dispatch',
      sourceChannel: 'citizen_portal',
      originDeviceId: 'SIM-MOD-2',
      syncAttempts: 1,
      version: 1
    };

    const low3: Incident = {
      id: generateId('INC-MOD'),
      createdAt: now,
      updatedAt: now,
      category: 'trapped',
      severity: 'moderate',
      severityScore: 5,
      priority: 'P3_MODERATE',
      confirmedPriority: true,
      isSilent: false,
      description: '[SIMULATED] Stuck elevator at commercial plaza (no injuries)',
      location: { lat: 18.524, lng: 73.842, accuracyMeters: 15, capturedAt: now, source: 'manual' },
      deliveryState: 'delivered_to_server',
      rescueStatus: 'pending_dispatch',
      sourceChannel: 'citizen_portal',
      originDeviceId: 'SIM-MOD-3',
      syncAttempts: 1,
      version: 1
    };

    await this.submitIncident(low1);
    await this.submitIncident(low2);
    await this.submitIncident(low3);

    // Assign all medical/USAR units to these lower-priority incidents if free
    const allUnits = await this.listResources();
    const pairs: [string, string][] = [
      [low1.id, 'UNIT-AMB-04'],
      [low2.id, 'UNIT-MED-05'],
      [low3.id, 'UNIT-USAR-01']
    ];
    for (const [incId, unitId] of pairs) {
      const unit = allUnits.find((u) => u.id === unitId);
      if (unit && unit.status === 'available') {
        await this.dispatchResourceTransaction(incId, unitId, 'Shortage Simulator');
      }
    }

    // Now a critical P1 incident arrives when all relevant units are already assigned
    const critical = await this.submitIncident({
      id: generateId('INC-CRIT'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      category: 'medical',
      severity: 'critical',
      severityScore: 10,
      priority: 'P1_CRITICAL',
      isSilent: false,
      peopleCount: 2,
      injuredCount: 2,
      description: '[SIMULATED] Critical cardiac arrest & arterial bleeding — NO FREE MEDICAL UNITS',
      location: { lat: 18.521, lng: 73.855, accuracyMeters: 10, capturedAt: now, source: 'manual' },
      deliveryState: 'delivered_to_server',
      rescueStatus: 'pending_dispatch',
      lifeguardTriage: {
        assessmentId: generateId('LG-SIM'),
        scenarioId: 'severe_bleeding',
        scenarioTitle: 'Severe Bleeding & Cardiac Emergency',
        language: 'en',
        severityScore: 10,
        severityLevel: 'critical',
        indicators: ['arterial_bleeding', 'suspected_cardiac_event'],
        yesNoAnswers: { spurting_blood: true },
        recommendedEquipment: ['tourniquet_and_hemostatic_gauze', 'ecg_cardiac_ambulance'],
        guidanceStepsCount: 3,
        assessedAt: now
      },
      sourceChannel: 'citizen_portal',
      originDeviceId: 'SIM-CRIT-9',
      syncAttempts: 1,
      version: 1
    });

    const refreshedLow = (
      await Promise.all([
        this.getIncidentById(low1.id),
        this.getIncidentById(low2.id),
        this.getIncidentById(low3.id)
      ])
    ).filter((x): x is Incident => Boolean(x));

    return {
      criticalIncident: critical,
      lowerPriorityIncidents: refreshedLow
    };
  }
};

export async function clearCommandStoreForTests(): Promise<void> {
  for (const m of memoryStore.values()) m.clear();
  if (!hasIndexedDB()) return;
  const db = await openCommandDb();
  await Promise.all(
    Object.values(STORES).map(
      (storeName) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(storeName, 'readwrite');
          const req = tx.objectStore(storeName).clear();
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        })
    )
  );
  db.close();
}
