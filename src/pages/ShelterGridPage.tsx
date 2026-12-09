import React from 'react';
import { DoomsdaySimulator } from '../member3/components/DoomsdaySimulator';
import { ShelterGridDashboard } from '../member3/components/ShelterGridDashboard';

export const ShelterGridPage: React.FC = () => (
  <div className="mx-auto max-w-6xl space-y-6">
    <ShelterGridDashboard />
    <DoomsdaySimulator />
  </div>
);
