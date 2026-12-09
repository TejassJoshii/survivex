import type { HazardZone, RoadGraph, ShelterDetail } from '../shared/contracts';

export function buildSeedShelters(): ShelterDetail[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'SHL-PUNE-01',
      name: 'Shivajinagar Municipal Relief Hub',
      address: 'JM Road Civic Complex, Sector 4',
      lat: 18.5308,
      lng: 73.8475,
      currentOccupancy: 86,
      availableBeds: 64,
      totalCapacity: 150,
      distanceKm: 0,
      status: 'open',
      hazardSuitability: ['flood', 'earthquake', 'fire', 'supplies', 'other', 'trapped'],
      amenities: ['Drinking Water', 'Backup Generator', 'First Aid', 'Solar Charging'],
      wheelchairAccessible: true,
      medicalSupport: true,
      contactPhone: '1077',
      updatedAt: now,
      source: 'member3_live',
      checkedInCitizens: ['CIT-104', 'CIT-108', 'CIT-112'],
      inventory: {
        waterLiters: 1800,
        foodRations: 920,
        fuelLiters: 260,
        medicalKits: 42,
        dailyWaterPerPersonL: 3,
        dailyFoodPerPerson: 2,
        dailyFuelPerHourL: 4.5,
        waterThresholdHours: 24,
        foodThresholdHours: 24,
        fuelThresholdHours: 18
      }
    },
    {
      id: 'SHL-PUNE-02',
      name: 'Deccan High School Elevated Shelter',
      address: 'Fergusson College Rd, Block B',
      lat: 18.5196,
      lng: 73.8412,
      currentOccupancy: 68,
      availableBeds: 22,
      totalCapacity: 90,
      distanceKm: 0,
      status: 'near_capacity',
      hazardSuitability: ['flood', 'earthquake', 'medical', 'trapped'],
      amenities: ['Elevated 2nd Floor', 'Clean Water', 'Medical Triage Desk'],
      wheelchairAccessible: false,
      medicalSupport: true,
      contactPhone: '108',
      updatedAt: now,
      source: 'member3_live',
      checkedInCitizens: ['CIT-201', 'CIT-209'],
      inventory: {
        waterLiters: 520,
        foodRations: 310,
        fuelLiters: 70,
        medicalKits: 28,
        dailyWaterPerPersonL: 3,
        dailyFoodPerPerson: 2,
        dailyFuelPerHourL: 4,
        waterThresholdHours: 24,
        foodThresholdHours: 24,
        fuelThresholdHours: 18
      }
    },
    {
      id: 'SHL-PUNE-03',
      name: 'Kothrud Community Disaster Center',
      address: 'Paud Road Sports Arena',
      lat: 18.5074,
      lng: 73.8077,
      currentOccupancy: 88,
      availableBeds: 112,
      totalCapacity: 200,
      distanceKm: 0,
      status: 'open',
      hazardSuitability: ['earthquake', 'fire', 'violence', 'supplies', 'other', 'flood'],
      amenities: ['Open Ground', 'Food Rations', 'Family Zone', 'Radio Relay'],
      wheelchairAccessible: true,
      medicalSupport: false,
      contactPhone: '112',
      updatedAt: now,
      source: 'member3_live',
      checkedInCitizens: ['CIT-311'],
      inventory: {
        waterLiters: 2400,
        foodRations: 1450,
        fuelLiters: 310,
        medicalKits: 15,
        dailyWaterPerPersonL: 3,
        dailyFoodPerPerson: 2,
        dailyFuelPerHourL: 5,
        waterThresholdHours: 24,
        foodThresholdHours: 24,
        fuelThresholdHours: 18
      }
    },
    {
      id: 'SHL-PUNE-04',
      name: 'Camp Medical Relief Annex',
      address: 'MG Road Hall, Pune Camp',
      lat: 18.5165,
      lng: 73.879,
      currentOccupancy: 34,
      availableBeds: 86,
      totalCapacity: 120,
      distanceKm: 0,
      status: 'open',
      hazardSuitability: ['medical', 'fire', 'earthquake', 'violence', 'other', 'trapped'],
      amenities: ['ICU Standby', 'Oxygen Cylinders', 'Wheelchair Ramp', 'Backup Power'],
      wheelchairAccessible: true,
      medicalSupport: true,
      contactPhone: '108',
      updatedAt: now,
      source: 'member3_live',
      checkedInCitizens: ['CIT-402'],
      inventory: {
        waterLiters: 1400,
        foodRations: 780,
        fuelLiters: 220,
        medicalKits: 65,
        dailyWaterPerPersonL: 3,
        dailyFoodPerPerson: 2,
        dailyFuelPerHourL: 4,
        waterThresholdHours: 24,
        foodThresholdHours: 24,
        fuelThresholdHours: 18
      }
    }
  ];
}

export function buildSeedRoadGraph(): RoadGraph {
  return {
    cachedAt: new Date().toISOString(),
    nodes: [
      { id: 'NODE-SHIVAJI', name: 'Shivajinagar Hub', lat: 18.5308, lng: 73.8475 },
      { id: 'NODE-FC', name: 'FC Road Junction', lat: 18.5245, lng: 73.8415 },
      { id: 'NODE-DECCAN', name: 'Deccan Gymkhana', lat: 18.5196, lng: 73.8412 },
      { id: 'NODE-KASBA', name: 'Kasba Peth Chowk', lat: 18.521, lng: 73.855 },
      { id: 'NODE-SWARGATE', name: 'Swargate Hub', lat: 18.5018, lng: 73.8636 },
      { id: 'NODE-CAMP', name: 'Camp MG Road', lat: 18.5165, lng: 73.879 },
      { id: 'NODE-KOTHRUD', name: 'Kothrud Stand', lat: 18.5074, lng: 73.8077 },
      { id: 'NODE-KARVE', name: 'Karve Statue', lat: 18.5045, lng: 73.8225 },
      { id: 'NODE-SANGAM', name: 'Sangam Bridge', lat: 18.529, lng: 73.865 }
    ],
    edges: [
      {
        id: 'EDGE-SHIV-FC',
        from: 'NODE-SHIVAJI',
        to: 'NODE-FC',
        distanceKm: 0.95,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-FC-DECCAN',
        from: 'NODE-FC',
        to: 'NODE-DECCAN',
        distanceKm: 0.55,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-SHIV-KASBA',
        from: 'NODE-SHIVAJI',
        to: 'NODE-KASBA',
        distanceKm: 1.35,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-SHIV-SANGAM',
        from: 'NODE-SHIVAJI',
        to: 'NODE-SANGAM',
        distanceKm: 1.85,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-KASBA-DECCAN',
        from: 'NODE-KASBA',
        to: 'NODE-DECCAN',
        distanceKm: 1.45,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-KASBA-SWARGATE',
        from: 'NODE-KASBA',
        to: 'NODE-SWARGATE',
        distanceKm: 2.3,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-KASBA-CAMP',
        from: 'NODE-KASBA',
        to: 'NODE-CAMP',
        distanceKm: 2.6,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-SANGAM-CAMP',
        from: 'NODE-SANGAM',
        to: 'NODE-CAMP',
        distanceKm: 2.05,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-SWARGATE-CAMP',
        from: 'NODE-SWARGATE',
        to: 'NODE-CAMP',
        distanceKm: 2.35,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-DECCAN-KARVE',
        from: 'NODE-DECCAN',
        to: 'NODE-KARVE',
        distanceKm: 2.6,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-KARVE-KOTHRUD',
        from: 'NODE-KARVE',
        to: 'NODE-KOTHRUD',
        distanceKm: 1.65,
        blocked: false,
        hazardRiskScore: 0
      },
      {
        id: 'EDGE-SWARGATE-KARVE',
        from: 'NODE-SWARGATE',
        to: 'NODE-KARVE',
        distanceKm: 4.35,
        blocked: false,
        hazardRiskScore: 0
      }
    ]
  };
}

export function buildSeedHazards(): HazardZone[] {
  return [
    {
      id: 'HAZ-SEED-01',
      name: 'Mutha River Lowline Waterlogging',
      type: 'flood',
      severity: 'moderate',
      lat: 18.514,
      lng: 73.848,
      radiusMeters: 220,
      active: true,
      isSimulated: false,
      createdAt: '2026-12-09T05:30:00.000Z',
      description: 'Standing floodwater near riverside approach'
    }
  ];
}
