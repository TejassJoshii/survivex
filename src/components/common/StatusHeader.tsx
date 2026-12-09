import React, { useEffect, useState } from 'react';
import { BatteryCharging, Menu, RefreshCw, WifiOff, Zap } from 'lucide-react';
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
    flushSyncNow
  } = useAegis();

  const [clockText, setClockText] = useState<string>(() =>
    new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
  );

  useEffect(() => {
    const id = setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        })
      );
    }, 15000);
    return () => clearInterval(id);
  }, []);

  const pendingCount = syncQueue.filter((q) => q.status !== 'synced').length;

  return (
    <header
      className={`sticky top-0 z-30 border-b ${
        lowPowerMode
          ? 'border-neutral-900 bg-black'
          : 'border-white/[0.06] bg-[#080A0F]/90 backdrop-blur-xl'
      }`}
    >
      <div className="flex h-13 items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        {/* Left: Minimal Breadcrumb + Quiet Station Pill */}
        <div className="flex min-w-0 items-center gap-2.5 text-xs">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Toggle workspace sidebar"
              className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-1.5 text-slate-300 transition hover:bg-white/[0.07] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <span className="truncate font-medium tracking-tight text-slate-200">{breadcrumb}</span>
          <span className="hidden text-slate-600 sm:inline">•</span>
          <span className="hidden truncate text-[11px] font-medium text-slate-400 sm:inline">
            {stationLabel}
          </span>
        </div>

        {/* Right: Quiet Telemetry, Power, Language */}
        <div className="flex shrink-0 items-center gap-2">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => void flushSyncNow()}
              title={t.retrySyncNow}
              className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 ring-1 ring-amber-500/25 transition hover:bg-amber-500/20"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{pendingCount}</span>
            </button>
          )}

          <span
            data-testid="network-status-pill"
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
              isOnline
                ? 'text-emerald-400'
                : 'bg-amber-500/10 text-amber-300 ring-1 ring-amber-500/25'
            }`}
          >
            {isOnline ? (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            ) : (
              <WifiOff className="h-3 w-3" />
            )}
            <span className="hidden sm:inline">{isOnline ? 'Online' : t.offline}</span>
          </span>

          <button
            type="button"
            onClick={toggleLowPowerMode}
            aria-pressed={lowPowerMode}
            data-testid="low-power-toggle"
            title={lowPowerMode ? t.lowPowerOn : t.lowPower}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
              lowPowerMode
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                : 'text-slate-400 ring-1 ring-white/[0.08] hover:bg-white/[0.04] hover:text-slate-200'
            }`}
          >
            {lowPowerMode ? (
              <BatteryCharging className="h-3.5 w-3.5" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">{lowPowerMode ? t.lowPowerOn : t.lowPower}</span>
          </button>

          <div
            role="group"
            aria-label="Language selector"
            className="flex overflow-hidden rounded-full border border-white/[0.08] bg-white/[0.02] p-0.5"
          >
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLanguage(opt.code)}
                data-testid={`lang-btn-${opt.code}`}
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                  language === opt.code
                    ? 'bg-orange-500 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="hidden font-mono text-[11px] tabular-nums text-slate-500 md:inline">
            {clockText} IST
          </span>
        </div>
      </div>
    </header>
  );
};
