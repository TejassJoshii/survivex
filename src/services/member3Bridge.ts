import type {
  ShelterQuery,
  ShelterRecommendation,
  ShelterService
} from '../shared/contracts';
import { idbStore } from './idbStore';

let customMember3Service: ShelterService | null = null;

/**
 * Fallback offline cache dataset used ONLY if Member 3 has not yet populated
 * IndexedDB or provided a live provider. Explicitly marked 'cached_offline'.
 */
const OFFLINE_BASELINE_SHELTERS: Omit<ShelterRecommendation, 'distanceKm'>[] = [
  {
    id: 'SHL-PUNE-01',
    name: 'Shivajinagar Municipal Relief Hub',
    address: 'JM Road Civic Complex, Sector 4',
    lat: 18.5308,
    lng: 73.8475,
    availableBeds: 64,
    totalCapacity: 150,
    status: 'open',
    hazardSuitability: ['flood', 'earthquake', 'fire', 'supplies', 'other'],
    amenities: ['Drinking Water', 'Backup Generator', 'First Aid', 'Solar Charging'],
    wheelchairAccessible: true,
    medicalSupport: true,
    contactPhone: '1077',
    updatedAt: '2026-12-09T04:00:00.000Z',
    source: 'cached_offline'
  },
  {
    id: 'SHL-PUNE-02',
    name: 'Deccan High School Elevated Shelter',
    address: 'Fergusson College Rd, Block B',
    lat: 18.5196,
    lng: 73.8412,
    availableBeds: 28,
    totalCapacity: 90,
    status: 'near_capacity',
    hazardSuitability: ['flood', 'earthquake', 'medical'],
    amenities: ['Elevated 2nd Floor', 'Clean Water', 'Medical Triage Desk'],
    wheelchairAccessible: false,
    medicalSupport: true,
    contactPhone: '108',
    updatedAt: '2026-12-09T04:00:00.000Z',
    source: 'cached_offline'
  },
  {
    id: 'SHL-PUNE-03',
    name: 'Kothrud Community Disaster Center',
    address: 'Paud Road Sports Arena',
    lat: 18.5074,
    lng: 73.8077,
    availableBeds: 112,
    totalCapacity: 200,
    status: 'open',
    hazardSuitability: ['earthquake', 'fire', 'violence', 'supplies', 'other'],
    amenities: ['Open Ground', 'Food Rations', 'Family Zone', 'Radio Relay'],
    wheelchairAccessible: true,
    medicalSupport: false,
    contactPhone: '112',
    updatedAt: '2026-12-09T04:00:00.000Z',
    source: 'cached_offline'
  }
];

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

function rankShelters(
  shelters: ShelterRecommendation[],
  query: ShelterQuery
): ShelterRecommendation[] {
  const filtered = shelters.filter((s) => {
    if (s.status === 'closed') return false;
    if (query.needsMedical && !s.medicalSupport) return false;
    if (query.needsAccessibility && !s.wheelchairAccessible) return false;
    return true;
  });

  const withDistance = filtered.map((s) => ({
    ...s,
    distanceKm:
      query.lat !== null && query.lng !== null
        ? haversineDistanceKm(query.lat, query.lng, s.lat, s.lng)
        : s.distanceKm
  }));

  withDistance.sort((a, b) => {
    const aMatchesCat = query.category && a.hazardSuitability.includes(query.category) ? 0 : 1;
    const bMatchesCat = query.category && b.hazardSuitability.includes(query.category) ? 0 : 1;
    if (aMatchesCat !== bMatchesCat) return aMatchesCat - bMatchesCat;
    return a.distanceKm - b.distanceKm;
  });

  return withDistance.slice(0, query.limit ?? 10);
}

export function registerMember3Service(service: ShelterService | null): void {
  customMember3Service = service;
}

export function getExternalMember3Service(): ShelterService | null {
  if (typeof window !== 'undefined' && window.__AEGIS_MEMBER3_SERVICE__) {
    return window.__AEGIS_MEMBER3_SERVICE__;
  }
  return customMember3Service;
}

export const member3ShelterBridge: ShelterService = {
  async getRecommendedShelters(query: ShelterQuery): Promise<ShelterRecommendation[]> {
    const external = getExternalMember3Service();
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;

    if (external && online) {
      try {
        const liveResults = await external.getRecommendedShelters(query);
        if (liveResults.length > 0) {
          await idbStore.saveShelters(liveResults);
          return rankShelters(liveResults, query);
        }
      } catch {
        // Fall through to IndexedDB cached recommendations when Member 3 service fails offline
      }
    }

    const cached = await idbStore.listShelters();
    if (cached.length > 0) {
      const offlineTagged = cached.map((item) => ({
        ...item,
        source: 'cached_offline' as const
      }));
      return rankShelters(offlineTagged, query);
    }

    const seeded: ShelterRecommendation[] = OFFLINE_BASELINE_SHELTERS.map((s) => ({
      ...s,
      distanceKm:
        query.lat !== null && query.lng !== null
          ? haversineDistanceKm(query.lat, query.lng, s.lat, s.lng)
          : 0
    }));
    await idbStore.saveShelters(seeded);
    return rankShelters(seeded, query);
  }
};
