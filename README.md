<div align="center">
  <img src="public/shield.svg" alt="SURVIVEX Shield" width="72" height="78" />
  <h1>SURVIVEX</h1>
  <p><strong>Adaptive Emergency Grid &amp; Incident System (AEGIS)</strong></p>
  <p><em>When the world goes offline, SURVIVEX keeps helping.</em></p>

  <p>
    <img src="https://img.shields.io/badge/React-18.3-1f2937?style=flat-square&logo=react&logoColor=61dafb" alt="React 18" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-1f2937?style=flat-square&logo=typescript&logoColor=3178c6" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-6.4-1f2937?style=flat-square&logo=vite&logoColor=ffd62e" alt="Vite" />
    <img src="https://img.shields.io/badge/Offline-IndexedDB%20%2B%20SW-1f2937?style=flat-square&logo=pwa&logoColor=38a88d" alt="Offline PWA" />
    <img src="https://img.shields.io/badge/Vitest-19%20Passing-166534?style=flat-square" alt="Vitest 19 Passing" />
    <img src="https://img.shields.io/badge/Playwright-5%20Passing-166534?style=flat-square" alt="Playwright 5 Passing" />
  </p>
</div>

---

**SURVIVEX** is an offline-first crisis management, emergency dispatch, hazard-aware evacuation, and public safety web platform. Built for both **zero-internet blackout resilience** and **multi-device LAN live coordination**, it powers Citizen SOS reporting, deterministic multilingual survival guidance, Dijkstra shelter routing, and the **S.H.I.E.L.D. Emergency Command Centre** for prioritized resource reallocation during fleet shortages.

---

## Key Capabilities

| Module | What It Does |
| :--- | :--- |
| **QuickSOS & Live Tracker** | 1-tap SOS (`QuickSOS`, `Silent SOS`, `Voice SOS`, `Shake-to-SOS`) & detailed reporting stored immediately in IndexedDB (`Dexie.js`) with a dual lifecycle tracker (`Saved locally → Pending → Received → Acknowledged` & `Reported → Dispatched → En Route → On Scene → Resolved`). |
| **S.H.I.E.L.D. Command Centre** | Real-time Global Threat Level (`Normal`, `Elevated`, `Critical`) evaluated from transparent predefined conditions, active critical counts, fleet deployment load, and live shortage warnings. |
| **Emergency Reallocation** | When all operational units are deployed and a `Critical` incident arrives, responders inspect unavailable units and their current assignments, reallocate strictly from lower-priority incidents inside an atomic transaction (zero double assignment), and surface `Left without resource` warnings on both incidents and the Command Centre. |
| **SafeRoute & Nearest Camp** | Dijkstra routing over the local Pune road network avoiding `Blocked` roads, ranking open shelters with water/capacity, showing shelter desk contacts, emergency helplines (`112`, `1078`, `108`, `101`), and turn-by-turn steps right to the destination camp. |
| **LifeGuard AI (EN / HI / MR)** | Deterministic offline JSON knowledge base (`src/protocols.json`) covering 12 emergency situations in English, Hindi, and Marathi with keyword matching, YES/NO escalation linked to active SOS reports, and offline speech synthesis. |
| **LAN Multi-Device Sync** | Built-in Vite dev/preview sync middleware (`scripts/syncPlugin.mjs`) using REST + Server-Sent Events (`/api/sync/*`) so a second laptop or phone on the same Wi-Fi/hotspot receives SOS reports and dispatch updates live — no external cloud required. |
| **Blackout & Offline QR Relay** | Service Worker precaching (`dist/sw.js`), `BroadcastChannel` tab sync, low-power mode, and `AE1.` SOS QR/share code encode/decode (`qrcode.react`, `html5-qrcode`) without leaking private medical/contact data. |
| **Family Connect & NCCT Alerts** | Private 24-hex family safety check-in groups plus NCCT / J-Alert style pre-crisis early warning broadcasts with countdowns (`T-Xs`) and audio chimes. |

---

## Architecture Overview

```mermaid
flowchart LR
  C["Citizen Device (Phone / Laptop A)"] -- "QuickSOS / Report" --> IDB1["IndexedDB (Dexie) + syncQueue"]
  IDB1 -- "POST /api/sync/incident (when online)" --> SYNC["Vite LAN Sync Server (SSE + REST)"]
  SYNC -- "EventSource /api/sync/events" --> R["Responder Command (Laptop B)"]
  R -- "Dispatch / Reallocate / Stage Update" --> SYNC
  SYNC -- "Live Tracker & Threat Updates" --> C
  C -. "Offline Blackout Fallback" .-> QR["AE1. QR Code Relay / SW Cache"]
```

---

## S.H.I.E.L.D. Threat Level Rules

Evaluated deterministically in `commandStatus()` (`src/engine.ts`):

| Threat Level | Predefined Trigger Conditions |
| :--- | :--- |
| **Critical** | `1+` active `Critical` incident without an assigned unit, **OR** `4+` active `Critical` incidents, **OR** network blackout active with unassigned `Critical` incidents. |
| **Elevated** | Active `Critical` incident under response, **OR** any incident left without a resource after reallocation, **OR** `≤ 2` operational units available, **OR** shelter supply shortage (`< 12h`), **OR** blocked road hazard, **OR** `1+` offline unit. |
| **Normal** | All critical incidents covered (`< 4`), `> 2` operational units available, no unresourced incidents, no blocked hazards, and no shelter supply shortages. |

---

## Portals & Routes

| Portal | Route | Purpose |
| :--- | :--- | :--- |
| **Operations Hub** | `/` | Overview KPIs, expandable tactical map, live feed, and telemetry widgets |
| **Citizen Portal** | `/citizen` | QuickSOS, Voice/Shake SOS, emergency contacts, and report history |
| **Evacuation & Shelters** | `/citizen/shelters` | Nearest camp finder, turn-by-step route, facilities, contacts & safety tips |
| **LifeGuard AI** | `/citizen/lifeguard` | Offline multilingual first-aid & survival assistant |
| **Blackout & QR** | `/citizen/blackout` | Offline sync queue, low-power toggle, and QR scanner/importer |
| **Family Connect** | `/citizen/family` | Private 24-hex family safety check-in groups |
| **S.H.I.E.L.D. Command** | `/responder` | Global Threat Level matrix, shortage warnings & response analytics |
| **Incident Queue** | `/responder/incidents` | Filterable queue, auto-triage, dispatch, reallocation & stage stepper |
| **Response Units** | `/responder/resources` | Unit availability toggles, current assignments & direct reallocation |
| **Doomsday Simulator** | `/responder/simulator` | 13 drill triggers including `Resource shortage crisis` & blackout drills |
| **Shelter Management** | `/shelter-admin` | Group check-in/out, water/food/fuel survival countdowns & site status |

---

## Quick Start & Multi-Device Usage

### Prerequisites
- **Node.js 20+** and **npm** (or **pnpm**)

### 1. Install & Run (Local Demo + LAN Sync Mode)
```bash
npm install
npm run dev
```

Open the **`Local:`** URL on the host laptop (e.g. `http://localhost:5173/responder`) and open the **`Network:`** URL (e.g. `http://<HOST-IP>:5173/citizen`) on a second laptop or phone on the same Wi-Fi or hotspot. SOS submissions, dispatches, and reallocations sync live across devices.

### 2. Production Build & Offline Preview
```bash
npm run build
npm run preview
```

### 3. Automated Tests
```bash
npm test          # 19 Vitest unit & store tests (with fake-indexeddb)
npm run test:e2e  # 5 Playwright end-to-end browser tests (Chromium)
```

---

## Optional Firebase Connected Mode

Leave `.env` empty for isolated Local Demo + LAN Sync Mode. To connect to Firebase Authentication and Cloud Firestore:
1. Copy `.env.example` to `.env` and fill in your Firebase keys (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`).
2. Deploy security rules from `firestore.rules`:
   ```bash
   firebase deploy --only firestore:rules
   ```
3. Enable Anonymous Auth (citizens) and Email/Password Auth with custom claims (`role: "responder" | "shelter" | "admin"`) for staff.

---

## Documented Limitations & Safety Disclaimers

- **Not Connected to Official Emergency Services**: In demo mode, submitting an SOS does **not** contact real police, fire, or ambulance services.
- **Clinical & Translation Review Pending**: LifeGuard AI protocols in `src/protocols.json` are adapted from public preparedness guidance for demonstration purposes and require formal clinical and translation review prior to real-world deployment.
- **Demo Graph & Planning Estimates**: SafeRoute evacuation paths, travel times, and shelter supply countdowns are planning estimates on a 10-node Pune demonstration graph; verify real-world conditions with local authorities.
- **Offline QR Relay & Pre-Crisis Alerts**: `AE1.` QR relay requires physical proximity or a secondary channel; browser notifications operate while the PWA runtime is permitted by the OS.
