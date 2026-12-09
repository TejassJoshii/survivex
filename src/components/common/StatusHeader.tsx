import React, { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  Globe,
  MapPin,
  Menu,
  PanelLeft,
  RefreshCw,
  WifiOff,
  Zap
} from 'lucide-react';
import { useAegis } from '../../context/AegisContext';
import type { LanguageCode } from '../../shared/contracts';

const LANG_OPTIONS: { code: LanguageCode; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिं' },
  { code: 'mr', label: 'मर' }
];

interface Props {
  breadcrumb: string;
  stationLabel: string;
  onOpenMobileMenu?: () => void;
}

export const StatusHeader: React.FC<Props> = ({
  breadcrumb,
  stationLabel,
  onOpenMobileMenu
}) => {
  const {
    language,
    setLanguage,
    t,
    isOnline,
    lowPowerMode,
    toggleLowPowerMode,
    syncQueue,
    broadcasts,
    flushSyncNow
  } = useAegis();

  const [clockText, setClockText] = useState<string>(() =>
    new Date().toLocaleTimeString('en-IN', { hour12: false })
  );

  useEffect(() => {
    const id = setInterval(() => {
      setClockText(new Date().toLocaleTimeString('en-IN', { hour12: false }));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const pendingCount = syncQueue.filter((q) => q.status !== 'synced').length;
  const activeAlerts = broadcasts.filter((b) => b.active).length;

  return (
    <header
      className={`sticky top-0 z-30 border-b ${
        lowPowerMode
          ? 'border-neutral-800 bg-black'
          : 'border-aegis-border bg-aegis-bg/95 backdrop-blur-md'
      }`}
    >
      {/* Top Breadcrumb & System Telemetry Strip */}
      <div className="flex h-12 items-center justify-between gap-2 px-4">
        <div className="flex items-center gap-2.5 text-xs">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Toggle workspace sidebar"
              className="rounded-lg border border-aegis-border bg-aegis-card p-1.5 text-slate-300 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <span className="hidden items-center gap-1.5 text-slate-400 sm:inline-flex">
            <PanelLeft className="h-3.5 w-3.5" />
            <span>Workspace</span>
            <span>&gt;</span>
          </span>
          <span className="font-semibold text-slate-100">{breadcrumb}</span>
          <span className="hidden rounded-md border border-orange-500/30 bg-orange-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-300 md:inline-block">
            {stationLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => void flushSyncNow()}
              title={t.retrySyncNow}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              <RefreshCw className="h-3 w-3" />
              <span>
                {pendingCount} {t.pendingSync}
              </span>
            </button>
          )}

          <span
            data-testid="network-status-pill"
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider ${
              isOnline
                ? 'text-emerald-300'
                : 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
            }`}
          >
            {isOnline ? (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            ) : (
              <WifiOff className="h-3 w-3" />
            )}
            {isOnline ? 'SYSTEM ONLINE' : t.offline}
          </span>

          <button
            type="button"
            onClick={toggleLowPowerMode}
            aria-pressed={lowPowerMode}
            data-testid="low-power-toggle"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
              lowPowerMode
                ? 'border-emerald-500/60 bg-emerald-950 text-emerald-300'
                : 'border-aegis-border bg-aegis-card text-slate-300 hover:bg-slate-800'
            }`}
          >
            {lowPowerMode ? (
              <BatteryCharging className="h-3.5 w-3.5" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{lowPowerMode ? t.lowPowerOn : t.lowPower}</span>
          </button>

          <div
            role="group"
            aria-label="Language selector"
            className="flex items-center overflow-hidden rounded-lg border border-aegis-border bg-aegis-card"
          >
            <Globe className="ml-1.5 hidden h-3 w-3 text-slate-400 sm:block" />
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLanguage(opt.code)}
                data-testid={`lang-btn-${opt.code}`}
                className={`px-2 py-1 text-[11px] font-bold transition-colors ${
                  language === opt.code
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span
            title={`${activeAlerts} active emergency broadcasts`}
            className="relative hidden rounded-lg border border-aegis-border bg-aegis-card p-1.5 text-slate-300 sm:inline-flex"
          >
            <Bell className="h-3.5 w-3.5" />
            {activeAlerts > 0 && (
              <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-orange-500" />
            )}
          </span>
        </div>
      </div>

      {/* Location + Demo Mode + Live Clock Sub-bar */}
      <div className="flex items-center justify-between border-t border-aegis-border/60 px-4 py-1.5 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-3 w-3 text-slate-500" />
          <span>Pune, Maharashtra</span>
        </span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 rounded border border-orange-500/30 bg-orange-500/10 px-2 py-0.5 text-[10px] font-bold tracking-wider text-orange-300">
            ◇ DEMO MODE
          </span>
          <span className="font-mono text-[11px] text-slate-400">{clockText} IST</span>
        </div>
      </div>
    </header>
  );
};
