import React from 'react';
import {
  Activity,
  Clock,
  MapPin,
  MessageSquare,
  Radio,
  RefreshCw,
  ShieldCheck,
  Truck
} from 'lucide-react';
import { useAegis } from '../../context/AegisContext';
import { buildSmsFallbackUri } from '../../services/deviceContext';
import type { Incident, RescueStatus } from '../../shared/contracts';
import { DeliveryStateBadge } from '../common/DeliveryStateBadge';

const RESCUE_STAGES: { key: RescueStatus; label: string }[] = [
  { key: 'pending_dispatch', label: 'Queued' },
  { key: 'dispatched', label: 'Dispatched' },
  { key: 'en_route', label: 'En Route' },
  { key: 'arrived', label: 'Arrived' },
  { key: 'resolved', label: 'Resolved' }
];

function stageIndex(status: RescueStatus): number {
  return RESCUE_STAGES.findIndex((s) => s.key === status);
}

const IncidentCard: React.FC<{ incident: Incident; lowPowerMode: boolean }> = ({
  incident,
  lowPowerMode
}) => {
  const { t } = useAegis();
  const currentIdx = stageIndex(incident.rescueStatus);
  const notDelivered =
    incident.deliveryState !== 'delivered_to_server' &&
    incident.deliveryState !== 'acknowledged_by_responder';

  return (
    <article
      data-testid={`tracker-card-${incident.id}`}
      className={`rounded-2xl border p-4 ${
        lowPowerMode ? 'border-neutral-800 bg-black' : 'border-aegis-border bg-aegis-card'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-white">{incident.id}</span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-200">
              {t.categories[incident.category]}
            </span>
            {incident.sourceChannel === 'blackout_qr_relay' && (
              <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                <Radio className="h-3 w-3" />
                QR RELAY
              </span>
            )}
          </div>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
            <Clock className="h-3 w-3" />
            <span>{new Date(incident.createdAt).toLocaleString()}</span>
          </p>
        </div>

        <DeliveryStateBadge state={incident.deliveryState} compact />
      </div>

      {/* Honest delivery warning */}
      {notDelivered && (
        <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
          Stored in local IndexedDB queue ({incident.syncAttempts} sync attempts). Not confirmed by
          responders yet.
        </p>
      )}

      {/* 5-Stage Rescue Timeline */}
      <div className="mt-3 grid grid-cols-5 gap-1">
        {RESCUE_STAGES.map((stage, idx) => {
          const active = idx <= currentIdx && !notDelivered;
          const isQueuedOnly = idx === 0 && notDelivered;
          return (
            <div key={stage.key} className="text-center">
              <div
                className={`h-1.5 rounded-full ${
                  active
                    ? 'bg-emerald-400'
                    : isQueuedOnly
                      ? 'bg-amber-400'
                      : 'bg-slate-800'
                }`}
              />
              <span className="mt-1 block text-[10px] text-slate-400">{stage.label}</span>
            </div>
          );
        })}
      </div>

      {/* Responder Assignment Details */}
      {incident.assignedUnit && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <Truck className="h-4 w-4" />
            Unit: {incident.assignedUnit}
          </span>
          {typeof incident.responderEtaMinutes === 'number' && (
            <span className="font-mono font-bold">ETA: {incident.responderEtaMinutes} min</span>
          )}
          {incident.responderNotes && (
            <p className="w-full text-[11px] text-emerald-100/90">{incident.responderNotes}</p>
          )}
        </div>
      )}

      {/* Integrated LifeGuard AI Severity Block */}
      {incident.lifeguardTriage && (
        <div
          data-testid={`triage-summary-${incident.id}`}
          className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs"
        >
          <div className="flex items-center justify-between font-bold text-red-200">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5" />
              LifeGuard Triage: {incident.lifeguardTriage.scenarioTitle}
            </span>
            <span>
              Severity {incident.severityScore}/10 ({incident.severity.toUpperCase()})
            </span>
          </div>
          {incident.lifeguardTriage.indicators.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {incident.lifeguardTriage.indicators.map((ind) => (
                <span
                  key={ind}
                  className="rounded bg-red-950/80 px-1.5 py-0.5 font-mono text-[10px] text-red-200"
                >
                  {ind}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5 text-sky-400" />
          {incident.location.lat !== null && incident.location.lng !== null
            ? `${incident.location.lat.toFixed(4)}, ${incident.location.lng.toFixed(4)}`
            : 'No GPS coordinates'}
        </span>

        <a
          href={buildSmsFallbackUri(incident)}
          className="inline-flex items-center gap-1 font-semibold text-sky-300 hover:underline"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          SMS Fallback
        </a>
      </div>
    </article>
  );
};

export const RescueTracker: React.FC = () => {
  const { incidents, syncQueue, lowPowerMode, t, flushSyncNow } = useAegis();
  const pendingCount = syncQueue.filter((i) => i.status !== 'synced').length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <span>{t.trackerTitle}</span>
          </h2>
          <p className="text-xs text-slate-400">
            Connected to Member 2 shared incident store • {pendingCount} queued
          </p>
        </div>

        <button
          type="button"
          onClick={() => void flushSyncNow()}
          data-testid="retry-sync-btn"
          className="inline-flex items-center gap-1.5 rounded-xl border border-aegis-border bg-aegis-card px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{t.retrySyncNow}</span>
        </button>
      </div>

      {incidents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-aegis-border p-8 text-center text-xs text-slate-400">
          {t.trackerEmpty}
        </div>
      ) : (
        <div className="space-y-3">
          {incidents.map((inc) => (
            <IncidentCard key={inc.id} incident={inc} lowPowerMode={lowPowerMode} />
          ))}
        </div>
      )}
    </div>
  );
};
