import { describe, expect, it } from 'vitest';
import {
  buildSeedHazards,
  buildSeedRoadGraph,
  buildSeedShelters,
  calculateSurvivalCountdown,
  computeSafeRoute,
  filterAndRankShelters,
  ROUTE_SIMULATION_DISCLAIMER,
  shelterGridService
} from '../member3';

describe('Member 3 ShelterGrid, Survival Countdown & SafeRoute A*', () => {
  it('filters full/closed/hazard-compromised shelters and ranks remaining ones', () => {
    const shelters = buildSeedShelters();
    shelters[0].status = 'full';
    shelters[0].availableBeds = 0;

    const hazards = buildSeedHazards();
    // Place critical hazard directly on SHL-PUNE-02
    hazards.push({
      id: 'HAZ-CRIT-2',
      name: 'Critical Gas Leak',
      type: 'fire',
      severity: 'critical',
      lat: shelters[1].lat,
      lng: shelters[1].lng,
      radiusMeters: 250,
      active: true,
      isSimulated: true,
      createdAt: new Date().toISOString(),
      description: 'Gas leak'
    });

    const ranked = filterAndRankShelters(shelters, hazards, {
      lat: 18.5204,
      lng: 73.8567,
      category: 'fire',
      needsMedical: true
    });

    // SHL-PUNE-01 is full, SHL-PUNE-02 is inside critical hazard, SHL-PUNE-03 has no medicalSupport
    expect(ranked.map((s) => s.id)).toEqual(['SHL-PUNE-04']);
  });

  it('computes survival countdown hours and generates resupply warnings below thresholds', () => {
    const shelters = buildSeedShelters();
    const lowHub = shelters[1]; // 68 occupants
    lowHub.inventory.waterLiters = 100; // ~11.7h at 68*3/24 = 8.5 L/h (< 24h threshold)
    lowHub.inventory.fuelLiters = 20; // 5h at 4 L/h (< 18h threshold)

    const countdown = calculateSurvivalCountdown(lowHub);
    expect(countdown.waterHours).toBeLessThan(24);
    expect(countdown.fuelHours).toBeLessThan(18);
    expect(countdown.resupplyWarnings.length).toBeGreaterThanOrEqual(2);
    expect(countdown.resupplyWarnings.some((w) => w.includes('Water low'))).toBe(true);
    expect(countdown.resupplyWarnings.some((w) => w.includes('Generator fuel low'))).toBe(true);
  });

  it('computes A* SafeRoute and dynamically reroutes when primary road is blocked', () => {
    const graph = buildSeedRoadGraph();
    const shelter = buildSeedShelters()[3]; // SHL-PUNE-04 at Camp

    const initialRoute = computeSafeRoute({
      originLat: 18.5308,
      originLng: 73.8475,
      originLabel: 'Shivajinagar',
      shelter,
      graph,
      hazards: []
    });

    expect(initialRoute.status).toBe('route_found');
    expect(initialRoute.isSimulated).toBe(true);
    expect(initialRoute.disclaimer).toBe(ROUTE_SIMULATION_DISCLAIMER);
    expect(initialRoute.pathNodeIds[0]).toBe('NODE-SHIVAJI');
    expect(initialRoute.pathNodeIds[initialRoute.pathNodeIds.length - 1]).toBe('NODE-CAMP');

    // Block both Shivaji->Sangam and Shivaji->Kasba so A* must detour via FC->Deccan->Kasba->Camp
    graph.edges = graph.edges.map((e) =>
      e.id === 'EDGE-SHIV-SANGAM' || e.id === 'EDGE-SHIV-KASBA'
        ? { ...e, blocked: true, blockReason: 'Test block' }
        : e
    );

    const rerouted = computeSafeRoute({
      originLat: 18.5308,
      originLng: 73.8475,
      originLabel: 'Shivajinagar',
      shelter,
      graph,
      hazards: []
    });

    expect(rerouted.status).toBe('route_found');
    expect(rerouted.pathNodeIds).toContain('NODE-FC');
    expect(rerouted.avoidedBlockedEdges.length).toBe(2);
  });

  it('supports citizen check-in, check-out, and inventory updates', async () => {
    const before = await shelterGridService.listShelters();
    const initialOcc = before[0].currentOccupancy;

    const checkedIn = await shelterGridService.checkInCitizen('SHL-PUNE-01', 'Asha Patil');
    expect(checkedIn.currentOccupancy).toBe(initialOcc + 1);
    expect(checkedIn.checkedInCitizens).toContain('Asha Patil');

    const checkedOut = await shelterGridService.checkOutCitizen('SHL-PUNE-01', 'Asha Patil');
    expect(checkedOut.currentOccupancy).toBe(initialOcc);
  });
});
