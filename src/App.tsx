import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Building2,
  HeartPulse,
  Map as MapIcon,
  Megaphone,
  QrCode,
  Shield,
  ShieldCheck
} from 'lucide-react';
import { StatusHeader } from './components/common/StatusHeader';
import { AegisProvider, useAegis } from './context/AegisContext';
import { BlackoutPage } from './pages/BlackoutPage';
import { CitizenPortalPage, type CitizenTab } from './pages/CitizenPortalPage';
import { LifeGuardPage } from './pages/LifeGuardPage';
import { ResponderDashboardPage } from './pages/ResponderDashboardPage';
import { ShelterGridPage } from './pages/ShelterGridPage';
import { SheltersPage } from './pages/SheltersPage';
import { TrackerPage } from './pages/TrackerPage';
import type { AuthRole } from './shared/contracts';
import { canRoleAccessRoute, type AppRoutePath } from './shared/routes';

type PortalMode = 'citizen' | 'responder' | 'sheltergrid';

function resolveInitialRoute(): AppRoutePath {
  if (typeof window === 'undefined') return '/citizen';
  const p = window.location.pathname;
  if (p === '/responder' || p === '/command') return '/responder';
  if (p === '/sheltergrid') return '/sheltergrid';
  if (p === '/shelters') return '/shelters';
  return '/citizen';
}

export const CitizenPortalShell: React.FC<{
  initialTab?: CitizenTab;
  initialPortal?: PortalMode;
}> = ({ initialTab = 'sos', initialPortal }) => {
  const initialRoute = resolveInitialRoute();
  const [portalMode, setPortalMode] = useState<PortalMode>(
    initialPortal ??
      (initialRoute === '/responder'
        ? 'responder'
        : initialRoute === '/sheltergrid'
          ? 'sheltergrid'
          : 'citizen')
  );
  const [activeTab, setActiveTab] = useState<CitizenTab>(
    initialRoute === '/shelters' ? 'shelters' : initialTab
  );
  const { lowPowerMode, t, incidents, broadcasts, currentUser, setUserRole } = useAegis();

  useEffect(() => {
    const onPopState = () => {
      const next = resolveInitialRoute();
      setPortalMode(
        next === '/responder'
          ? 'responder'
          : next === '/sheltergrid'
            ? 'sheltergrid'
            : 'citizen'
      );
      if (next === '/shelters') setActiveTab('shelters');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const switchPortal = (target: PortalMode) => {
    setPortalMode(target);
    if (target === 'responder' && !canRoleAccessRoute(currentUser.role, '/responder')) {
      setUserRole('commander');
    }
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      try {
        const path =
          target === 'responder'
            ? '/responder'
            : target === 'sheltergrid'
              ? '/sheltergrid'
              : '/citizen';
        window.history.replaceState(null, '', path);
      } catch {
        // Ignore history restriction in tests
      }
    }
  };

  const activeBroadcasts = broadcasts.filter((b) => b.active);

  const navItems: {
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

  return (
    <div
      data-low-power={lowPowerMode ? 'true' : 'false'}
      className={`min-h-screen pb-24 ${
        lowPowerMode ? 'bg-black text-slate-100' : 'bg-aegis-bg text-slate-100'
      }`}
    >
      <StatusHeader />

      {/* Shared Multi-Role & Route Switcher */}
      <div
        className={`border-b px-3 py-1.5 ${
          lowPowerMode
            ? 'border-neutral-900 bg-black'
            : 'border-aegis-border/70 bg-aegis-surface/80'
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => switchPortal('citizen')}
              data-testid="portal-switch-citizen"
              className={`rounded-lg px-2.5 py-1 font-bold transition-colors ${
                portalMode === 'citizen'
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              Citizen Portal (M1)
            </button>
            <button
              type="button"
              onClick={() => switchPortal('responder')}
              data-testid="portal-switch-responder"
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition-colors ${
                portalMode === 'responder'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Shield className="h-3 w-3" />
              <span>Responder Command (M2)</span>
            </button>
            <button
              type="button"
              onClick={() => switchPortal('sheltergrid')}
              data-testid="portal-switch-sheltergrid"
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition-colors ${
                portalMode === 'sheltergrid'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <MapIcon className="h-3 w-3" />
              <span>ShelterGrid & Doomsday (M3)</span>
            </button>
          </div>

          <label className="flex items-center gap-1.5 text-slate-400">
            <span>Role:</span>
            <select
              value={currentUser.role}
              onChange={(e) => setUserRole(e.target.value as AuthRole)}
              data-testid="role-selector"
              className="rounded-md border border-aegis-border bg-slate-950 px-2 py-0.5 text-[11px] font-semibold text-slate-200"
            >
              <option value="citizen">Citizen</option>
              <option value="responder">Responder</option>
              <option value="commander">Commander</option>
              <option value="shelter_coordinator">Shelter Coordinator</option>
            </select>
          </label>
        </div>
      </div>

      {/* Live Emergency Broadcasts from Member 2 */}
      {activeBroadcasts.length > 0 && portalMode === 'citizen' && (
        <div className="mx-auto mt-2 max-w-2xl px-3">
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

      {portalMode === 'responder' ? (
        <ResponderDashboardPage />
      ) : portalMode === 'sheltergrid' ? (
        <ShelterGridPage />
      ) : (
        <>
          <main className="mx-auto max-w-2xl px-3 py-4">
            {activeTab === 'sos' && <CitizenPortalPage onNavigateTab={setActiveTab} />}
            {activeTab === 'tracker' && <TrackerPage />}
            {activeTab === 'lifeguard' && <LifeGuardPage />}
            {activeTab === 'blackout' && <BlackoutPage />}
            {activeTab === 'shelters' && <SheltersPage />}
          </main>

          {/* Mobile-First Bottom Navigation */}
          <nav
            aria-label="Primary Citizen Navigation"
            className={`fixed bottom-0 left-0 right-0 z-30 border-t px-1 py-1.5 backdrop-blur-md ${
              lowPowerMode
                ? 'border-neutral-800 bg-black'
                : 'border-aegis-border bg-aegis-surface/95'
            }`}
          >
            <div className="mx-auto grid max-w-2xl grid-cols-5 gap-1">
              {navItems.map(({ id, label, Icon, badge }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    data-testid={`nav-tab-${id}`}
                    className={`relative flex min-h-[48px] flex-col items-center justify-center rounded-xl px-1 py-1 text-[10px] font-bold transition-colors ${
                      active
                        ? 'bg-red-600/20 text-red-300 ring-1 ring-red-500/40'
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
        </>
      )}
    </div>
  );
};

export function App() {
  return (
    <AegisProvider>
      <CitizenPortalShell />
    </AegisProvider>
  );
}

export default App;
