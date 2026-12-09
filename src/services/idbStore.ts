import type { Incident, ShelterRecommendation, SyncQueueItem } from '../shared/contracts';

const DB_NAME = 'aegis_citizen_db';
const DB_VERSION = 1;

export const STORES = {
  INCIDENTS: 'incidents',
  SYNC_QUEUE: 'syncQueue',
  SHELTERS: 'shelters',
  META: 'meta'
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

interface MetaEntry<T = unknown> {
  key: string;
  value: T;
}

const memoryFallback = new Map<StoreName, Map<string, unknown>>([
  [STORES.INCIDENTS, new Map()],
  [STORES.SYNC_QUEUE, new Map()],
  [STORES.SHELTERS, new Map()],
  [STORES.META, new Map()]
]);

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.INCIDENTS)) {
        const incidentStore = db.createObjectStore(STORES.INCIDENTS, { keyPath: 'id' });
        incidentStore.createIndex('createdAt', 'createdAt', { unique: false });
        incidentStore.createIndex('deliveryState', 'deliveryState', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
        const queueStore = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'queueId' });
        queueStore.createIndex('incidentId', 'incidentId', { unique: false });
        queueStore.createIndex('status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.SHELTERS)) {
        db.createObjectStore(STORES.SHELTERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.META)) {
        db.createObjectStore(STORES.META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function withStore<T>(
  storeName: StoreName,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const request = executor(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error(`IndexedDB error in ${storeName}`));
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

function keyFieldForStore(storeName: StoreName): string {
  switch (storeName) {
    case STORES.INCIDENTS:
      return 'id';
    case STORES.SYNC_QUEUE:
      return 'queueId';
    case STORES.SHELTERS:
      return 'id';
    case STORES.META:
      return 'key';
  }
}

async function putRecord<T extends Record<string, unknown>>(
  storeName: StoreName,
  record: T
): Promise<void> {
  if (!hasIndexedDB()) {
    const key = String(record[keyFieldForStore(storeName)]);
    memoryFallback.get(storeName)?.set(key, structuredClone(record));
    return;
  }
  await withStore(storeName, 'readwrite', (store) => store.put(record));
}

async function getRecord<T>(storeName: StoreName, key: string): Promise<T | undefined> {
  if (!hasIndexedDB()) {
    return memoryFallback.get(storeName)?.get(key) as T | undefined;
  }
  const result = await withStore<T | undefined>(storeName, 'readonly', (store) =>
    store.get(key)
  );
  return result ?? undefined;
}

async function getAllRecords<T>(storeName: StoreName): Promise<T[]> {
  if (!hasIndexedDB()) {
    return Array.from(memoryFallback.get(storeName)?.values() ?? []) as T[];
  }
  return withStore<T[]>(storeName, 'readonly', (store) => store.getAll());
}

async function deleteRecord(storeName: StoreName, key: string): Promise<void> {
  if (!hasIndexedDB()) {
    memoryFallback.get(storeName)?.delete(key);
    return;
  }
  await withStore(storeName, 'readwrite', (store) => store.delete(key));
}

export const idbStore = {
  async saveIncident(incident: Incident): Promise<void> {
    await putRecord(STORES.INCIDENTS, incident as unknown as Record<string, unknown>);
  },

  async getIncident(id: string): Promise<Incident | undefined> {
    return getRecord<Incident>(STORES.INCIDENTS, id);
  },

  async listIncidents(): Promise<Incident[]> {
    const all = await getAllRecords<Incident>(STORES.INCIDENTS);
    return all.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async deleteIncident(id: string): Promise<void> {
    await deleteRecord(STORES.INCIDENTS, id);
  },

  async saveSyncItem(item: SyncQueueItem): Promise<void> {
    await putRecord(STORES.SYNC_QUEUE, item as unknown as Record<string, unknown>);
  },

  async listSyncItems(): Promise<SyncQueueItem[]> {
    const items = await getAllRecords<SyncQueueItem>(STORES.SYNC_QUEUE);
    return items.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  },

  async deleteSyncItem(queueId: string): Promise<void> {
    await deleteRecord(STORES.SYNC_QUEUE, queueId);
  },

  async saveShelters(shelters: ShelterRecommendation[]): Promise<void> {
    for (const shelter of shelters) {
      await putRecord(STORES.SHELTERS, shelter as unknown as Record<string, unknown>);
    }
  },

  async listShelters(): Promise<ShelterRecommendation[]> {
    return getAllRecords<ShelterRecommendation>(STORES.SHELTERS);
  },

  async setMeta<T>(key: string, value: T): Promise<void> {
    const entry: MetaEntry<T> = { key, value };
    await putRecord(STORES.META, entry as unknown as Record<string, unknown>);
  },

  async getMeta<T>(key: string): Promise<T | undefined> {
    const entry = await getRecord<MetaEntry<T>>(STORES.META, key);
    return entry?.value;
  },

  async clearAllForTests(): Promise<void> {
    for (const map of memoryFallback.values()) {
      map.clear();
    }
    if (!hasIndexedDB()) return;
    const db = await openDatabase();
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
};
