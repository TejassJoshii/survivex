import React, { useEffect, useMemo, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  Building2,
  HeartHandshake,
  MapPin,
  Navigation,
  Phone
} from 'lucide-react';
import { useAegis } from '../../context/AegisContext';
import { computeSafeRoute } from '../../member3/routingEngine';
import { captureBestLocation } from '../../services/deviceContext';
import { member3ShelterBridge } from '../../services/member3Bridge';
import type { SafeRouteResult, ShelterRecommendation } from '../../shared/contracts';

export const ShelterRecommendationsPanel: React.FC = () => {
  const {
    activeIncident,
    lowPowerMode,
    t,
    shelters: gridShelters,
    hazards,
    roadGraph
  } = useAegis();
  const [shelters, setShelters] = useState<ShelterRecommendation[]>([]);
  const [needsMedical, setNeedsMedical] = useState(false);
  const [needsAccessibility, setNeedsAccessibility] = useState(false);
  const [loading, setLoading] = useState(true);
  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number }>({
    lat: 18.5204,
    lng: 73.8567
  });
  const [routeTargetId, setRouteTargetId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      try {
        const loc =
          activeIncident?.location && activeIncident.location.lat !== null
            ? activeIncident.location
            : await captureBestLocation({ lowPowerMode });

        if (active && loc.lat !== null && loc.lng !== null) {
          setOriginCoords({ lat: loc.lat, lng: loc.lng });
        }

        const list = await member3ShelterBridge.getRecommendedShelters({
          lat: loc.lat,
          lng: loc.lng,
          category: activeIncident?.category,
          needsMedical,
          needsAccessibility
        });
        if (active) {
          setShelters(list);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeIncident, lowPowerMode, needsMedical, needsAccessibility, gridShelters, hazards]);

  const previewRoute: SafeRouteResult | null = useMemo(() => {
    if (!routeTargetId || !roadGraph) return null;
    const target = shelters.find((s) => s.id === routeTargetId);
    if (!target) return null;
    return computeSafeRoute({
      originLat: originCoords.lat,
      originLng: originCoords.lng,
      originLabel: activeIncident ? `SOS ${activeIncident.id}` : 'Current Location',
      shelter: target,
      graph: roadGraph,
      hazards
    });
  }, [routeTargetId, roadGraph, shelters, originCoords, activeIncident, hazards]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <Building2 className="h-5 w-5 text-sky-400" />
          <span>{t.sheltersTitle}</span>
        </h2>
        <p className="text-xs text-slate-400">{t.sheltersSubtitle}</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setNeedsMedical((v) => !v)}
          aria-pressed={needsMedical}
          data-testid="filter-medical-shelters"
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
            needsMedical
              ? 'border-red-400 bg-red-600/20 text-red-100'
              : 'border-aegis-border bg-aegis-card text-slate-300'
          }`}
        >
          <HeartHandshake className="h-4 w-4" />
          <span>Medical Support</span>
        </button>

        <button
          type="button"
          onClick={() => setNeedsAccessibility((v) => !v)}
          aria-pressed={needsAccessibility}
          data-testid="filter-accessible-shelters"
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
            needsAccessibility
              ? 'border-sky-400 bg-sky-600/20 text-sky-100'
              : 'border-aegis-border bg-aegis-card text-slate-300'
          }`}
        >
          <Accessibility className="h-4 w-4" />
          <span>Wheelchair Accessible</span>
        </button>
      </div>

      {previewRoute && (
        <div
          data-testid="citizen-saferoute-preview"
          className="rounded-2xl border border-cyan-500/40 bg-cyan-500/10 p-3 text-xs"
        >
          <p className="font-bold text-cyan-200">
            <Navigation className="mr-1 inline h-3.5 w-3.5" />
            {previewRoute.status === 'route_found'
              ? `Route to ${previewRoute.destinationShelterName}: ${previewRoute.pathNodeNames.join(' → ')} (${previewRoute.totalDistanceKm} km, ~${previewRoute.estimatedMinutes} min)`
              : `No clear road path found to ${previewRoute.destinationShelterName}`}
          </p>
          <p className="mt-1 text-[10px] text-amber-200">{previewRoute.disclaimer}</p>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-aegis-border p-6 text-center text-xs text-slate-400">
          Loading Member 3 shelter recommendations...
        </div>
      ) : shelters.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-aegis-border p-6 text-center text-xs text-slate-400">
          No matching open shelters found for selected filters.
        </div>
      ) : (
        <div className="space-y-3">
          {shelters.map((shelter) => (
            <article
              key={shelter.id}
              data-testid={`shelter-card-${shelter.id}`}
              className={`rounded-2xl border p-4 ${
                lowPowerMode
                  ? 'border-neutral-800 bg-black'
                  : 'border-aegis-border bg-aegis-card'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">{shelter.name}</h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                    <MapPin className="h-3.5 w-3.5 text-sky-400" />
                    <span>{shelter.address}</span>
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    shelter.status === 'open'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {shelter.status.replace('_', ' ')}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <span className="block text-[10px] text-slate-400">Distance</span>
                  <span className="font-mono font-bold text-white">
                    {shelter.distanceKm > 0 ? `${shelter.distanceKm} km` : 'Cached'}
                  </span>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <span className="block text-[10px] text-slate-400">Beds Open</span>
                  <span className="font-mono font-bold text-emerald-300">
                    {shelter.availableBeds}/{shelter.totalCapacity}
                  </span>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <span className="block text-[10px] text-slate-400">Data Source</span>
                  <span className="font-semibold text-sky-300">
                    {shelter.source === 'member3_live' ? 'Member 3 Live' : 'Offline Cache'}
                  </span>
                </div>
              </div>

              {shelter.resupplyWarnings && shelter.resupplyWarnings.length > 0 && (
                <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                  <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                  {shelter.resupplyWarnings[0]}
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-1">
                {shelter.amenities.map((a) => (
                  <span
                    key={a}
                    className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200"
                  >
                    {a}
                  </span>
                ))}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                {roadGraph && (
                  <button
                    type="button"
                    onClick={() => setRouteTargetId(shelter.id)}
                    data-testid={`citizen-route-btn-${shelter.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>Preview Simulated SafeRoute</span>
                  </button>
                )}

                {shelter.contactPhone && (
                  <a
                    href={`tel:${shelter.contactPhone}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 hover:underline"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>Call {shelter.contactPhone}</span>
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
