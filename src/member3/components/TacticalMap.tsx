import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AlertTriangle, Layers, Map as MapIcon, Navigation, WifiOff } from 'lucide-react';
import type {
  HazardZone,
  Incident,
  ResourceUnit,
  RoadGraph,
  SafeRouteResult,
  ShelterDetail
} from '../../shared/contracts';

interface Props {
  incidents: Incident[];
  shelters: ShelterDetail[];
  resources: ResourceUnit[];
  hazards: HazardZone[];
  roadGraph: RoadGraph | null;
  activeRoute: SafeRouteResult | null;
  isOnline: boolean;
}

const BOUNDS = {
  minLat: 18.496,
  maxLat: 18.538,
  minLng: 73.798,
  maxLng: 73.888
};

function projectToSvg(lat: number, lng: number, width = 760, height = 360): [number, number] {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * (width - 60) + 30;
  const y =
    height - (((lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) * (height - 50) + 25);
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

export const TacticalMap: React.FC<Props> = ({
  incidents,
  shelters,
  resources,
  hazards,
  roadGraph,
  activeRoute,
  isOnline
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [forceOfflineView, setForceOfflineView] = useState(false);

  const showOfflineFallback = !isOnline || forceOfflineView;

  // Initialize Leaflet + OpenStreetMap when online and not forced into offline fallback
  useEffect(() => {
    if (showOfflineFallback || !mapContainerRef.current) {
      if (leafletMapRef.current) {
        try {
          leafletMapRef.current.remove();
        } catch {
          // Ignore teardown errors in headless DOM
        }
        leafletMapRef.current = null;
        layerGroupRef.current = null;
      }
      return;
    }

    const supportsSvg =
      typeof document !== 'undefined' &&
      typeof document.createElementNS === 'function' &&
      'createSVGRect' in document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    if (!supportsSvg) {
      setForceOfflineView(true);
      return;
    }

    try {
      if (!leafletMapRef.current) {
        const map = L.map(mapContainerRef.current, {
          center: [18.518, 73.848],
          zoom: 13,
          zoomControl: true
        });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19
        }).addTo(map);
        leafletMapRef.current = map;
        layerGroupRef.current = L.layerGroup().addTo(map);
      }

      const group = layerGroupRef.current;
      if (!group) return;
      group.clearLayers();

      // Road graph edges (blocked roads in dashed red)
      if (roadGraph) {
        const nodeMap = new Map(roadGraph.nodes.map((n) => [n.id, n]));
        for (const edge of roadGraph.edges) {
          const from = nodeMap.get(edge.from);
          const to = nodeMap.get(edge.to);
          if (!from || !to) continue;
          L.polyline(
            [
              [from.lat, from.lng],
              [to.lat, to.lng]
            ],
            {
              color: edge.blocked ? '#ef4444' : '#475569',
              weight: edge.blocked ? 4 : 2,
              dashArray: edge.blocked ? '6 6' : undefined,
              opacity: edge.blocked ? 0.9 : 0.6
            }
          )
            .bindPopup(
              edge.blocked
                ? `<strong>BLOCKED ROAD:</strong> ${edge.id}<br/>${edge.blockReason ?? ''}`
                : `Road: ${edge.id} (${edge.distanceKm} km)`
            )
            .addTo(group);
        }
      }

      // Active hazard zones
      for (const h of hazards.filter((hz) => hz.active)) {
        L.circle([h.lat, h.lng], {
          radius: h.radiusMeters,
          color: h.severity === 'critical' ? '#ef4444' : '#f59e0b',
          fillColor: h.severity === 'critical' ? '#ef4444' : '#f59e0b',
          fillOpacity: 0.22
        })
          .bindPopup(
            `<strong>${h.name}</strong><br/>${h.type.toUpperCase()} • ${h.severity.toUpperCase()}${
              h.isSimulated ? '<br/><em>[SIMULATION DATA]</em>' : ''
            }`
          )
          .addTo(group);
      }

      // SafeRoute polyline
      if (
        activeRoute &&
        activeRoute.status === 'route_found' &&
        activeRoute.coordinates.length > 1
      ) {
        L.polyline(activeRoute.coordinates, {
          color: '#22d3ee',
          weight: 5,
          opacity: 0.95
        })
          .bindPopup(
            `<strong>Simulated SafeRoute → ${activeRoute.destinationShelterName}</strong><br/>${activeRoute.totalDistanceKm} km (~${activeRoute.estimatedMinutes} min)<br/><em>${activeRoute.disclaimer}</em>`
          )
          .addTo(group);
      }

      // Shelters
      for (const s of shelters) {
        const color =
          s.status === 'open'
            ? '#10b981'
            : s.status === 'near_capacity'
              ? '#f59e0b'
              : '#ef4444';
        L.circleMarker([s.lat, s.lng], {
          radius: 9,
          color: '#ffffff',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.95
        })
          .bindPopup(
            `<strong>${s.name}</strong><br/>Status: ${s.status.toUpperCase()}<br/>Beds: ${s.availableBeds}/${s.totalCapacity}`
          )
          .addTo(group);
      }

      // Rescue units
      for (const r of resources) {
        L.circleMarker([r.lat, r.lng], {
          radius: 6,
          color: '#38bdf8',
          weight: 2,
          fillColor: r.status === 'available' ? '#0ea5e9' : '#a855f7',
          fillOpacity: 0.9
        })
          .bindPopup(`<strong>${r.name}</strong><br/>Status: ${r.status}`)
          .addTo(group);
      }

      // Incidents
      for (const inc of incidents) {
        if (inc.location.lat === null || inc.location.lng === null || inc.mergedIntoIncidentId) {
          continue;
        }
        L.circleMarker([inc.location.lat, inc.location.lng], {
          radius: 8,
          color: '#fef08a',
          weight: 2,
          fillColor: '#dc2626',
          fillOpacity: 0.95
        })
          .bindPopup(
            `<strong>SOS ${inc.id}</strong><br/>${inc.category.toUpperCase()} (Sev ${inc.severityScore}/10)<br/>Status: ${inc.rescueStatus}`
          )
          .addTo(group);
      }
    } catch {
      setForceOfflineView(true);
    }
  }, [showOfflineFallback, incidents, shelters, resources, hazards, roadGraph, activeRoute]);

  useEffect(() => {
    return () => {
      if (leafletMapRef.current) {
        try {
          leafletMapRef.current.remove();
        } catch {
          // Ignore teardown errors
        }
        leafletMapRef.current = null;
      }
    };
  }, []);

  const nodeMap = useMemo(
    () => new Map((roadGraph?.nodes ?? []).map((n) => [n.id, n])),
    [roadGraph]
  );

  return (
    <section
      data-testid="tactical-map-section"
      className="space-y-3 rounded-2xl border border-aegis-border bg-aegis-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <MapIcon className="h-4 w-4 text-cyan-400" />
            <span>
              Interactive Disaster Map{' '}
              {showOfflineFallback ? '(Offline Cached Vector Fallback)' : '(Leaflet + OSM)'}
            </span>
          </h3>
          <p className="text-[11px] text-slate-400">
            Showing {incidents.filter((i) => !i.mergedIntoIncidentId).length} incidents,{' '}
            {shelters.length} shelters, {resources.length} units,{' '}
            {hazards.filter((h) => h.active).length} hazards,{' '}
            {roadGraph?.edges.filter((e) => e.blocked).length ?? 0} blocked roads
          </p>
        </div>

        <button
          type="button"
          onClick={() => setForceOfflineView((v) => !v)}
          data-testid="toggle-offline-map-btn"
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
            showOfflineFallback
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
              : 'border-aegis-border bg-slate-900 text-slate-200 hover:bg-slate-800'
          }`}
        >
          {showOfflineFallback ? <WifiOff className="h-3.5 w-3.5" /> : <Layers className="h-3.5 w-3.5" />}
          <span>{showOfflineFallback ? 'Offline Vector Map Active' : 'Switch to Offline Vector Map'}</span>
        </button>
      </div>

      {activeRoute && (
        <div
          data-testid="route-simulation-disclaimer"
          className="flex items-start gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-[11px] text-cyan-100"
        >
          <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" />
          <div>
            {activeRoute.status === 'route_found' ? (
              <p className="font-semibold">
                Simulated SafeRoute to {activeRoute.destinationShelterName}:{' '}
                {activeRoute.pathNodeNames.join(' → ')} ({activeRoute.totalDistanceKm} km, ~
                {activeRoute.estimatedMinutes} min)
              </p>
            ) : (
              <p className="font-semibold text-red-300">
                No safe road path found to {activeRoute.destinationShelterName} (all connecting edges
                blocked or inside critical hazards).
              </p>
            )}
            <p className="text-[10px] text-amber-200">{activeRoute.disclaimer}</p>
          </div>
        </div>
      )}

      {/* Map Viewport */}
      {showOfflineFallback ? (
        <div
          data-testid="offline-fallback-map"
          className="overflow-hidden rounded-xl border border-aegis-border bg-slate-950 p-2"
        >
          <svg
            viewBox="0 0 760 360"
            className="h-72 w-full rounded-lg bg-[#070b14]"
            role="img"
            aria-label="Offline cached tactical road and shelter map"
          >
            {/* Cached grid lines */}
            {[90, 180, 270].map((y) => (
              <line key={`h-${y}`} x1="0" y1={y} x2="760" y2={y} stroke="#111b2e" strokeWidth="1" />
            ))}
            {[152, 304, 456, 608].map((x) => (
              <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="360" stroke="#111b2e" strokeWidth="1" />
            ))}

            {/* Road graph edges */}
            {roadGraph?.edges.map((edge) => {
              const f = nodeMap.get(edge.from);
              const t = nodeMap.get(edge.to);
              if (!f || !t) return null;
              const [x1, y1] = projectToSvg(f.lat, f.lng);
              const [x2, y2] = projectToSvg(t.lat, t.lng);
              return (
                <line
                  key={edge.id}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={edge.blocked ? '#ef4444' : '#334155'}
                  strokeWidth={edge.blocked ? 3.5 : 2}
                  strokeDasharray={edge.blocked ? '6 5' : undefined}
                />
              );
            })}

            {/* Hazard zones */}
            {hazards
              .filter((h) => h.active)
              .map((h) => {
                const [cx, cy] = projectToSvg(h.lat, h.lng);
                const r = Math.max(14, Math.min(48, Math.round(h.radiusMeters / 9)));
                return (
                  <g key={h.id}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={h.severity === 'critical' ? '#ef4444' : '#f59e0b'}
                      fillOpacity={0.22}
                      stroke={h.severity === 'critical' ? '#ef4444' : '#f59e0b'}
                      strokeWidth={1.5}
                    />
                    <text x={cx + 8} y={cy - 8} fill="#fcd34d" fontSize="9">
                      {h.type.toUpperCase()}
                    </text>
                  </g>
                );
              })}

            {/* Calculated SafeRoute polyline */}
            {activeRoute && activeRoute.coordinates.length > 1 && (
              <polyline
                fill="none"
                stroke="#22d3ee"
                strokeWidth="4"
                points={activeRoute.coordinates
                  .map(([lat, lng]) => projectToSvg(lat, lng).join(','))
                  .join(' ')}
              />
            )}

            {/* Road nodes */}
            {roadGraph?.nodes.map((node) => {
              const [cx, cy] = projectToSvg(node.lat, node.lng);
              return (
                <g key={node.id}>
                  <circle cx={cx} cy={cy} r={3.5} fill="#64748b" />
                  <text x={cx + 5} y={cy + 3} fill="#94a3b8" fontSize="9">
                    {node.name}
                  </text>
                </g>
              );
            })}

            {/* Shelters */}
            {shelters.map((s) => {
              const [cx, cy] = projectToSvg(s.lat, s.lng);
              const fill =
                s.status === 'open'
                  ? '#10b981'
                  : s.status === 'near_capacity'
                    ? '#f59e0b'
                    : '#ef4444';
              return (
                <g key={s.id}>
                  <rect
                    x={cx - 6}
                    y={cy - 6}
                    width={12}
                    height={12}
                    rx={3}
                    fill={fill}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                  <text x={cx + 9} y={cy + 3} fill="#a7f3d0" fontSize="10" fontWeight="bold">
                    {s.id} ({s.availableBeds})
                  </text>
                </g>
              );
            })}

            {/* Rescue units */}
            {resources.map((r) => {
              const [cx, cy] = projectToSvg(r.lat, r.lng);
              return (
                <circle
                  key={r.id}
                  cx={cx}
                  cy={cy}
                  r={5}
                  fill={r.status === 'available' ? '#38bdf8' : '#a855f7'}
                  stroke="#0f172a"
                  strokeWidth={1.5}
                />
              );
            })}

            {/* Active SOS incidents */}
            {incidents.map((inc) => {
              if (
                inc.location.lat === null ||
                inc.location.lng === null ||
                inc.mergedIntoIncidentId
              ) {
                return null;
              }
              const [cx, cy] = projectToSvg(inc.location.lat, inc.location.lng);
              return (
                <g key={inc.id}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={7}
                    fill="#dc2626"
                    stroke="#fef08a"
                    strokeWidth={2}
                  />
                  <text x={cx + 9} y={cy - 4} fill="#fecaca" fontSize="9" fontWeight="bold">
                    {inc.id}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <div
          ref={mapContainerRef}
          data-testid="leaflet-osm-map"
          className="h-72 w-full overflow-hidden rounded-xl border border-aegis-border bg-slate-950"
        />
      )}

      {/* Map Legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-red-600 ring-1 ring-yellow-200" /> SOS Incident
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500 ring-1 ring-white" /> Open Shelter
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Rescue Unit
        </span>
        <span className="inline-flex items-center gap-1">
          <AlertTriangle className="h-3 w-3 text-amber-400" /> Hazard Zone
        </span>
        <span className="inline-flex items-center gap-1 text-red-300">
          --- Blocked Road
        </span>
        <span className="inline-flex items-center gap-1 text-cyan-300">
          ━━ Simulated SafeRoute
        </span>
      </div>
    </section>
  );
};
