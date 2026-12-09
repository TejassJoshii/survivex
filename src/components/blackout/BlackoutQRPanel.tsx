import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, CheckCircle2, QrCode, Radio, Upload } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAegis } from '../../context/AegisContext';
import { decodeBlackoutPacket, encodeBlackoutPacket } from '../../services/blackoutProtocol';
import { getOrCreateDeviceId } from '../../services/deviceContext';
import { getMember2Service } from '../../services/member2Bridge';
import type { Incident } from '../../shared/contracts';
import { DeliveryStateBadge } from '../common/DeliveryStateBadge';

const SCANNER_REGION_ID = 'aegis-blackout-qr-reader';

export const BlackoutQRPanel: React.FC = () => {
  const { incidents, activeIncident, lowPowerMode, t, refreshData } = useAegis();
  const [tab, setTab] = useState<'generate' | 'scan'>('generate');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [manualQrInput, setManualQrInput] = useState('');
  const [relayedResult, setRelayedResult] = useState<Incident | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const beaconIncident = useMemo(() => {
    if (selectedIncidentId) {
      return incidents.find((i) => i.id === selectedIncidentId) ?? activeIncident;
    }
    return activeIncident;
  }, [incidents, selectedIncidentId, activeIncident]);

  const encodedPayload = useMemo(() => {
    if (!beaconIncident) return '';
    return encodeBlackoutPacket(beaconIncident);
  }, [beaconIncident]);

  const relayedIncidents = useMemo(
    () => incidents.filter((i) => i.sourceChannel === 'blackout_qr_relay'),
    [incidents]
  );

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // Ignore stop errors if already stopped
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const processScannedText = async (rawText: string) => {
    setScanError(null);
    try {
      const decoded = decodeBlackoutPacket(rawText);
      const deviceId = await getOrCreateDeviceId();
      const saved = await getMember2Service().relayBlackoutIncident(decoded, deviceId);
      setRelayedResult(saved);
      setManualQrInput('');
      await refreshData();
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to decode Blackout QR');
    }
  };

  const startCameraScanner = async () => {
    setScanError(null);
    try {
      const scanner = new Html5Qrcode(SCANNER_REGION_ID);
      scannerRef.current = scanner;
      setScanning(true);

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: lowPowerMode ? 2 : 8,
          qrbox: { width: 220, height: 220 }
        },
        (decodedText) => {
          void processScannedText(decodedText);
          void stopCamera();
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
    } catch (err) {
      setScanning(false);
      setScanError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Use payload paste below.`
          : 'Camera unavailable. Use payload paste below.'
      );
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <Radio className="h-5 w-5 text-purple-400" />
          <span>{t.blackoutTitle}</span>
        </h2>
        <p className="text-xs text-slate-400">{t.blackoutSubtitle}</p>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            void stopCamera();
            setTab('generate');
          }}
          data-testid="blackout-tab-generate"
          className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold ${
            tab === 'generate'
              ? 'border-purple-400 bg-purple-600/25 text-white'
              : 'border-aegis-border bg-aegis-card text-slate-300'
          }`}
        >
          <QrCode className="h-4 w-4" />
          <span>{t.generateQrTab}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('scan')}
          data-testid="blackout-tab-scan"
          className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold ${
            tab === 'scan'
              ? 'border-purple-400 bg-purple-600/25 text-white'
              : 'border-aegis-border bg-aegis-card text-slate-300'
          }`}
        >
          <Camera className="h-4 w-4" />
          <span>{t.scanRelayTab}</span>
        </button>
      </div>

      {tab === 'generate' ? (
        <section
          className={`space-y-4 rounded-2xl border p-4 text-center ${
            lowPowerMode ? 'border-neutral-800 bg-black' : 'border-aegis-border bg-aegis-card'
          }`}
        >
          {!beaconIncident ? (
            <p className="py-6 text-xs text-slate-400">
              Create a QuickSOS incident first to generate your Blackout QR Beacon.
            </p>
          ) : (
            <>
              {incidents.length > 1 && (
                <select
                  value={beaconIncident.id}
                  onChange={(e) => setSelectedIncidentId(e.target.value)}
                  className="w-full rounded-xl border border-aegis-border bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  {incidents.map((inc) => (
                    <option key={inc.id} value={inc.id}>
                      {inc.id} — {inc.category.toUpperCase()} (Sev {inc.severityScore}/10)
                    </option>
                  ))}
                </select>
              )}

              <div
                data-testid="blackout-qr-container"
                className="mx-auto inline-block rounded-2xl bg-white p-4 shadow-lg"
              >
                <QRCodeSVG
                  value={encodedPayload}
                  size={210}
                  level="M"
                  includeMargin={false}
                />
              </div>

              <div className="space-y-1 text-xs">
                <p className="font-mono font-bold text-white">{beaconIncident.id}</p>
                <p className="text-[11px] text-slate-400">
                  Compact packet: {encodedPayload.length} bytes • Show to passing responder,
                  drone, or peer with cellular signal
                </p>
              </div>

              <pre
                data-testid="blackout-qr-payload"
                className="max-h-24 overflow-x-auto rounded-xl border border-aegis-border bg-slate-950 p-2.5 text-left font-mono text-[10px] text-purple-200"
              >
                {encodedPayload}
              </pre>
            </>
          )}
        </section>
      ) : (
        <section
          className={`space-y-3 rounded-2xl border p-4 ${
            lowPowerMode ? 'border-neutral-800 bg-black' : 'border-aegis-border bg-aegis-card'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              Camera QR Scanner {lowPowerMode ? '(2 FPS Low-Power)' : '(8 FPS)'}
            </span>
            {!scanning ? (
              <button
                type="button"
                onClick={() => void startCameraScanner()}
                data-testid="start-qr-scan-btn"
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3 py-2 text-xs font-bold text-white hover:bg-purple-500"
              >
                <Camera className="h-4 w-4" />
                <span>Start Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/50 bg-red-600/20 px-3 py-2 text-xs font-bold text-red-200"
              >
                <CameraOff className="h-4 w-4" />
                <span>Stop</span>
              </button>
            )}
          </div>

          <div
            id={SCANNER_REGION_ID}
            className="min-h-[140px] overflow-hidden rounded-xl border border-dashed border-aegis-border bg-slate-950"
          />

          {/* Manual / Clipboard QR Payload Relay */}
          <div className="space-y-2 border-t border-aegis-border pt-3">
            <label className="block text-[11px] font-semibold text-slate-300">
              Or paste scanned AEGIS1: QR payload to relay
            </label>
            <textarea
              rows={2}
              value={manualQrInput}
              onChange={(e) => setManualQrInput(e.target.value)}
              placeholder='AEGIS1:{"v":1,"id":"INC-..."}'
              data-testid="manual-qr-input"
              className="w-full rounded-xl border border-aegis-border bg-slate-950 p-2.5 font-mono text-[11px] text-white"
            />
            <button
              type="button"
              onClick={() => void processScannedText(manualQrInput)}
              disabled={!manualQrInput.trim()}
              data-testid="decode-relay-btn"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              <span>Decode & Queue Peer SOS for Relay</span>
            </button>
          </div>

          {scanError && (
            <p
              role="alert"
              data-testid="qr-scan-error"
              className="rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-200"
            >
              {scanError}
            </p>
          )}

          {relayedResult && (
            <div
              data-testid="qr-relay-success"
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="h-4 w-4" />
                  Relayed {relayedResult.id}
                </span>
                <DeliveryStateBadge state={relayedResult.deliveryState} compact />
              </div>
              <p className="mt-1 text-[11px]">
                Origin: {relayedResult.originDeviceId} • Will upload automatically when this
                device gets signal.
              </p>
            </div>
          )}

          {relayedIncidents.length > 0 && (
            <div className="space-y-1.5 border-t border-aegis-border pt-3">
              <p className="text-[11px] font-bold uppercase text-slate-400">
                Relayed Neighbor Packets ({relayedIncidents.length})
              </p>
              {relayedIncidents.map((rel) => (
                <div
                  key={rel.id}
                  className="flex items-center justify-between rounded-lg bg-slate-950 px-3 py-2 text-xs"
                >
                  <span className="font-mono text-white">
                    {rel.id} ({rel.category})
                  </span>
                  <DeliveryStateBadge state={rel.deliveryState} compact />
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
