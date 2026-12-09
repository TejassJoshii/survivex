import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { initializeMemberIntegrations } from '../integrations/registerMembers';
import { computeCommandCentreTelemetry, localSharedDb } from '../member2';

describe('Phase 2 | S.H.I.E.L.D. Emergency Command Centre & Resource Reallocation', () => {
  it('moves one resource between two incidents without double assignment and updates shortage warnings', async () => {
    const { criticalIncident, lowerPriorityIncidents } =
      await localSharedDb.simulateResourceShortageScenario();

    const [incidentsBefore, resourcesBefore] = await Promise.all([
      localSharedDb.listIncidents(),
      localSharedDb.listResources()
    ]);

    const telemetryBefore = computeCommandCentreTelemetry(incidentsBefore, resourcesBefore);
    expect(telemetryBefore.threatLevel).toBe('Critical');
    expect(
      telemetryBefore.shortageWarnings.some((w) => w.includes(criticalIncident.id))
    ).toBe(true);

    // Reallocate UNIT-AMB-04 from lower-priority incident to criticalIncident
    const reallocated = await localSharedDb.reallocateResourceTransaction(
      criticalIncident.id,
      'UNIT-AMB-04',
      'Laptop 2 • Responder Command'
    );

    expect(reallocated.targetIncident.assignedUnitId).toBe('UNIT-AMB-04');
    expect(reallocated.previousIncident).toBeDefined();
    expect(reallocated.previousIncident?.assignedUnitId).toBeUndefined();
    expect(reallocated.previousIncident?.rescueStatus).toBe('pending_dispatch');
    expect(reallocated.previousIncident?.wasDeallocatedFromUnit).toBe(
      'Cardiac & Trauma Ambulance 04'
    );

    // Verify no double assignment in resource pool or incidents
    const [incidentsAfter, resourcesAfter] = await Promise.all([
      localSharedDb.listIncidents(),
      localSharedDb.listResources()
    ]);

    const assignedToAmb = incidentsAfter.filter((i) => i.assignedUnitId === 'UNIT-AMB-04');
    expect(assignedToAmb).toHaveLength(1);
    expect(assignedToAmb[0].id).toBe(criticalIncident.id);

    const ambUnit = resourcesAfter.find((r) => r.id === 'UNIT-AMB-04');
    expect(ambUnit?.assignedIncidentId).toBe(criticalIncident.id);

    // Command Centre updates shortage warning for the displaced lower-priority incident
    const telemetryAfter = computeCommandCentreTelemetry(incidentsAfter, resourcesAfter);
    const displacedId = lowerPriorityIncidents[0].id;
    expect(
      telemetryAfter.shortageWarnings.some((w) => w.includes(displacedId))
    ).toBe(true);
  });

  it('demonstrates shortage simulation, unavailable units view, and UI reallocation on Responder Command', async () => {
    initializeMemberIntegrations();
    window.history.replaceState(null, '', '/?station=responder');
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByTestId('shield-command-centre')).toBeInTheDocument();
    expect(screen.getByTestId('global-threat-level')).toHaveTextContent('Normal');

    // Trigger Phase 2 shortage scenario
    await user.click(screen.getByTestId('simulate-shortage-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('global-threat-level')).toHaveTextContent('Critical');
    });
    expect(await screen.findByTestId('shortage-warnings-panel')).toBeInTheDocument();
    expect(await screen.findByTestId('unavailable-resources-list')).toBeInTheDocument();

    // Reallocate UNIT-AMB-04 from lower-priority incident to selected critical incident
    await user.click(screen.getByTestId('reallocate-btn-UNIT-AMB-04'));

    await waitFor(() => {
      expect(screen.getByTestId('command-action-success')).toHaveTextContent(/Reallocated/i);
    });
    expect(screen.getByTestId('shortage-warnings-panel')).toHaveTextContent(/left without a resource/i);
  });
});
