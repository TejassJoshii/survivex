# AEGIS Disaster Management — Member 1 Module

**Scope:** Citizen Portal, QuickSOS, LifeGuard AI (English / Hindi / Marathi), Rescue Tracker, Member 3 Shelter Integration, and Client-Side Blackout Protocol (PWA + IndexedDB + Service Worker + QR Beacon/Relay + Low-Power Mode).

## Integration with Member 2 & Member 3

All shared interfaces live in [`src/shared/contracts.ts`](src/shared/contracts.ts). Member 1 does **not** create an independent backend or incompatible data models.

- **Member 2 (Incident Data & Sync Layer):**
  - Default offline-first IndexedDB + `syncQueue` adapter in [`src/services/member2Bridge.ts`](src/services/member2Bridge.ts).
  - Plug in Member 2's full service via `registerMember2Service(impl)` or `window.__AEGIS_MEMBER2_SERVICE__`, or plug in just the network transport via `registerMember2Transport(transport)`.
  - **Offline Honesty Guarantee:** Offline incidents remain `queued_offline` / `local_only` and are **never** displayed as `delivered_to_server` until Member 2's transport confirms acknowledgment.
- **Member 3 (Shelter Recommendations):**
  - Consumed via [`src/services/member3Bridge.ts`](src/services/member3Bridge.ts).
  - Plug in Member 3's implementation via `registerMember3Service(impl)` or `window.__AEGIS_MEMBER3_SERVICE__`.
  - Live recommendations are cached into IndexedDB (`shelters` store) for offline blackout availability.

## Key Modules

| Feature | Files |
| :--- | :--- |
| Citizen Portal Shell & Low-Power Mode | `src/App.tsx`, `src/context/AegisContext.tsx`, `src/components/common/StatusHeader.tsx` |
| QuickSOS (1-tap, GPS/Timestamp, Silent, Voice, SMS) | `src/components/sos/QuickSOSPanel.tsx`, `src/services/deviceContext.ts` |
| Rescue Tracker | `src/components/tracker/RescueTracker.tsx`, `src/pages/TrackerPage.tsx` |
| LifeGuard AI (EN / HI / MR Offline KB & Decision Tree) | `src/data/lifeguardKnowledgeBase.ts`, `src/services/lifeguardEngine.ts`, `src/components/lifeguard/LifeGuardAssistant.tsx` |
| Blackout Protocol (QR Gen/Scan, Relay Queue, SW/IDB) | `src/services/blackoutProtocol.ts`, `src/components/blackout/BlackoutQRPanel.tsx`, `src/services/idbStore.ts`, `public/sw.js` |
| Member 3 Shelter View | `src/components/shelters/ShelterRecommendationsPanel.tsx`, `src/services/member3Bridge.ts` |
| Tests | `src/test/*.test.{ts,tsx}` |

## Run Locally (after installing Node.js >= 18)

```bash
npm install
npm run typecheck
npm test
npm run dev
```
