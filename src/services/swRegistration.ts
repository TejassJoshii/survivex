export interface SwStatus {
  supported: boolean;
  registered: boolean;
  offlineReady: boolean;
  updateAvailable: boolean;
  error?: string;
}

type SwMessageCallback = () => void;

export async function registerServiceWorker(
  onTriggerSync?: SwMessageCallback,
  onStatusChange?: (status: SwStatus) => void
): Promise<SwStatus> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    const unsupported: SwStatus = {
      supported: false,
      registered: false,
      offlineReady: false,
      updateAvailable: false
    };
    onStatusChange?.(unsupported);
    return unsupported;
  }

  // In Vite dev mode, unregister stale service workers so HMR and UI edits always show immediately
  const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  if (isDev) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Ignore cleanup errors
    }
    const devStatus: SwStatus = {
      supported: true,
      registered: false,
      offlineReady: false,
      updateAvailable: false
    };
    onStatusChange?.(devStatus);
    return devStatus;
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'AEGIS_TRIGGER_SYNC') {
        onTriggerSync?.();
      }
    });

    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          onStatusChange?.({
            supported: true,
            registered: true,
            offlineReady: true,
            updateAvailable: true
          });
        }
      });
    });

    const status: SwStatus = {
      supported: true,
      registered: true,
      offlineReady: Boolean(registration.active || navigator.serviceWorker.controller),
      updateAvailable: false
    };
    onStatusChange?.(status);
    return status;
  } catch (error) {
    const failed: SwStatus = {
      supported: true,
      registered: false,
      offlineReady: false,
      updateAvailable: false,
      error: error instanceof Error ? error.message : 'Service worker registration failed'
    };
    onStatusChange?.(failed);
    return failed;
  }
}

export async function requestBackgroundSync(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const syncManager = (reg as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    }).sync;
    if (syncManager) {
      await syncManager.register('aegis-sync-incidents');
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
