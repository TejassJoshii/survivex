import { generateId, isEffectiveOnline } from '../services/deviceContext';
import { idbStore } from '../services/idbStore';
import { pushLanMutation, subscribeLanSync, type LanSnapshot } from '../services/lanSyncClient';
import type {
  HazardZone,
  RoadGraph,
  ShelterDetail,
  ShelterGridService,
  ShelterInventory,
  ShelterQuery,
  ShelterRecommendation
} from '../shared/contracts';
import { buildSeedHazards, buildSeedRoadGraph, buildSeedShelters } from './seedMapData';
import { calculateSurvivalCountdown, filterAndRankShelters } from './shelterEngine';

const DB_NAME = 'aegis_member3_grid_db';
const DB_VERSION = 1;
const STORES = {
  SHELTERS: 'shelters',
  HAZARDS: 'hazards',
  GRAPH: 'graph'
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];
const CHANNEL_NAME = 'aegis-member3-sync';

const memoryGrid = {
  shelters: new Map<string, ShelterDetail>(),
  hazards: new Map<string, HazardZone>(),
  graph: null as RoadGraph | null
};

const shelterListeners = new Set<(shelters: ShelterDetail[]) => void>();
const hazardListeners = new Set<(hazards: HazardZone[]) => void>();
const graphListeners = new Set<(graph: RoadGraph) => void>();

function hasIdb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openGridDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.SHELTERS)) {
        db.createObjectStore(STORES.SHELTERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.HAZARDS)) {
        db.createObjectStore(STORES.HAZARDS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.GRAPH)) {
        db.createObjectStore(STORES.GRAPH, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open Member 3 Grid DB'));
  });
}

async function putGridRecord<T extends Record<string, unknown>>(
  storeName: StoreName,
  record: T
): Promise<void> {
  if (!hasIdb()) {
    if (storeName === STORES.SHELTERS) {
      const s = record as unknown as ShelterDetail;
      memoryGrid.shelters.set(s.id, structuredClone(s));
    } else if (storeName === STORES.HAZARDS) {
      const h = record as unknown as HazardZone;
      memoryGrid.hazards.set(h.id, structuredClone(h));
    } else {
      memoryGrid.graph = structuredClone((record as unknown as { value: RoadGraph }).value);
    }
    return;
  }
  const db = await openGridDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

async function getAllGridRecords<T>(storeName: StoreName): Promise<T[]> {
  if (!hasIdb()) {
    if (storeName === STORES.SHELTERS) return Array.from(memoryGrid.shelters.values()) as T[];
    if (storeName === STORES.HAZARDS) return Array.from(memoryGrid.hazards.values()) as T[];
    return [];
  }
  const db = await openGridDb();
  return new Promise<T[]>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

let bc: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!bc) {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (e) => {
      const topic = e.data?.topic as string | undefined;
      if (topic === 'shelters') void emitShelters(false);
      if (topic === 'hazards') void emitHazards(false);
      if (topic === 'graph') void emitGraph(false);
      if (topic === 'all') {
        void emitShelters(false);
        void emitHazards(false);
        void emitGraph(false);
      }
    };
  }
  return bc;
}

function broadcastTopic(topic: 'shelters' | 'hazards' | 'graph' | 'all'): void {
  try {
    getChannel()?.postMessage({ topic, ts: Date.now() });
  } catch {
    // Ignore closed BroadcastChannel
  }
}

async function ensureShelters(): Promise<ShelterDetail[]> {
  const existing = await getAllGridRecords<ShelterDetail>(STORES.SHELTERS);
  if (existing.length > 0) return existing;
  const seeded = buildSeedShelters();
  for (const s of seeded) {
    await putGridRecord(STORES.SHELTERS, s as unknown as Record<string, unknown>);
  }
  await idbStore.saveShelters(seeded);
  return seeded;
}

async function ensureHazards(): Promise<HazardZone[]> {
  const existing = await getAllGridRecords<HazardZone>(STORES.HAZARDS);
  if (existing.length > 0) return existing;
  const seeded = buildSeedHazards();
  for (const h of seeded) {
    await putGridRecord(STORES.HAZARDS, h as unknown as Record<string, unknown>);
  }
  return seeded;
}

async function ensureGraph(): Promise<RoadGraph> {
  if (!hasIdb()) {
    if (!memoryGrid.graph) memoryGrid.graph = buildSeedRoadGraph();
    return memoryGrid.graph;
  }
  const db = await openGridDb();
  const found = await new Promise<RoadGraph | undefined>((resolve, reject) => {
    const tx = db.transaction(STORES.GRAPH, 'readonly');
    const req = tx.objectStore(STORES.GRAPH).get('primary_road_graph');
    req.onsuccess = () => resolve((req.result as { value?: RoadGraph } | undefined)?.value);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
  if (found) return found;
  const seeded = buildSeedRoadGraph();
  await putGridRecord(STORES.GRAPH, { key: 'primary_road_graph', value: seeded });
  return seeded;
}

function deriveStatusFromOccupancy(
  occupancy: number,
  totalCapacity: number,
  currentStatus: ShelterDetail['status']
): ShelterDetail['status'] {
  if (currentStatus === 'closed') return 'closed';
  if (occupancy >= totalCapacity) return 'full';
  if (occupancy / Math.max(1, totalCapacity) >= 0.75) return 'near_capacity';
  return 'open';
}

let gridLanSubscribed = false;
function ensureMember3LanSync(): void {
  if (gridLanSubscribed) return;
  gridLanSubscribed = true;
  subscribeLanSync((snap: LanSnapshot) => {
    void (async () => {
      const shlEntries = Object.values(snap.shelters) as ShelterDetail[];
      if (shlEntries.length > 0) {
        const current = await ensureShelters();
        const curMap = new Map(current.map((s) => [s.id, s]));
        for (const s of shlEntries) {
          const prev = curMap.get(s.id);
          if (!prev || s.updatedAt > prev.updatedAt) {
            await putGridRecord(STORES.SHELTERS, s as unknown as Record<string, unknown>);
          }
        }
        await emitShelters(false, false);
      }

      const hazEntries = Object.values(snap.hazards) as HazardZone[];
      if (hazEntries.length > 0) {
        for (const h of hazEntries) {
          await putGridRecord(STORES.HAZARDS, h as unknown as Record<string, unknown>);
        }
        await emitHazards(false, false);
      }

      if (snap.roadGraph && typeof snap.roadGraph === 'object') {
        const incomingGraph = snap.roadGraph as RoadGraph;
        const currentGraph = await ensureGraph();
        if (incomingGraph.cachedAt > currentGraph.cachedAt) {
          await putGridRecord(STORES.GRAPH, { key: 'primary_road_graph', value: incomingGraph });
          await emitGraph(false, false);
        }
      }
    })();
  });
}

async function emitShelters(crossTab = true, pushLan = true): Promise<void> {
  ensureMember3LanSync();
  const list = await ensureShelters();
  await idbStore.saveShelters(
    list.map((s) => ({
      ...s,
      resupplyWarnings: calculateSurvivalCountdown(s).resupplyWarnings
    }))
  );
  for (const l of shelterListeners) l(list);
  if (crossTab) broadcastTopic('shelters');
  if (pushLan && isEffectiveOnline()) void pushLanMutation({ shelters: list });
}

async function emitHazards(crossTab = true, pushLan = true): Promise<void> {
  ensureMember3LanSync();
  const list = await ensureHazards();
  for (const l of hazardListeners) l(list);
  if (crossTab) broadcastTopic('hazards');
  if (pushLan && isEffectiveOnline()) void pushLanMutation({ hazards: list });
}

async function emitGraph(crossTab = true, pushLan = true): Promise<void> {
  ensureMember3LanSync();
  const g = await ensureGraph();
  for (const l of graphListeners) l(g);
  if (crossTab) broadcastTopic('graph');
  if (pushLan && isEffectiveOnline()) void pushLanMutation({ roadGraph: g });
}

export const shelterGridService: ShelterGridService = {
  async getRecommendedShelters(query: ShelterQuery): Promise<ShelterRecommendation[]> {
    const [shelters, hazards] = await Promise.all([ensureShelters(), ensureHazards()]);
    return filterAndRankShelters(shelters, hazards, query);
  },

  async listShelters(): Promise<ShelterDetail[]> {
    return ensureShelters();
  },

  subscribeToShelters(listener: (shelters: ShelterDetail[]) => void): () => void {
    getChannel();
    ensureMember3LanSync();
    shelterListeners.add(listener);
    void ensureShelters().then(listener);
    return () => {
      shelterListeners.delete(listener);
    };
  },

  async checkInCitizen(shelterId: string, citizenLabel: string): Promise<ShelterDetail> {
    const list = await ensureShelters();
    const target = list.find((s) => s.id === shelterId);
    if (!target) throw new Error(`Shelter ${shelterId} not found`);
    if (target.status === 'closed') throw new Error(`${target.name} is closed`);
    if (target.currentOccupancy >= target.totalCapacity) {
      throw new Error(`${target.name} is at full capacity`);
    }

    const nextOccupancy = target.currentOccupancy + 1;
    const updated: ShelterDetail = {
      ...target,
      currentOccupancy: nextOccupancy,
      availableBeds: Math.max(0, target.totalCapacity - nextOccupancy),
      status: deriveStatusFromOccupancy(nextOccupancy, target.totalCapacity, target.status),
      checkedInCitizens: [
        ...target.checkedInCitizens,
        citizenLabel.trim() || generateId('CIT')
      ],
      updatedAt: new Date().toISOString()
    };

    await putGridRecord(STORES.SHELTERS, updated as unknown as Record<string, unknown>);
    await emitShelters();
    return updated;
  },

  async checkOutCitizen(shelterId: string, citizenLabel?: string): Promise<ShelterDetail> {
    const list = await ensureShelters();
    const target = list.find((s) => s.id === shelterId);
    if (!target) throw new Error(`Shelter ${shelterId} not found`);
    if (target.currentOccupancy <= 0) {
      throw new Error(`${target.name} has 0 occupancy`);
    }

    const nextOccupancy = Math.max(0, target.currentOccupancy - 1);
    const nextCheckedIn = citizenLabel
      ? target.checkedInCitizens.filter((c) => c !== citizenLabel)
      : target.checkedInCitizens.slice(0, -1);

    const updated: ShelterDetail = {
      ...target,
      currentOccupancy: nextOccupancy,
      availableBeds: Math.max(0, target.totalCapacity - nextOccupancy),
      status: deriveStatusFromOccupancy(nextOccupancy, target.totalCapacity, target.status),
      checkedInCitizens: nextCheckedIn,
      updatedAt: new Date().toISOString()
    };

    await putGridRecord(STORES.SHELTERS, updated as unknown as Record<string, unknown>);
    await emitShelters();
    return updated;
  },

  async updateInventory(
    shelterId: string,
    patch: Partial<ShelterInventory>
  ): Promise<ShelterDetail> {
    const list = await ensureShelters();
    const target = list.find((s) => s.id === shelterId);
    if (!target) throw new Error(`Shelter ${shelterId} not found`);

    const updated: ShelterDetail = {
      ...target,
      inventory: {
        ...target.inventory,
        ...patch
      },
      updatedAt: new Date().toISOString()
    };
    updated.resupplyWarnings = calculateSurvivalCountdown(updated).resupplyWarnings;

    await putGridRecord(STORES.SHELTERS, updated as unknown as Record<string, unknown>);
    await emitShelters();
    return updated;
  },

  async updateShelterStatus(
    shelterId: string,
    status: ShelterDetail['status']
  ): Promise<ShelterDetail> {
    const list = await ensureShelters();
    const target = list.find((s) => s.id === shelterId);
    if (!target) throw new Error(`Shelter ${shelterId} not found`);

    const nextOccupancy =
      status === 'full' ? target.totalCapacity : Math.min(target.currentOccupancy, target.totalCapacity);
    const updated: ShelterDetail = {
      ...target,
      status,
      currentOccupancy: nextOccupancy,
      availableBeds: status === 'closed' || status === 'full' ? 0 : Math.max(0, target.totalCapacity - nextOccupancy),
      updatedAt: new Date().toISOString()
    };

    await putGridRecord(STORES.SHELTERS, updated as unknown as Record<string, unknown>);
    await emitShelters();
    return updated;
  },

  async listHazards(): Promise<HazardZone[]> {
    return ensureHazards();
  },

  subscribeToHazards(listener: (hazards: HazardZone[]) => void): () => void {
    getChannel();
    hazardListeners.add(listener);
    void ensureHazards().then(listener);
    return () => {
      hazardListeners.delete(listener);
    };
  },

  async addHazard(hazard: Omit<HazardZone, 'id' | 'createdAt'>): Promise<HazardZone> {
    const created: HazardZone = {
      ...hazard,
      id: generateId('HAZ'),
      createdAt: new Date().toISOString()
    };
    await putGridRecord(STORES.HAZARDS, created as unknown as Record<string, unknown>);
    await emitHazards();
    return created;
  },

  async clearHazard(hazardId: string): Promise<void> {
    const list = await ensureHazards();
    const target = list.find((h) => h.id === hazardId);
    if (!target) return;
    await putGridRecord(STORES.HAZARDS, {
      ...target,
      active: false
    } as unknown as Record<string, unknown>);
    await emitHazards();
  },

  async getRoadGraph(): Promise<RoadGraph> {
    return ensureGraph();
  },

  subscribeToRoadGraph(listener: (graph: RoadGraph) => void): () => void {
    getChannel();
    graphListeners.add(listener);
    void ensureGraph().then(listener);
    return () => {
      graphListeners.delete(listener);
    };
  },

  async toggleRoadBlock(
    edgeId: string,
    blocked: boolean,
    reason?: string
  ): Promise<RoadGraph> {
    const graph = await ensureGraph();
    const updated: RoadGraph = {
      ...graph,
      cachedAt: new Date().toISOString(),
      edges: graph.edges.map((e) =>
        e.id === edgeId
          ? {
              ...e,
              blocked,
              blockReason: blocked ? reason ?? 'Blocked by hazard / debris' : undefined
            }
          : e
      )
    };
    await putGridRecord(STORES.GRAPH, { key: 'primary_road_graph', value: updated });
    await emitGraph();
    return updated;
  },

  async resetGridData(): Promise<void> {
    await clearGridStoreForTests();
    await ensureShelters();
    await ensureHazards();
    await ensureGraph();
    await emitShelters();
    await emitHazards();
    await emitGraph();
  }
};

export async function clearGridStoreForTests(): Promise<void> {
  memoryGrid.shelters.clear();
  memoryGrid.hazards.clear();
  memoryGrid.graph = null;
  if (!hasIdb()) return;
  const db = await openGridDb();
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
