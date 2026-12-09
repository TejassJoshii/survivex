import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Building2,
  FlaskConical,
  HeartPulse,
  Home,
  LayoutGrid,
  ListChecks,
  Map as MapIcon,
  Megaphone,
  QrCode,
  Radio,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Truck,
  User,
  X
} from 'lucide-react';
import { StatusHeader } from './components/common/StatusHeader';
import { WorkspaceOverview, type StationId } from './components/common/WorkspaceOverview';
import { AegisProvider, useAegis } from './context/AegisContext';
import type { CommandSubTab } from './member2/components/ResponderDashboard';
import { DoomsdaySimulator } from './member3/components/DoomsdaySimulator';
import { ShelterGridDashboard } from './member3/components/ShelterGridDashboard';
import { TacticalMap } from './member3/components/TacticalMap';
import { computeSafeRoute } from './member3/routingEngine';
import { BlackoutPage } from './pages/BlackoutPage';
import { CitizenPortalPage, type CitizenTab } from './pages/CitizenPortalPage';
import { LifeGuardPage } from './pages/LifeGuardPage';
import { ResponderDashboardPage } from './pages/ResponderDashboardPage';
import { ShelterGridPage } from './pages/ShelterGridPage';
import { SheltersPage } from './pages/SheltersPage';
import { TrackerPage } from './pages/TrackerPage';
import type { AuthRole } from './shared/contracts';

type SidebarView =
  | 'overview'
  | 'tactical_map'
  | 'incident_queue'
  | 'response_units'
  | 'broadcasts'
  | 'citizen_portal'
  | 'responder_dashboard'
  | 'shelter_management'
  | 'blackout_protocol'
  | 'doomsday_simulator';

function resolveInitialStation(): StationId {
  if (typeof window === 'undefined') return 'all';
  const params = new URLSearchParams(window.location.search);
  const s = params.get('station');
  if (s === 'citizen' || s === 'responder' || s === 'shelter') return s;
  const p = window.location.pathname;
  if (p === '/responder' || p === '/command') return 'responder';
  if (p === '/sheltergrid') return 'shelter';
  if (p === '/citizen') return 'citizen';
  return 'all';
}

function initialViewForStation(station: StationId): SidebarView {
  if (station === 'responder') return 'incident_queue';
  if (station === 'shelter') return 'shelter_management';
  return 'citizen_portal';
}

const VIEW_TITLES: Record<SidebarView, string> = {
  overview: 'Overview',
  tactical_map: 'Tactical map',
  incident_queue: 'Incident queue',
  response_units: 'Response units',
  broadcasts: 'Broadcasts',
  citizen_portal: 'Citizen portal',
  responder_dashboard: 'Responder dashboard',
  shelter_management: 'Shelter management',
  blackout_protocol: 'Blackout Protocol',
  doomsday_simulator: 'Doomsday simulator'
};

export const CitizenPortalShell: React.FC<{
  initialTab?: CitizenTab;
}> = ({ initialTab = 'sos' }) => {
  const [station, setStation] = useState<StationId>(() => resolveInitialStation());
  const [activeView, setActiveView] = useState<SidebarView>(() =>
    initialViewForStation(resolveInitialStation())
  );
  const [activeTab, setActiveTab] = useState<CitizenTab>(initialTab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const {
    lowPowerMode,
    t,
    incidents,
    resources,
    shelters,
    hazards,
    roadGraph,
    broadcasts,
    isOnline,
    activeIncident,
    setUserRole
  } = useAegis();

  useEffect(() => {
    if (station === 'responder') setUserRole('commander');
    if (station === 'shelter') setUserRole('shelter_coordinator');
    if (station === 'citizen') setUserRole('citizen');
  }, [station, setUserRole]);

  const applyStation = (nextStation: StationId) => {
    setStation(nextStation);
    const nextView = initialViewForStation(nextStation);
    setActiveView(nextView);
    if (nextStation === 'citizen') setActiveTab('sos');

    if (typeof window !== 'undefined' && window.history?.replaceState) {
      try {
        const url = nextStation === 'all' ? '/' : `/?station=${nextStation}`;
        window.history.replaceState(null, '', url);
      } catch {
        // Ignore history restriction in tests
      }
    }
    setMobileMenuOpen(false);
  };

  const navigateView = (view: SidebarView) => {
    setActiveView(view);
    if (
      view === 'responder_dashboard' ||
      view === 'incident_queue' ||
      view === 'response_units' ||
      view === 'broadcasts'
    ) {
      setUserRole('commander');
    } else if (view === 'shelter_management' || view === 'doomsday_simulator') {
      setUserRole('shelter_coordinator');
    }
    if (view === 'blackout_protocol') {
      setActiveTab('blackout');
    }
    setMobileMenuOpen(false);
  };

  const activeBroadcasts = broadcasts.filter((b) => b.active);
  const openIncidentCount = incidents.filter(
    (i) => i.rescueStatus !== 'resolved' && !i.mergedIntoIncidentId
  ).length;

  const stationLabel =
    station === 'citizen'
      ? 'Laptop 1 • Citizen Portal'
      : station === 'responder'
        ? 'Laptop 2 • Responder Command'
        : station === 'shelter'
          ? 'Laptop 3 • ShelterGrid Admin'
          : 'Demo Workspace • All Stations';

  const tacticalRoute =
    roadGraph && shelters[0]
      ? computeSafeRoute({
          originLat: activeIncident?.location.lat ?? 18.5308,
          originLng: activeIncident?.location.lng ?? 73.8475,
          originLabel: activeIncident ? `SOS ${activeIncident.id}` : 'Shivajinagar Hub',
          shelter: shelters[0],
          graph: roadGraph,
          hazards
        })
      : null;

  const citizenNavItems: {
    id: CitizenTab;
    label: string;
    Icon: React.FC<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'sos', label: t.navSos, Icon: AlertOctagon },
    {
      id: 'tracker',
      label: t.navTracker,
      Icon: ShieldCheck,
      badge: incidents.length > 0 ? incidents.length : undefined
    },
    { id: 'lifeguard', label: t.navLifeGuard, Icon: HeartPulse },
    { id: 'blackout', label: t.navBlackout, Icon: QrCode },
    { id: 'shelters', label: t.navShelters, Icon: Building2 }
  ];

  const commandSubTab: CommandSubTab =
    activeView === 'response_units'
      ? 'resources'
      : activeView === 'broadcasts'
        ? 'broadcasts'
        : 'queue';

  // Dedicated Laptop 1 Citizen-Only Interface (no responder/shelter admin sidebar)
  if (station === 'citizen') {
    return (
      <div
        data-low-power={lowPowerMode ? 'true' : 'false'}
        data-station="citizen"
        className={`flex min-h-screen flex-col ${
          lowPowerMode ? 'bg-black text-slate-100' : 'bg-aegis-bg text-slate-100'
        }`}
      >
        <StatusHeader
          breadcrumb={`Citizen Portal • ${
            citizenNavItems.find((n) => n.id === activeTab)?.label ?? 'QuickSOS'
          }`}
          stationLabel="Laptop 1 • Citizen Portal"
        />

        {activeBroadcasts.length > 0 && (
          <div className="mx-auto mt-3 w-full max-w-xl px-4">
            {activeBroadcasts.slice(0, 2).map((bc) => (
              <div
                key={bc.id}
                data-testid="citizen-broadcast-banner"
                className="mb-2 flex items-start gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 p-3 text-xs text-amber-100"
              >
                <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div>
                  <p className="font-bold">
                    [{bc.severity.toUpperCase()}] {bc.title}
                  </p>
                  <p className="text-[11px] text-amber-200/90">{bc.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        <main className="mx-auto w-full max-w-xl flex-1 px-4 py-5 pb-24">
          {activeTab === 'sos' && <CitizenPortalPage onNavigateTab={setActiveTab} />}
          {activeTab === 'tracker' && <TrackerPage />}
          {activeTab === 'lifeguard' && <LifeGuardPage />}
          {activeTab === 'blackout' && <BlackoutPage />}
          {activeTab === 'shelters' && <SheltersPage />}
        </main>

        <nav
          aria-label="Primary Citizen Navigation"
          className={`fixed bottom-0 left-0 right-0 z-30 border-t px-1 py-1.5 backdrop-blur-md ${
            lowPowerMode
              ? 'border-neutral-800 bg-black'
              : 'border-aegis-border bg-aegis-surface/95'
          }`}
        >
          <div className="mx-auto grid max-w-xl grid-cols-5 gap-1">
            {citizenNavItems.map(({ id, label, Icon, badge }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  data-testid={`nav-tab-${id}`}
                  className={`relative flex min-h-[48px] flex-col items-center justify-center rounded-xl px-1 py-1 text-[10px] font-bold transition-colors ${
                    active
                      ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                  }`}
                >
                  <Icon className="mb-0.5 h-5 w-5" />
                  <span className="truncate">{label}</span>
                  {typeof badge === 'number' && (
                    <span className="absolute right-2 top-1 rounded-full bg-red-600 px-1.5 text-[9px] font-black text-white">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  const isCitizenView = activeView === 'citizen_portal' || activeView === 'blackout_protocol';
  const showAll = station === 'all';
  const isResponderStation = station === 'responder';
  const isShelterStation = station === 'shelter';

  return (
    <div
      data-low-power={lowPowerMode ? 'true' : 'false'}
      data-station={station}
      className={`flex min-h-screen ${
        lowPowerMode ? 'bg-black text-slate-100' : 'bg-aegis-bg text-slate-100'
      }`}
    >
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
        />
      )}

      {/* Left SURVIVEX Sidebar (Tailored per Laptop Station) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col border-r transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } ${
          lowPowerMode
            ? 'border-neutral-800 bg-black'
            : 'border-aegis-border bg-aegis-sidebar'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-aegis-border px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white shadow-sm">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-black tracking-wider text-white">SURVIVEX</p>
              <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-500">
                {isResponderStation
                  ? 'Responder Command'
                  : isShelterStation
                    ? 'ShelterGrid Admin'
                    : 'Emergency Grid'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="text-slate-400 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sidebar Navigation Groups */}
        <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4 text-xs">
          {/* Station-filtered Workspace Group */}
          <div>
            <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
              {isResponderStation
                ? 'Command Desk'
                : isShelterStation
                  ? 'Shelter Operations'
                  : 'Workspace'}
            </p>
            <div className="space-y-0.5">
              {showAll && (
                <button
                  type="button"
                  onClick={() => navigateView('overview')}
                  data-testid="sidebar-overview"
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors ${
                    activeView === 'overview'
                      ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                      : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                  <span>Overview</span>
                </button>
              )}

              {(showAll || isResponderStation || isShelterStation) && (
                <button
                  type="button"
                  onClick={() => navigateView('tactical_map')}
                  data-testid="sidebar-tactical_map"
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors ${
                    activeView === 'tactical_map'
                      ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                      : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                  }`}
                >
                  <MapIcon className="h-4 w-4" />
                  <span>Tactical map</span>
                </button>
              )}

              {(showAll || isResponderStation) && (
                <>
                  <button
                    type="button"
                    onClick={() => navigateView('incident_queue')}
                    data-testid="sidebar-incident_queue"
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-medium transition-colors ${
                      activeView === 'incident_queue'
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <ListChecks className="h-4 w-4" />
                      <span>Incident queue</span>
                    </span>
                    {openIncidentCount > 0 && (
                      <span className="rounded bg-red-600/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {openIncidentCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateView('response_units')}
                    data-testid="sidebar-response_units"
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors ${
                      activeView === 'response_units'
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <Truck className="h-4 w-4" />
                    <span>Response units</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateView('broadcasts')}
                    data-testid="sidebar-broadcasts"
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-medium transition-colors ${
                      activeView === 'broadcasts'
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Radio className="h-4 w-4" />
                      <span>Broadcasts</span>
                    </span>
                    {activeBroadcasts.length > 0 && (
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                    )}
                  </button>
                </>
              )}

              {isShelterStation && (
                <>
                  <button
                    type="button"
                    onClick={() => navigateView('shelter_management')}
                    data-testid="portal-switch-sheltergrid"
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors ${
                      activeView === 'shelter_management'
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <Home className="h-4 w-4" />
                    <span>Shelter management</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateView('doomsday_simulator')}
                    data-testid="sidebar-doomsday"
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors ${
                      activeView === 'doomsday_simulator'
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <FlaskConical className="h-4 w-4" />
                    <span>Doomsday simulator</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* All-Stations Portals & System Sections (hidden when locked to Laptop 2 or Laptop 3) */}
          {showAll && (
            <>
              <div>
                <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  Portals
                </p>
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('sos');
                      navigateView('citizen_portal');
                    }}
                    data-testid="portal-switch-citizen"
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors ${
                      activeView === 'citizen_portal'
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <User className="h-4 w-4" />
                    <span>Citizen portal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateView('responder_dashboard')}
                    data-testid="portal-switch-responder"
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors ${
                      activeView === 'responder_dashboard'
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <Shield className="h-4 w-4" />
                    <span>Responder dashboard</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateView('shelter_management')}
                    data-testid="portal-switch-sheltergrid"
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors ${
                      activeView === 'shelter_management'
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <Home className="h-4 w-4" />
                    <span>Shelter management</span>
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  System
                </p>
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => navigateView('blackout_protocol')}
                    data-testid="sidebar-blackout"
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors ${
                      activeView === 'blackout_protocol'
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <QrCode className="h-4 w-4" />
                    <span>Blackout Protocol</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateView('doomsday_simulator')}
                    data-testid="sidebar-doomsday"
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors ${
                      activeView === 'doomsday_simulator'
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <FlaskConical className="h-4 w-4" />
                    <span>Doomsday simulator</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Bottom Demo Workspace Status */}
        <div className="border-t border-aegis-border p-3 text-xs">
          <div className="mb-2 flex items-center gap-2 px-1 text-[11px] font-medium text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>System operational</span>
          </div>

          <label className="block rounded-xl border border-aegis-border bg-aegis-card p-2.5">
            <span className="block text-[11px] font-semibold text-white">
              {station === 'all' ? 'Demo workspace' : stationLabel}
            </span>
            <select
              value={station}
              onChange={(e) => applyStation(e.target.value as StationId)}
              data-testid="laptop-station-selector"
              className="mt-1 w-full bg-transparent text-[11px] text-slate-400 focus:outline-none"
            >
              <option value="all" className="bg-slate-900">
                All Stations (Overview)
              </option>
              <option value="citizen" className="bg-slate-900">
                Laptop 1: Citizen Portal
              </option>
              <option value="responder" className="bg-slate-900">
                Laptop 2: Responder Command
              </option>
              <option value="shelter" className="bg-slate-900">
                Laptop 3: ShelterGrid Admin
              </option>
            </select>
          </label>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <StatusHeader
          breadcrumb={VIEW_TITLES[activeView]}
          stationLabel={stationLabel}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {/* Live Emergency Broadcasts Banner on Citizen Portal */}
        {activeBroadcasts.length > 0 && isCitizenView && (
          <div className="mx-auto mt-3 w-full max-w-2xl px-4">
            {activeBroadcasts.slice(0, 2).map((bc) => (
              <div
                key={bc.id}
                data-testid="citizen-broadcast-banner"
                className="mb-2 flex items-start gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 p-3 text-xs text-amber-100"
              >
                <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div>
                  <p className="font-bold">
                    [{bc.severity.toUpperCase()}] {bc.title}
                  </p>
                  <p className="text-[11px] text-amber-200/90">{bc.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        <main className="flex-1 px-4 py-5 pb-24 lg:px-6 lg:pb-8">
          {activeView === 'overview' && (
            <div className="mx-auto max-w-6xl">
              <WorkspaceOverview activeStation={station} onSelectStation={applyStation} />
            </div>
          )}

          {activeView === 'tactical_map' && (
            <div className="mx-auto max-w-6xl space-y-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-orange-400">
                  — Live Situation Awareness
                </p>
                <h2 className="mt-1 text-2xl font-bold text-white">Tactical Map</h2>
              </div>
              <TacticalMap
                incidents={incidents}
                shelters={shelters}
                resources={resources}
                hazards={hazards}
                roadGraph={roadGraph}
                activeRoute={tacticalRoute}
                isOnline={isOnline}
              />
            </div>
          )}

          {(activeView === 'responder_dashboard' ||
            activeView === 'incident_queue' ||
            activeView === 'response_units' ||
            activeView === 'broadcasts') && (
            <div className="mx-auto max-w-6xl">
              <ResponderDashboardPage initialSubTab={commandSubTab} />
            </div>
          )}

          {activeView === 'shelter_management' &&
            (isShelterStation ? (
              <div className="mx-auto max-w-6xl">
                <ShelterGridDashboard />
              </div>
            ) : (
              <ShelterGridPage />
            ))}

          {activeView === 'doomsday_simulator' && (
            <div className="mx-auto max-w-6xl space-y-5">
              <DoomsdaySimulator />
              <TacticalMap
                incidents={incidents}
                shelters={shelters}
                resources={resources}
                hazards={hazards}
                roadGraph={roadGraph}
                activeRoute={tacticalRoute}
                isOnline={isOnline}
              />
            </div>
          )}

          {activeView === 'blackout_protocol' && (
            <div className="mx-auto max-w-2xl">
              <BlackoutPage />
            </div>
          )}

          {activeView === 'citizen_portal' && (
            <div className="mx-auto max-w-2xl">
              {activeTab === 'sos' && <CitizenPortalPage onNavigateTab={setActiveTab} />}
              {activeTab === 'tracker' && <TrackerPage />}
              {activeTab === 'lifeguard' && <LifeGuardPage />}
              {activeTab === 'blackout' && <BlackoutPage />}
              {activeTab === 'shelters' && <SheltersPage />}
            </div>
          )}
        </main>

        {/* Mobile-First Citizen Bottom Navigation */}
        {activeView === 'citizen_portal' && (
          <nav
            aria-label="Primary Citizen Navigation"
            className={`fixed bottom-0 left-0 right-0 z-30 border-t px-1 py-1.5 backdrop-blur-md lg:left-60 ${
              lowPowerMode
                ? 'border-neutral-800 bg-black'
                : 'border-aegis-border bg-aegis-surface/95'
            }`}
          >
            <div className="mx-auto grid max-w-2xl grid-cols-5 gap-1">
              {citizenNavItems.map(({ id, label, Icon, badge }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    data-testid={`nav-tab-${id}`}
                    className={`relative flex min-h-[48px] flex-col items-center justify-center rounded-xl px-1 py-1 text-[10px] font-bold transition-colors ${
                      active
                        ? 'border border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="mb-0.5 h-5 w-5" />
                    <span className="truncate">{label}</span>
                    {typeof badge === 'number' && (
                      <span className="absolute right-2 top-1 rounded-full bg-red-600 px-1.5 text-[9px] font-black text-white">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
};

export function App({ initialRole }: { initialRole?: AuthRole } = {}) {
  return (
    <AegisProvider initialRole={initialRole}>
      <CitizenPortalShell />
    </AegisProvider>
  );
}

export default App;
