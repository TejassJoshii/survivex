import type {
  EmergencyCategory,
  Incident,
  SeverityLevel
} from '../shared/contracts';
import { scoreToSeverityLevel } from './lifeguardEngine';

export interface CompactBlackoutPayload {
  v: 1;
  id: string;
  c: EmergencyCategory;
  s: number;
  si: 0 | 1;
  lat: number | null;
  lng: number | null;
  t: string;
  dev: string;
  ind: string[];
  d?: string;
  chk: string;
}

const VALID_CATEGORIES = new Set<EmergencyCategory>([
  'medical',
  'trapped',
  'fire',
  'flood',
  'earthquake',
  'violence',
  'supplies',
  'other'
]);

function computeChecksum(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

function canonicalCoreString(p: Omit<CompactBlackoutPayload, 'chk'>): string {
  return JSON.stringify([
    p.v,
    p.id,
    p.c,
    p.s,
    p.si,
    p.lat,
    p.lng,
    p.t,
    p.dev,
    p.ind,
    p.d ?? ''
  ]);
}

/**
 * Encodes an active Incident (with optional LifeGuard indicators) into a compact,
 * checksum-verified QR string for peer-to-peer Blackout Protocol relay.
 */
export function encodeBlackoutPacket(incident: Incident): string {
  const core: Omit<CompactBlackoutPayload, 'chk'> = {
    v: 1,
    id: incident.id,
    c: incident.category,
    s: Math.max(1, Math.min(10, Math.round(incident.severityScore))),
    si: incident.isSilent ? 1 : 0,
    lat:
      incident.location.lat !== null
        ? Number(incident.location.lat.toFixed(5))
        : null,
    lng:
      incident.location.lng !== null
        ? Number(incident.location.lng.toFixed(5))
        : null,
    t: incident.createdAt,
    dev: incident.originDeviceId,
    ind: (incident.lifeguardTriage?.indicators ?? []).slice(0, 4),
    d: (incident.description || incident.voiceTranscript || '')
      .trim()
      .slice(0, 90) || undefined
  };

  const chk = computeChecksum(canonicalCoreString(core));
  const full: CompactBlackoutPayload = { ...core, chk };
  return `AEGIS1:${JSON.stringify(full)}`;
}

/**
 * Decodes and validates a scanned Blackout Protocol QR string.
 * Reconstructed incidents are always marked 'queued_offline' until synced.
 */
export function decodeBlackoutPacket(rawQrText: string): Incident {
  const trimmed = rawQrText.trim();
  if (!trimmed.startsWith('AEGIS1:')) {
    throw new Error('Invalid Blackout QR format (expected AEGIS1: header)');
  }

  let parsed: CompactBlackoutPayload;
  try {
    parsed = JSON.parse(trimmed.slice('AEGIS1:'.length)) as CompactBlackoutPayload;
  } catch {
    throw new Error('Corrupted Blackout QR JSON payload');
  }

  if (parsed.v !== 1 || !parsed.id || !parsed.t || !parsed.dev) {
    throw new Error('Incomplete Blackout QR packet fields');
  }

  if (!VALID_CATEGORIES.has(parsed.c)) {
    throw new Error(`Unsupported emergency category in QR packet: ${String(parsed.c)}`);
  }

  const core: Omit<CompactBlackoutPayload, 'chk'> = {
    v: parsed.v,
    id: parsed.id,
    c: parsed.c,
    s: parsed.s,
    si: parsed.si,
    lat: parsed.lat,
    lng: parsed.lng,
    t: parsed.t,
    dev: parsed.dev,
    ind: Array.isArray(parsed.ind) ? parsed.ind : [],
    d: parsed.d
  };

  const expectedChk = computeChecksum(canonicalCoreString(core));
  if (parsed.chk !== expectedChk) {
    throw new Error('Blackout QR checksum mismatch — scan may be incomplete or tampered');
  }

  const severityScore = Math.max(1, Math.min(10, Number(parsed.s) || 5));
  const severity: SeverityLevel = scoreToSeverityLevel(severityScore);
  const now = new Date().toISOString();

  return {
    id: parsed.id,
    createdAt: parsed.t,
    updatedAt: now,
    category: parsed.c,
    severity,
    severityScore,
    isSilent: parsed.si === 1,
    location: {
      lat: typeof parsed.lat === 'number' ? parsed.lat : null,
      lng: typeof parsed.lng === 'number' ? parsed.lng : null,
      accuracyMeters: null,
      capturedAt: parsed.t,
      source: typeof parsed.lat === 'number' && typeof parsed.lng === 'number' ? 'cached' : 'unavailable'
    },
    description: parsed.d,
    deliveryState: 'queued_offline',
    rescueStatus: 'pending_dispatch',
    lifeguardTriage:
      core.ind.length > 0
        ? {
            assessmentId: `QR-${parsed.id}`,
            scenarioId: 'blackout_relayed_triage',
            scenarioTitle: 'Relayed LifeGuard Indicators',
            language: 'en',
            severityScore,
            severityLevel: severity,
            indicators: core.ind,
            yesNoAnswers: {},
            recommendedEquipment: [],
            guidanceStepsCount: 0,
            assessedAt: parsed.t
          }
        : undefined,
    sourceChannel: 'blackout_qr_relay',
    originDeviceId: parsed.dev,
    syncAttempts: 0
  };
}
