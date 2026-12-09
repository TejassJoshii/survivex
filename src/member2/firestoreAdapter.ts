import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  type Firestore
} from 'firebase/firestore';
import { generateId } from '../services/deviceContext';
import { idbStore } from '../services/idbStore';
import { haversineDistanceKm } from '../services/member3Bridge';
import type {
  AuthRole,
  CommandDataService,
  EmergencyBroadcast,
  Incident,
  IncidentUpdateListener,
  LifeGuardTriagePayload,
  PriorityLevel,
  RescueStatus,
  ResourceUnit,
  ResponderMessage,
  SyncBatchResult,
  SyncQueueItem
} from '../shared/contracts';
import { inferPriority, sortIncidentsByPriority } from './intelligenceEngine';
import { mergeIncidentWithConflictResolution } from './localSharedDb';
import { buildSeedIncidents, SEED_BROADCASTS, SEED_RESOURCES } from './seedData';

const COLLECTIONS = {
  INCIDENTS: 'incidents',
  RESOURCES: 'resources',
  MESSAGES: 'messages',
  BROADCASTS: 'broadcasts'
} as const;

function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

export function createFirestoreCommandAdapter(db: Firestore): CommandDataService {
  const enqueueOffline = async (
    incident: Incident,
    operation: SyncQueueItem['operation'],
    payload: Partial<Incident> & { id: string }
  ) => {
    await idbStore.saveSyncItem({
      queueId: generateId('SYNC'),
      incidentId: incident.id,
      operation,
      payload,
      createdAt: new Date().toISOString(),
      attempts: 0,
      nextRetryAt: new Date().toISOString(),
      status: 'pending'
    });
  };

  return {
    async submitIncident(incident: Incident): Promise<Incident> {
      const inferred = inferPriority(incident);
      const base: Incident = {
        ...incident,
        priority: incident.priority ?? inferred.priority,
        version: incident.version ?? 1,
        updatedAt: new Date().toISOString(),
        deliveryState: 'queued_offline'
      };

      await idbStore.saveIncident(base);
      if (!isOnline()) {
        await enqueueOffline(base, 'create', base);
        return base;
      }

      try {
        const delivered: Incident = { ...base, deliveryState: 'delivered_to_server' };
        await setDoc(doc(db, COLLECTIONS.INCIDENTS, delivered.id), delivered, { merge: true });
        await idbStore.saveIncident(delivered);
        return delivered;
      } catch (error) {
        await enqueueOffline(base, 'create', base);
        const failed: Incident = {
          ...base,
          deliveryState: isOnline() ? 'failed' : 'queued_offline',
          lastError: error instanceof Error ? error.message : 'Firestore write failed'
        };
        await idbStore.saveIncident(failed);
        return failed;
      }
    },

    async updateIncident(id: string, patch: Partial<Incident>): Promise<Incident> {
      const existing = await idbStore.getIncident(id);
      if (!existing) throw new Error(`Incident ${id} not found`);

      const merged = mergeIncidentWithConflictResolution(existing, {
        ...existing,
        ...patch,
        id
      });
      await idbStore.saveIncident(merged);

      if (!isOnline()) {
        const offline: Incident = { ...merged, deliveryState: 'queued_offline' };
        await idbStore.saveIncident(offline);
        await enqueueOffline(offline, 'update', { ...patch, id });
        return offline;
      }

      const delivered: Incident = {
        ...merged,
        deliveryState:
          existing.deliveryState === 'acknowledged_by_responder'
            ? 'acknowledged_by_responder'
            : 'delivered_to_server'
      };
      await setDoc(doc(db, COLLECTIONS.INCIDENTS, id), delivered, { merge: true });
      await idbStore.saveIncident(delivered);
      return delivered;
    },

    async attachLifeGuardTriage(
      incidentId: string,
      triage: LifeGuardTriagePayload
    ): Promise<Incident> {
      return this.updateIncident(incidentId, {
        severityScore: triage.severityScore,
        lifeguardTriage: triage
      });
    },

    async relayBlackoutIncident(
      incident: Incident,
      relayedByDeviceId: string
    ): Promise<Incident> {
      return this.submitIncident({
        ...incident,
        sourceChannel: 'blackout_qr_relay',
        relayedByDeviceId
      });
    },

    async getIncidentById(id: string): Promise<Incident | undefined> {
      const local = await idbStore.getIncident(id);
      if (local || !isOnline()) return local;
      const snap = await getDoc(doc(db, COLLECTIONS.INCIDENTS, id));
      return snap.exists() ? (snap.data() as Incident) : undefined;
    },

    async listIncidents(): Promise<Incident[]> {
      if (!isOnline()) {
        return sortIncidentsByPriority(await idbStore.listIncidents());
      }
      const snap = await getDocs(collection(db, COLLECTIONS.INCIDENTS));
      const items = snap.docs.map((d) => d.data() as Incident);
      for (const item of items) await idbStore.saveIncident(item);
      return sortIncidentsByPriority(items);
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
      let failed = 0;

      for (const item of pending) {
        const local = await idbStore.getIncident(item.incidentId);
        if (!local) {
          await idbStore.deleteSyncItem(item.queueId);
          continue;
        }
        processed += 1;
        try {
          await runTransaction(db, async (tx) => {
            const ref = doc(db, COLLECTIONS.INCIDENTS, item.incidentId);
            const remoteSnap = await tx.get(ref);
            const remote = remoteSnap.exists() ? (remoteSnap.data() as Incident) : undefined;
            const resolved = mergeIncidentWithConflictResolution(remote, local);
            const next: Incident = {
              ...resolved,
              deliveryState:
                resolved.deliveryState === 'acknowledged_by_responder'
                  ? 'acknowledged_by_responder'
                  : 'delivered_to_server',
              syncAttempts: local.syncAttempts + 1,
              lastSyncAttemptAt: new Date().toISOString()
            };
            tx.set(ref, next, { merge: true });
            await idbStore.saveIncident(next);
          });
          await idbStore.deleteSyncItem(item.queueId);
          succeeded += 1;
        } catch (err) {
          failed += 1;
          await idbStore.saveSyncItem({
            ...item,
            attempts: item.attempts + 1,
            status: 'failed',
            lastError: err instanceof Error ? err.message : 'Firestore sync error'
          });
        }
      }

      return { processed, succeeded, failed, offlineBlocked: false };
    },

    subscribeToIncidents(listener: IncidentUpdateListener): () => void {
      const q = query(collection(db, COLLECTIONS.INCIDENTS), orderBy('createdAt', 'desc'));
      return onSnapshot(q, (snap) => {
        const list = sortIncidentsByPriority(snap.docs.map((d) => d.data() as Incident));
        listener(list);
      });
    },

    async listResources(): Promise<ResourceUnit[]> {
      const snap = await getDocs(collection(db, COLLECTIONS.RESOURCES));
      return snap.docs.map((d) => d.data() as ResourceUnit);
    },

    subscribeToResources(listener: (resources: ResourceUnit[]) => void): () => void {
      return onSnapshot(collection(db, COLLECTIONS.RESOURCES), (snap) => {
        listener(snap.docs.map((d) => d.data() as ResourceUnit));
      });
    },

    async listMessages(incidentId?: string): Promise<ResponderMessage[]> {
      const snap = await getDocs(
        query(collection(db, COLLECTIONS.MESSAGES), orderBy('createdAt', 'asc'))
      );
      const msgs = snap.docs.map((d) => d.data() as ResponderMessage);
      return incidentId ? msgs.filter((m) => m.incidentId === incidentId) : msgs;
    },

    subscribeToMessages(listener: (messages: ResponderMessage[]) => void): () => void {
      return onSnapshot(
        query(collection(db, COLLECTIONS.MESSAGES), orderBy('createdAt', 'asc')),
        (snap) => listener(snap.docs.map((d) => d.data() as ResponderMessage))
      );
    },

    async listBroadcasts(): Promise<EmergencyBroadcast[]> {
      const snap = await getDocs(
        query(collection(db, COLLECTIONS.BROADCASTS), orderBy('createdAt', 'desc'))
      );
      return snap.docs.map((d) => d.data() as EmergencyBroadcast);
    },

    subscribeToBroadcasts(listener: (broadcasts: EmergencyBroadcast[]) => void): () => void {
      return onSnapshot(
        query(collection(db, COLLECTIONS.BROADCASTS), orderBy('createdAt', 'desc')),
        (snap) => listener(snap.docs.map((d) => d.data() as EmergencyBroadcast))
      );
    },

    async acknowledgeIncident(incidentId: string, responderName: string): Promise<Incident> {
      const ref = doc(db, COLLECTIONS.INCIDENTS, incidentId);
      const now = new Date().toISOString();
      await updateDoc(ref, {
        deliveryState: 'acknowledged_by_responder',
        acknowledgedAt: now,
        acknowledgedBy: responderName,
        updatedAt: now
      });
      const updated = (await getDoc(ref)).data() as Incident;
      await idbStore.saveIncident(updated);
      return updated;
    },

    async confirmPriority(
      incidentId: string,
      priority: PriorityLevel,
      actorName: string
    ): Promise<Incident> {
      const ref = doc(db, COLLECTIONS.INCIDENTS, incidentId);
      const now = new Date().toISOString();
      await updateDoc(ref, {
        priority,
        confirmedPriority: true,
        acknowledgedBy: actorName,
        deliveryState: 'acknowledged_by_responder',
        updatedAt: now
      });
      return (await getDoc(ref)).data() as Incident;
    },

    async dispatchResourceTransaction(
      incidentId: string,
      resourceId: string,
      actorName: string
    ): Promise<{ incident: Incident; resource: ResourceUnit }> {
      return runTransaction(db, async (tx) => {
        const incRef = doc(db, COLLECTIONS.INCIDENTS, incidentId);
        const resRef = doc(db, COLLECTIONS.RESOURCES, resourceId);
        const [incSnap, resSnap] = await Promise.all([tx.get(incRef), tx.get(resRef)]);

        if (!incSnap.exists()) throw new Error(`Incident ${incidentId} not found`);
        if (!resSnap.exists()) throw new Error(`Resource ${resourceId} not found`);

        const incident = incSnap.data() as Incident;
        const resource = resSnap.data() as ResourceUnit;
        if (resource.status !== 'available') {
          throw new Error(`Resource ${resource.name} is already ${resource.status}`);
        }

        const distanceKm =
          incident.location.lat !== null && incident.location.lng !== null
            ? haversineDistanceKm(
                incident.location.lat,
                incident.location.lng,
                resource.lat,
                resource.lng
              )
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
          version: (incident.version ?? 1) + 1,
          updatedAt: now
        };

        tx.set(resRef, updatedResource);
        tx.set(incRef, updatedIncident);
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
      return runTransaction(db, async (tx) => {
        const targetRef = doc(db, COLLECTIONS.INCIDENTS, targetIncidentId);
        const resRef = doc(db, COLLECTIONS.RESOURCES, resourceId);
        const [targetSnap, resSnap] = await Promise.all([tx.get(targetRef), tx.get(resRef)]);

        if (!targetSnap.exists()) throw new Error(`Incident ${targetIncidentId} not found`);
        if (!resSnap.exists()) throw new Error(`Resource ${resourceId} not found`);

        const target = targetSnap.data() as Incident;
        const resource = resSnap.data() as ResourceUnit;
        if (resource.status === 'maintenance') {
          throw new Error(`Resource ${resource.name} is in maintenance`);
        }
        if (resource.assignedIncidentId === target.id) {
          throw new Error(`Resource ${resource.name} is already assigned to ${target.id}`);
        }

        const now = new Date().toISOString();
        let previousIncident: Incident | undefined;

        if (resource.assignedIncidentId) {
          const prevRef = doc(db, COLLECTIONS.INCIDENTS, resource.assignedIncidentId);
          const prevSnap = await tx.get(prevRef);
          if (prevSnap.exists()) {
            const prev = prevSnap.data() as Incident;
            previousIncident = {
              ...prev,
              rescueStatus: 'pending_dispatch',
              assignedUnit: undefined,
              assignedUnitId: undefined,
              responderEtaMinutes: undefined,
              wasDeallocatedFromUnit: resource.name,
              reallocationNote: `Reallocated to ${target.id}`,
              version: (prev.version ?? 1) + 1,
              updatedAt: now
            };
            tx.set(prevRef, previousIncident);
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
          reallocationNote: previousIncident ? `Reallocated from ${previousIncident.id}` : undefined,
          acknowledgedBy: target.acknowledgedBy ?? actorName,
          acknowledgedAt: target.acknowledgedAt ?? now,
          version: (target.version ?? 1) + 1,
          updatedAt: now
        };

        tx.set(resRef, updatedResource);
        tx.set(targetRef, updatedTarget);
        return { targetIncident: updatedTarget, previousIncident, resource: updatedResource };
      });
    },

    async releaseResource(resourceId: string): Promise<ResourceUnit> {
      const ref = doc(db, COLLECTIONS.RESOURCES, resourceId);
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error(`Resource ${resourceId} not found`);
      const res = snap.data() as ResourceUnit;
      const updated: ResourceUnit = {
        ...res,
        status: 'available',
        assignedIncidentId: undefined,
        etaMinutes: undefined,
        version: res.version + 1,
        updatedAt: new Date().toISOString()
      };
      await setDoc(ref, updated);
      return updated;
    },

    async setResourceStatus(
      resourceId: string,
      status: ResourceUnit['status']
    ): Promise<ResourceUnit> {
      const ref = doc(db, COLLECTIONS.RESOURCES, resourceId);
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error(`Resource ${resourceId} not found`);
      const res = snap.data() as ResourceUnit;
      const updated: ResourceUnit = {
        ...res,
        status,
        assignedIncidentId:
          status === 'available' || status === 'maintenance' ? undefined : res.assignedIncidentId,
        version: res.version + 1,
        updatedAt: new Date().toISOString()
      };
      await setDoc(ref, updated);
      return updated;
    },

    async updateRescueStatus(
      incidentId: string,
      status: RescueStatus,
      notes?: string
    ): Promise<Incident> {
      const ref = doc(db, COLLECTIONS.INCIDENTS, incidentId);
      const now = new Date().toISOString();
      await updateDoc(ref, {
        deliveryState: 'acknowledged_by_responder',
        rescueStatus: status,
        ...(notes ? { responderNotes: notes } : {}),
        updatedAt: now
      });
      return (await getDoc(ref)).data() as Incident;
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
      await setDoc(doc(db, COLLECTIONS.MESSAGES, msg.id), msg);
      return msg;
    },

    async mergeDuplicateIncident(primaryId: string, duplicateId: string): Promise<Incident> {
      const [pSnap, dSnap] = await Promise.all([
        getDoc(doc(db, COLLECTIONS.INCIDENTS, primaryId)),
        getDoc(doc(db, COLLECTIONS.INCIDENTS, duplicateId))
      ]);
      if (!pSnap.exists() || !dSnap.exists()) {
        throw new Error('Both incidents must exist in Firestore');
      }
      const primary = pSnap.data() as Incident;
      const duplicate = dSnap.data() as Incident;
      const updatedPrimary: Incident = {
        ...primary,
        peopleCount: (primary.peopleCount ?? 1) + (duplicate.peopleCount ?? 0),
        severityScore: Math.max(primary.severityScore, duplicate.severityScore),
        updatedAt: new Date().toISOString()
      };
      await setDoc(doc(db, COLLECTIONS.INCIDENTS, primaryId), updatedPrimary);
      await updateDoc(doc(db, COLLECTIONS.INCIDENTS, duplicateId), {
        mergedIntoIncidentId: primaryId,
        rescueStatus: 'resolved',
        updatedAt: new Date().toISOString()
      });
      return updatedPrimary;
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
      await setDoc(doc(db, COLLECTIONS.BROADCASTS, created.id), created);
      return created;
    },

    async deactivateBroadcast(broadcastId: string): Promise<void> {
      await updateDoc(doc(db, COLLECTIONS.BROADCASTS, broadcastId), { active: false });
    },

    async seedDemoScenario(): Promise<void> {
      for (const unit of SEED_RESOURCES) {
        await setDoc(doc(db, COLLECTIONS.RESOURCES, unit.id), unit, { merge: true });
      }
      for (const inc of buildSeedIncidents()) {
        await setDoc(doc(db, COLLECTIONS.INCIDENTS, inc.id), inc, { merge: true });
      }
      for (const bc of SEED_BROADCASTS) {
        await setDoc(doc(db, COLLECTIONS.BROADCASTS, bc.id), bc, { merge: true });
      }
    },

    async simulateResourceShortageScenario(): Promise<{
      criticalIncident: Incident;
      lowerPriorityIncidents: Incident[];
    }> {
      const now = new Date().toISOString();
      const low = await this.submitIncident({
        id: generateId('INC-LOW'),
        createdAt: now,
        updatedAt: now,
        category: 'medical',
        severity: 'low',
        severityScore: 3,
        priority: 'P4_LOW',
        isSilent: false,
        description: '[SIMULATED] Minor medical standby',
        location: { lat: 18.508, lng: 73.81, accuracyMeters: 15, capturedAt: now, source: 'manual' },
        deliveryState: 'delivered_to_server',
        rescueStatus: 'pending_dispatch',
        sourceChannel: 'citizen_portal',
        originDeviceId: 'SIM-LOW-1',
        syncAttempts: 1
      });
      const critical = await this.submitIncident({
        id: generateId('INC-CRIT'),
        createdAt: now,
        updatedAt: now,
        category: 'medical',
        severity: 'critical',
        severityScore: 10,
        priority: 'P1_CRITICAL',
        isSilent: false,
        description: '[SIMULATED] Critical cardiac arrest — shortage scenario',
        location: { lat: 18.521, lng: 73.855, accuracyMeters: 10, capturedAt: now, source: 'manual' },
        deliveryState: 'delivered_to_server',
        rescueStatus: 'pending_dispatch',
        sourceChannel: 'citizen_portal',
        originDeviceId: 'SIM-CRIT-9',
        syncAttempts: 1
      });
      return { criticalIncident: critical, lowerPriorityIncidents: [low] };
    }
  };
}
