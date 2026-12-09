import { describe, expect, it, vi } from 'vitest';
import {
  defaultMember2LocalAdapter,
  registerMember2Transport
} from '../services/member2Bridge';
import type { Incident, LifeGuardTriagePayload } from '../shared/contracts';

function makeIncident(overrides?: Partial<Incident>): Incident {
  return {
    id: 'INC-TEST-001',
    createdAt: '2026-12-09T05:00:00.000Z',
    updatedAt: '2026-12-09T05:00:00.000Z',
    category: 'trapped',
    severity: 'high',
    severityScore: 7,
    isSilent: false,
    location: {
      lat: 18.5204,
      lng: 73.8567,
      accuracyMeters: 15,
      capturedAt: '2026-12-09T05:00:00.000Z',
      source: 'gps'
    },
    deliveryState: 'queued_offline',
    rescueStatus: 'pending_dispatch',
    sourceChannel: 'citizen_portal',
    originDeviceId: 'DEV-TEST-01',
    syncAttempts: 0,
    ...overrides
  };
}

describe('Member 2 Shared Data Layer & Offline Honesty', () => {
  it('never marks an offline SOS as delivered and preserves it in syncQueue', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    const saved = await defaultMember2LocalAdapter.submitIncident(makeIncident());
    expect(saved.deliveryState).toBe('queued_offline');
    expect(saved.deliveryState).not.toBe('delivered_to_server');

    const queue = await defaultMember2LocalAdapter.getSyncQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].incidentId).toBe('INC-TEST-001');
    expect(queue[0].status).toBe('pending');
  });

  it('does not falsely claim delivery online if remote transport has not acknowledged', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    registerMember2Transport(null);

    const saved = await defaultMember2LocalAdapter.submitIncident(makeIncident());
    expect(saved.deliveryState).toBe('queued_offline');
  });

  it('escalates incident severity when LifeGuard AI triage is attached', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await defaultMember2LocalAdapter.submitIncident(makeIncident({ severityScore: 6, severity: 'high' }));

    const triage: LifeGuardTriagePayload = {
      assessmentId: 'LG-100',
      scenarioId: 'trapped_debris',
      scenarioTitle: 'Trapped Under Debris',
      language: 'en',
      severityScore: 9,
      severityLevel: 'critical',
      indicators: ['crush_syndrome_risk', 'secondary_explosion_hazard'],
      yesNoAnswers: { limb_pinned: true, gas_smell: true },
      recommendedEquipment: ['heavy_urban_search_rescue_jacks'],
      guidanceStepsCount: 3,
      assessedAt: '2026-12-09T05:02:00.000Z'
    };

    const updated = await defaultMember2LocalAdapter.attachLifeGuardTriage('INC-TEST-001', triage);
    expect(updated.severityScore).toBe(9);
    expect(updated.severity).toBe('critical');
    expect(updated.lifeguardTriage?.indicators).toContain('crush_syndrome_risk');
    expect(updated.deliveryState).toBe('queued_offline');

    const queue = await defaultMember2LocalAdapter.getSyncQueue();
    expect(queue.some((item) => item.operation === 'escalate_triage')).toBe(true);
  });

  it('flushes offline queue and updates responder ETA once connectivity & ACK succeed', async () => {
    const onlineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await defaultMember2LocalAdapter.submitIncident(makeIncident());

    onlineSpy.mockReturnValue(true);
    registerMember2Transport({
      async sendSyncItem() {
        return {
          acknowledged: true,
          responderAssignedUnit: 'NDRF-UNIT-7',
          responderEtaMinutes: 11,
          responderNotes: 'Hydraulic rescue en route',
          rescueStatus: 'en_route'
        };
      }
    });

    const result = await defaultMember2LocalAdapter.flushSyncQueue();
    expect(result.offlineBlocked).toBe(false);
    expect(result.succeeded).toBe(1);

    const refreshed = await defaultMember2LocalAdapter.getIncidentById('INC-TEST-001');
    expect(refreshed?.deliveryState).toBe('acknowledged_by_responder');
    expect(refreshed?.assignedUnit).toBe('NDRF-UNIT-7');
    expect(refreshed?.responderEtaMinutes).toBe(11);
    expect(refreshed?.rescueStatus).toBe('en_route');

    const remainingQueue = await defaultMember2LocalAdapter.getSyncQueue();
    expect(remainingQueue).toHaveLength(0);
  });
});
