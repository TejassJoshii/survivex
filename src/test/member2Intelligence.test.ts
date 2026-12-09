import { describe, expect, it } from 'vitest';
import {
  computeTriageRecommendation,
  detectDuplicateIncidents,
  evaluateDelayAlerts,
  localSharedDb,
  mergeIncidentWithConflictResolution,
  SEED_RESOURCES
} from '../member2';
import type { Incident } from '../shared/contracts';

function makeIncident(id: string, overrides?: Partial<Incident>): Incident {
  return {
    id,
    createdAt: '2026-12-09T05:00:00.000Z',
    updatedAt: '2026-12-09T05:00:00.000Z',
    category: 'trapped',
    severity: 'high',
    severityScore: 7,
    isSilent: false,
    location: {
      lat: 18.521,
      lng: 73.855,
      accuracyMeters: 10,
      capturedAt: '2026-12-09T05:00:00.000Z',
      source: 'gps'
    },
    deliveryState: 'delivered_to_server',
    rescueStatus: 'pending_dispatch',
    sourceChannel: 'citizen_portal',
    originDeviceId: 'DEV-1',
    syncAttempts: 1,
    ...overrides
  };
}

describe('Member 2 Intelligence Engine & Transactional Sync', () => {
  it('computes rule-based P1 auto-triage and ranks capability-matched resources by distance', () => {
    const trappedIncident = makeIncident('INC-INT-1', {
      category: 'trapped',
      trapped: true,
      severityScore: 7,
      lifeguardTriage: {
        assessmentId: 'LG-1',
        scenarioId: 'trapped_debris',
        scenarioTitle: 'Trapped Under Debris',
        language: 'en',
        severityScore: 9,
        severityLevel: 'critical',
        indicators: ['crush_syndrome_risk'],
        yesNoAnswers: { limb_pinned: true },
        recommendedEquipment: ['heavy_urban_search_rescue_jacks', 'oxygen_and_respirators'],
        guidanceStepsCount: 3,
        assessedAt: '2026-12-09T05:01:00.000Z'
      }
    });

    const triage = computeTriageRecommendation(trappedIncident, [trappedIncident], SEED_RESOURCES);
    expect(triage.priority).toBe('P1_CRITICAL');
    expect(triage.autoSeverityScore).toBeGreaterThanOrEqual(8);
    expect(triage.reasons.some((r) => r.includes('crush_syndrome_risk'))).toBe(true);
    expect(triage.recommendedResources[0].resourceId).toBe('UNIT-USAR-01');
    expect(triage.recommendedResources[0].matchedCapabilities).toContain(
      'heavy_urban_search_rescue_jacks'
    );
  });

  it('detects spatial/temporal duplicate incidents and evaluates SLA delay alerts', () => {
    const t0 = new Date('2026-12-09T05:00:00.000Z');
    const t5 = new Date('2026-12-09T05:04:00.000Z');
    const now = new Date('2026-12-09T05:14:00.000Z').getTime();

    const first = makeIncident('INC-A', { createdAt: t0.toISOString(), severityScore: 9 });
    const nearby = makeIncident('INC-B', {
      createdAt: t5.toISOString(),
      location: {
        lat: 18.5214,
        lng: 73.8553,
        accuracyMeters: 15,
        capturedAt: t5.toISOString(),
        source: 'gps'
      }
    });

    const duplicates = detectDuplicateIncidents([first, nearby]);
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0].primaryIncidentId).toBe('INC-A');
    expect(duplicates[0].duplicateIncidentId).toBe('INC-B');
    expect(duplicates[0].distanceMeters).toBeLessThan(150);

    const delays = evaluateDelayAlerts([first], now);
    expect(delays).toHaveLength(1);
    expect(delays[0].incidentId).toBe('INC-A');
    expect(delays[0].severity).toBe('critical'); // 14m >= 2 * 5m SLA
  });

  it('prevents double-booking via transactional resource assignment and handles conflict merge', async () => {
    const inc1 = await localSharedDb.submitIncident(makeIncident('INC-TX-1'));
    const inc2 = await localSharedDb.submitIncident(makeIncident('INC-TX-2'));

    const [r1, r2] = await Promise.allSettled([
      localSharedDb.dispatchResourceTransaction(inc1.id, 'UNIT-USAR-01', 'Commander'),
      localSharedDb.dispatchResourceTransaction(inc2.id, 'UNIT-USAR-01', 'Commander')
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
    const rejected = [r1, r2].filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // Conflict merge preserves responder acknowledgment even if stale client update arrives
    const acked = await localSharedDb.getIncidentById(inc1.id);
    const merged = mergeIncidentWithConflictResolution(acked, {
      ...inc1,
      severityScore: 10,
      description: 'Updated offline note'
    });
    expect(merged.assignedUnitId).toBe('UNIT-USAR-01');
    expect(merged.severityScore).toBe(10);
    expect(merged.description).toBe('Updated offline note');
  });
});
