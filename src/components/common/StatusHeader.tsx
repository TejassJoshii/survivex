import React from 'react';
import { BatteryCharging, RefreshCw, ShieldAlert, Wifi, WifiOff, Zap } from 'lucide-react';
import { useAegis } from '../../context/AegisContext';
import type { LanguageCode } from '../../shared/contracts';

const LANG_OPTIONS: { code: LanguageCode; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिं' },
  { code: 'mr', label: 'मर' }
];

export const StatusHeader: React.FC = () => {
  const {
    language,
    setLanguage,
    t,
    isOnline,
    lowPowerMode,
    toggleLowPowerMode,
    syncQueue,
    swStatus,
    flushSyncNow
  } = useAegis();

  const pendingCount = syncQueue.filter((q) => q.status !== 'synced').length;

  return (
    <header
      className={`sticky top-0 z-30 border-b px-3 py-2.5 backdrop-blur-md ${
        lowPowerMode
          ? 'border-neutral-800 bg-black'
          : 'border-aegis-border bg-aegis-bg/95'
      }`}
    >
      <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600/20 text-red-400 ring-1 ring-red-500/40">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-wide text-white">{t.appName}</h1>
              <span
                data-testid="network-status-pill"
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  isOnline
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                }`}
              >
                {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {isOnline ? t.online : t.offline}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {t.tagline}
              {swStatus.offlineReady ? ' • PWA Cached' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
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
            <span>{lowPowerMode ? t.lowPowerOn : t.lowPower}</span>
          </button>

          <div
            role="group"
            aria-label="Language selector"
            className="flex overflow-hidden rounded-lg border border-aegis-border bg-aegis-card"
          >
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLanguage(opt.code)}
                data-testid={`lang-btn-${opt.code}`}
                className={`px-2 py-1 text-[11px] font-bold transition-colors ${
                  language === opt.code
                    ? 'bg-red-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
};
