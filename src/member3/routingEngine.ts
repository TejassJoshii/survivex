import { haversineDistanceKm } from '../services/member3Bridge';
import type {
  HazardZone,
  RoadEdge,
  RoadGraph,
  RoadNode,
  SafeRouteResult,
  ShelterRecommendation
} from '../shared/contracts';

export const ROUTE_SIMULATION_DISCLAIMER =
  'SIMULATED / CACHED GRAPH ROUTE — NOT A VERIFIED REAL-WORLD SAFE ROUTE. Follow official local responder instructions on the ground.';

export function findNearestRoadNode(
  lat: number,
  lng: number,
  nodes: RoadNode[]
): RoadNode {
  let best = nodes[0];
  let bestDist = Infinity;
  for (const node of nodes) {
    const d = haversineDistanceKm(lat, lng, node.lat, node.lng);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

function edgeMidpointHazardPenalty(
  edge: RoadEdge,
  nodeMap: Map<string, RoadNode>,
  hazards: HazardZone[]
): { impassable: boolean; penaltyKm: number } {
  const fromNode = nodeMap.get(edge.from);
  const toNode = nodeMap.get(edge.to);
  if (!fromNode || !toNode) return { impassable: false, penaltyKm: 0 };

  const midLat = (fromNode.lat + toNode.lat) / 2;
  const midLng = (fromNode.lng + toNode.lng) / 2;
  let penaltyKm = edge.hazardRiskScore * 0.5;
  let impassable = false;

  for (const h of hazards) {
    if (!h.active) continue;
    const distToMidM = haversineDistanceKm(midLat, midLng, h.lat, h.lng) * 1000;
    const distToFromM = haversineDistanceKm(fromNode.lat, fromNode.lng, h.lat, h.lng) * 1000;
    const distToToM = haversineDistanceKm(toNode.lat, toNode.lng, h.lat, h.lng) * 1000;
    const minDistM = Math.min(distToMidM, distToFromM, distToToM);

    if (minDistM <= h.radiusMeters) {
      if (h.severity === 'critical') {
        impassable = true;
        break;
      }
      penaltyKm += h.severity === 'high' ? 5.0 : 2.0;
    }
  }

  return { impassable, penaltyKm };
}

/**
 * A* shortest-safe-path calculation over the local cached RoadGraph.
 * Avoids blocked roads and penalizes or avoids active hazard zones.
 */
export function computeSafeRoute(options: {
  originLat: number;
  originLng: number;
  originLabel: string;
  shelter: ShelterRecommendation;
  graph: RoadGraph;
  hazards: HazardZone[];
}): SafeRouteResult {
  const { originLat, originLng, originLabel, shelter, graph, hazards } = options;
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const startNode = findNearestRoadNode(originLat, originLng, graph.nodes);
  const goalNode = findNearestRoadNode(shelter.lat, shelter.lng, graph.nodes);

  const avoidedBlockedEdges = graph.edges
    .filter((e) => e.blocked)
    .map((e) => `${e.id}${e.blockReason ? ` (${e.blockReason})` : ''}`);

  // Build undirected adjacency list with hazard-aware edge costs
  const adj = new Map<string, { to: string; weight: number; rawKm: number }[]>();
  for (const node of graph.nodes) adj.set(node.id, []);

  for (const edge of graph.edges) {
    if (edge.blocked) continue;
    const { impassable, penaltyKm } = edgeMidpointHazardPenalty(edge, nodeMap, hazards);
    if (impassable) {
      avoidedBlockedEdges.push(`${edge.id} (hazard-impassable)`);
      continue;
    }
    const effectiveWeight = edge.distanceKm + penaltyKm;
    adj.get(edge.from)?.push({ to: edge.to, weight: effectiveWeight, rawKm: edge.distanceKm });
    adj.get(edge.to)?.push({ to: edge.from, weight: effectiveWeight, rawKm: edge.distanceKm });
  }

  // A* Search
  const openSet = new Set<string>([startNode.id]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startNode.id, 0]]);
  const rawDistance = new Map<string, number>([[startNode.id, 0]]);
  const fScore = new Map<string, number>([
    [startNode.id, haversineDistanceKm(startNode.lat, startNode.lng, goalNode.lat, goalNode.lng)]
  ]);

  while (openSet.size > 0) {
    let current = '';
    let lowestF = Infinity;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        current = id;
      }
    }

    if (current === goalNode.id) {
      const pathIds: string[] = [current];
      while (cameFrom.has(current)) {
        current = cameFrom.get(current)!;
        pathIds.unshift(current);
      }

      const pathNodes = pathIds.map((id) => nodeMap.get(id)!).filter(Boolean);
      const totalDistanceKm = Number((rawDistance.get(goalNode.id) ?? 0).toFixed(2));
      const estimatedMinutes = Math.max(2, Math.round(totalDistanceKm * 4 + 2));

      return {
        originLabel,
        destinationShelterId: shelter.id,
        destinationShelterName: shelter.name,
        pathNodeIds: pathIds,
        pathNodeNames: pathNodes.map((n) => n.name),
        coordinates: pathNodes.map((n) => [n.lat, n.lng]),
        totalDistanceKm,
        estimatedMinutes,
        avoidedBlockedEdges,
        status: 'route_found',
        isSimulated: true,
        disclaimer: ROUTE_SIMULATION_DISCLAIMER
      };
    }

    openSet.delete(current);
    const currentG = gScore.get(current) ?? Infinity;
    const currentRaw = rawDistance.get(current) ?? 0;

    for (const neighbor of adj.get(current) ?? []) {
      const tentativeG = currentG + neighbor.weight;
      if (tentativeG < (gScore.get(neighbor.to) ?? Infinity)) {
        cameFrom.set(neighbor.to, current);
        gScore.set(neighbor.to, tentativeG);
        rawDistance.set(neighbor.to, currentRaw + neighbor.rawKm);
        const nNode = nodeMap.get(neighbor.to)!;
        const h = haversineDistanceKm(nNode.lat, nNode.lng, goalNode.lat, goalNode.lng);
        fScore.set(neighbor.to, tentativeG + h);
        openSet.add(neighbor.to);
      }
    }
  }

  return {
    originLabel,
    destinationShelterId: shelter.id,
    destinationShelterName: shelter.name,
    pathNodeIds: [],
    pathNodeNames: [],
    coordinates: [],
    totalDistanceKm: 0,
    estimatedMinutes: 0,
    avoidedBlockedEdges,
    status: 'no_safe_route',
    isSimulated: true,
    disclaimer: ROUTE_SIMULATION_DISCLAIMER
  };
}
