import React from 'react';
import {
  Activity,
  Building2,
  Copy,
  Laptop,
  Map as MapIcon,
  Shield,
  UserCheck
} from 'lucide-react';
import { useAegis } from '../../context/AegisContext';

export type StationId = 'all' | 'citizen' | 'responder' | 'shelter';

interface Props {
  activeStation: StationId;
  onSelectStation: (station: StationId) => void;
}

export const WorkspaceOverview: React.FC<Props> = ({
  activeStation,
  onSelectStation
}) => {
  const { incidents, resources, shelters, hazards, roadGraph, commandService, refreshData } =
    useAegis();

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';

  const stations: {
    id: Exclude<StationId, 'all'>;
    laptop: string;
    title: string;
    desc: string;
    url: string;
    Icon: React.FC<{ className?: string }>;
    accent: string;
  }[] = [
    {
      id: 'citizen',
      laptop: 'Laptop 1',
      title: 'Citizen Portal Station',
      desc: 'One-tap QuickSOS, Rescue Tracker, LifeGuard AI (EN/HI/MR), Blackout QR & Shelters.',
      url: `${origin}/?station=citizen`,
      Icon: UserCheck,
      accent: 'border-red-500/40 bg-red-500/10 text-red-300'
    },
    {
      id: 'responder',
      laptop: 'Laptop 2',
      title: 'Responder Command Station',
      desc: 'Priority queue, rule-based auto-triage, transactional dispatch & emergency broadcasts.',
      url: `${origin}/?station=responder`,
      Icon: Shield,
      accent: 'border-orange-500/40 bg-orange-500/10 text-orange-300'
    },
    {
      id: 'shelter',
      laptop: 'Laptop 3',
      title: 'ShelterGrid Admin Station',
      desc: 'Live occupancy, check-in/out, water/food/fuel survival countdown, SafeRoute & Doomsday.',
      url: `${origin}/?station=shelter`,
      Icon: Building2,
      accent: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
    }
  ];

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div className="space-y-5" data-testid="workspace-overview">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-orange-400">
            — Emergency Grid Overview
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-white">
            SURVIVEX Multi-Laptop Demo Hub
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            All 3 laptops synchronize live over local Wi-Fi (SSE + IndexedDB) without requiring
            external logins.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void commandService.seedDemoScenario().then(() => refreshData())}
          className="rounded-lg border border-orange-500/40 bg-orange-500/15 px-3 py-2 text-xs font-bold text-orange-200 hover:bg-orange-500/25"
        >
          Seed Demo Scenario
        </button>
      </div>

      {/* Live Telemetry Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-aegis-border bg-aegis-card p-3.5">
          <span className="text-[11px] text-slate-400">Active Incidents</span>
          <p className="mt-1 text-2xl font-black text-white">
            {incidents.filter((i) => i.rescueStatus !== 'resolved' && !i.mergedIntoIncidentId).length}
          </p>
        </div>
        <div className="rounded-xl border border-aegis-border bg-aegis-card p-3.5">
          <span className="text-[11px] text-slate-400">Available Units</span>
          <p className="mt-1 text-2xl font-black text-emerald-400">
            {resources.filter((r) => r.status === 'available').length}/{resources.length}
          </p>
        </div>
        <div className="rounded-xl border border-aegis-border bg-aegis-card p-3.5">
          <span className="text-[11px] text-slate-400">Shelter Beds Free</span>
          <p className="mt-1 text-2xl font-black text-sky-400">
            {shelters.reduce((sum, s) => sum + s.availableBeds, 0)}
          </p>
        </div>
        <div className="rounded-xl border border-aegis-border bg-aegis-card p-3.5">
          <span className="text-[11px] text-slate-400">Hazards / Blocked Roads</span>
          <p className="mt-1 text-2xl font-black text-amber-400">
            {hazards.filter((h) => h.active).length} /{' '}
            {roadGraph?.edges.filter((e) => e.blocked).length ?? 0}
          </p>
        </div>
      </div>

      {/* 3-Laptop Station Cards */}
      <div className="grid gap-3 md:grid-cols-3">
        {stations.map(({ id, laptop, title, desc, url, Icon, accent }) => {
          const isCurrent = activeStation === id;
          return (
            <div
              key={id}
              data-testid={`station-card-${id}`}
              className={`flex flex-col justify-between rounded-xl border p-4 ${
                isCurrent
                  ? 'border-orange-500/70 bg-[#18130E]'
                  : 'border-aegis-border bg-aegis-card'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${accent}`}>
                    <Laptop className="h-3 w-3" />
                    {laptop}
                  </span>
                  {isCurrent && (
                    <span className="text-[10px] font-bold uppercase text-orange-400">
                      This Laptop
                    </span>
                  )}
                </div>
                <h3 className="mt-3 flex items-center gap-2 text-sm font-bold text-white">
                  <Icon className="h-4 w-4 text-orange-400" />
                  <span>{title}</span>
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{desc}</p>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between gap-1 rounded-lg border border-aegis-border bg-aegis-bg px-2.5 py-1.5 font-mono text-[10px] text-slate-300">
                  <span className="truncate">{url}</span>
                  <button
                    type="button"
                    onClick={() => void copyUrl(url)}
                    title="Copy station URL"
                    className="shrink-0 text-slate-400 hover:text-white"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectStation(id)}
                  data-testid={`assign-station-${id}`}
                  className="w-full rounded-lg bg-orange-600 py-2 text-xs font-bold text-white hover:bg-orange-500"
                >
                  Open {laptop} View
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-aegis-border bg-aegis-card p-3.5 text-xs text-slate-300">
        <MapIcon className="h-4 w-4 text-orange-400" />
        <span>
          <strong>Tip for 3-laptop Wi-Fi demo:</strong> Open the <em>Network</em> IP URL shown in
          your Vite terminal (e.g. <code className="text-orange-300">http://192.168.x.x:5173</code>)
          with <code className="text-orange-300">/?station=citizen</code>,{' '}
          <code className="text-orange-300">/?station=responder</code>, and{' '}
          <code className="text-orange-300">/?station=shelter</code>.
        </span>
        <Activity className="ml-auto hidden h-4 w-4 text-emerald-400 sm:block" />
      </div>
    </div>
  );
};
