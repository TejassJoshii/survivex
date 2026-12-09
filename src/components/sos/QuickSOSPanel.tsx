import React, { useState } from 'react';
import {
  AlertOctagon,
  ChevronDown,
  ChevronUp,
  Copy,
  HeartPulse,
  MapPin,
  MessageSquare,
  QrCode,
  VolumeX
} from 'lucide-react';
import { useAegis } from '../../context/AegisContext';
import {
  buildSmsFallbackUri,
  captureBestLocation,
  formatSmsPayload,
  generateId,
  getOrCreateDeviceId,
  triggerEmergencyFeedback
} from '../../services/deviceContext';
import { getMember2Service } from '../../services/member2Bridge';
import type { EmergencyCategory, Incident } from '../../shared/contracts';
import { DeliveryStateBadge } from '../common/DeliveryStateBadge';
import { VoiceInputButton } from '../common/VoiceInputButton';

const CATEGORY_LIST: EmergencyCategory[] = [
  'medical',
  'trapped',
  'fire',
  'flood',
  'earthquake',
  'violence',
  'supplies',
  'other'
];

interface Props {
  onNavigateTab: (tab: 'sos' | 'tracker' | 'lifeguard' | 'blackout' | 'shelters') => void;
}

export const QuickSOSPanel: React.FC<Props> = ({ onNavigateTab }) => {
  const { t, lowPowerMode, incidents, activeIncident, refreshData } = useAegis();

  const [category, setCategory] = useState<EmergencyCategory>('medical');
  const [isSilent, setIsSilent] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [peopleCount, setPeopleCount] = useState<string>('1');
  const [injuredCount, setInjuredCount] = useState<string>('0');
  const [trapped, setTrapped] = useState(false);
  const [notes, setNotes] = useState('');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastCreated, setLastCreated] = useState<Incident | null>(null);
  const [copiedSms, setCopiedSms] = useState(false);
  const [detailsSavedMessage, setDetailsSavedMessage] = useState<string | null>(null);

  const displayIncident =
    (lastCreated ? incidents.find((i) => i.id === lastCreated.id) : undefined) ??
    lastCreated ??
    activeIncident;

  const handleOneTouchSOS = async () => {
    if (submitting) return;
    setSubmitting(true);
    setDetailsSavedMessage(null);

    try {
      triggerEmergencyFeedback({ isSilent, lowPowerMode });

      const [deviceId, location] = await Promise.all([
        getOrCreateDeviceId(),
        captureBestLocation({ lowPowerMode })
      ]);

      const now = new Date().toISOString();
      const baseSeverity = category === 'trapped' || category === 'fire' ? 8 : 7;

      const incident: Incident = {
        id: generateId('INC'),
        createdAt: now,
        updatedAt: now,
        category,
        severity: baseSeverity >= 8 ? 'critical' : 'high',
        severityScore: baseSeverity,
        isSilent,
        location,
        peopleCount: Number(peopleCount) > 0 ? Number(peopleCount) : undefined,
        injuredCount: Number(injuredCount) > 0 ? Number(injuredCount) : undefined,
        trapped: trapped || undefined,
        description: notes.trim() || undefined,
        voiceTranscript: voiceTranscript.trim() || undefined,
        deliveryState: 'queued_offline',
        rescueStatus: 'pending_dispatch',
        sourceChannel: 'citizen_portal',
        originDeviceId: deviceId,
        syncAttempts: 0
      };

      const saved = await getMember2Service().submitIncident(incident);
      setLastCreated(saved);
      await refreshData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleAttachOptionalDetails = async () => {
    if (!displayIncident) return;
    const updated = await getMember2Service().updateIncident(displayIncident.id, {
      category,
      isSilent,
      peopleCount: Number(peopleCount) > 0 ? Number(peopleCount) : undefined,
      injuredCount: Number(injuredCount) >= 0 ? Number(injuredCount) : undefined,
      trapped,
      description: notes.trim() || undefined,
      voiceTranscript: voiceTranscript.trim() || undefined
    });
    setLastCreated(updated);
    setDetailsSavedMessage(`Updated ${updated.id}`);
    await refreshData();
  };

  const handleCopySms = async () => {
    if (!displayIncident) return;
    const payload = formatSmsPayload(displayIncident);
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedSms(true);
      setTimeout(() => setCopiedSms(false), 2000);
    } catch {
      // Clipboard may be restricted; user can still use sms: link
    }
  };

  const isNotYetDelivered =
    displayIncident &&
    displayIncident.deliveryState !== 'delivered_to_server' &&
    displayIncident.deliveryState !== 'acknowledged_by_responder';

  return (
    <div className="space-y-4">
      {/* Primary 1-Touch SOS Zone */}
      <section
        className={`rounded-2xl border p-5 text-center ${
          lowPowerMode
            ? 'border-neutral-800 bg-black'
            : 'border-aegis-border bg-gradient-to-b from-aegis-card to-aegis-surface'
        }`}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsSilent((s) => !s)}
            aria-pressed={isSilent}
            data-testid="silent-sos-toggle"
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              isSilent
                ? 'border-purple-500/60 bg-purple-950/60 text-purple-200'
                : 'border-aegis-border bg-slate-900/60 text-slate-300'
            }`}
          >
            <VolumeX className="h-4 w-4" />
            <span>{t.silentSosLabel}</span>
          </button>
          <span className="text-[11px] text-slate-400">{t.silentSosDesc}</span>
        </div>

        <button
          type="button"
          onClick={() => void handleOneTouchSOS()}
          disabled={submitting}
          data-testid="quick-sos-button"
          className={`mx-auto flex h-44 w-44 flex-col items-center justify-center rounded-full border-4 border-red-300/40 bg-gradient-to-b from-red-500 to-red-700 text-white shadow-2xl transition-transform active:scale-95 disabled:opacity-70 ${
            lowPowerMode ? '' : 'animate-sos-pulse'
          }`}
        >
          <AlertOctagon className="mb-1.5 h-12 w-12" />
          <span className="text-xl font-black tracking-wide">{t.sosButtonLabel}</span>
          <span className="mt-1 px-3 text-[11px] font-medium text-red-100">
            {submitting ? '...' : t.sosButtonSub}
          </span>
        </button>

        {/* Quick Optional Category Chips */}
        <div className="mt-5 grid grid-cols-4 gap-1.5">
          {CATEGORY_LIST.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              data-testid={`sos-cat-${cat}`}
              className={`rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
                category === cat
                  ? 'border-red-400 bg-red-600/25 text-white'
                  : 'border-aegis-border bg-slate-900/50 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {t.categories[cat]}
            </button>
          ))}
        </div>
      </section>

      {/* Active Incident Honest Status + Fallbacks */}
      {displayIncident && (
        <section
          data-testid="sos-confirmation-card"
          className={`rounded-2xl border p-4 ${
            lowPowerMode ? 'border-neutral-800 bg-black' : 'border-aegis-border bg-aegis-card'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t.sosCreatedBanner}
              </p>
              <p className="font-mono text-sm font-bold text-white" data-testid="active-incident-id">
                {displayIncident.id}
              </p>
            </div>
            <DeliveryStateBadge state={displayIncident.deliveryState} />
          </div>

          {isNotYetDelivered && (
            <div
              role="alert"
              data-testid="offline-honesty-warning"
              className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200"
            >
              {t.offlineHonestyWarning}
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-300">
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/60 p-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="truncate">
                {displayIncident.location.lat !== null && displayIncident.location.lng !== null
                  ? `${displayIncident.location.lat.toFixed(4)}, ${displayIncident.location.lng.toFixed(4)} (${displayIncident.location.source})`
                  : 'Location unavailable'}
              </span>
            </div>
            <div className="rounded-lg bg-slate-900/60 p-2 text-right font-mono text-[11px]">
              {new Date(displayIncident.createdAt).toLocaleTimeString()}
            </div>
          </div>

          {/* SMS & Cross-Module Actions */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a
              href={buildSmsFallbackUri(displayIncident)}
              data-testid="sms-fallback-link"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
            >
              <MessageSquare className="h-4 w-4" />
              <span>{t.smsFallbackBtn}</span>
            </a>

            <button
              type="button"
              onClick={() => void handleCopySms()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-aegis-border bg-slate-900/70 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Copy className="h-4 w-4" />
              <span>{copiedSms ? 'Copied!' : t.copySmsBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('lifeguard')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              <HeartPulse className="h-4 w-4" />
              <span>{t.navLifeGuard}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('blackout')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-2.5 text-xs font-bold text-purple-200 hover:bg-purple-500/25"
            >
              <QrCode className="h-4 w-4" />
              <span>{t.navBlackout}</span>
            </button>
          </div>
        </section>
      )}

      {/* Optional Detailed Reporting + Voice Input */}
      <section
        className={`rounded-2xl border ${
          lowPowerMode ? 'border-neutral-800 bg-black' : 'border-aegis-border bg-aegis-card'
        }`}
      >
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          data-testid="toggle-optional-details"
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-slate-200"
        >
          <span>{t.optionalDetailsTitle}</span>
          {showDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showDetails && (
          <div className="space-y-3 border-t border-aegis-border p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <VoiceInputButton
                onTranscript={(text) => {
                  setVoiceTranscript(text);
                  setNotes((prev) => (prev ? `${prev} ${text}` : text));
                }}
              />
              {voiceTranscript && (
                <span className="text-[11px] text-emerald-300">Voice captured</span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11px] text-slate-400">People</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={peopleCount}
                  onChange={(e) => setPeopleCount(e.target.value)}
                  className="w-full rounded-lg border border-aegis-border bg-slate-950 px-2.5 py-2 text-white"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] text-slate-400">Injured</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={injuredCount}
                  onChange={(e) => setInjuredCount(e.target.value)}
                  className="w-full rounded-lg border border-aegis-border bg-slate-950 px-2.5 py-2 text-white"
                />
              </label>
              <label className="flex flex-col justify-end">
                <button
                  type="button"
                  onClick={() => setTrapped((v) => !v)}
                  aria-pressed={trapped}
                  className={`rounded-lg border px-2 py-2 font-semibold ${
                    trapped
                      ? 'border-red-500 bg-red-600/25 text-red-200'
                      : 'border-aegis-border bg-slate-950 text-slate-300'
                  }`}
                >
                  {trapped ? 'Trapped: YES' : 'Trapped: NO'}
                </button>
              </label>
            </div>

            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional landmark, floor number, hazards, medical needs..."
              className="w-full rounded-xl border border-aegis-border bg-slate-950 p-3 text-xs text-white placeholder:text-slate-500"
            />

            {displayIncident && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleAttachOptionalDetails()}
                  data-testid="save-optional-details-btn"
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500"
                >
                  Update {displayIncident.id}
                </button>
                {detailsSavedMessage && (
                  <span className="text-xs text-emerald-300">{detailsSavedMessage}</span>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
