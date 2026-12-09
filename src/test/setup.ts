import '@testing-library/jest-dom';
import 'fake-indexeddb/auto';
import { beforeEach, vi } from 'vitest';
import { clearCommandStoreForTests } from '../member2/localSharedDb';
import { clearGridStoreForTests } from '../member3/shelterGridStore';
import { setSimulatedOfflineMode } from '../services/deviceContext';
import { idbStore } from '../services/idbStore';
import {
  registerMember2Service,
  registerMember2Transport
} from '../services/member2Bridge';
import { registerMember3Service } from '../services/member3Bridge';

// Mock html5-qrcode in jsdom
vi.mock('html5-qrcode', () => ({
  Html5Qrcode: vi.fn().mockImplementation(() => ({
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn()
  }))
}));

// Mock ResizeObserver for Recharts ResponsiveContainer in jsdom
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

beforeEach(async () => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  setSimulatedOfflineMode(false);
  registerMember2Service(null);
  registerMember2Transport(null);
  registerMember3Service(null);
  await idbStore.clearAllForTests();
  await clearCommandStoreForTests();
  await clearGridStoreForTests();

  Object.defineProperty(window.navigator, 'vibrate', {
    configurable: true,
    value: vi.fn()
  });

  Object.defineProperty(window.navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: vi.fn((success) =>
        success({
          coords: {
            latitude: 18.5204,
            longitude: 73.8567,
            accuracy: 12
          },
          timestamp: Date.now()
        })
      )
    }
  });
});
