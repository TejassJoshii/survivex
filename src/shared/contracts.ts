/**
 * Shared integration contracts for AEGIS Disaster Management.
 *
 * Member 1 (Citizen Portal, QuickSOS, LifeGuard AI, Blackout Protocol)
 * consumes Member 2's shared IncidentDataService & sync contracts and
 * Member 3's ShelterService without creating an independent backend.
 */

export type LanguageCode = 'en' | 'hi' | 'mr';

export type EmergencyCategory =
  | 'medical'
  | 'trapped'
  | 'fire'
  | 'flood'
  | 'earthquake'
  | 'violence'
  | 'supplies'
  | 'other';

export type SeverityLevel = 'low' | 'moderate' | 'high' | 'critical';

/**
 * Delivery lifecycle states.
 * CRITICAL INVARIANT: Offline incidents MUST remain 'local_only' or
 * 'queued_offline' and NEVER be presented as 'delivered_to_server'
 * until Member 2's transport confirms server acknowledgment.
 */
export type DeliveryState =
  | 'local_only'
  | 'queued_offline'
  | 'syncing'
  | 'delivered_to_server'
  | 'acknowledged_by_responder'
  | 'failed';

export type RescueStatus =
  | 'pending_dispatch'
  | 'dispatched'
  | 'en_route'
  | 'arrived'
  | 'resolved';

export type LocationSource = 'gps' | 'cached' | 'manual' | 'unavailable';

export interface LocationReading {
  lat: number | null;
  lng: number | null;
  accuracyMeters: number | null;
  capturedAt: string;
  source: LocationSource;
  landmark?: string;
}

export interface LifeGuardTriagePayload {
  assessmentId: string;
  scenarioId: string;
  scenarioTitle: string;
  language: LanguageCode;
  severityScore: number; // 1 to 10
  severityLevel: SeverityLevel;
  indicators: string[];
  yesNoAnswers: Record<string, boolean>;
  recommendedEquipment: string[];
  guidanceStepsCount: number;
  assessedAt: string;
}

export interface Incident {
  id: string;
  createdAt: string;
  updatedAt: string;
  category: EmergencyCategory;
  severity: SeverityLevel;
  severityScore: number;
  isSilent: boolean;
  location: LocationReading;
  peopleCount?: number;
  injuredCount?: number;
  trapped?: boolean;
  description?: string;
  voiceTranscript?: string;
  deliveryState: DeliveryState;
  rescueStatus: RescueStatus;
  assignedUnit?: string;
  responderEtaMinutes?: number;
  responderNotes?: string;
  lifeguardTriage?: LifeGuardTriagePayload;
  sourceChannel: 'citizen_portal' | 'blackout_qr_relay' | 'sms_fallback';
  originDeviceId: string;
  relayedByDeviceId?: string;
  syncAttempts: number;
  lastSyncAttemptAt?: string;
  lastError?: string;
}

export type SyncOperation =
  | 'create'
  | 'update'
  | 'escalate_triage'
  | 'relay_blackout';

export interface SyncQueueItem {
  queueId: string;
  incidentId: string;
  operation: SyncOperation;
  payload: Partial<Incident> & { id: string };
  createdAt: string;
  attempts: number;
  nextRetryAt: string;
  status: 'pending' | 'in_flight' | 'synced' | 'failed';
  lastError?: string;
}

export interface SyncBatchResult {
  processed: number;
  succeeded: number;
  failed: number;
  offlineBlocked: boolean;
}

export type IncidentUpdateListener = (incidents: Incident[]) => void;

/**
 * Member 2 Shared Incident Data Layer & Sync Service Contract.
 */
export interface IncidentDataService {
  submitIncident(incident: Incident): Promise<Incident>;
  updateIncident(id: string, patch: Partial<Incident>): Promise<Incident>;
  attachLifeGuardTriage(
    incidentId: string,
    triage: LifeGuardTriagePayload
  ): Promise<Incident>;
  relayBlackoutIncident(
    incident: Incident,
    relayedByDeviceId: string
  ): Promise<Incident>;
  getIncidentById(id: string): Promise<Incident | undefined>;
  listIncidents(): Promise<Incident[]>;
  getSyncQueue(): Promise<SyncQueueItem[]>;
  flushSyncQueue(): Promise<SyncBatchResult>;
  subscribeToIncidents(listener: IncidentUpdateListener): () => void;
}

/**
 * Member 3 Shelter Recommendation Contract.
 */
export interface ShelterRecommendation {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceKm: number;
  availableBeds: number;
  totalCapacity: number;
  status: 'open' | 'near_capacity' | 'full' | 'closed';
  hazardSuitability: EmergencyCategory[];
  amenities: string[];
  wheelchairAccessible: boolean;
  medicalSupport: boolean;
  contactPhone?: string;
  updatedAt: string;
  source: 'member3_live' | 'cached_offline';
}

export interface ShelterQuery {
  lat: number | null;
  lng: number | null;
  category?: EmergencyCategory;
  needsMedical?: boolean;
  needsAccessibility?: boolean;
  limit?: number;
}

export interface ShelterService {
  getRecommendedShelters(query: ShelterQuery): Promise<ShelterRecommendation[]>;
}

/**
 * Optional runtime dependency injection hooks for Member 2 and Member 3 modules.
 */
declare global {
  interface Window {
    __AEGIS_MEMBER2_SERVICE__?: IncidentDataService;
    __AEGIS_MEMBER3_SERVICE__?: ShelterService;
  }
}
