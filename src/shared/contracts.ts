/**
 * Shared integration contracts for AEGIS / SurviveX Disaster Management.
 *
 * Common data interfaces, auth roles, and service contracts shared across:
 * - Member 1: Citizen Portal, QuickSOS, LifeGuard AI, Blackout Protocol
 * - Member 2: Shared Backend (Firestore + IndexedDB), Command Dashboard, Intelligence Engine
 * - Member 3: Shelter Recommendations & Routing
 */

export type LanguageCode = 'en' | 'hi' | 'mr';

export type AuthRole = 'citizen' | 'responder' | 'commander' | 'shelter_coordinator';

export interface AppUser {
  uid: string;
  displayName: string;
  role: AuthRole;
  assignedUnitId?: string;
  shelterId?: string;
}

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

export type PriorityLevel = 'P1_CRITICAL' | 'P2_HIGH' | 'P3_MODERATE' | 'P4_LOW';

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
  priority?: PriorityLevel;
  confirmedPriority?: boolean;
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
  assignedUnitId?: string;
  responderEtaMinutes?: number;
  responderNotes?: string;
  wasDeallocatedFromUnit?: string;
  reallocationNote?: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  mergedIntoIncidentId?: string;
  version?: number;
  lifeguardTriage?: LifeGuardTriagePayload;
  sourceChannel: 'citizen_portal' | 'blackout_qr_relay' | 'sms_fallback';
  originDeviceId: string;
  relayedByDeviceId?: string;
  syncAttempts: number;
  lastSyncAttemptAt?: string;
  lastError?: string;
}

export type ResourceType =
  | 'ambulance'
  | 'fire_engine'
  | 'usar_rescue'
  | 'boat_team'
  | 'medical_van'
  | 'supply_truck';

export type ResourceStatus = 'available' | 'dispatched' | 'on_scene' | 'maintenance';

export interface ResourceUnit {
  id: string;
  name: string;
  type: ResourceType;
  capabilities: string[];
  supportedCategories: EmergencyCategory[];
  status: ResourceStatus;
  lat: number;
  lng: number;
  assignedIncidentId?: string;
  etaMinutes?: number;
  crewSize: number;
  updatedAt: string;
  version: number;
}

export interface ResponderMessage {
  id: string;
  incidentId: string;
  senderRole: AuthRole;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface EmergencyBroadcast {
  id: string;
  title: string;
  message: string;
  severity: SeverityLevel;
  targetCategories: EmergencyCategory[];
  radiusKm?: number;
  createdBy: string;
  createdAt: string;
  active: boolean;
}

export interface ResourceRecommendation {
  resourceId: string;
  resourceName: string;
  resourceType: ResourceType;
  score: number;
  distanceKm: number;
  estimatedEtaMinutes: number;
  matchedCapabilities: string[];
  reasons: string[];
}

export interface TriageRecommendation {
  incidentId: string;
  priority: PriorityLevel;
  autoSeverityScore: number;
  confidence: number;
  reasons: string[];
  recommendedResources: ResourceRecommendation[];
  duplicateOfId?: string;
}

export interface DuplicateCandidate {
  primaryIncidentId: string;
  duplicateIncidentId: string;
  distanceMeters: number;
  timeDiffMinutes: number;
  similarityScore: number;
  reason: string;
}

export interface DelayAlert {
  incidentId: string;
  priority: PriorityLevel;
  elapsedMinutes: number;
  thresholdMinutes: number;
  reason: string;
  severity: 'warning' | 'critical';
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
 * Member 2 Shared Incident Data Layer & Sync Service Contract (Citizen + Sync).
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

export type GlobalThreatLevel = 'Normal' | 'Elevated' | 'Critical';

export interface CommandCentreTelemetry {
  threatLevel: GlobalThreatLevel;
  threatReason: string;
  activeCriticalCount: number;
  availableResourcesCount: number;
  deployedResourcesCount: number;
  unavailableResourcesCount: number;
  shortageWarnings: string[];
  unassignedWarningIncidents: Incident[];
}

/**
 * Member 2 Full Command, Dispatch, Intelligence, & Realtime Communication Contract.
 */
export interface CommandDataService extends IncidentDataService {
  listResources(): Promise<ResourceUnit[]>;
  subscribeToResources(listener: (resources: ResourceUnit[]) => void): () => void;
  listMessages(incidentId?: string): Promise<ResponderMessage[]>;
  subscribeToMessages(listener: (messages: ResponderMessage[]) => void): () => void;
  listBroadcasts(): Promise<EmergencyBroadcast[]>;
  subscribeToBroadcasts(listener: (broadcasts: EmergencyBroadcast[]) => void): () => void;
  acknowledgeIncident(incidentId: string, responderName: string): Promise<Incident>;
  confirmPriority(incidentId: string, priority: PriorityLevel, actorName: string): Promise<Incident>;
  dispatchResourceTransaction(
    incidentId: string,
    resourceId: string,
    actorName: string
  ): Promise<{ incident: Incident; resource: ResourceUnit }>;
  reallocateResourceTransaction(
    targetIncidentId: string,
    resourceId: string,
    actorName: string
  ): Promise<{
    targetIncident: Incident;
    previousIncident?: Incident;
    resource: ResourceUnit;
  }>;
  releaseResource(resourceId: string): Promise<ResourceUnit>;
  setResourceStatus(resourceId: string, status: ResourceStatus): Promise<ResourceUnit>;
  updateRescueStatus(
    incidentId: string,
    status: RescueStatus,
    notes?: string
  ): Promise<Incident>;
  sendResponderMessage(
    incidentId: string,
    senderRole: AuthRole,
    senderName: string,
    body: string
  ): Promise<ResponderMessage>;
  mergeDuplicateIncident(primaryId: string, duplicateId: string): Promise<Incident>;
  publishBroadcast(
    broadcast: Omit<EmergencyBroadcast, 'id' | 'createdAt' | 'active'>
  ): Promise<EmergencyBroadcast>;
  deactivateBroadcast(broadcastId: string): Promise<void>;
  seedDemoScenario(): Promise<void>;
  simulateResourceShortageScenario(): Promise<{
    criticalIncident: Incident;
    lowerPriorityIncidents: Incident[];
  }>;
}

/**
 * Member 3 Shelter Recommendation Contract.
 */
export interface ShelterInventory {
  waterLiters: number;
  foodRations: number;
  fuelLiters: number;
  medicalKits: number;
  dailyWaterPerPersonL: number;
  dailyFoodPerPerson: number;
  dailyFuelPerHourL: number;
  waterThresholdHours: number;
  foodThresholdHours: number;
  fuelThresholdHours: number;
}

export interface SurvivalCountdown {
  waterHours: number;
  foodHours: number;
  fuelHours: number;
  lowestResource: 'water' | 'food' | 'fuel';
  lowestHours: number;
  resupplyWarnings: string[];
}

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
  recommendationScore?: number;
  resupplyWarnings?: string[];
}

export interface ShelterDetail extends ShelterRecommendation {
  currentOccupancy: number;
  inventory: ShelterInventory;
  checkedInCitizens: string[];
  notes?: string;
}

export interface HazardZone {
  id: string;
  name: string;
  type: EmergencyCategory;
  severity: SeverityLevel;
  lat: number;
  lng: number;
  radiusMeters: number;
  active: boolean;
  isSimulated: boolean;
  createdAt: string;
  description: string;
}

export interface RoadNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export interface RoadEdge {
  id: string;
  from: string;
  to: string;
  distanceKm: number;
  blocked: boolean;
  blockReason?: string;
  hazardRiskScore: number;
}

export interface RoadGraph {
  nodes: RoadNode[];
  edges: RoadEdge[];
  cachedAt: string;
}

export interface SafeRouteResult {
  originLabel: string;
  destinationShelterId: string;
  destinationShelterName: string;
  pathNodeIds: string[];
  pathNodeNames: string[];
  coordinates: [number, number][];
  totalDistanceKm: number;
  estimatedMinutes: number;
  avoidedBlockedEdges: string[];
  status: 'route_found' | 'no_safe_route';
  isSimulated: boolean;
  disclaimer: string;
}

export type DoomsdayEventType =
  | 'earthquake'
  | 'fire'
  | 'flood'
  | 'building_collapse'
  | 'road_blockage'
  | 'shelter_overload'
  | 'resource_failure'
  | 'resource_shortage'
  | 'network_blackout';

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

export interface ShelterGridService extends ShelterService {
  listShelters(): Promise<ShelterDetail[]>;
  subscribeToShelters(listener: (shelters: ShelterDetail[]) => void): () => void;
  checkInCitizen(shelterId: string, citizenLabel: string): Promise<ShelterDetail>;
  checkOutCitizen(shelterId: string, citizenLabel?: string): Promise<ShelterDetail>;
  updateInventory(
    shelterId: string,
    patch: Partial<ShelterInventory>
  ): Promise<ShelterDetail>;
  updateShelterStatus(
    shelterId: string,
    status: ShelterDetail['status']
  ): Promise<ShelterDetail>;
  listHazards(): Promise<HazardZone[]>;
  subscribeToHazards(listener: (hazards: HazardZone[]) => void): () => void;
  addHazard(hazard: Omit<HazardZone, 'id' | 'createdAt'>): Promise<HazardZone>;
  clearHazard(hazardId: string): Promise<void>;
  getRoadGraph(): Promise<RoadGraph>;
  subscribeToRoadGraph(listener: (graph: RoadGraph) => void): () => void;
  toggleRoadBlock(edgeId: string, blocked: boolean, reason?: string): Promise<RoadGraph>;
  resetGridData(): Promise<void>;
}

/**
 * Optional runtime dependency injection hooks for Member 2 and Member 3 modules.
 */
declare global {
  interface Window {
    __AEGIS_MEMBER2_SERVICE__?: IncidentDataService;
    __AEGIS_MEMBER2_COMMAND__?: CommandDataService;
    __AEGIS_MEMBER3_SERVICE__?: ShelterService;
    __AEGIS_MEMBER3_GRID__?: ShelterGridService;
  }
}
