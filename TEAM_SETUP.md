# AEGIS GitHub Team Setup Guide

This repository is structured so **Member 1**, **Member 2**, and **Member 3** can collaborate in parallel without merge conflicts or incompatible data models.

## Folder Ownership
- **Member 1 (Citizen Portal, QuickSOS, LifeGuard AI, Blackout QR):**
  - `src/components/`, `src/pages/`, `src/services/`, `src/data/`, `src/i18n/`, `public/sw.js`
- **Member 2 (Incident Data Layer, Sync Backend, Responder Dashboard):**
  - `src/member2/`
- **Member 3 (Shelter Recommendations & Routing):**
  - `src/member3/`
- **Shared Integration Boundary (Do not break existing fields):**
  - `src/shared/contracts.ts`
  - `src/integrations/registerMembers.ts`

---

## 1. Publish This Repository to GitHub (Owner: Member 1)

Since no GitHub CLI (`gh`) or remote token is configured locally, publish using **either** GitHub Desktop (already installed on this Mac) or GitHub.com:

### Option A — GitHub Desktop
1. Open **GitHub Desktop** → **File → Add Local Repository...**
2. Choose `/Users/tejasjoshi/.gemini/antigravity/scratch/aegis-citizen-portal`
3. Click **Publish repository** → name it `aegis-disaster-management`

### Option B — Terminal + GitHub.com
1. Create an empty repository on https://github.com/new (e.g., `aegis-disaster-management`, **do not** initialize with README/gitignore).
2. Run:
   ```bash
   cd /Users/tejasjoshi/.gemini/antigravity/scratch/aegis-citizen-portal
   git remote add origin https://github.com/<YOUR_USERNAME>/aegis-disaster-management.git
   git push -u origin main
   ```

---

## 2. Add Member 2 and Member 3 as Collaborators on GitHub

1. Open your GitHub repository → **Settings → Collaborators** (or **Collaborators and teams**).
2. Click **Add people** and enter Member 2's and Member 3's GitHub usernames or emails.
3. They must accept the invitation email/notification on GitHub.

---

## 3. Workflow for Member 2 & Member 3

Once added, Member 2 and Member 3 run:

```bash
git clone https://github.com/<YOUR_USERNAME>/aegis-disaster-management.git
cd aegis-disaster-management
npm install
```

- **Member 2** creates branch `git checkout -b feat/member2-sync`, works inside `src/member2/`, and registers their transport/service in `src/integrations/registerMembers.ts`.
- **Member 3** creates branch `git checkout -b feat/member3-shelters`, works inside `src/member3/`, and registers their `ShelterService` in `src/integrations/registerMembers.ts`.
- Before pushing a Pull Request to `main`, run:
  ```bash
  npm run typecheck && npm test && npm run build
  ```
