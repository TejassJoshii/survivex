import React from 'react';
import { QuickSOSPanel } from '../components/sos/QuickSOSPanel';

export type CitizenTab = 'sos' | 'tracker' | 'lifeguard' | 'blackout' | 'shelters';

export const CitizenPortalPage: React.FC<{
  onNavigateTab: (tab: CitizenTab) => void;
}> = ({ onNavigateTab }) => <QuickSOSPanel onNavigateTab={onNavigateTab} />;
