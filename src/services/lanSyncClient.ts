import { isEffectiveOnline } from './deviceContext';

export interface LanSnapshot {
  seq: number;
  incidents: Record<string, unknown>;
  resources: Record<string, unknown>;
  messages: Record<string, unknown>;
  broadcasts: Record<string, unknown>;
  shelters: Record<string, unknown>;
  hazards: Record<string, unknown>;
  roadGraph: unknown | null;
}

type SnapshotHandler = (snapshot: LanSnapshot) => void;

const handlers = new Set<SnapshotHandler>();
let eventSource: EventSource | null = null;
let lastSeq = -1;

function canUseLanSync(): boolean {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return false;
  const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
  if (mode === 'test') return false;
  return isEffectiveOnline();
}

export function subscribeLanSync(handler: SnapshotHandler): () => void {
  handlers.add(handler);
  ensureLanStream();
  return () => {
    handlers.delete(handler);
  };
}

export function ensureLanStream(): void {
  if (!canUseLanSync()) {
    stopLanStream();
    return;
  }
  if (eventSource) return;

  try {
    const es = new EventSource('/__aegis_sync/stream');
    es.onmessage = (evt) => {
      if (!isEffectiveOnline()) return;
      try {
        const snap = JSON.parse(evt.data) as LanSnapshot;
        if (snap.seq === lastSeq) return;
        lastSeq = snap.seq;
        for (const h of handlers) {
          h(snap);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    };
    es.onerror = () => {
      // Allow browser EventSource to auto-reconnect or stop when offline
      if (!isEffectiveOnline()) {
        stopLanStream();
      }
    };
    eventSource = es;
  } catch {
    // Ignore when running outside Vite dev server (e.g., static preview/offline)
  }
}

export function stopLanStream(): void {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
}

export async function pushLanMutation(patch: Record<string, unknown>): Promise<void> {
  if (!canUseLanSync() || typeof fetch === 'undefined') return;
  try {
    await fetch('/__aegis_sync/mutate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
  } catch {
    // Offline or standalone build — fail silently without blocking local IndexedDB writes
  }
}
