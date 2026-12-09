import React from 'react';
import { ResponderDashboard, type CommandSubTab } from '../member2/components/ResponderDashboard';

export const ResponderDashboardPage: React.FC<{ initialSubTab?: CommandSubTab }> = ({
  initialSubTab
}) => <ResponderDashboard initialSubTab={initialSubTab} />;
