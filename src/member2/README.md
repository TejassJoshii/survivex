# Member 2 Workspace — Shared Incident Data Layer & Responder Sync

This folder belongs to **Member 2**.

## Responsibilities
- Shared backend / real-time sync transport (`REST`, `WebSocket`, `Firebase`, or `Supabase`)
- Responder Command Dashboard & Dispatch Workflow
- Server-side Incident storage & responder acknowledgments

## Integration Contract
Implement either:
1. **`Member2Transport`** (`sendSyncItem`) from `../services/member2Bridge` (recommended: reuses Member 1's IndexedDB + `syncQueue` offline storage), **or**
2. Full **`IncidentDataService`** from `../shared/contracts`.

### Critical Offline Rule
Never return `{ acknowledged: true }` unless the remote server actually received the incident. Member 1 relies on this so offline SOS alerts are never falsely shown as delivered.
