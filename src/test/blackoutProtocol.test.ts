import { describe, expect, it } from 'vitest';
import { decodeBlackoutPacket, encodeBlackoutPacket } from '../services/blackoutProtocol';
import type { Incident } from '../shared/contracts';

const sampleIncident: Incident = {
  id: 'INC-BLK-99',
  createdAt: '2026-12-09T06:15:00.000Z',
  updatedAt: '2026-12-09T06:16:00.000Z',
  category: 'earthquake',
  severity: 'critical',
  severityScore: 9,
  isSilent: true,
  location: {
    lat: 18.52461,
    lng: 73.87862,
    accuracyMeters: 10,
    capturedAt: '2026-12-09T06:15:00.000Z',
    source: 'gps'
  },
  description: '3rd floor stairwell blocked',
  deliveryState: 'queued_offline',
  rescueStatus: 'pending_dispatch',
  lifeguardTriage: {
    assessmentId: 'LG-99',
    scenarioId: 'earthquake_collapse',
    scenarioTitle: 'Earthquake',
    language: 'mr',
    severityScore: 9,
    severityLevel: 'critical',
    indicators: ['structural_collapse_risk', 'non_ambulatory_casualty'],
    yesNoAnswers: { structure_cracked: true },
    recommendedEquipment: ['stretcher_and_trauma_kit'],
    guidanceStepsCount: 2,
    assessedAt: '2026-12-09T06:16:00.000Z'
  },
  sourceChannel: 'citizen_portal',
  originDeviceId: 'DEV-ORIGIN-1',
  syncAttempts: 0
};

describe('Client-Side Blackout Protocol QR Codec', () => {
  it('round-trips SOS incident and LifeGuard indicators cleanly', () => {
    const encoded = encodeBlackoutPacket(sampleIncident);
    expect(encoded.startsWith('AEGIS1:')).toBe(true);
    expect(encoded.length).toBeLessThan(380);

    const decoded = decodeBlackoutPacket(encoded);
    expect(decoded.id).toBe('INC-BLK-99');
    expect(decoded.category).toBe('earthquake');
    expect(decoded.severityScore).toBe(9);
    expect(decoded.isSilent).toBe(true);
    expect(decoded.location.lat).toBeCloseTo(18.52461, 5);
    expect(decoded.location.lng).toBeCloseTo(73.87862, 5);
    expect(decoded.originDeviceId).toBe('DEV-ORIGIN-1');
    expect(decoded.sourceChannel).toBe('blackout_qr_relay');
    expect(decoded.deliveryState).toBe('queued_offline');
    expect(decoded.lifeguardTriage?.indicators).toEqual([
      'structural_collapse_risk',
      'non_ambulatory_casualty'
    ]);
  });

  it('rejects tampered or corrupted QR packets via checksum validation', () => {
    const encoded = encodeBlackoutPacket(sampleIncident);
    const tampered = encoded.replace('"s":9', '"s":1');
    expect(() => decodeBlackoutPacket(tampered)).toThrow(/checksum mismatch/i);
    expect(() => decodeBlackoutPacket('RANDOM_TEXT')).toThrow(/Invalid Blackout QR format/i);
  });
});
