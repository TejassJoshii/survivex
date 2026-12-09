import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { initializeMemberIntegrations } from '../integrations/registerMembers';

describe('Member 3 Doomsday Simulator & Cross-Module Integration', () => {
  it('propagates Doomsday Simulator events across Member 1 Citizen Portal, Member 2 Command, and Member 3 SafeRoute/Map', async () => {
    initializeMemberIntegrations();
    const user = userEvent.setup();
    render(<App />);

    // 1. Open Member 3 ShelterGrid & Doomsday Simulator
    await user.click(screen.getByTestId('portal-switch-sheltergrid'));
    expect(await screen.findByTestId('doomsday-simulator')).toBeInTheDocument();
    expect(await screen.findByTestId('route-simulation-disclaimer')).toHaveTextContent(
      /NOT A VERIFIED REAL-WORLD SAFE ROUTE/i
    );

    // 2. Trigger Road Blockage & verify A* avoids blocked edge
    await user.click(screen.getByTestId('doomsday-btn-road_blockage'));
    await waitFor(() => {
      expect(screen.getByTestId('saferoute-result-box')).toHaveTextContent('EDGE-SHIV-FC');
    });

    // 3. Trigger Shelter Overload on SHL-PUNE-01 & Building Collapse (Member 2 P1)
    await user.click(screen.getByTestId('doomsday-btn-shelter_overload'));
    await user.click(screen.getByTestId('doomsday-btn-building_collapse'));
    await user.click(screen.getByTestId('doomsday-btn-resource_failure'));

    expect(await screen.findByTestId('resupply-warnings-SHL-PUNE-02')).toHaveTextContent(/low/i);

    // 4. Verify Member 2 Responder Command received the simulated P1 collapse incident & ambulance failure
    await user.click(screen.getByTestId('portal-switch-responder'));
    expect(await screen.findByTestId('responder-dashboard')).toBeInTheDocument();
    expect(screen.getByText(/stairwell collapse at FC Road Junction/i)).toBeInTheDocument();

    // 5. Verify Member 1 Citizen Portal Shelters excludes overloaded SHL-PUNE-01
    await user.click(screen.getByTestId('portal-switch-citizen'));
    await user.click(screen.getByTestId('nav-tab-shelters'));
    await waitFor(() => {
      expect(screen.getByTestId('shelter-card-SHL-PUNE-04')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('shelter-card-SHL-PUNE-01')).not.toBeInTheDocument();

    // 6. Trigger Network Blackout and verify offline vector map + honest offline SOS queueing
    await user.click(screen.getByTestId('portal-switch-sheltergrid'));
    await user.click(screen.getByTestId('doomsday-btn-network_blackout'));
    expect(await screen.findByTestId('offline-fallback-map')).toBeInTheDocument();

    await user.click(screen.getByTestId('portal-switch-citizen'));
    await user.click(screen.getByTestId('nav-tab-sos'));
    await user.click(screen.getByTestId('quick-sos-button'));

    await waitFor(() => {
      expect(screen.getByTestId('delivery-state-badge')).toHaveAttribute(
        'data-delivery-state',
        'queued_offline'
      );
    });
  });
});
