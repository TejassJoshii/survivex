import type {
  EmergencyBroadcast,
  Incident,
  ResourceUnit
} from '../shared/contracts';

export const SEED_RESOURCES: ResourceUnit[] = [
  {
    id: 'UNIT-USAR-01',
    name: 'NDRF Heavy USAR Alpha',
    type: 'usar_rescue',
    capabilities: [
      'heavy_urban_search_rescue_jacks',
      'structural_assessment_team',
      'hydraulic_cutter',
      'oxygen_and_respirators'
    ],
    supportedCategories: ['trapped', 'earthquake'],
    status: 'available',
    lat: 18.526,
    lng: 73.851,
    crewSize: 8,
    updatedAt: '2026-12-09T05:30:00.000Z',
    version: 1
  },
  {
    id: 'UNIT-AMB-04',
    name: 'Cardiac & Trauma Ambulance 04',
    type: 'ambulance',
    capabilities: [
      'tourniquet_and_hemostatic_gauze',
      'iv_fluid_resuscitation',
      'ecg_cardiac_ambulance',
      'stroke_priority_ambulance',
      'aed_defibrillator',
      'bag_valve_mask_oxygen'
    ],
    supportedCategories: ['medical', 'trapped', 'earthquake'],
    status: 'available',
    lat: 18.5215,
    lng: 73.854,
    crewSize: 3,
    updatedAt: '2026-12-09T05:30:00.000Z',
    version: 1
  },
  {
    id: 'UNIT-FIRE-02',
    name: 'Central Fire & Hazmat Ladder 02',
    type: 'fire_engine',
    capabilities: [
      'aerial_ladder_and_scba',
      'burn_airway_oxygen_kit',
      'gas_detector_hazmat_team',
      'utility_shutoff_fire_crew',
      'sterile_burn_dressings'
    ],
    supportedCategories: ['fire', 'trapped', 'earthquake'],
    status: 'available',
    lat: 18.515,
    lng: 73.848,
    crewSize: 6,
    updatedAt: '2026-12-09T05:30:00.000Z',
    version: 1
  },
  {
    id: 'UNIT-BOAT-03',
    name: 'Swift Water Boat Team 03',
    type: 'boat_team',
    capabilities: [
      'swift_water_rescue_boat',
      'insulated_rescue_gear',
      'thermal_foil_blankets'
    ],
    supportedCategories: ['flood'],
    status: 'available',
    lat: 18.512,
    lng: 73.839,
    crewSize: 4,
    updatedAt: '2026-12-09T05:30:00.000Z',
    version: 1
  },
  {
    id: 'UNIT-MED-05',
    name: 'Mobile Trauma & Spine Van 05',
    type: 'medical_van',
    capabilities: [
      'trauma_stabilization_kit',
      'cervical_collar_spine_board',
      'stretcher_and_trauma_kit',
      'airway_suction_benzodiazepine'
    ],
    supportedCategories: ['medical', 'violence', 'earthquake'],
    status: 'available',
    lat: 18.532,
    lng: 73.861,
    crewSize: 4,
    updatedAt: '2026-12-09T05:30:00.000Z',
    version: 1
  },
  {
    id: 'UNIT-SUP-06',
    name: 'Relief & Water Supply Convoy 06',
    type: 'supply_truck',
    capabilities: ['potable_water', 'emergency_rations', 'solar_chargers'],
    supportedCategories: ['supplies', 'other', 'flood'],
    status: 'available',
    lat: 18.508,
    lng: 73.815,
    crewSize: 2,
    updatedAt: '2026-12-09T05:30:00.000Z',
    version: 1
  }
];

export const SEED_BROADCASTS: EmergencyBroadcast[] = [
  {
    id: 'BC-DEMO-01',
    title: 'Riverbank Flash-Flood Advisory',
    message:
      'Avoid Mutha riverbank low-lying roads. Move to elevated Member 3 relief hubs if water rises.',
    severity: 'high',
    targetCategories: ['flood', 'trapped'],
    radiusKm: 8,
    createdBy: 'Command Lead Deshmukh',
    createdAt: '2026-12-09T05:45:00.000Z',
    active: true
  }
];

export function buildSeedIncidents(): Incident[] {
  const twelveMinAgo = new Date(Date.now() - 12 * 60 * 1000).toISOString();
  const sixMinAgo = new Date(Date.now() - 6 * 60 * 1000).toISOString();
  const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();

  return [
    {
      id: 'INC-DEMO-901',
      createdAt: twelveMinAgo,
      updatedAt: twelveMinAgo,
      category: 'trapped',
      severity: 'critical',
      severityScore: 9,
      priority: 'P1_CRITICAL',
      isSilent: false,
      trapped: true,
      peopleCount: 4,
      injuredCount: 2,
      description: 'Ground floor beam collapsed near Kasba Peth market; 2 pinned',
      location: {
        lat: 18.521,
        lng: 73.855,
        accuracyMeters: 12,
        capturedAt: twelveMinAgo,
        source: 'gps'
      },
      deliveryState: 'delivered_to_server',
      rescueStatus: 'pending_dispatch',
      lifeguardTriage: {
        assessmentId: 'LG-DEMO-1',
        scenarioId: 'trapped_debris',
        scenarioTitle: 'Trapped Under Debris / Collapse',
        language: 'en',
        severityScore: 9,
        severityLevel: 'critical',
        indicators: ['protocol_trapped_debris', 'crush_syndrome_risk', 'respiratory_dust_hazard'],
        yesNoAnswers: { limb_pinned: true, dust_breathing_hard: true, gas_smell: false },
        recommendedEquipment: ['heavy_urban_search_rescue_jacks', 'oxygen_and_respirators'],
        guidanceStepsCount: 3,
        assessedAt: twelveMinAgo
      },
      sourceChannel: 'citizen_portal',
      originDeviceId: 'DEV-CIT-101',
      syncAttempts: 1,
      version: 1
    },
    {
      id: 'INC-DEMO-902',
      createdAt: sixMinAgo,
      updatedAt: sixMinAgo,
      category: 'flood',
      severity: 'high',
      severityScore: 8,
      priority: 'P1_CRITICAL',
      isSilent: false,
      peopleCount: 3,
      description: 'Family stranded on rooftop near Deccan river bridge',
      location: {
        lat: 18.516,
        lng: 73.842,
        accuracyMeters: 18,
        capturedAt: sixMinAgo,
        source: 'gps'
      },
      deliveryState: 'delivered_to_server',
      rescueStatus: 'pending_dispatch',
      lifeguardTriage: {
        assessmentId: 'LG-DEMO-2',
        scenarioId: 'flood_water',
        scenarioTitle: 'Flood / Rising Water / Drowning',
        language: 'mr',
        severityScore: 8,
        severityLevel: 'critical',
        indicators: ['protocol_flood_water', 'rising_water_entrapment'],
        yesNoAnswers: { water_rising_indoors: true },
        recommendedEquipment: ['swift_water_rescue_boat'],
        guidanceStepsCount: 2,
        assessedAt: sixMinAgo
      },
      sourceChannel: 'blackout_qr_relay',
      originDeviceId: 'DEV-CIT-209',
      relayedByDeviceId: 'DEV-RELAY-14',
      syncAttempts: 1,
      version: 1
    },
    {
      id: 'INC-DEMO-903',
      createdAt: twoMinAgo,
      updatedAt: twoMinAgo,
      category: 'medical',
      severity: 'high',
      severityScore: 7,
      priority: 'P2_HIGH',
      isSilent: true,
      peopleCount: 1,
      injuredCount: 1,
      description: 'Elderly chest pain and dizziness inside relief queue',
      location: {
        lat: 18.522,
        lng: 73.8548,
        accuracyMeters: 20,
        capturedAt: twoMinAgo,
        source: 'gps'
      },
      deliveryState: 'delivered_to_server',
      rescueStatus: 'pending_dispatch',
      sourceChannel: 'citizen_portal',
      originDeviceId: 'DEV-CIT-305',
      syncAttempts: 1,
      version: 1
    }
  ];
}
