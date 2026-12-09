import { haversineDistanceKm } from '../services/member3Bridge';
import type {
  HazardZone,
  ShelterDetail,
  ShelterQuery,
  ShelterRecommendation,
  SurvivalCountdown
} from '../shared/contracts';

/**
 * Calculates remaining survival hours for water, food, and generator fuel
 * using the shelter's configurable consumption assumptions and generates
 * resupply warnings whenever remaining hours drop below threshold.
 */
export function calculateSurvivalCountdown(shelter: ShelterDetail): SurvivalCountdown {
  const people = Math.max(1, shelter.currentOccupancy);
  const inv = shelter.inventory;

  const waterPerHour = (people * Math.max(0.5, inv.dailyWaterPerPersonL)) / 24;
  const foodPerHour = (people * Math.max(0.5, inv.dailyFoodPerPerson)) / 24;
  const fuelPerHour = Math.max(0.5, inv.dailyFuelPerHourL);

  const waterHours = Math.max(0, Math.round(inv.waterLiters / waterPerHour));
  const foodHours = Math.max(0, Math.round(inv.foodRations / foodPerHour));
  const fuelHours = Math.max(0, Math.round(inv.fuelLiters / fuelPerHour));

  const resupplyWarnings: string[] = [];
  if (waterHours <= inv.waterThresholdHours) {
    resupplyWarnings.push(`Water low (${waterHours}h left ≤ ${inv.waterThresholdHours}h threshold)`);
  }
  if (foodHours <= inv.foodThresholdHours) {
    resupplyWarnings.push(`Food low (${foodHours}h left ≤ ${inv.foodThresholdHours}h threshold)`);
  }
  if (fuelHours <= inv.fuelThresholdHours) {
    resupplyWarnings.push(`Generator fuel low (${fuelHours}h left ≤ ${inv.fuelThresholdHours}h threshold)`);
  }
  if (shelter.medicalSupport && inv.medicalKits <= 10) {
    resupplyWarnings.push(`Medical kits critically low (${inv.medicalKits} left)`);
  }

  const pairs: { key: 'water' | 'food' | 'fuel'; hours: number }[] = [
    { key: 'water', hours: waterHours },
    { key: 'food', hours: foodHours },
    { key: 'fuel', hours: fuelHours }
  ];
  pairs.sort((a, b) => a.hours - b.hours);

  return {
    waterHours,
    foodHours,
    fuelHours,
    lowestResource: pairs[0].key,
    lowestHours: pairs[0].hours,
    resupplyWarnings
  };
}

/**
 * Filters out closed, full, or hazard-compromised shelters and ranks remaining
 * shelters by available capacity, facilities, distance, accessibility, and hazards.
 */
export function filterAndRankShelters(
  shelters: ShelterDetail[],
  hazards: HazardZone[],
  query: ShelterQuery
): ShelterRecommendation[] {
  const activeHazards = hazards.filter((h) => h.active);

  const eligible = shelters.filter((s) => {
    if (s.status === 'closed' || s.status === 'full' || s.availableBeds <= 0) return false;
    if (query.needsMedical && !s.medicalSupport) return false;
    if (query.needsAccessibility && !s.wheelchairAccessible) return false;

    // Exclude shelters sitting directly inside a critical active hazard zone
    const insideCriticalHazard = activeHazards.some((h) => {
      if (h.severity !== 'critical') return false;
      const distMeters = haversineDistanceKm(s.lat, s.lng, h.lat, h.lng) * 1000;
      return distMeters <= h.radiusMeters;
    });
    if (insideCriticalHazard) return false;

    // Exclude shelters explicitly unsuitable when querying for flood/fire/earthquake
    if (query.category && !s.hazardSuitability.includes(query.category)) {
      return false;
    }

    return true;
  });

  const ranked = eligible.map((s): ShelterRecommendation => {
    const distanceKm =
      query.lat !== null && query.lng !== null
        ? haversineDistanceKm(query.lat, query.lng, s.lat, s.lng)
        : s.distanceKm;

    const countdown = calculateSurvivalCountdown(s);
    let score = 50;

    // Proximity bonus (up to +35)
    score += Math.max(0, 35 - distanceKm * 6);
    // Capacity & status bonus
    score += Math.min(20, (s.availableBeds / Math.max(1, s.totalCapacity)) * 25);
    if (s.status === 'near_capacity') score -= 8;
    // Facility bonuses
    if (s.medicalSupport) score += 10;
    if (s.wheelchairAccessible) score += 8;
    // Resupply risk penalty
    score -= countdown.resupplyWarnings.length * 7;

    // Hazard proximity penalty
    for (const h of activeHazards) {
      const distMeters = haversineDistanceKm(s.lat, s.lng, h.lat, h.lng) * 1000;
      if (distMeters <= h.radiusMeters * 1.8) {
        score -= h.severity === 'high' ? 15 : 8;
      }
    }

    return {
      id: s.id,
      name: s.name,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      distanceKm,
      availableBeds: s.availableBeds,
      totalCapacity: s.totalCapacity,
      status: s.status,
      hazardSuitability: s.hazardSuitability,
      amenities: s.amenities,
      wheelchairAccessible: s.wheelchairAccessible,
      medicalSupport: s.medicalSupport,
      contactPhone: s.contactPhone,
      updatedAt: s.updatedAt,
      source: s.source,
      recommendationScore: Math.round(score),
      resupplyWarnings: countdown.resupplyWarnings
    };
  });

  ranked.sort((a, b) => (b.recommendationScore ?? 0) - (a.recommendationScore ?? 0));
  return ranked.slice(0, query.limit ?? 10);
}
