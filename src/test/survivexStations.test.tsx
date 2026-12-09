import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { initializeMemberIntegrations } from '../integrations/registerMembers';

describe('SURVIVEX 3-Laptop Station Workspace & ShelterGrid Layout', () => {
  it('supports switching between Overview, Citizen, Responder, and ShelterGrid laptop stations', async () => {
    initializeMemberIntegrations();
    const user = userEvent.setup();
    render(<App />);

    // Open Overview & verify all 3 laptop station cards
    await user.click(screen.getByTestId('sidebar-overview'));
    expect(await screen.findByTestId('workspace-overview')).toBeInTheDocument();
    expect(screen.getByTestId('station-card-citizen')).toBeInTheDocument();
    expect(screen.getByTestId('station-card-responder')).toBeInTheDocument();
    expect(screen.getByTestId('station-card-shelter')).toBeInTheDocument();

    // Assign Laptop 3: ShelterGrid Admin
    await user.click(screen.getByTestId('assign-station-shelter'));
    expect(await screen.findByTestId('sheltergrid-dashboard')).toBeInTheDocument();

    // Switch ShelterGrid tabs (Overview -> Check-in / out -> Inventory)
    await user.click(screen.getByTestId('sheltergrid-tab-checkin'));
    expect(await screen.findByTestId('checkin-citizen-input')).toBeInTheDocument();

    await user.click(screen.getByTestId('sheltergrid-tab-inventory'));
    await waitFor(() => {
      expect(screen.getByText(/Shelter Occupancy vs Available Beds/i)).toBeInTheDocument();
    });

    // Switch to Laptop 2 via bottom Demo workspace selector
    await user.selectOptions(screen.getByTestId('laptop-station-selector'), 'responder');
    expect(await screen.findByTestId('responder-dashboard')).toBeInTheDocument();

    // Switch to Laptop 1 via bottom Demo workspace selector
    await user.selectOptions(screen.getByTestId('laptop-station-selector'), 'citizen');
    expect(await screen.findByTestId('quick-sos-button')).toBeInTheDocument();
  });
});
