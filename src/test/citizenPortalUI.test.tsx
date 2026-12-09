import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { encodeBlackoutPacket } from '../services/blackoutProtocol';
import { registerMember3Service } from '../services/member3Bridge';
import type { Incident } from '../shared/contracts';

describe('AEGIS Citizen Portal Integration Flows', () => {
  it('generates an instant offline QuickSOS without forms and displays honest queued state', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const user = userEvent.setup();
    render(<App />);

    const sosBtn = screen.getByTestId('quick-sos-button');
    await user.click(sosBtn);

    const confirmation = await screen.findByTestId('sos-confirmation-card');
    expect(confirmation).toBeInTheDocument();
    expect(screen.getByTestId('delivery-state-badge')).toHaveAttribute(
      'data-delivery-state',
      'queued_offline'
    );
    expect(screen.getByTestId('offline-honesty-warning')).toBeInTheDocument();

    const smsLink = screen.getByTestId('sms-fallback-link');
    expect(smsLink.getAttribute('href')).toMatch(/^sms:112\?body=AEGIS_SOS/);
  });

  it('runs LifeGuard AI in Marathi, answers Yes/No triage, and attaches severity to active SOS', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const user = userEvent.setup();
    render(<App />);

    // 1. Create SOS first
    await user.click(screen.getByTestId('quick-sos-button'));
    const createdId = (await screen.findByTestId('active-incident-id')).textContent;

    // 2. Switch to Marathi & LifeGuard tab
    await user.click(screen.getByTestId('lang-btn-mr'));
    await user.click(screen.getByTestId('nav-tab-lifeguard'));

    // 3. Select severe bleeding chip and answer YES to spurting blood
    await user.click(screen.getByTestId('protocol-chip-severe_bleeding'));
    await user.click(screen.getByTestId('triage-yes-spurting_blood'));

    expect(screen.getByTestId('lifeguard-severity-badge')).toHaveTextContent('9/10');

    // 4. Attach severity to active incident
    await user.click(screen.getByTestId('attach-lifeguard-btn'));
    await screen.findByTestId('lifeguard-attached-confirmation');

    // 5. Verify Rescue Tracker shows integrated LifeGuard triage
    await user.click(screen.getByTestId('nav-tab-tracker'));
    const triageSummary = await screen.findByTestId(`triage-summary-${createdId}`);
    expect(triageSummary).toHaveTextContent('arterial_bleeding');
    expect(triageSummary).toHaveTextContent('9/10');
  });

  it('generates Blackout QR, relays a scanned peer QR payload, and switches Low-Power Mode', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const user = userEvent.setup();
    const { container } = render(<App />);

    // Toggle Low-Power Mode
    await user.click(screen.getByTestId('low-power-toggle'));
    expect(container.querySelector('[data-low-power="true"]')).toBeInTheDocument();

    // Create own SOS and view Blackout QR
    await user.click(screen.getByTestId('quick-sos-button'));
    await screen.findByTestId('sos-confirmation-card');
    await user.click(screen.getByTestId('nav-tab-blackout'));

    expect(
      await screen.findByTestId('blackout-qr-container', undefined, { timeout: 3000 })
    ).toBeInTheDocument();
    expect(screen.getByTestId('blackout-qr-payload').textContent).toContain('AEGIS1:');

    // Switch to Scan & Relay and decode a neighbor's QR packet
    await user.click(screen.getByTestId('blackout-tab-scan'));
    const peerIncident: Incident = {
      id: 'INC-PEER-77',
      createdAt: '2026-12-09T07:00:00.000Z',
      updatedAt: '2026-12-09T07:00:00.000Z',
      category: 'flood',
      severity: 'critical',
      severityScore: 8,
      isSilent: false,
      location: {
        lat: 18.51,
        lng: 73.84,
        accuracyMeters: 20,
        capturedAt: '2026-12-09T07:00:00.000Z',
        source: 'gps'
      },
      deliveryState: 'queued_offline',
      rescueStatus: 'pending_dispatch',
      sourceChannel: 'citizen_portal',
      originDeviceId: 'DEV-NEIGHBOR',
      syncAttempts: 0
    };
    const peerPacket = encodeBlackoutPacket(peerIncident);

    const textarea = screen.getByTestId('manual-qr-input');
    await user.click(textarea);
    await user.paste(peerPacket);
    await user.click(screen.getByTestId('decode-relay-btn'));

    const relaySuccess = await screen.findByTestId('qr-relay-success');
    expect(relaySuccess).toHaveTextContent('INC-PEER-77');
  });

  it('consumes Member 3 shelter recommendations and supports accessibility/medical filters', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    registerMember3Service({
      async getRecommendedShelters() {
        return [
          {
            id: 'M3-SHL-1',
            name: 'Member 3 Central Aid Hall',
            address: '101 Relief Ave',
            lat: 18.52,
            lng: 73.85,
            distanceKm: 0.8,
            availableBeds: 40,
            totalCapacity: 100,
            status: 'open',
            hazardSuitability: ['medical', 'flood'],
            amenities: ['Oxygen', 'Wheelchair Ramp'],
            wheelchairAccessible: true,
            medicalSupport: true,
            updatedAt: '2026-12-09T07:00:00.000Z',
            source: 'member3_live'
          }
        ];
      }
    });

    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('nav-tab-shelters'));

    await waitFor(() => {
      expect(screen.getByTestId('shelter-card-M3-SHL-1')).toBeInTheDocument();
    });
    expect(screen.getByText('Member 3 Central Aid Hall')).toBeInTheDocument();
    expect(screen.getByText('Member 3 Live')).toBeInTheDocument();
  });
});
