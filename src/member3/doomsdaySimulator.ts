import { generateId } from '../services/deviceContext';
import type {
  CommandDataService,
  DoomsdayEventType,
  Incident,
  ShelterGridService
} from '../shared/contracts';

export interface DoomsdayActionSummary {
  event: DoomsdayEventType;
  label: string;
  affectedModules: string[];
  details: string;
}

export async function triggerDoomsdayEvent(params: {
  event: DoomsdayEventType;
  commandService: CommandDataService;
  gridService: ShelterGridService;
  setSimulatedBlackout: (enabled: boolean) => void;
}): Promise<DoomsdayActionSummary> {
  const { event, commandService, gridService, setSimulatedBlackout } = params;
  const now = new Date().toISOString();

  const submitSimIncident = async (partial: Partial<Incident>): Promise<Incident> => {
    const base: Incident = {
      id: generateId('SIM'),
      createdAt: now,
      updatedAt: now,
      category: 'other',
      severity: 'critical',
      severityScore: 9,
      isSilent: false,
      location: {
        lat: 18.5245,
        lng: 73.8415,
        accuracyMeters: 15,
        capturedAt: now,
        source: 'manual'
      },
      deliveryState: 'delivered_to_server',
      rescueStatus: 'pending_dispatch',
      sourceChannel: 'citizen_portal',
      originDeviceId: 'DOOMSDAY-SIM',
      syncAttempts: 0,
      ...partial
    };
    return commandService.submitIncident(base);
  };

  switch (event) {
    case 'earthquake': {
      const inc = await submitSimIncident({
        category: 'earthquake',
        severity: 'critical',
        severityScore: 9,
        peopleCount: 12,
        injuredCount: 4,
        description: '[SIMULATED] 6.2M aftershock near Kasba Peth; structural cracks reported',
        location: { lat: 18.521, lng: 73.855, accuracyMeters: 10, capturedAt: now, source: 'manual' }
      });
      await gridService.addHazard({
        name: '[SIMULATED] Seismic Crack Zone (Kasba)',
        type: 'earthquake',
        severity: 'critical',
        lat: 18.521,
        lng: 73.855,
        radiusMeters: 350,
        active: true,
        isSimulated: true,
        description: 'Simulated seismic zone blocking Kasba–Shivajinagar link'
      });
      await gridService.toggleRoadBlock('EDGE-SHIV-KASBA', true, '[SIMULATED] Seismic fissure');
      await commandService.publishBroadcast({
        title: '[SIMULATED] Earthquake Alert',
        message: 'Evacuate cracked buildings via stairs. SafeRoute updated to avoid Kasba link.',
        severity: 'critical',
        targetCategories: ['earthquake', 'trapped'],
        createdBy: 'Doomsday Simulator'
      });
      return {
        event,
        label: 'Earthquake Triggered',
        affectedModules: ['Member 2 Command', 'Member 3 Map & SafeRoute', 'Member 1 Citizen Banner'],
        details: `Created ${inc.id}, added seismic hazard, blocked EDGE-SHIV-KASBA, published broadcast.`
      };
    }

    case 'fire': {
      const inc = await submitSimIncident({
        category: 'fire',
        severity: 'critical',
        severityScore: 9,
        peopleCount: 6,
        injuredCount: 2,
        description: '[SIMULATED] Transformer & warehouse fire near Camp corridor',
        location: { lat: 18.518, lng: 73.868, accuracyMeters: 15, capturedAt: now, source: 'manual' }
      });
      await gridService.addHazard({
        name: '[SIMULATED] Industrial Fire Plume',
        type: 'fire',
        severity: 'critical',
        lat: 18.518,
        lng: 73.868,
        radiusMeters: 320,
        active: true,
        isSimulated: true,
        description: 'Simulated toxic smoke & thermal perimeter'
      });
      await gridService.toggleRoadBlock('EDGE-KASBA-CAMP', true, '[SIMULATED] Active fire perimeter');
      await commandService.publishBroadcast({
        title: '[SIMULATED] Fire Hazard Perimeter',
        message: 'Avoid Kasba–Camp road. Fire units routed via Sangam Bridge.',
        severity: 'critical',
        targetCategories: ['fire'],
        createdBy: 'Doomsday Simulator'
      });
      return {
        event,
        label: 'Fire Outbreak Triggered',
        affectedModules: ['Member 2 Command', 'Member 3 SafeRoute', 'Member 1 Citizen Banner'],
        details: `Created ${inc.id}, added fire perimeter, blocked EDGE-KASBA-CAMP.`
      };
    }

    case 'flood': {
      const inc = await submitSimIncident({
        category: 'flood',
        severity: 'critical',
        severityScore: 8,
        peopleCount: 5,
        description: '[SIMULATED] Dam release surge flooding Mutha bridge approaches',
        location: { lat: 18.52, lng: 73.848, accuracyMeters: 15, capturedAt: now, source: 'manual' }
      });
      await gridService.addHazard({
        name: '[SIMULATED] Flash Flood Surge',
        type: 'flood',
        severity: 'critical',
        lat: 18.52,
        lng: 73.848,
        radiusMeters: 400,
        active: true,
        isSimulated: true,
        description: 'Simulated flash flood submerging low-lying crossings'
      });
      await gridService.toggleRoadBlock('EDGE-KASBA-DECCAN', true, '[SIMULATED] Submerged bridge');
      await commandService.publishBroadcast({
        title: '[SIMULATED] Flash Flood Surge',
        message: 'River bridge submerged. Seek elevated shelters (Deccan / Kothrud).',
        severity: 'critical',
        targetCategories: ['flood'],
        createdBy: 'Doomsday Simulator'
      });
      return {
        event,
        label: 'Flash Flood Triggered',
        affectedModules: ['Member 2 Command', 'Member 3 SafeRoute & Shelters', 'Member 1 Portal'],
        details: `Created ${inc.id}, added flood hazard, blocked EDGE-KASBA-DECCAN.`
      };
    }

    case 'building_collapse': {
      const inc = await submitSimIncident({
        category: 'trapped',
        severity: 'critical',
        severityScore: 10,
        trapped: true,
        peopleCount: 5,
        injuredCount: 3,
        description: '[SIMULATED] Multi-story stairwell collapse at FC Road Junction',
        location: { lat: 18.5245, lng: 73.8415, accuracyMeters: 10, capturedAt: now, source: 'manual' },
        lifeguardTriage: {
          assessmentId: generateId('LG-SIM'),
          scenarioId: 'trapped_debris',
          scenarioTitle: '[SIMULATED] Trapped Under Debris',
          language: 'en',
          severityScore: 10,
          severityLevel: 'critical',
          indicators: ['crush_syndrome_risk', 'secondary_explosion_hazard'],
          yesNoAnswers: { limb_pinned: true, gas_smell: true },
          recommendedEquipment: ['heavy_urban_search_rescue_jacks', 'gas_detector_hazmat_team'],
          guidanceStepsCount: 3,
          assessedAt: now
        }
      });
      return {
        event,
        label: 'Building Collapse Triggered',
        affectedModules: ['Member 2 P1 Queue & USAR Auto-Triage', 'Member 3 Map'],
        details: `Created P1 trapped incident ${inc.id} with LifeGuard crush_syndrome_risk indicators.`
      };
    }

    case 'road_blockage': {
      await gridService.toggleRoadBlock(
        'EDGE-SHIV-FC',
        true,
        '[SIMULATED] Overpass debris blockage'
      );
      return {
        event,
        label: 'Road Blockage Triggered',
        affectedModules: ['Member 3 SafeRoute A* Pathfinder', 'Member 1 Shelter Route'],
        details: 'Blocked EDGE-SHIV-FC; SafeRoute recalculates evacuation paths around FC Road.'
      };
    }

    case 'shelter_overload': {
      await gridService.updateShelterStatus('SHL-PUNE-01', 'full');
      return {
        event,
        label: 'Shelter Overload Triggered',
        affectedModules: ['Member 3 ShelterGrid', 'Member 1 Shelter Recommendations'],
        details: 'SHL-PUNE-01 marked FULL (0 beds); recommendations shift to alternate open hubs.'
      };
    }

    case 'resource_failure': {
      await commandService.setResourceStatus('UNIT-AMB-04', 'maintenance');
      await gridService.updateInventory('SHL-PUNE-02', {
        fuelLiters: 18,
        waterLiters: 120
      });
      return {
        event,
        label: 'Resource Failure Triggered',
        affectedModules: ['Member 2 Fleet Resources', 'Member 3 Survival Countdown'],
        details:
          'UNIT-AMB-04 moved to maintenance; SHL-PUNE-02 fuel/water dropped below resupply threshold.'
      };
    }

    case 'resource_shortage': {
      const sim = await commandService.simulateResourceShortageScenario();
      return {
        event,
        label: 'Resource Shortage (Phase 2)',
        affectedModules: [
          'S.H.I.E.L.D. Command Centre',
          'Member 2 Emergency Reallocation',
          'Member 1 Rescue Tracker'
        ],
        details: `Assigned medical/USAR units to ${sim.lowerPriorityIncidents.length} lower-priority incidents, then triggered critical ${sim.criticalIncident.id} with 0 free matching units.`
      };
    }

    case 'network_blackout': {
      setSimulatedBlackout(true);
      await submitSimIncident({
        category: 'other',
        severity: 'high',
        severityScore: 7,
        description: '[SIMULATED] Citizen SOS queued during network blackout test',
        deliveryState: 'queued_offline',
        sourceChannel: 'blackout_qr_relay'
      });
      return {
        event,
        label: 'Network Blackout Active',
        affectedModules: ['Member 1 Blackout Protocol', 'Member 2 Offline Queue', 'Member 3 Offline Map'],
        details:
          'Simulated network blackout enabled: Citizen Portal runs offline, SafeRoute uses cached RoadGraph, offline SOS stays queued_offline.'
      };
    }
  }
}
