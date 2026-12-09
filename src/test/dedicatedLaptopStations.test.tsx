import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { initializeMemberIntegrations } from '../integrations/registerMembers';

describe('Dedicated 3-Laptop Station Interfaces', () => {
  it('renders only Citizen Portal interface on ?station=citizen (Laptop 1)', async () => {
    initializeMemberIntegrations();
    window.history.replaceState(null, '', '/?station=citizen');
    render(<App />);

    expect(await screen.findByTestId('quick-sos-button')).toBeInTheDocument();
    expect(screen.getByTestId('nav-tab-lifeguard')).toBeInTheDocument();
    expect(screen.queryByTestId('portal-switch-responder')).not.toBeInTheDocument();
    expect(screen.queryByTestId('portal-switch-sheltergrid')).not.toBeInTheDocument();
    expect(screen.queryByTestId('responder-dashboard')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sheltergrid-dashboard')).not.toBeInTheDocument();
  });

  it('renders only Responder Command interface on ?station=responder (Laptop 2)', async () => {
    initializeMemberIntegrations();
    window.history.replaceState(null, '', '/?station=responder');
    render(<App />);

    expect(await screen.findByTestId('responder-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-incident_queue')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-response_units')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-broadcasts')).toBeInTheDocument();
    expect(screen.queryByTestId('quick-sos-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('portal-switch-citizen')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sheltergrid-dashboard')).not.toBeInTheDocument();
    expect(screen.queryByTestId('doomsday-simulator')).not.toBeInTheDocument();
  });

  it('renders only ShelterGrid Admin interface on ?station=shelter (Laptop 3)', async () => {
    initializeMemberIntegrations();
    window.history.replaceState(null, '', '/?station=shelter');
    render(<App />);

    expect(await screen.findByTestId('sheltergrid-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-tactical_map')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-doomsday')).toBeInTheDocument();
    expect(screen.queryByTestId('quick-sos-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('responder-dashboard')).not.toBeInTheDocument();
    expect(screen.queryByTestId('portal-switch-citizen')).not.toBeInTheDocument();
    expect(screen.queryByTestId('portal-switch-responder')).not.toBeInTheDocument();
  });
});
