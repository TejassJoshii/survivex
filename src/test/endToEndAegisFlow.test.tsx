import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { initializeMemberIntegrations } from '../integrations/registerMembers';
import { registerMember3Service } from '../services/member3Bridge';

describe('AEGIS End-to-End Integration (Member 1 ↔ Member 2 ↔ Member 3)', () => {
  it('syncs offline QuickSOS + LifeGuard triage to Responder Command, dispatches unit, broadcasts alert, and updates Citizen Tracker live', async () => {
    initializeMemberIntegrations();
    registerMember3Service({
      async getRecommendedShelters() {
        return [
          {
            id: 'M3-E2E-1',
            name: 'Deccan Safe Shelter',
            address: 'FC Road, Pune',
            lat: 18.52,
            lng: 73.84,
            distanceKm: 0.9,
            availableBeds: 75,
            totalCapacity: 120,
            status: 'open',
            hazardSuitability: ['trapped', 'earthquake'],
            amenities: ['Medical Desk', 'Generator'],
            wheelchairAccessible: true,
            medicalSupport: true,
            updatedAt: '2026-12-09T06:00:00.000Z',
            source: 'member3_live'
          }
        ];
      }
    });

    const onlineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const user = userEvent.setup();
    render(<App />);

    // 1. Member 1: Citizen submits offline QuickSOS (trapped category)
    await user.click(screen.getByTestId('sos-cat-trapped'));
    await user.click(screen.getByTestId('quick-sos-button'));

    const createdId = (await screen.findByTestId('active-incident-id')).textContent!;
    expect(screen.getByTestId('delivery-state-badge')).toHaveAttribute(
      'data-delivery-state',
      'queued_offline'
    );

    // 2. Connectivity returns and sync queue flushes to Member 2 shared database
    onlineSpy.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));

    await waitFor(() => {
      expect(screen.getByTestId('delivery-state-badge')).toHaveAttribute(
        'data-delivery-state',
        'delivered_to_server'
      );
    });

    // 3. Switch to Member 2 Responder Command Dashboard (auto-switches role to Commander)
    await user.click(screen.getByTestId('portal-switch-responder'));
    expect(await screen.findByTestId('responder-dashboard')).toBeInTheDocument();
    expect(await screen.findByTestId(`queue-item-${createdId}`)).toBeInTheDocument();

    // 4. Verify intelligent recommendation and perform transactional dispatch
    await user.click(screen.getByTestId(`queue-item-${createdId}`));
    const dispatchBtn = await screen.findByTestId('dispatch-btn-UNIT-USAR-01');
    await user.click(dispatchBtn);
    await screen.findByTestId('command-action-success');

    // 5. Update rescue status to en_route and send responder message
    await user.click(screen.getByTestId('status-btn-en_route'));
    await user.type(
      screen.getByTestId('responder-message-input'),
      'NDRF Heavy USAR Alpha is 4 minutes away.'
    );
    await user.click(screen.getByTestId('responder-send-msg-btn'));

    // 6. Publish an Emergency Broadcast
    await user.click(screen.getByTestId('cmd-tab-broadcasts'));
    await user.type(screen.getByTestId('broadcast-title-input'), 'Aftershock Advisory');
    await user.type(
      screen.getByTestId('broadcast-message-input'),
      'Stay in open areas away from damaged facades.'
    );
    await user.click(screen.getByTestId('publish-broadcast-btn'));

    // 7. Verify Member 3 shelter summary inside Command Dashboard
    await user.click(screen.getByTestId('cmd-tab-shelters'));
    expect(await screen.findByText('Deccan Safe Shelter')).toBeInTheDocument();

    // 8. Switch back to Citizen Portal — broadcast & tracker reflect responder actions live without refresh
    await user.click(screen.getByTestId('portal-switch-citizen'));
    expect(await screen.findByTestId('citizen-broadcast-banner')).toHaveTextContent(
      'Aftershock Advisory'
    );

    await user.click(screen.getByTestId('nav-tab-tracker'));
    const trackerCard = await screen.findByTestId(`tracker-card-${createdId}`);
    expect(trackerCard).toHaveTextContent('NDRF Heavy USAR Alpha');
    expect(trackerCard).toHaveTextContent('NDRF Heavy USAR Alpha is 4 minutes away.');
  });
});
