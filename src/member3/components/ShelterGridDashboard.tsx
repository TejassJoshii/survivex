import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Droplets,
  Fuel,
  Home,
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
import { haversineDistanceKm } from '../../services/member3Bridge';
import type { ShelterDetail } from '../../shared/contracts';
import { computeSafeRoute } from '../routingEngine';
import { calculateSurvivalCountdown, filterAndRankShelters } from '../shelterEngine';
import { TacticalMap } from './TacticalMap';

type GridTab = 'overview' | 'inventory' | 'checkin';

export const ShelterGridDashboard: React.FC = () => {
  const {
    incidents,
    resources,
    shelters,
    hazards,
    roadGraph,
    gridService,
    commandService,
    isOnline,
    activeIncident
  } = useAegis();

  const [activeTab, setActiveTab] = useState<GridTab>('overview');
  const [selectedShelterId, setSelectedShelterId] = useState<string>('SHL-PUNE-01');
  const [selectedOriginNodeId, setSelectedOriginNodeId] = useState<string>('NODE-SHIVAJI');
  const [routeShelterId, setRouteShelterId] = useState<string>('SHL-PUNE-04');
  const [citizenNameInput, setCitizenNameInput] = useState<string>('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const selectedShelter: ShelterDetail | undefined = useMemo(
    () => shelters.find((s) => s.id === selectedShelterId) ?? shelters[0],
    [shelters, selectedShelterId]
  );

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
      rankedShelters.find((s) => s.id === routeShelterId) ??
      rankedShelters[0] ??
      shelters[0],
    [rankedShelters, shelters, routeShelterId]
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
        name: s.id.replace('SHL-PUNE-', 'SH-'),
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
          name: s.id.replace('SHL-PUNE-', 'SH-'),
          WaterHrs: c.waterHours,
          FoodHrs: c.foodHours,
          FuelHrs: c.fuelHours
        };
      }),
    [shelters]
  );

  const nearbyIncidentFlag = useMemo(() => {
    if (!selectedShelter) return false;
    return incidents.some((inc) => {
      if (inc.mergedIntoIncidentId || inc.location.lat === null || inc.location.lng === null) {
        return false;
      }
      return (
        haversineDistanceKm(
          selectedShelter.lat,
          selectedShelter.lng,
          inc.location.lat,
          inc.location.lng
        ) <= 3
      );
    });
  }, [selectedShelter, incidents]);

  const handleCheckIn = async (shelter: ShelterDetail) => {
    setActionErr(null);
    try {
      const updated = await gridService.checkInCitizen(
        shelter.id,
        citizenNameInput || `Citizen-${Date.now().toString().slice(-3)}`
      );
      setCitizenNameInput('');
      setActionMsg(
        `Checked in to ${updated.name} (${updated.currentOccupancy}/${updated.totalCapacity} occupied)`
      );
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Check-in failed');
    }
  };

  const handleCheckOut = async (shelter: ShelterDetail) => {
    setActionErr(null);
    try {
      const updated = await gridService.checkOutCitizen(shelter.id);
      setActionMsg(
        `Checked out from ${updated.name} (${updated.availableBeds} beds available)`
      );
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
    setActionMsg(
      `Resupply delivered to ${updated.name} (+400L water, +200 rations, +100L fuel)`
    );
  };

  const handleReportSiteHazard = async (shelter: ShelterDetail) => {
    await gridService.addHazard({
      name: `Site Hazard near ${shelter.name}`,
      type: 'other',
      severity: 'high',
      lat: shelter.lat,
      lng: shelter.lng,
      radiusMeters: 200,
      active: true,
      isSimulated: false,
      description: `Reported at ${shelter.name} by ShelterGrid Admin`
    });
    await commandService.publishBroadcast({
      title: `Shelter Safety Review: ${shelter.name}`,
      message: `Site hazard flagged near ${shelter.name}. SafeRoute & recommendations updated.`,
      severity: 'high',
      targetCategories: ['other'],
      createdBy: 'ShelterGrid Admin'
    });
    setActionMsg(`Reported site hazard near ${shelter.name}`);
  };

  const selectedCountdown = selectedShelter
    ? calculateSurvivalCountdown(selectedShelter)
    : null;

  return (
    <div className="space-y-5" data-testid="sheltergrid-dashboard">
      {/* SURVIVEX Shelter Operations Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-orange-400">
            — Shelter Operations
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-white">ShelterGrid</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Coordinate occupancy, facilities and resupply across evacuation sites.
          </p>
        </div>

        {/* Hidden/Compact KPI badges keeping testids available */}
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-lg border border-aegis-border bg-aegis-card px-2.5 py-1.5 text-slate-300">
            Open Beds:{' '}
            <strong className="font-mono text-emerald-400" data-testid="kpi-open-beds">
              {shelters.reduce((sum, s) => sum + s.availableBeds, 0)}
            </strong>
          </span>
          <span className="rounded-lg border border-aegis-border bg-aegis-card px-2.5 py-1.5 text-slate-300">
            Alerts:{' '}
            <strong className="font-mono text-amber-300" data-testid="kpi-resupply-warnings">
              {shelters.reduce(
                (sum, s) => sum + calculateSurvivalCountdown(s).resupplyWarnings.length,
                0
              )}
            </strong>
          </span>
        </div>
      </div>

      {/* Overview / Inventory / Check-in-out Pill Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'inventory', label: 'Inventory' },
            { id: 'checkin', label: 'Check-in / out' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            data-testid={`sheltergrid-tab-${tab.id}`}
            className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? 'border-orange-500/60 bg-orange-500/15 text-orange-200'
                : 'border-aegis-border bg-aegis-card text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {actionMsg && (
        <div
          data-testid="sheltergrid-action-msg"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-200"
        >
          {actionMsg}
        </div>
      )}
      {actionErr && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-200"
        >
          {actionErr}
        </div>
      )}

      {/* Horizontal Shelter Selector Row (Matching SURVIVEX Screenshot) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {shelters.map((s, idx) => {
          const isSelected = selectedShelter?.id === s.id;
          const pct = Math.min(
            100,
            Math.round((s.currentOccupancy / Math.max(1, s.totalCapacity)) * 100)
          );
          const shortId = `SH-0${idx + 1}`;
          const statusStyle =
            s.status === 'open'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : s.status === 'near_capacity'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-red-500/40 bg-red-500/10 text-red-300';

          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelectedShelterId(s.id);
                setRouteShelterId(s.id);
              }}
              data-testid={`shelter-selector-${s.id}`}
              className={`rounded-xl border p-3.5 text-left transition-colors ${
                isSelected
                  ? 'border-orange-500/70 bg-[#18130E]'
                  : 'border-aegis-border bg-aegis-card hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                  <Home
                    className={`h-3.5 w-3.5 ${
                      isSelected ? 'text-orange-400' : 'text-emerald-400'
                    }`}
                  />
                  {shortId}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${statusStyle}`}
                >
                  {s.status.replace('_', ' ')}
                </span>
              </div>

              <p
                className={`mt-2 truncate text-sm font-bold ${
                  isSelected ? 'text-orange-400' : 'text-white'
                }`}
              >
                {s.name}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                {s.currentOccupancy} / {s.totalCapacity} occupied
              </p>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full ${
                    s.status === 'full' || s.status === 'closed'
                      ? 'bg-red-500'
                      : s.status === 'near_capacity'
                        ? 'bg-amber-400'
                        : 'bg-emerald-500'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Shelter Detail Card (Matching SURVIVEX Screenshot) */}
      {selectedShelter && selectedCountdown && (
        <section
          data-testid={`manage-shelter-${selectedShelter.id}`}
          className="space-y-4 rounded-xl border border-aegis-border bg-aegis-card p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white">{selectedShelter.name}</h3>
              <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                {selectedShelter.id} • Updated{' '}
                {new Date(selectedShelter.updatedAt).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false
                })}{' '}
                IST • {selectedShelter.lat.toFixed(4)}, {selectedShelter.lng.toFixed(4)}
              </p>
            </div>

            <select
              value={selectedShelter.status}
              onChange={(e) =>
                void gridService.updateShelterStatus(
                  selectedShelter.id,
                  e.target.value as ShelterDetail['status']
                )
              }
              data-testid={`status-select-${selectedShelter.id}`}
              className="rounded-lg border border-aegis-border bg-aegis-bg px-2.5 py-1 text-[11px] font-bold uppercase text-white"
            >
              <option value="open">OPEN</option>
              <option value="near_capacity">NEAR CAPACITY</option>
              <option value="full">FULL</option>
              <option value="closed">CLOSED</option>
            </select>
          </div>

          {(nearbyIncidentFlag || selectedCountdown.resupplyWarnings.length > 0) && (
            <div className="rounded-lg border border-amber-500/40 bg-[#1B170F] px-3.5 py-2.5 text-xs text-amber-200">
              {nearbyIncidentFlag
                ? 'Nearby incident reported. Review shelter safety.'
                : selectedCountdown.resupplyWarnings[0]}
            </div>
          )}

          {/* 3-Column Water / Food / Generator Survival Box */}
          <div
            data-testid={`survival-countdown-${selectedShelter.id}`}
            className="grid grid-cols-3 gap-3 rounded-lg border border-aegis-border bg-aegis-bg/70 p-3.5"
          >
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Droplets className="h-3 w-3 text-sky-400" /> Water
              </span>
              <p className="mt-1 font-mono text-sm font-bold text-white">
                {selectedCountdown.waterHours}.0 h
              </p>
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Utensils className="h-3 w-3 text-emerald-400" /> Food
              </span>
              <p className="mt-1 font-mono text-sm font-bold text-white">
                {selectedCountdown.foodHours}.0 h
              </p>
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Fuel className="h-3 w-3 text-orange-400" /> Generator
              </span>
              <p className="mt-1 font-mono text-sm font-bold text-white">
                {selectedCountdown.fuelHours}.0 h
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            Planning estimates using current occupancy ({selectedShelter.currentOccupancy}) and
            configured consumption rates.
          </p>

          <p className="text-xs text-slate-300">
            {selectedShelter.medicalSupport ? 'Medical care available' : 'Basic first aid'} •{' '}
            {selectedShelter.wheelchairAccessible ? 'Accessible entrance' : 'Stair access only'} •{' '}
            {selectedShelter.amenities.join(' • ')}
          </p>

          {/* Action Buttons Row */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void gridService.updateShelterStatus(selectedShelter.id, 'open')}
              className="rounded-lg border border-aegis-border bg-aegis-surface px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Reopen
            </button>
            <button
              type="button"
              onClick={() => void gridService.updateShelterStatus(selectedShelter.id, 'closed')}
              className="rounded-lg border border-aegis-border bg-aegis-surface px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Close shelter
            </button>
            <button
              type="button"
              onClick={() => void gridService.updateShelterStatus(selectedShelter.id, 'full')}
              className="rounded-lg border border-aegis-border bg-aegis-surface px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Mark full
            </button>
            <button
              type="button"
              onClick={() => void handleRestock(selectedShelter)}
              data-testid={`restock-btn-${selectedShelter.id}`}
              className="rounded-lg border border-aegis-border bg-aegis-surface px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Request resupply
            </button>
            <button
              type="button"
              onClick={() => void handleReportSiteHazard(selectedShelter)}
              className="rounded-lg border border-aegis-border bg-aegis-surface px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Report site hazard
            </button>
          </div>
        </section>
      )}

      {/* Resupply Warnings Across All Shelters (always visible when any shelter hits threshold) */}
      {shelters.map((shelter) => {
        const c = calculateSurvivalCountdown(shelter);
        if (c.resupplyWarnings.length === 0) return null;
        return (
          <div
            key={`warn-${shelter.id}`}
            data-testid={`resupply-warnings-${shelter.id}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
          >
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <strong>{shelter.name}:</strong> {c.resupplyWarnings.join(' • ')}
            </span>
            <button
              type="button"
              onClick={() => void handleRestock(shelter)}
              className="rounded-lg bg-orange-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-orange-500"
            >
              + Restock
            </button>
          </div>
        );
      })}

      {/* Check-in / Check-out Panel (shown in checkin tab or quick bar) */}
      {activeTab === 'checkin' && selectedShelter && (
        <section className="space-y-3 rounded-xl border border-aegis-border bg-aegis-card p-4 text-xs">
          <h3 className="text-sm font-bold text-white">
            Citizen Check-In / Check-Out — {selectedShelter.name}
          </h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={citizenNameInput}
              onChange={(e) => setCitizenNameInput(e.target.value)}
              placeholder="Citizen ID / Name..."
              data-testid="checkin-citizen-input"
              className="flex-1 rounded-lg border border-aegis-border bg-aegis-bg px-3 py-2 text-white"
            />
            <button
              type="button"
              onClick={() => void handleCheckIn(selectedShelter)}
              data-testid={`checkin-btn-${selectedShelter.id}`}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-2 font-bold text-white hover:bg-emerald-500"
            >
              <UserPlus className="h-3.5 w-3.5" /> Check In
            </button>
            <button
              type="button"
              onClick={() => void handleCheckOut(selectedShelter)}
              data-testid={`checkout-btn-${selectedShelter.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-aegis-border bg-aegis-bg px-3.5 py-2 font-bold text-slate-200 hover:bg-slate-800"
            >
              <UserMinus className="h-3.5 w-3.5" /> Check Out
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selectedShelter.checkedInCitizens.map((cit) => (
              <span
                key={cit}
                className="rounded-md border border-aegis-border bg-aegis-bg px-2 py-1 font-mono text-[11px] text-slate-300"
              >
                {cit}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Inventory & Recharts Tab */}
      {activeTab === 'inventory' && (
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-aegis-border bg-aegis-card p-4">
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
                  <Bar dataKey="Occupied" stackId="a" fill="#f97316" />
                  <Bar dataKey="Available" stackId="a" fill="#10b981" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-aegis-border bg-aegis-card p-4">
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
                  <Bar dataKey="FoodHrs" fill="#10b981" />
                  <Bar dataKey="FuelHrs" fill="#f97316" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

      {/* Interactive Tactical Map + SafeRoute A* Controls */}
      <TacticalMap
        incidents={incidents}
        shelters={shelters}
        resources={resources}
        hazards={hazards}
        roadGraph={roadGraph}
        activeRoute={activeRoute}
        isOnline={isOnline}
      />

      <section className="grid gap-4 rounded-xl border border-aegis-border bg-aegis-card p-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Navigation className="h-4 w-4 text-orange-400" />
            <span>SafeRoute A* Pathfinder (Cached Road Graph)</span>
          </h3>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">Origin Road Node</span>
              <select
                value={selectedOriginNodeId}
                onChange={(e) => setSelectedOriginNodeId(e.target.value)}
                data-testid="saferoute-origin-select"
                className="w-full rounded-lg border border-aegis-border bg-aegis-bg px-3 py-2 text-white"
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
                onChange={(e) => setRouteShelterId(e.target.value)}
                data-testid="saferoute-dest-select"
                className="w-full rounded-lg border border-aegis-border bg-aegis-bg px-3 py-2 text-white"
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
              className="rounded-lg border border-aegis-border bg-aegis-bg p-3 text-xs"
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
                    : 'border-aegis-border bg-aegis-bg text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span className="truncate">{edge.id.replace('EDGE-', '')}</span>
                <span className="font-bold">{edge.blocked ? 'BLOCKED' : `${edge.distanceKm}k`}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
