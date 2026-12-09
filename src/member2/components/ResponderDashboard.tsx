import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Clock,
  CopyCheck,
  Database,
  Filter,
  Megaphone,
  Radio,
  Send,
  ShieldAlert,
  Sparkles,
  Truck,
  Users
} from 'lucide-react';
import { DeliveryStateBadge } from '../../components/common/DeliveryStateBadge';
import { useAegis } from '../../context/AegisContext';
import { member3ShelterBridge } from '../../services/member3Bridge';
import { hasPermission } from '../../shared/auth';
import type {
  EmergencyCategory,
  Incident,
  PriorityLevel,
  RescueStatus,
  SeverityLevel,
  ShelterRecommendation
} from '../../shared/contracts';
import {
  computeCommandCentreTelemetry,
  computeTriageRecommendation,
  detectDuplicateIncidents,
  evaluateDelayAlerts,
  sortIncidentsByPriority
} from '../intelligenceEngine';

export type CommandSubTab = 'queue' | 'resources' | 'broadcasts' | 'shelters';

const PRIORITIES: PriorityLevel[] = ['P1_CRITICAL', 'P2_HIGH', 'P3_MODERATE', 'P4_LOW'];
const RESCUE_STATUSES: RescueStatus[] = [
  'pending_dispatch',
  'dispatched',
  'en_route',
  'arrived',
  'resolved'
];

const PRIORITY_STYLES: Record<PriorityLevel, string> = {
  P1_CRITICAL: 'bg-red-600/25 text-red-200 border-red-500/60',
  P2_HIGH: 'bg-orange-500/20 text-orange-200 border-orange-500/50',
  P3_MODERATE: 'bg-amber-500/15 text-amber-200 border-amber-500/40',
  P4_LOW: 'bg-sky-500/15 text-sky-200 border-sky-500/40'
};

export const ResponderDashboard: React.FC<{ initialSubTab?: CommandSubTab }> = ({
  initialSubTab = 'queue'
}) => {
  const {
    incidents,
    resources,
    messages,
    broadcasts,
    currentUser,
    setUserRole,
    backendMode,
    commandService,
    refreshData
  } = useAegis();

  const [subTab, setSubTab] = useState<CommandSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [shelters, setShelters] = useState<ShelterRecommendation[]>([]);
  const [msgInput, setMsgInput] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Broadcast form state
  const [bcTitle, setBcTitle] = useState('');
  const [bcMessage, setBcMessage] = useState('');
  const [bcSeverity, setBcSeverity] = useState<SeverityLevel>('high');
  const [bcCategory, setBcCategory] = useState<EmergencyCategory>('flood');

  // Phase 1 incident filters
  const [filterPriority, setFilterPriority] = useState<PriorityLevel | 'ALL'>('ALL');
  const [filterCategory, setFilterCategory] = useState<EmergencyCategory | 'ALL'>('ALL');
  const [filterStatus, setFilterStatus] = useState<RescueStatus | 'ALL'>('ALL');

  const sortedIncidents = useMemo(() => sortIncidentsByPriority(incidents), [incidents]);
  const filteredIncidents = useMemo(
    () =>
      sortedIncidents.filter((inc) => {
        const pri = inc.priority ?? 'P2_HIGH';
        if (filterPriority !== 'ALL' && pri !== filterPriority) return false;
        if (filterCategory !== 'ALL' && inc.category !== filterCategory) return false;
        if (filterStatus !== 'ALL' && inc.rescueStatus !== filterStatus) return false;
        return true;
      }),
    [sortedIncidents, filterPriority, filterCategory, filterStatus]
  );

  const activeIncidents = useMemo(
    () => sortedIncidents.filter((i) => i.rescueStatus !== 'resolved' && !i.mergedIntoIncidentId),
    [sortedIncidents]
  );

  const selectedIncident: Incident | undefined = useMemo(
    () =>
      filteredIncidents.find((i) => i.id === selectedId) ??
      sortedIncidents.find((i) => i.id === selectedId) ??
      activeIncidents[0] ??
      sortedIncidents[0],
    [filteredIncidents, sortedIncidents, activeIncidents, selectedId]
  );

  const triage = useMemo(() => {
    if (!selectedIncident) return null;
    return computeTriageRecommendation(selectedIncident, incidents, resources);
  }, [selectedIncident, incidents, resources]);

  const commandTelemetry = useMemo(
    () => computeCommandCentreTelemetry(incidents, resources),
    [incidents, resources]
  );
  const duplicates = useMemo(() => detectDuplicateIncidents(incidents), [incidents]);
  const delayAlerts = useMemo(() => evaluateDelayAlerts(incidents), [incidents]);
  const availableResources = useMemo(
    () => resources.filter((r) => r.status === 'available'),
    [resources]
  );
  const unavailableResources = useMemo(
    () => resources.filter((r) => r.status !== 'available'),
    [resources]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      const list = await member3ShelterBridge.getRecommendedShelters({
        lat: selectedIncident?.location.lat ?? 18.5204,
        lng: selectedIncident?.location.lng ?? 73.8567,
        category: selectedIncident?.category
      });
      if (active) setShelters(list);
    })();
    return () => {
      active = false;
    };
  }, [selectedIncident?.category, selectedIncident?.location.lat, selectedIncident?.location.lng]);

  const canActAsResponder = hasPermission(currentUser.role, 'canAcknowledgeIncident');
  const canPublishBroadcast = hasPermission(currentUser.role, 'canPublishBroadcasts');

  const showToast = (msg: string, isErr = false) => {
    if (isErr) {
      setActionError(msg);
      setActionSuccess(null);
    } else {
      setActionSuccess(msg);
      setActionError(null);
    }
  };

  const handleAcknowledge = async () => {
    if (!selectedIncident) return;
    try {
      await commandService.acknowledgeIncident(selectedIncident.id, currentUser.displayName);
      showToast(`Acknowledged ${selectedIncident.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Acknowledge failed', true);
    }
  };

  const handleConfirmPriority = async (priority: PriorityLevel) => {
    if (!selectedIncident) return;
    try {
      await commandService.confirmPriority(
        selectedIncident.id,
        priority,
        currentUser.displayName
      );
      showToast(`Priority confirmed as ${priority}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Priority update failed', true);
    }
  };

  const handleDispatch = async (resourceId: string) => {
    if (!selectedIncident) return;
    try {
      const res = await commandService.dispatchResourceTransaction(
        selectedIncident.id,
        resourceId,
        currentUser.displayName
      );
      showToast(`Dispatched ${res.resource.name} to ${res.incident.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dispatch conflict', true);
    }
  };

  const handleReallocate = async (resourceId: string) => {
    if (!selectedIncident) return;
    try {
      const res = await commandService.reallocateResourceTransaction(
        selectedIncident.id,
        resourceId,
        currentUser.displayName
      );
      showToast(
        res.previousIncident
          ? `Reallocated ${res.resource.name} from ${res.previousIncident.id} to ${res.targetIncident.id} (${res.previousIncident.id} now unassigned)`
          : `Assigned ${res.resource.name} to ${res.targetIncident.id}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reallocation failed', true);
    }
  };

  const handleSimulateShortage = async () => {
    try {
      const result = await commandService.simulateResourceShortageScenario();
      setSelectedId(result.criticalIncident.id);
      setSubTab('queue');
      showToast(
        `Shortage simulated: ${result.criticalIncident.id} arrived with all medical/USAR units deployed`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Simulation failed', true);
    }
  };

  const handleStatusChange = async (status: RescueStatus) => {
    if (!selectedIncident) return;
    try {
      await commandService.updateRescueStatus(selectedIncident.id, status);
      showToast(`Rescue status updated to ${status}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed', true);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident || !msgInput.trim()) return;
    await commandService.sendResponderMessage(
      selectedIncident.id,
      currentUser.role,
      currentUser.displayName,
      msgInput
    );
    setMsgInput('');
    showToast(`Message sent to ${selectedIncident.id}`);
  };

  const handleMergeDuplicate = async (primaryId: string, duplicateId: string) => {
    try {
      await commandService.mergeDuplicateIncident(primaryId, duplicateId);
      setSelectedId(primaryId);
      showToast(`Merged ${duplicateId} into ${primaryId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Merge failed', true);
    }
  };

  const handlePublishBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcTitle.trim() || !bcMessage.trim()) return;
    await commandService.publishBroadcast({
      title: bcTitle.trim(),
      message: bcMessage.trim(),
      severity: bcSeverity,
      targetCategories: [bcCategory],
      createdBy: currentUser.displayName
    });
    setBcTitle('');
    setBcMessage('');
    showToast('Emergency broadcast published to all Citizen Portals');
  };

  const selectedMessages = useMemo(
    () =>
      selectedIncident
        ? messages.filter((m) => m.incidentId === selectedIncident.id)
        : [],
    [messages, selectedIncident]
  );

  const totalOpenBeds = shelters.reduce((sum, s) => sum + s.availableBeds, 0);

  return (
    <div className="space-y-5" data-testid="responder-dashboard">
      {/* SURVIVEX Command Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-orange-400">
            — Command Operations
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-bold tracking-tight text-white">Responder Command</h2>
            <span
              data-testid="backend-mode-badge"
              className="inline-flex items-center gap-1 rounded-full border border-orange-500/40 bg-orange-500/10 px-2.5 py-0.5 text-[10px] font-bold text-orange-200"
            >
              <Database className="h-3 w-3" />
              {backendMode === 'firestore'
                ? 'Firebase Firestore Live'
                : 'LAN SSE + IndexedDB Live'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Demo Station: <strong className="text-slate-200">{currentUser.displayName}</strong> •
            Rule-based auto-triage, transactional dispatch & real-time comms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!canActAsResponder && (
            <button
              type="button"
              onClick={() => setUserRole('commander')}
              className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white hover:bg-orange-500"
            >
              Enable Demo Responder Controls
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSimulateShortage()}
            data-testid="simulate-shortage-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-500/20"
          >
            <ArrowRightLeft className="h-3.5 w-3.5 text-red-400" />
            <span>Simulate Shortage</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void commandService.seedDemoScenario().then(() => refreshData());
            }}
            data-testid="seed-demo-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-aegis-border bg-aegis-card px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <Sparkles className="h-3.5 w-3.5 text-orange-400" />
            <span>Seed Demo Scenario</span>
          </button>
        </div>
      </div>

      {/* S.H.I.E.L.D. Emergency Command Centre Global Threat & Shortage Banner */}
      <section
        data-testid="shield-command-centre"
        className={`rounded-2xl border p-4 ${
          commandTelemetry.threatLevel === 'Critical'
            ? 'border-red-500/50 bg-red-500/[0.08]'
            : commandTelemetry.threatLevel === 'Elevated'
              ? 'border-amber-500/40 bg-amber-500/[0.07]'
              : 'border-white/[0.06] bg-[#0E1219]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert
              className={`h-5 w-5 ${
                commandTelemetry.threatLevel === 'Critical'
                  ? 'text-red-400'
                  : commandTelemetry.threatLevel === 'Elevated'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                S.H.I.E.L.D. Emergency Command Centre
              </p>
              <p className="text-sm font-bold text-white">
                Global Threat Level:{' '}
                <span
                  data-testid="global-threat-level"
                  className={
                    commandTelemetry.threatLevel === 'Critical'
                      ? 'text-red-400'
                      : commandTelemetry.threatLevel === 'Elevated'
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                  }
                >
                  {commandTelemetry.threatLevel}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <span>{commandTelemetry.threatReason}</span>
            <span className="rounded-full border border-white/[0.08] bg-black/30 px-2.5 py-0.5 font-mono text-[11px]">
              Deployed {commandTelemetry.deployedResourcesCount}/{resources.length}
            </span>
          </div>
        </div>

        {commandTelemetry.shortageWarnings.length > 0 && (
          <div
            data-testid="shortage-warnings-panel"
            className="mt-3 space-y-1 rounded-xl border border-red-500/30 bg-black/35 px-3 py-2 text-xs text-red-200"
          >
            {commandTelemetry.shortageWarnings.map((w, idx) => (
              <p key={idx} className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{w}</span>
              </p>
            ))}
          </div>
        )}
      </section>

      {/* Minimal KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-white/[0.06] bg-[#0E1219] p-3.5">
          <span className="text-[11px] font-medium text-slate-400">Active SOS</span>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-white" data-testid="kpi-active-incidents">
            {activeIncidents.length}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[#0E1219] p-3.5">
          <span className="text-[11px] font-medium text-slate-400">P1 Critical</span>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-red-400">
            {
              activeIncidents.filter(
                (i) => (i.priority ?? 'P2_HIGH') === 'P1_CRITICAL'
              ).length
            }
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[#0E1219] p-3.5">
          <span className="text-[11px] font-medium text-slate-400">Delay Alerts</span>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-400" data-testid="kpi-delay-alerts">
            {delayAlerts.length}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[#0E1219] p-3.5">
          <span className="text-[11px] font-medium text-slate-400">Units Ready</span>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-400">
            {availableResources.length}/{resources.length}
          </p>
        </div>
        <div className="col-span-2 rounded-xl border border-white/[0.06] bg-[#0E1219] p-3.5 sm:col-span-1">
          <span className="text-[11px] font-medium text-slate-400">Shelter Beds (M3)</span>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-sky-400">
            {totalOpenBeds}
          </p>
        </div>
      </div>

      {/* Action feedback banners */}
      {actionError && (
        <div
          role="alert"
          data-testid="command-action-error"
          className="rounded-xl border border-red-500/50 bg-red-500/15 px-4 py-2.5 text-xs font-semibold text-red-200"
        >
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div
          data-testid="command-action-success"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200"
        >
          {actionSuccess}
        </div>
      )}

      {/* Delay Alerts & Duplicate Candidates */}
      {(delayAlerts.length > 0 || duplicates.length > 0) && (
        <div className="grid gap-2.5 md:grid-cols-2">
          {delayAlerts.length > 0 && (
            <div
              data-testid="delay-alerts-panel"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs"
            >
              <p className="mb-1.5 flex items-center gap-1.5 font-bold text-amber-200">
                <Clock className="h-4 w-4" />
                Response Delay Alerts ({delayAlerts.length})
              </p>
              <ul className="space-y-1 text-amber-100">
                {delayAlerts.slice(0, 3).map((alert) => (
                  <li key={alert.incidentId}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(alert.incidentId)}
                      className="font-mono font-bold underline"
                    >
                      {alert.incidentId}
                    </button>
                    : {alert.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {duplicates.length > 0 && (
            <div
              data-testid="duplicate-alerts-panel"
              className="rounded-xl border border-purple-500/40 bg-purple-500/10 p-3 text-xs"
            >
              <p className="mb-1.5 flex items-center gap-1.5 font-bold text-purple-200">
                <CopyCheck className="h-4 w-4" />
                Possible Duplicate Incidents ({duplicates.length})
              </p>
              <div className="space-y-1.5">
                {duplicates.slice(0, 2).map((dup) => (
                  <div
                    key={`${dup.primaryIncidentId}-${dup.duplicateIncidentId}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-purple-100"
                  >
                    <span>
                      {dup.duplicateIncidentId} → {dup.primaryIncidentId} ({dup.reason})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleMergeDuplicate(dup.primaryIncidentId, dup.duplicateIncidentId)
                      }
                      data-testid={`merge-dup-${dup.duplicateIncidentId}`}
                      className="rounded-lg bg-purple-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-purple-500"
                    >
                      Merge
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Command Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'queue', label: `Priority Queue (${sortedIncidents.length})`, Icon: AlertOctagon },
            { id: 'resources', label: `Fleet Resources (${resources.length})`, Icon: Truck },
            { id: 'broadcasts', label: `Broadcasts (${broadcasts.filter((b) => b.active).length})`, Icon: Megaphone },
            { id: 'shelters', label: `Shelters Summary (${shelters.length})`, Icon: Building2 }
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            data-testid={`cmd-tab-${id}`}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
              subTab === id
                ? 'border-orange-500/50 bg-orange-500/15 text-orange-200'
                : 'border-white/[0.06] bg-[#0E1219] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Sub-Tab Content */}
      {subTab === 'queue' && (
        <div className="space-y-3">
          {/* Phase 1 Incident Filters */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0E1219] px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <Filter className="h-3.5 w-3.5" /> Filters:
            </span>
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value as PriorityLevel | 'ALL')}
              data-testid="filter-priority"
              className="rounded-lg border border-white/[0.08] bg-[#080A0F] px-2 py-1 text-[11px] text-slate-200"
            >
              <option value="ALL">All Priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as EmergencyCategory | 'ALL')}
              data-testid="filter-category"
              className="rounded-lg border border-white/[0.08] bg-[#080A0F] px-2 py-1 text-[11px] text-slate-200"
            >
              <option value="ALL">All Categories</option>
              <option value="medical">Medical</option>
              <option value="trapped">Trapped</option>
              <option value="fire">Fire</option>
              <option value="flood">Flood</option>
              <option value="earthquake">Earthquake</option>
              <option value="violence">Safety / Threat</option>
              <option value="supplies">Supplies</option>
              <option value="other">Other</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as RescueStatus | 'ALL')}
              data-testid="filter-status"
              className="rounded-lg border border-white/[0.08] bg-[#080A0F] px-2 py-1 text-[11px] text-slate-200"
            >
              <option value="ALL">All Statuses</option>
              {RESCUE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace('_', ' ')}
                </option>
              ))}
            </select>
            {(filterPriority !== 'ALL' || filterCategory !== 'ALL' || filterStatus !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setFilterPriority('ALL');
                  setFilterCategory('ALL');
                  setFilterStatus('ALL');
                }}
                className="text-[11px] text-orange-400 hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Priority Queue List */}
            <div className="space-y-2.5 lg:col-span-5">
              {filteredIncidents.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-aegis-border p-8 text-center text-xs text-slate-400">
                  No matching SOS incidents. Submit one in Citizen Portal, adjust filters, or click
                  Seed Demo Scenario.
                </div>
              ) : (
                filteredIncidents.map((inc) => {
                  const isSelected = selectedIncident?.id === inc.id;
                  const pri = inc.priority ?? 'P2_HIGH';
                  return (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => setSelectedId(inc.id)}
                      data-testid={`queue-item-${inc.id}`}
                      className={`w-full rounded-2xl border p-3.5 text-left transition-colors ${
                        isSelected
                          ? 'border-orange-500/60 bg-[#18130E]'
                          : 'border-white/[0.06] bg-[#0E1219] hover:border-white/[0.14]'
                      } ${inc.mergedIntoIncidentId ? 'opacity-50' : ''}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${PRIORITY_STYLES[pri]}`}
                          >
                            {pri}
                          </span>
                          <span className="font-mono text-xs font-bold text-white">{inc.id}</span>
                          {inc.sourceChannel === 'blackout_qr_relay' && (
                            <Radio className="h-3.5 w-3.5 text-purple-300" />
                          )}
                        </div>
                        <DeliveryStateBadge state={inc.deliveryState} compact />
                      </div>

                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="font-semibold uppercase text-slate-200">
                          {inc.category} • Sev {inc.severityScore}/10
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                          {inc.assignedUnit ?? inc.rescueStatus.replace('_', ' ')}
                        </span>
                      </div>

                      {!inc.assignedUnitId && inc.wasDeallocatedFromUnit && (
                        <p
                          data-testid={`unassigned-warning-${inc.id}`}
                          className="mt-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-200"
                        >
                          ⚠ Left without resource ({inc.wasDeallocatedFromUnit} reallocated)
                        </p>
                      )}

                      {inc.description && (
                        <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-400">
                          {inc.description}
                        </p>
                      )}
                    </button>
                  );
                })
              )}
            </div>

          {/* Selected Incident Command & Intelligence Inspector */}
          <div className="lg:col-span-7">
            {selectedIncident && triage ? (
              <div
                data-testid="command-incident-detail"
                className="space-y-4 rounded-2xl border border-aegis-border bg-aegis-card p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-aegis-border pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono text-base font-black text-white">
                        {selectedIncident.id}
                      </h3>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-bold ${PRIORITY_STYLES[triage.priority]}`}
                      >
                        {triage.priority}
                        {selectedIncident.confirmedPriority ? ' (Confirmed)' : ' (Auto-Triage)'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Category: <strong className="text-slate-200">{selectedIncident.category}</strong> •{' '}
                      {selectedIncident.isSilent ? 'SILENT SOS • ' : ''}
                      Origin: {selectedIncident.originDeviceId}
                    </p>
                  </div>

                  {canActAsResponder && (
                    <button
                      type="button"
                      onClick={() => void handleAcknowledge()}
                      data-testid="acknowledge-incident-btn"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {selectedIncident.acknowledgedAt ? 'Acknowledged' : 'Acknowledge SOS'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Rule-Based Auto-Triage Breakdown */}
                <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs">
                  <div className="flex items-center justify-between font-bold text-sky-200">
                    <span>Rule-Based Auto-Triage Engine</span>
                    <span>
                      Score {triage.autoSeverityScore}/10 • Confidence{' '}
                      {Math.round(triage.confidence * 100)}%
                    </span>
                  </div>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-sky-100">
                    {triage.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  {selectedIncident.lifeguardTriage && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {selectedIncident.lifeguardTriage.indicators.map((ind) => (
                        <span
                          key={ind}
                          className="rounded bg-red-950/90 px-2 py-0.5 font-mono text-[10px] text-red-200"
                        >
                          {ind}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {!selectedIncident.assignedUnitId && selectedIncident.wasDeallocatedFromUnit && (
                  <div
                    role="alert"
                    data-testid={`unassigned-detail-warning-${selectedIncident.id}`}
                    className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200"
                  >
                    <strong>Resource Reallocated:</strong> {selectedIncident.wasDeallocatedFromUnit}{' '}
                    was moved to a higher-priority incident. This incident currently has no assigned
                    unit.
                  </div>
                )}

                {/* Confirm / Override Priority */}
                {canActAsResponder && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-300">Confirm Priority:</span>
                    {PRIORITIES.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void handleConfirmPriority(p)}
                        data-testid={`confirm-priority-${p}`}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                          (selectedIncident.priority ?? triage.priority) === p
                            ? PRIORITY_STYLES[p]
                            : 'border-aegis-border bg-slate-900 text-slate-300'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                )}

                {/* Intelligent Resource Recommendations & Transactional Dispatch */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Recommended Resources (Transactional Assignment)
                  </h4>
                  {triage.recommendedResources.length === 0 ? (
                    <p className="text-xs text-amber-300">
                      All matching units currently dispatched. Release a unit from Fleet tab when
                      cleared.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {triage.recommendedResources.map((rec) => (
                        <div
                          key={rec.resourceId}
                          data-testid={`recommended-unit-${rec.resourceId}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-aegis-border bg-slate-950/70 p-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-white">
                              {rec.resourceName}{' '}
                              <span className="font-mono text-[11px] text-emerald-300">
                                (Match {rec.score})
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-400">{rec.reasons.join(' • ')}</p>
                          </div>
                          {canActAsResponder && (
                            <button
                              type="button"
                              onClick={() => void handleDispatch(rec.resourceId)}
                              data-testid={`dispatch-btn-${rec.resourceId}`}
                              className="rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-500"
                            >
                              Dispatch Unit
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Unavailable / Deployed Resources & Emergency Reallocation (Phase 2) */}
                {unavailableResources.length > 0 && (
                  <div
                    data-testid="unavailable-resources-list"
                    className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.05] p-3"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-amber-200">
                        Unavailable / Deployed Resources ({unavailableResources.length})
                      </h4>
                      <span className="text-[10px] text-slate-400">
                        Reallocate from lower-priority incidents without double assignment
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {unavailableResources.map((unit) => {
                        const assignedInc = incidents.find(
                          (i) => i.id === unit.assignedIncidentId
                        );
                        const alreadyHere = unit.assignedIncidentId === selectedIncident.id;
                        const canReallocateHere =
                          canActAsResponder && unit.status !== 'maintenance' && !alreadyHere;
                        return (
                          <div
                            key={unit.id}
                            data-testid={`unavailable-unit-${unit.id}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-black/30 px-3 py-2 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-white">
                                {unit.name}{' '}
                                <span className="font-mono text-[10px] uppercase text-amber-300">
                                  ({unit.status})
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {unit.status === 'maintenance'
                                  ? 'Offline for maintenance'
                                  : assignedInc
                                    ? `Assigned to ${assignedInc.id} (${assignedInc.priority ?? 'P2_HIGH'} • ${assignedInc.category})`
                                    : `Assigned to ${unit.assignedIncidentId ?? 'active task'}`}
                              </p>
                            </div>
                            {canReallocateHere && (
                              <button
                                type="button"
                                onClick={() => void handleReallocate(unit.id)}
                                data-testid={`reallocate-btn-${unit.id}`}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-amber-500"
                              >
                                <ArrowRightLeft className="h-3 w-3" />
                                <span>Reallocate Here</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Rescue Status Controls */}
                {canActAsResponder && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-300">
                      Update Rescue Status:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {RESCUE_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void handleStatusChange(st)}
                          data-testid={`status-btn-${st}`}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold uppercase ${
                            selectedIncident.rescueStatus === st
                              ? 'border-emerald-400 bg-emerald-600/25 text-emerald-200'
                              : 'border-aegis-border bg-slate-900 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Responder Communication Thread */}
                <div className="space-y-2 border-t border-aegis-border pt-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Real-Time Citizen ↔ Responder Comms
                  </h4>
                  <div className="max-h-36 space-y-1.5 overflow-y-auto">
                    {selectedMessages.length === 0 ? (
                      <p className="text-xs text-slate-500">No messages on this incident yet.</p>
                    ) : (
                      selectedMessages.map((m) => (
                        <div
                          key={m.id}
                          className="rounded-lg border border-aegis-border bg-slate-950 px-3 py-2 text-xs"
                        >
                          <span className="font-bold text-sky-300">{m.senderName}: </span>
                          <span className="text-slate-100">{m.body}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={(e) => void handleSendMessage(e)} className="flex gap-2">
                    <input
                      type="text"
                      value={msgInput}
                      onChange={(e) => setMsgInput(e.target.value)}
                      placeholder="Send live status update or safety instruction to citizen..."
                      data-testid="responder-message-input"
                      className="flex-1 rounded-xl border border-aegis-border bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={!msgInput.trim()}
                      data-testid="responder-send-msg-btn"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send</span>
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-aegis-border p-8 text-center text-xs text-slate-400">
                Select an incident from the Priority Queue to inspect triage and dispatch units.
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {subTab === 'resources' && (
        <div className="grid gap-3 md:grid-cols-2">
          {resources.map((unit) => (
            <div
              key={unit.id}
              data-testid={`resource-card-${unit.id}`}
              className="rounded-2xl border border-aegis-border bg-aegis-card p-4 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">{unit.name}</h3>
                  <p className="font-mono text-[11px] text-slate-400">
                    {unit.id} • {unit.type.toUpperCase()} • <Users className="inline h-3 w-3" />{' '}
                    {unit.crewSize}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    unit.status === 'available'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-200'
                  }`}
                >
                  {unit.status}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {unit.capabilities.map((cap) => (
                  <span
                    key={cap}
                    className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-300"
                  >
                    {cap}
                  </span>
                ))}
              </div>
              {unit.assignedIncidentId && (
                <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-950 px-3 py-2">
                  <span className="text-amber-200">
                    Assigned to <strong>{unit.assignedIncidentId}</strong>
                  </span>
                  {canActAsResponder && (
                    <button
                      type="button"
                      onClick={() => void commandService.releaseResource(unit.id)}
                      className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
                    >
                      Release Unit
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {subTab === 'broadcasts' && (
        <div className="grid gap-4 md:grid-cols-2">
          <form
            onSubmit={(e) => void handlePublishBroadcast(e)}
            className="space-y-3 rounded-2xl border border-aegis-border bg-aegis-card p-4 text-xs"
          >
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Megaphone className="h-4 w-4 text-amber-400" />
              <span>Publish Emergency Broadcast</span>
            </h3>
            {!canPublishBroadcast && (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-amber-200">
                Commander role required to publish emergency broadcasts.
              </p>
            )}
            <input
              type="text"
              value={bcTitle}
              onChange={(e) => setBcTitle(e.target.value)}
              placeholder="Broadcast headline (e.g. Flash Flood Evacuation)"
              data-testid="broadcast-title-input"
              className="w-full rounded-xl border border-aegis-border bg-slate-950 px-3 py-2 text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={bcSeverity}
                onChange={(e) => setBcSeverity(e.target.value as SeverityLevel)}
                className="rounded-xl border border-aegis-border bg-slate-950 px-3 py-2 text-white"
              >
                <option value="critical">CRITICAL</option>
                <option value="high">HIGH</option>
                <option value="moderate">MODERATE</option>
              </select>
              <select
                value={bcCategory}
                onChange={(e) => setBcCategory(e.target.value as EmergencyCategory)}
                className="rounded-xl border border-aegis-border bg-slate-950 px-3 py-2 text-white"
              >
                <option value="flood">Flood</option>
                <option value="earthquake">Earthquake</option>
                <option value="fire">Fire</option>
                <option value="medical">Medical</option>
                <option value="trapped">Trapped</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={bcMessage}
              onChange={(e) => setBcMessage(e.target.value)}
              placeholder="Actionable citizen instructions..."
              data-testid="broadcast-message-input"
              className="w-full rounded-xl border border-aegis-border bg-slate-950 p-3 text-white"
            />
            <button
              type="submit"
              disabled={!canPublishBroadcast || !bcTitle.trim() || !bcMessage.trim()}
              data-testid="publish-broadcast-btn"
              className="w-full rounded-xl bg-amber-600 py-2.5 font-bold text-white hover:bg-amber-500 disabled:opacity-50"
            >
              Publish Live Broadcast
            </button>
          </form>

          <div className="space-y-2.5">
            {broadcasts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-aegis-border p-6 text-center text-xs text-slate-400">
                No emergency broadcasts published yet.
              </div>
            ) : (
              broadcasts.map((bc) => (
                <div
                  key={bc.id}
                  className="rounded-2xl border border-amber-500/40 bg-aegis-card p-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-amber-300">[{bc.severity.toUpperCase()}]</span>{' '}
                      <strong className="text-white">{bc.title}</strong>
                    </div>
                    {bc.active && canPublishBroadcast && (
                      <button
                        type="button"
                        onClick={() => void commandService.deactivateBroadcast(bc.id)}
                        className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300"
                      >
                        End Alert
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 text-slate-200">{bc.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'shelters' && (
        <div className="grid gap-3 md:grid-cols-3">
          {shelters.map((sh) => (
            <div
              key={sh.id}
              className="rounded-2xl border border-aegis-border bg-aegis-card p-4 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-white">{sh.name}</h3>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  {sh.availableBeds}/{sh.totalCapacity} beds
                </span>
              </div>
              <p className="mt-1 text-slate-400">{sh.address}</p>
              <p className="mt-2 flex items-center gap-1 text-sky-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                Hazards: {sh.hazardSuitability.join(', ')}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
