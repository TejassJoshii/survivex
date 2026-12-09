import React, { useMemo, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  Building2,
  Droplets,
  Fuel,
  HeartPulse,
  Navigation,
  RouteOff,
  UserMinus,
  UserPlus,
  Utensils
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useAegis } from '../../context/AegisContext';
import type { ShelterDetail } from '../../shared/contracts';
import { computeSafeRoute } from '../routingEngine';
import { calculateSurvivalCountdown, filterAndRankShelters } from '../shelterEngine';
import { TacticalMap } from './TacticalMap';

export const ShelterGridDashboard: React.FC = () => {
  const {
    incidents,
    resources,
    shelters,
    hazards,
    roadGraph,
    gridService,
    isOnline,
    activeIncident
  } = useAegis();

  const [selectedOriginNodeId, setSelectedOriginNodeId] = useState<string>('NODE-SHIVAJI');
  const [selectedShelterId, setSelectedShelterId] = useState<string>('SHL-PUNE-04');
  const [citizenNameInput, setCitizenNameInput] = useState<string>('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const rankedShelters = useMemo(
    () =>
      filterAndRankShelters(shelters, hazards, {
        lat: activeIncident?.location.lat ?? 18.5204,
        lng: activeIncident?.location.lng ?? 73.8567,
        category: activeIncident?.category
      }),
    [shelters, hazards, activeIncident]
  );

  const selectedRouteShelter = useMemo(
    () =>
      rankedShelters.find((s) => s.id === selectedShelterId) ??
      rankedShelters[0] ??
      shelters[0],
    [rankedShelters, shelters, selectedShelterId]
  );

  const originPoint = useMemo(() => {
    const node = roadGraph?.nodes.find((n) => n.id === selectedOriginNodeId);
    if (node) return { lat: node.lat, lng: node.lng, label: node.name };
    return { lat: 18.5308, lng: 73.8475, label: 'Shivajinagar Hub' };
  }, [roadGraph, selectedOriginNodeId]);

  const activeRoute = useMemo(() => {
    if (!roadGraph || !selectedRouteShelter) return null;
    return computeSafeRoute({
      originLat: originPoint.lat,
      originLng: originPoint.lng,
      originLabel: originPoint.label,
      shelter: selectedRouteShelter,
      graph: roadGraph,
      hazards
    });
  }, [roadGraph, selectedRouteShelter, originPoint, hazards]);

  const occupancyChartData = useMemo(
    () =>
      shelters.map((s) => ({
        name: s.id.replace('SHL-PUNE-', 'SHL-'),
        Occupied: s.currentOccupancy,
        Available: s.availableBeds
      })),
    [shelters]
  );

  const survivalChartData = useMemo(
    () =>
      shelters.map((s) => {
        const c = calculateSurvivalCountdown(s);
        return {
          name: s.id.replace('SHL-PUNE-', 'SHL-'),
          WaterHrs: c.waterHours,
          FoodHrs: c.foodHours,
          FuelHrs: c.fuelHours
        };
      }),
    [shelters]
  );

  const handleCheckIn = async (shelter: ShelterDetail) => {
    setActionErr(null);
    try {
      const updated = await gridService.checkInCitizen(
        shelter.id,
        citizenNameInput || `Citizen-${Date.now().toString().slice(-3)}`
      );
      setCitizenNameInput('');
      setActionMsg(`Checked in to ${updated.name} (Occupied: ${updated.currentOccupancy}/${updated.totalCapacity})`);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Check-in failed');
    }
  };

  const handleCheckOut = async (shelter: ShelterDetail) => {
    setActionErr(null);
    try {
      const updated = await gridService.checkOutCitizen(shelter.id);
      setActionMsg(`Checked out from ${updated.name} (Available: ${updated.availableBeds})`);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Check-out failed');
    }
  };

  const handleRestock = async (shelter: ShelterDetail) => {
    setActionErr(null);
    const updated = await gridService.updateInventory(shelter.id, {
      waterLiters: shelter.inventory.waterLiters + 400,
      foodRations: shelter.inventory.foodRations + 200,
      fuelLiters: shelter.inventory.fuelLiters + 100
    });
    setActionMsg(`Resupplied ${updated.name} (+400L water, +200 rations, +100L fuel)`);
  };

  const totalBedsOpen = shelters.reduce((sum, s) => sum + s.availableBeds, 0);
  const totalOccupied = shelters.reduce((sum, s) => sum + s.currentOccupancy, 0);
  const resupplyAlertCount = shelters.reduce(
    (sum, s) => sum + calculateSurvivalCountdown(s).resupplyWarnings.length,
    0
  );

  return (
    <div className="space-y-4" data-testid="sheltergrid-dashboard">
      {/* KPI Header */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-aegis-border bg-aegis-card p-3">
          <span className="text-[11px] text-slate-400">Open / Total Shelters</span>
          <p className="mt-1 text-2xl font-black text-white">
            {shelters.filter((s) => s.status === 'open' || s.status === 'near_capacity').length}/
            {shelters.length}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
          <span className="text-[11px] text-emerald-200">Available Beds</span>
          <p className="mt-1 text-2xl font-black text-emerald-300" data-testid="kpi-open-beds">
            {totalBedsOpen}
          </p>
        </div>
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3">
          <span className="text-[11px] text-sky-200">Checked-In Citizens</span>
          <p className="mt-1 text-2xl font-black text-sky-300">{totalOccupied}</p>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
          <span className="text-[11px] text-amber-200">Resupply Warnings</span>
          <p className="mt-1 text-2xl font-black text-amber-300" data-testid="kpi-resupply-warnings">
            {resupplyAlertCount}
          </p>
        </div>
      </div>

      {actionMsg && (
        <div
          data-testid="sheltergrid-action-msg"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200"
        >
          {actionMsg}
        </div>
      )}
      {actionErr && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2 text-xs font-semibold text-red-200"
        >
          {actionErr}
        </div>
      )}

      {/* Interactive Tactical Map (Leaflet + OSM + Offline Fallback) */}
      <TacticalMap
        incidents={incidents}
        shelters={shelters}
        resources={resources}
        hazards={hazards}
        roadGraph={roadGraph}
        activeRoute={activeRoute}
        isOnline={isOnline}
      />

      {/* SafeRoute A* Controls + Road Blockages */}
      <section className="grid gap-4 rounded-2xl border border-aegis-border bg-aegis-card p-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Navigation className="h-4 w-4 text-cyan-400" />
            <span>SafeRoute A* Pathfinder (Cached Road Graph)</span>
          </h3>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">Origin Road Node</span>
              <select
                value={selectedOriginNodeId}
                onChange={(e) => setSelectedOriginNodeId(e.target.value)}
                data-testid="saferoute-origin-select"
                className="w-full rounded-xl border border-aegis-border bg-slate-950 px-3 py-2 text-white"
              >
                {roadGraph?.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">Destination Shelter</span>
              <select
                value={selectedRouteShelter?.id ?? ''}
                onChange={(e) => setSelectedShelterId(e.target.value)}
                data-testid="saferoute-dest-select"
                className="w-full rounded-xl border border-aegis-border bg-slate-950 px-3 py-2 text-white"
              >
                {shelters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.status})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {activeRoute && (
            <div
              data-testid="saferoute-result-box"
              className="rounded-xl border border-cyan-500/30 bg-slate-950/80 p-3 text-xs"
            >
              {activeRoute.status === 'route_found' ? (
                <>
                  <p className="font-bold text-cyan-300">
                    Path: {activeRoute.pathNodeNames.join(' → ')}
                  </p>
                  <p className="mt-1 text-slate-300">
                    Distance: <strong>{activeRoute.totalDistanceKm} km</strong> • Est.{' '}
                    <strong>{activeRoute.estimatedMinutes} min</strong>
                  </p>
                </>
              ) : (
                <p className="font-bold text-red-300">
                  No safe route available — all connecting edges blocked.
                </p>
              )}
              {activeRoute.avoidedBlockedEdges.length > 0 && (
                <p className="mt-1 text-[11px] text-amber-300">
                  Avoided: {activeRoute.avoidedBlockedEdges.join(', ')}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Road Blockage Controls */}
        <div className="space-y-2">
          <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <RouteOff className="h-4 w-4 text-red-400" />
            <span>Road Segments (Toggle Blockages to Recalculate A*)</span>
          </h4>
          <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto pr-1 text-[11px]">
            {roadGraph?.edges.map((edge) => (
              <button
                key={edge.id}
                type="button"
                onClick={() =>
                  void gridService.toggleRoadBlock(
                    edge.id,
                    !edge.blocked,
                    !edge.blocked ? 'Manual roadblock' : undefined
                  )
                }
                data-testid={`toggle-road-${edge.id}`}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 font-mono transition-colors ${
                  edge.blocked
                    ? 'border-red-500/60 bg-red-600/20 text-red-200'
                    : 'border-aegis-border bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span className="truncate">{edge.id.replace('EDGE-', '')}</span>
                <span className="font-bold">{edge.blocked ? 'BLOCKED' : `${edge.distanceKm}k`}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Recharts Analytics: Occupancy & Supply Survival Countdown */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-aegis-border bg-aegis-card p-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            Shelter Occupancy vs Available Beds
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height={200} minWidth={200}>
              <BarChart data={occupancyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Occupied" stackId="a" fill="#f59e0b" />
                <Bar dataKey="Available" stackId="a" fill="#10b981" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-aegis-border bg-aegis-card p-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            Supply Survival Countdown (Hours Remaining)
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height={200} minWidth={200}>
              <BarChart data={survivalChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="WaterHrs" fill="#38bdf8" />
                <Bar dataKey="FoodHrs" fill="#22c55e" />
                <Bar dataKey="FuelHrs" fill="#f97316" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Shelter Management Cards */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Building2 className="h-4 w-4 text-emerald-400" />
            <span>Shelter Management, Check-In/Out & Survival Inventory</span>
          </h3>
          <input
            type="text"
            value={citizenNameInput}
            onChange={(e) => setCitizenNameInput(e.target.value)}
            placeholder="Citizen ID / Name for Check-In..."
            data-testid="checkin-citizen-input"
            className="rounded-xl border border-aegis-border bg-slate-950 px-3 py-1.5 text-xs text-white"
          />
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {shelters.map((shelter) => {
            const countdown = calculateSurvivalCountdown(shelter);
            return (
              <article
                key={shelter.id}
                data-testid={`manage-shelter-${shelter.id}`}
                className="space-y-3 rounded-2xl border border-aegis-border bg-aegis-card p-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">{shelter.name}</h4>
                    <p className="text-[11px] text-slate-400">
                      {shelter.id} • {shelter.address}
                    </p>
                  </div>

                  <select
                    value={shelter.status}
                    onChange={(e) =>
                      void gridService.updateShelterStatus(
                        shelter.id,
                        e.target.value as ShelterDetail['status']
                      )
                    }
                    data-testid={`status-select-${shelter.id}`}
                    className="rounded-lg border border-aegis-border bg-slate-950 px-2 py-1 text-[11px] font-bold uppercase text-white"
                  >
                    <option value="open">OPEN</option>
                    <option value="near_capacity">NEAR CAPACITY</option>
                    <option value="full">FULL</option>
                    <option value="closed">CLOSED</option>
                  </select>
                </div>

                {/* Capacity & Facilities */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-900 px-2 py-1 font-mono font-bold text-emerald-300">
                    Occupied: {shelter.currentOccupancy}/{shelter.totalCapacity} ({shelter.availableBeds}{' '}
                    free)
                  </span>
                  {shelter.medicalSupport && (
                    <span className="inline-flex items-center gap-1 rounded bg-red-500/15 px-2 py-1 text-red-200">
                      <HeartPulse className="h-3 w-3" /> Medical
                    </span>
                  )}
                  {shelter.wheelchairAccessible && (
                    <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-2 py-1 text-sky-200">
                      <Accessibility className="h-3 w-3" /> Accessible
                    </span>
                  )}
                </div>

                {/* Survival Countdown */}
                <div
                  data-testid={`survival-countdown-${shelter.id}`}
                  className="grid grid-cols-3 gap-2 rounded-xl bg-slate-950/70 p-2.5 text-center"
                >
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] text-sky-300">
                      <Droplets className="h-3 w-3" /> Water
                    </span>
                    <p className="font-mono font-bold text-white">{countdown.waterHours}h</p>
                    <p className="text-[10px] text-slate-500">{shelter.inventory.waterLiters}L</p>
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
                      <Utensils className="h-3 w-3" /> Food
                    </span>
                    <p className="font-mono font-bold text-white">{countdown.foodHours}h</p>
                    <p className="text-[10px] text-slate-500">{shelter.inventory.foodRations} rat</p>
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-300">
                      <Fuel className="h-3 w-3" /> Fuel
                    </span>
                    <p className="font-mono font-bold text-white">{countdown.fuelHours}h</p>
                    <p className="text-[10px] text-slate-500">{shelter.inventory.fuelLiters}L</p>
                  </div>
                </div>

                {countdown.resupplyWarnings.length > 0 && (
                  <div
                    data-testid={`resupply-warnings-${shelter.id}`}
                    className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-amber-200"
                  >
                    {countdown.resupplyWarnings.map((w, idx) => (
                      <p key={idx} className="flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{w}</span>
                      </p>
                    ))}
                  </div>
                )}

                {/* Check-in / Check-out / Restock */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCheckIn(shelter)}
                    data-testid={`checkin-btn-${shelter.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 font-bold text-white hover:bg-emerald-500"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Check In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCheckOut(shelter)}
                    data-testid={`checkout-btn-${shelter.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-aegis-border bg-slate-900 px-3 py-2 font-bold text-slate-200 hover:bg-slate-800"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                    <span>Check Out</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRestock(shelter)}
                    data-testid={`restock-btn-${shelter.id}`}
                    className="rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 font-bold text-sky-200 hover:bg-sky-500/25"
                  >
                    + Restock
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
