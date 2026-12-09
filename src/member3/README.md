# Member 3 Workspace — Shelter Recommendations & Routing

This folder belongs to **Member 3**.

## Responsibilities
- Shelter availability & capacity dataset/API
- Hazard-aware shelter ranking (e.g., flood-safe elevation, medical support, accessibility)
- Route/shelter recommendations consumed by Member 1's Citizen Portal

## Integration Contract
Implement `ShelterService` (`getRecommendedShelters(query)`) from `../shared/contracts` and export it from `src/member3/index.ts`.

Member 1 automatically caches live `ShelterRecommendation[]` responses from Member 3 into IndexedDB so citizens can still view shelters during blackouts.
