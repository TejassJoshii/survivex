import type { Incident, LocationReading } from '../shared/contracts';
import { idbStore } from './idbStore';

const DEVICE_ID_KEY = 'originDeviceId';
const LAST_LOCATION_KEY = 'lastKnownLocation';

let simulatedOfflineMode = false;

export function setSimulatedOfflineMode(enabled: boolean): void {
  simulatedOfflineMode = enabled;
}

export function isEffectiveOnline(): boolean {
  if (simulatedOfflineMode) return false;
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  }
  const randomPart = Math.random().toString(36).slice(2, 10).toUpperCase();
  return `${prefix}-${randomPart}`;
}

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await idbStore.getMeta<string>(DEVICE_ID_KEY);
  if (existing) return existing;
  const created = generateId('DEV');
  await idbStore.setMeta(DEVICE_ID_KEY, created);
  return created;
}

export async function getCachedLocation(): Promise<LocationReading | undefined> {
  return idbStore.getMeta<LocationReading>(LAST_LOCATION_KEY);
}

export async function cacheLocation(location: LocationReading): Promise<void> {
  if (location.lat !== null && location.lng !== null) {
    await idbStore.setMeta(LAST_LOCATION_KEY, location);
  }
}

/**
 * Automatically captures GPS location without ever blocking SOS creation.
 * Falls back to last cached IndexedDB location or an 'unavailable' reading.
 */
export async function captureBestLocation(options?: {
  lowPowerMode?: boolean;
  timeoutMs?: number;
}): Promise<LocationReading> {
  const now = new Date().toISOString();
  const cached = await getCachedLocation();

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return (
      cached ?? {
        lat: null,
        lng: null,
        accuracyMeters: null,
        capturedAt: now,
        source: 'unavailable'
      }
    );
  }

  const timeoutMs = options?.timeoutMs ?? (options?.lowPowerMode ? 2500 : 4500);

  return new Promise<LocationReading>((resolve) => {
    let settled = false;
    const safetyTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(
        cached
          ? { ...cached, capturedAt: now, source: 'cached' }
          : {
              lat: null,
              lng: null,
              accuracyMeters: null,
              capturedAt: now,
              source: 'unavailable'
            }
      );
    }, timeoutMs);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        const reading: LocationReading = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy),
          capturedAt: new Date(pos.timestamp || Date.now()).toISOString(),
          source: 'gps'
        };
        await cacheLocation(reading);
        resolve(reading);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        resolve(
          cached
            ? { ...cached, capturedAt: now, source: 'cached' }
            : {
                lat: null,
                lng: null,
                accuracyMeters: null,
                capturedAt: now,
                source: 'unavailable'
              }
        );
      },
      {
        enableHighAccuracy: !options?.lowPowerMode,
        timeout: timeoutMs,
        maximumAge: options?.lowPowerMode ? 120000 : 30000
      }
    );
  });
}

/**
 * Formats a compact SMS-ready payload for cellular-only fallback when data is down.
 */
export function formatSmsPayload(incident: Incident): string {
  const coords =
    incident.location.lat !== null && incident.location.lng !== null
      ? `${incident.location.lat.toFixed(5)},${incident.location.lng.toFixed(5)}`
      : 'NO_GPS';
  const indicators = incident.lifeguardTriage?.indicators.slice(0, 3).join(',') || 'NONE';
  const note = (incident.description || incident.voiceTranscript || '')
    .replace(/[|\n\r]/g, ' ')
    .trim()
    .slice(0, 60);

  return [
    'AEGIS_SOS',
    incident.id,
    incident.category.toUpperCase(),
    `SEV:${incident.severityScore}/10`,
    coords,
    incident.createdAt,
    incident.isSilent ? 'SILENT' : 'ACTIVE',
    `IND:${indicators}`,
    note || 'NO_NOTE'
  ].join('|');
}

export function buildSmsFallbackUri(incident: Incident, gatewayNumber = '112'): string {
  const body = encodeURIComponent(formatSmsPayload(incident));
  return `sms:${gatewayNumber}?body=${body}`;
}

/**
 * Emits non-blocking haptic + subtle Web Audio confirmation unless Silent SOS or Low-Power mode is active.
 */
export function triggerEmergencyFeedback(options: {
  isSilent: boolean;
  lowPowerMode: boolean;
}): void {
  if (options.isSilent) return;

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(options.lowPowerMode ? [120] : [180, 80, 240]);
    } catch {
      // Ignore vibration permission errors
    }
  }

  if (options.lowPowerMode || typeof window === 'undefined') return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Audio playback may be blocked in headless or locked browsers
  }
}
