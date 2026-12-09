import React, { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRightLeft,
  Building2,
  Flame,
  RefreshCcw,
  RouteOff,
  Waves,
  WifiOff,
  Wrench,
  Zap
} from 'lucide-react';
import { useAegis } from '../../context/AegisContext';
import type { DoomsdayEventType } from '../../shared/contracts';
import { triggerDoomsdayEvent, type DoomsdayActionSummary } from '../doomsdaySimulator';

const SCENARIOS: {
  id: DoomsdayEventType;
  label: string;
  desc: string;
  Icon: React.FC<{ className?: string }>;
  tone: string;
}[] = [
  {
    id: 'earthquake',
    label: 'Earthquake',
    desc: 'Seismic hazard + road crack + broadcast',
    Icon: Activity,
    tone: 'border-amber-500/50 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
  },
  {
    id: 'fire',
    label: 'Fire Outbreak',
    desc: 'Fire perimeter + Camp corridor block',
    Icon: Flame,
    tone: 'border-orange-500/50 bg-orange-500/10 text-orange-200 hover:bg-orange-500/20'
  },
  {
    id: 'flood',
    label: 'Flash Flood',
    desc: 'Mutha surge + bridge road submergence',
    Icon: Waves,
    tone: 'border-sky-500/50 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20'
  },
  {
    id: 'building_collapse',
    label: 'Building Collapse',
    desc: 'P1 trapped + crush syndrome indicators',
    Icon: AlertOctagon,
    tone: 'border-red-500/50 bg-red-500/10 text-red-200 hover:bg-red-500/20'
  },
  {
    id: 'road_blockage',
    label: 'Road Blockage',
    desc: 'Block EDGE-SHIV-FC & force A* reroute',
    Icon: RouteOff,
    tone: 'border-rose-500/50 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
  },
  {
    id: 'shelter_overload',
    label: 'Shelter Overload',
    desc: 'Surge SHL-PUNE-01 to FULL capacity',
    Icon: Building2,
    tone: 'border-purple-500/50 bg-purple-500/10 text-purple-200 hover:bg-purple-500/20'
  },
  {
    id: 'resource_failure',
    label: 'Resource Failure',
    desc: 'Ambulance offline + fuel below threshold',
    Icon: Wrench,
    tone: 'border-yellow-500/50 bg-yellow-500/10 text-yellow-200 hover:bg-yellow-500/20'
  },
  {
    id: 'resource_shortage',
    label: 'Resource Shortage',
    desc: 'Critical SOS arrives with 0 free units',
    Icon: ArrowRightLeft,
    tone: 'border-red-500/50 bg-red-500/15 text-red-200 hover:bg-red-500/25'
  },
  {
    id: 'network_blackout',
    label: 'Network Blackout',
    desc: 'Offline Citizen queue + offline vector map',
    Icon: WifiOff,
    tone: 'border-slate-500/60 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
  }
];

export const DoomsdaySimulator: React.FC = () => {
  const {
    commandService,
    gridService,
    simulatedBlackout,
    setSimulatedBlackout,
    refreshData
  } = useAegis();
  const [logs, setLogs] = useState<DoomsdayActionSummary[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const runScenario = async (event: DoomsdayEventType) => {
    setBusy(event);
    try {
      const summary = await triggerDoomsdayEvent({
        event,
        commandService,
        gridService,
        setSimulatedBlackout
      });
      setLogs((prev) => [summary, ...prev.slice(0, 6)]);
      await refreshData();
    } finally {
      setBusy(null);
    }
  };

  const handleReset = async () => {
    setBusy('reset');
    try {
      setSimulatedBlackout(false);
      await gridService.resetGridData();
      setLogs([]);
      await refreshData();
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      data-testid="doomsday-simulator"
      className="space-y-4 rounded-2xl border border-amber-500/40 bg-aegis-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-amber-400" />
            <h3 className="text-base font-bold text-white">Doomsday Simulator</h3>
            <span className="rounded-full border border-amber-400/50 bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-200">
              SIMULATION DATA
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Triggers multi-module disaster events through Member 2 & Member 3 shared data services.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {simulatedBlackout && (
            <button
              type="button"
              onClick={() => setSimulatedBlackout(false)}
              data-testid="restore-online-btn"
              className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
            >
              Restore Signal
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleReset()}
            disabled={busy !== null}
            data-testid="reset-sim-btn"
            className="inline-flex items-center gap-1.5 rounded-xl border border-aegis-border bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <RefreshCcw className="h-3.5 w-3.5" />
            <span>Reset Grid</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {SCENARIOS.map(({ id, label, desc, Icon, tone }) => (
          <button
            key={id}
            type="button"
            onClick={() => void runScenario(id)}
            disabled={busy !== null}
            data-testid={`doomsday-btn-${id}`}
            className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${tone}`}
          >
            <Icon className="mb-1.5 h-4 w-4" />
            <span className="text-xs font-bold">{label}</span>
            <span className="mt-0.5 text-[10px] opacity-85">{desc}</span>
          </button>
        ))}
      </div>

      {logs.length > 0 && (
        <div
          data-testid="doomsday-log"
          className="space-y-1.5 rounded-xl border border-aegis-border bg-slate-950/80 p-3 text-xs"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Simulation Impact Log
          </p>
          {logs.map((entry, idx) => (
            <div key={`${entry.event}-${idx}`} className="border-b border-slate-800 pb-1.5 last:border-none last:pb-0">
              <p className="font-bold text-white">
                [SIMULATION] {entry.label}{' '}
                <span className="font-normal text-sky-300">
                  ({entry.affectedModules.join(' • ')})
                </span>
              </p>
              <p className="text-[11px] text-slate-400">{entry.details}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
