import React, { useState } from 'react';
import {
  AlertOctagon,
  Building2,
  HeartPulse,
  QrCode,
  ShieldCheck
} from 'lucide-react';
import { StatusHeader } from './components/common/StatusHeader';
import { AegisProvider, useAegis } from './context/AegisContext';
import { BlackoutPage } from './pages/BlackoutPage';
import { CitizenPortalPage, type CitizenTab } from './pages/CitizenPortalPage';
import { LifeGuardPage } from './pages/LifeGuardPage';
import { SheltersPage } from './pages/SheltersPage';
import { TrackerPage } from './pages/TrackerPage';

export const CitizenPortalShell: React.FC<{ initialTab?: CitizenTab }> = ({
  initialTab = 'sos'
}) => {
  const [activeTab, setActiveTab] = useState<CitizenTab>(initialTab);
  const { lowPowerMode, t, incidents } = useAegis();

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
