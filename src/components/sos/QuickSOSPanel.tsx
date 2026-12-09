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
    <div className="space-y-5">
      {/* Minimal Centered SOS Hero Surface */}
      <section
        className={`rounded-2xl border p-6 text-center ${
          lowPowerMode
            ? 'border-neutral-800 bg-black'
            : 'border-white/[0.07] bg-[#0E1219]'
        }`}
      >
        <div className="mb-6 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsSilent((s) => !s)}
            aria-pressed={isSilent}
            data-testid="silent-sos-toggle"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
              isSilent
                ? 'bg-purple-500/15 text-purple-200 ring-1 ring-purple-500/40'
                : 'text-slate-400 ring-1 ring-white/[0.08] hover:bg-white/[0.04] hover:text-slate-200'
            }`}
          >
            <VolumeX className="h-3.5 w-3.5" />
            <span>{t.silentSosLabel}</span>
          </button>
          <span className="text-[11px] text-slate-500">{t.silentSosDesc}</span>
        </div>

        {/* One-Touch Emergency Trigger */}
        <div className="py-2">
          <button
            type="button"
            onClick={() => void handleOneTouchSOS()}
            disabled={submitting}
            data-testid="quick-sos-button"
            className={`mx-auto flex h-44 w-44 flex-col items-center justify-center rounded-full border border-red-400/35 bg-gradient-to-b from-red-500 to-red-700 text-white shadow-[0_0_50px_-12px_rgba(239,68,68,0.55)] transition active:scale-95 disabled:opacity-70 ${
              lowPowerMode ? '' : 'animate-sos-pulse'
            }`}
          >
            <AlertOctagon className="mb-2 h-11 w-11 stroke-[1.75]" />
            <span className="text-lg font-bold tracking-wider">{t.sosButtonLabel}</span>
            <span className="mt-1 px-4 text-[10px] font-medium text-red-100/85">
              {submitting ? 'Sending...' : t.sosButtonSub}
            </span>
          </button>
        </div>

        {/* Subtle Category Pill Strip */}
        <div className="mt-7 flex flex-wrap justify-center gap-1.5">
          {CATEGORY_LIST.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              data-testid={`sos-cat-${cat}`}
              className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
                category === cat
                  ? 'bg-orange-500/20 text-orange-200 ring-1 ring-orange-500/50'
                  : 'bg-white/[0.03] text-slate-400 ring-1 ring-white/[0.06] hover:bg-white/[0.06] hover:text-slate-200'
              }`}
            >
              {t.categories[cat]}
            </button>
          ))}
        </div>
      </section>

      {/* Active Incident Status Card */}
      {displayIncident && (
        <section
          data-testid="sos-confirmation-card"
          className={`rounded-2xl border p-4 ${
            lowPowerMode ? 'border-neutral-800 bg-black' : 'border-white/[0.07] bg-[#0E1219]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-widest text-slate-500">
                {t.sosCreatedBanner}
              </p>
              <p
                className="mt-0.5 font-mono text-sm font-semibold text-white"
                data-testid="active-incident-id"
              >
                {displayIncident.id}
              </p>
            </div>
            <DeliveryStateBadge state={displayIncident.deliveryState} />
          </div>

          {isNotYetDelivered && (
            <div
              role="alert"
              data-testid="offline-honesty-warning"
              className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2.5 text-xs leading-relaxed text-amber-200/90"
            >
              {t.offlineHonestyWarning}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-sky-400" />
              <span>
                {displayIncident.location.lat !== null && displayIncident.location.lng !== null
                  ? `${displayIncident.location.lat.toFixed(4)}, ${displayIncident.location.lng.toFixed(4)} (${displayIncident.location.source})`
                  : 'Location unavailable'}
              </span>
            </span>
            <span className="font-mono tabular-nums text-slate-500">
              {new Date(displayIncident.createdAt).toLocaleTimeString()}
            </span>
          </div>

          {/* Clean 2x2 Fallback & Navigation Actions */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a
              href={buildSmsFallbackUri(displayIncident)}
              data-testid="sms-fallback-link"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-sky-300 ring-1 ring-white/[0.08] transition hover:bg-white/[0.08]"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{t.smsFallbackBtn}</span>
            </a>

            <button
              type="button"
              onClick={() => void handleCopySms()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-slate-300 ring-1 ring-white/[0.08] transition hover:bg-white/[0.08]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{copiedSms ? 'Copied' : t.copySmsBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('lifeguard')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-emerald-300 ring-1 ring-white/[0.08] transition hover:bg-white/[0.08]"
            >
              <HeartPulse className="h-3.5 w-3.5" />
              <span>{t.navLifeGuard}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('blackout')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-purple-300 ring-1 ring-white/[0.08] transition hover:bg-white/[0.08]"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>{t.navBlackout}</span>
            </button>
          </div>
        </section>
      )}

      {/* Optional Details Drawer */}
      <section
        className={`rounded-2xl border ${
          lowPowerMode ? 'border-neutral-800 bg-black' : 'border-white/[0.07] bg-[#0E1219]'
        }`}
      >
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          data-testid="toggle-optional-details"
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-medium text-slate-300 transition hover:text-white"
        >
          <span>{t.optionalDetailsTitle}</span>
          {showDetails ? (
            <ChevronUp className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </button>

        {showDetails && (
          <div className="space-y-3 border-t border-white/[0.06] p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <VoiceInputButton
                onTranscript={(text) => {
                  setVoiceTranscript(text);
                  setNotes((prev) => (prev ? `${prev} ${text}` : text));
                }}
              />
              {voiceTranscript && (
                <span className="text-[11px] text-emerald-400">Voice captured</span>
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
                  className="w-full rounded-xl border border-white/[0.08] bg-[#080A0F] px-2.5 py-2 text-white focus:border-orange-500/60 focus:outline-none"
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
                  className="w-full rounded-xl border border-white/[0.08] bg-[#080A0F] px-2.5 py-2 text-white focus:border-orange-500/60 focus:outline-none"
                />
              </label>
              <label className="flex flex-col justify-end">
                <button
                  type="button"
                  onClick={() => setTrapped((v) => !v)}
                  aria-pressed={trapped}
                  className={`rounded-xl border px-2 py-2 font-medium transition ${
                    trapped
                      ? 'border-red-500/50 bg-red-500/15 text-red-200'
                      : 'border-white/[0.08] bg-[#080A0F] text-slate-300'
                  }`}
                >
                  {trapped ? 'Trapped: Yes' : 'Trapped: No'}
                </button>
              </label>
            </div>

            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional landmark, floor number, hazards, medical needs..."
              className="w-full rounded-xl border border-white/[0.08] bg-[#080A0F] p-3 text-xs text-white placeholder:text-slate-600 focus:border-orange-500/60 focus:outline-none"
            />

            {displayIncident && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleAttachOptionalDetails()}
                  data-testid="save-optional-details-btn"
                  className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-orange-500"
                >
                  Update {displayIncident.id}
                </button>
                {detailsSavedMessage && (
                  <span className="text-xs text-emerald-400">{detailsSavedMessage}</span>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
