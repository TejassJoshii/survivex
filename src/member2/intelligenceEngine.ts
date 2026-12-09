import { haversineDistanceKm } from '../services/member3Bridge';
import type {
  CommandCentreTelemetry,
  DelayAlert,
  DuplicateCandidate,
  GlobalThreatLevel,
  Incident,
  PriorityLevel,
  ResourceRecommendation,
  ResourceUnit,
  TriageRecommendation
} from '../shared/contracts';

const PRIORITY_SLA_MINUTES: Record<PriorityLevel, number> = {
  P1_CRITICAL: 5,
  P2_HIGH: 12,
  P3_MODERATE: 25,
  P4_LOW: 45
};

const PRIORITY_ORDER: Record<PriorityLevel, number> = {
  P1_CRITICAL: 0,
  P2_HIGH: 1,
  P3_MODERATE: 2,
  P4_LOW: 3
};

const CRITICAL_INDICATORS = new Set([
  'arterial_bleeding',
  'hemorrhagic_shock',
  'airway_or_cardiac_arrest',
  'unresponsive_patient',
  'crush_syndrome_risk',
  'secondary_explosion_hazard',
  'rising_water_entrapment',
  'fire_entrapment',
  'inhalation_airway_burn',
  'suspected_cardiac_event',
  'acute_stroke_alert'
]);

export function priorityToRank(priority: PriorityLevel): number {
  return PRIORITY_ORDER[priority];
}

export function sortIncidentsByPriority(incidents: Incident[]): Incident[] {
  return [...incidents].sort((a, b) => {
    const aResolved = a.rescueStatus === 'resolved' || Boolean(a.mergedIntoIncidentId);
    const bResolved = b.rescueStatus === 'resolved' || Boolean(b.mergedIntoIncidentId);
    if (aResolved !== bResolved) return aResolved ? 1 : -1;

    const pA = a.priority ?? inferPriority(a).priority;
    const pB = b.priority ?? inferPriority(b).priority;
    if (PRIORITY_ORDER[pA] !== PRIORITY_ORDER[pB]) {
      return PRIORITY_ORDER[pA] - PRIORITY_ORDER[pB];
    }
    if (b.severityScore !== a.severityScore) {
      return b.severityScore - a.severityScore;
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

export function inferPriority(incident: Incident): {
  priority: PriorityLevel;
  score: number;
  reasons: string[];
} {
  let score = incident.severityScore || 5;
  const reasons: string[] = [`Base citizen/LifeGuard score: ${score}/10`];

  if (incident.category === 'trapped' || incident.category === 'fire') {
    score = Math.max(score, 8);
    reasons.push(`High-lethality category (${incident.category})`);
  }

  if (incident.trapped) {
    score = Math.min(10, score + 1);
    reasons.push('Victim reported physically trapped (+1)');
  }

  if ((incident.injuredCount ?? 0) >= 2) {
    score = Math.min(10, score + 1);
    reasons.push(`Multiple casualties reported (${incident.injuredCount} injured)`);
  }

  const indicators = incident.lifeguardTriage?.indicators ?? [];
  const criticalHits = indicators.filter((i) => CRITICAL_INDICATORS.has(i));
  if (criticalHits.length > 0) {
    score = Math.min(10, Math.max(score, 8) + (criticalHits.length > 1 ? 1 : 0));
    reasons.push(`LifeGuard critical indicators: ${criticalHits.join(', ')}`);
  }

  if (incident.isSilent) {
    reasons.push('Silent SOS active — possible covert threat / duress');
  }

  if (incident.sourceChannel === 'blackout_qr_relay') {
    reasons.push('Relayed via Blackout QR — origin zone lacks direct cellular signal');
  }

  const priority: PriorityLevel =
    score >= 8
      ? 'P1_CRITICAL'
      : score >= 6
        ? 'P2_HIGH'
        : score >= 4
          ? 'P3_MODERATE'
          : 'P4_LOW';

  return { priority, score, reasons };
}

export function recommendResourcesForIncident(
  incident: Incident,
  resources: ResourceUnit[]
): ResourceRecommendation[] {
  const neededEquipment = new Set(incident.lifeguardTriage?.recommendedEquipment ?? []);
  const available = resources.filter((r) => r.status === 'available');

  const scored = available.map((unit): ResourceRecommendation => {
    let score = 20;
    const reasons: string[] = [];

    if (unit.supportedCategories.includes(incident.category)) {
      score += 35;
      reasons.push(`Trained & equipped for ${incident.category}`);
    }

    const matchedCapabilities = unit.capabilities.filter((cap) => neededEquipment.has(cap));
    if (matchedCapabilities.length > 0) {
      score += matchedCapabilities.length * 22;
      reasons.push(`LifeGuard gear match: ${matchedCapabilities.join(', ')}`);
    }

    const distanceKm =
      incident.location.lat !== null && incident.location.lng !== null
        ? haversineDistanceKm(incident.location.lat, incident.location.lng, unit.lat, unit.lng)
        : 3.5;

    const estimatedEtaMinutes = Math.max(2, Math.round(distanceKm * 2.5 + 2));
    const proximityBonus = Math.max(0, Math.round(25 - distanceKm * 3));
    score += proximityBonus;
    reasons.push(`${distanceKm} km away (~${estimatedEtaMinutes} min ETA)`);

    return {
      resourceId: unit.id,
      resourceName: unit.name,
      resourceType: unit.type,
      score,
      distanceKm,
      estimatedEtaMinutes,
      matchedCapabilities,
      reasons
    };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, 3);
}

/**
 * Detects spatially & temporally close incidents that likely describe the same event.
 */
export function detectDuplicateIncidents(
  incidents: Incident[],
  options?: { maxDistanceMeters?: number; maxTimeDiffMinutes?: number }
): DuplicateCandidate[] {
  const maxDist = options?.maxDistanceMeters ?? 300;
  const maxMins = options?.maxTimeDiffMinutes ?? 25;

  const active = incidents.filter(
    (inc) =>
      inc.rescueStatus !== 'resolved' &&
      !inc.mergedIntoIncidentId &&
      inc.location.lat !== null &&
      inc.location.lng !== null
  );

  const candidates: DuplicateCandidate[] = [];

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const first = active[i];
      const second = active[j];
      if (first.category !== second.category) continue;

      const distanceKm = haversineDistanceKm(
        first.location.lat!,
        first.location.lng!,
        second.location.lat!,
        second.location.lng!
      );
      const distanceMeters = Math.round(distanceKm * 1000);
      const timeDiffMinutes = Math.round(
        Math.abs(new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime()) /
          60000
      );

      if (distanceMeters <= maxDist && timeDiffMinutes <= maxMins) {
        const [primary, duplicate] =
          new Date(first.createdAt).getTime() <= new Date(second.createdAt).getTime()
            ? [first, second]
            : [second, first];

        const similarityScore = Number(
          Math.max(0.5, 1 - distanceMeters / (maxDist * 2) - timeDiffMinutes / (maxMins * 3)).toFixed(2)
        );

        candidates.push({
          primaryIncidentId: primary.id,
          duplicateIncidentId: duplicate.id,
          distanceMeters,
          timeDiffMinutes,
          similarityScore,
          reason: `Same category (${primary.category}) within ${distanceMeters}m & ${timeDiffMinutes}m`
        });
      }
    }
  }

  return candidates;
}

export function evaluateDelayAlerts(
  incidents: Incident[],
  nowMs: number = Date.now()
): DelayAlert[] {
  const alerts: DelayAlert[] = [];

  for (const inc of incidents) {
    if (inc.rescueStatus === 'resolved' || inc.mergedIntoIncidentId) continue;

    const priority = inc.priority ?? inferPriority(inc).priority;
    const threshold = PRIORITY_SLA_MINUTES[priority];
    const elapsedMinutes = Math.max(
      0,
      Math.round((nowMs - new Date(inc.createdAt).getTime()) / 60000)
    );

    if (inc.rescueStatus === 'pending_dispatch' && elapsedMinutes >= threshold) {
      alerts.push({
        incidentId: inc.id,
        priority,
        elapsedMinutes,
        thresholdMinutes: threshold,
        reason: `${priority} awaiting unit dispatch for ${elapsedMinutes}m (SLA ${threshold}m)`,
        severity: elapsedMinutes >= threshold * 2 ? 'critical' : 'warning'
      });
    } else if (
      (inc.rescueStatus === 'dispatched' || inc.rescueStatus === 'en_route') &&
      typeof inc.responderEtaMinutes === 'number' &&
      elapsedMinutes > inc.responderEtaMinutes + 10
    ) {
      alerts.push({
        incidentId: inc.id,
        priority,
        elapsedMinutes,
        thresholdMinutes: inc.responderEtaMinutes,
        reason: `Responder overdue (elapsed ${elapsedMinutes}m vs ETA ${inc.responderEtaMinutes}m)`,
        severity: 'critical'
      });
    }
  }

  return alerts.sort((a, b) => b.elapsedMinutes - a.elapsedMinutes);
}

export function computeTriageRecommendation(
  incident: Incident,
  allIncidents: Incident[],
  resources: ResourceUnit[]
): TriageRecommendation {
  const inferred = inferPriority(incident);
  const priority = incident.confirmedPriority && incident.priority
    ? incident.priority
    : inferred.priority;

  const duplicates = detectDuplicateIncidents(allIncidents);
  const dupMatch = duplicates.find((d) => d.duplicateIncidentId === incident.id);

  return {
    incidentId: incident.id,
    priority,
    autoSeverityScore: inferred.score,
    confidence: incident.lifeguardTriage ? 0.94 : 0.76,
    reasons: inferred.reasons,
    recommendedResources: recommendResourcesForIncident(incident, resources),
    duplicateOfId: dupMatch?.primaryIncidentId
  };
}

/**
 * S.H.I.E.L.D. Emergency Command Centre global threat level & shortage telemetry.
 * Predefined deterministic rules:
 *  - Critical: >= 2 active P1 critical incidents, OR 0 available resources overall,
 *              OR >= 1 active critical incident with active category/reallocation shortage.
 *  - Elevated: 1 active P1 critical incident, OR any shortage warning, OR >= 50% fleet deployed.
 *  - Normal:   All other baseline conditions.
 */
export function computeCommandCentreTelemetry(
  incidents: Incident[],
  resources: ResourceUnit[]
): CommandCentreTelemetry {
  const activeIncidents = incidents.filter(
    (inc) => inc.rescueStatus !== 'resolved' && !inc.mergedIntoIncidentId
  );

  const activeCriticalIncidents = activeIncidents.filter((inc) => {
    const p = inc.priority ?? inferPriority(inc).priority;
    return p === 'P1_CRITICAL';
  });

  const available = resources.filter((r) => r.status === 'available');
  const deployed = resources.filter(
    (r) => r.status === 'dispatched' || r.status === 'on_scene'
  );
  const unavailable = resources.filter((r) => r.status !== 'available');

  const shortageWarnings: string[] = [];

  // 1. Total fleet exhaustion
  if (resources.length > 0 && available.length === 0) {
    shortageWarnings.push(
      'All response units are currently deployed or in maintenance (0 available).'
    );
  }

  // 2. Category-specific shortage for unassigned active critical/high incidents
  for (const inc of activeIncidents) {
    if (inc.assignedUnitId) continue;
    const p = inc.priority ?? inferPriority(inc).priority;
    const matchingAvailable = available.filter((r) =>
      r.supportedCategories.includes(inc.category)
    );
    if ((p === 'P1_CRITICAL' || p === 'P2_HIGH') && matchingAvailable.length === 0) {
      shortageWarnings.push(
        `Shortage for ${inc.id} (${inc.category.toUpperCase()}): no free matching units — reallocate from a lower-priority incident.`
      );
    }
  }

  // 3. Incidents left without a resource after reallocation
  const unassignedWarningIncidents = activeIncidents.filter(
    (inc) => !inc.assignedUnitId && Boolean(inc.wasDeallocatedFromUnit)
  );
  for (const inc of unassignedWarningIncidents) {
    shortageWarnings.push(
      `${inc.id} left without a resource (${inc.wasDeallocatedFromUnit} reallocated).`
    );
  }

  const activeCriticalCount = activeCriticalIncidents.length;
  let threatLevel: GlobalThreatLevel = 'Normal';
  let threatReason = 'Baseline monitoring — sufficient units available.';

  if (
    activeCriticalCount >= 2 ||
    (resources.length > 0 && available.length === 0) ||
    (activeCriticalCount >= 1 && shortageWarnings.length > 0)
  ) {
    threatLevel = 'Critical';
    threatReason =
      available.length === 0
        ? `0/${resources.length} units free • ${activeCriticalCount} critical incident(s)`
        : `${activeCriticalCount} active critical incident(s) with active resource shortage`;
  } else if (
    activeCriticalCount === 1 ||
    shortageWarnings.length > 0 ||
    (resources.length > 0 && deployed.length >= Math.ceil(resources.length * 0.5))
  ) {
    threatLevel = 'Elevated';
    threatReason =
      activeCriticalCount === 1
        ? `1 active P1 critical incident • ${deployed.length}/${resources.length} units deployed`
        : `${deployed.length}/${resources.length} units deployed or active warning`;
  }

  return {
    threatLevel,
    threatReason,
    activeCriticalCount,
    availableResourcesCount: available.length,
    deployedResourcesCount: deployed.length,
    unavailableResourcesCount: unavailable.length,
    shortageWarnings,
    unassignedWarningIncidents
  };
}
