import React from 'react';
import { DoomsdaySimulator } from '../member3/components/DoomsdaySimulator';
import { ShelterGridDashboard } from '../member3/components/ShelterGridDashboard';

export const ShelterGridPage: React.FC = () => (
  <div className="mx-auto max-w-6xl space-y-6 px-3 py-4">
    <DoomsdaySimulator />
    <ShelterGridDashboard />
  </div>
);
