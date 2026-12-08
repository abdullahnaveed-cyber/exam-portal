# Exam Portal v2

A React/Vite + Firebase exam evaluation portal with trainer assignment, configurable marking, admin management, reporting and audit history.

This build targets the Firebase **Spark (free) plan**: the browser talks to Firestore directly through `src/client-api.js`, and `firestore.rules` enforces roles and record validation. Cloud Functions are **not required** and are not deployed by `firebase.json`.

Start with **DEPLOYMENT.md** for setup, first admin, migration, Firebase/Vercel deployment and backup instructions. See **TEST-RESULTS.md** for the current validation status.

```sh
npm ci
cp .env.example .env.local
# Fill the four VITE_FB_* values, then:
npm run dev
```

## Main files

- `src/App.jsx`: authentication, pending screen, navigation, session timeout, theme.
- `src/pages/Portal.jsx`: trainer/admin screens.
- `src/client-api.js`: browser-side actions and Firestore transactions (no server).
- `src/domain.js`: client mark/settings validation and grading rules.
- `src/ui.jsx`: paging, errors, dialog and export helpers.
- `firestore.rules`: read/write authorization and mark/audit validation.
- `firestore.indexes.json`: required composite indexes and index exemptions.
- `scripts/`: trusted first-admin setup, explicit legacy UID migration, backup and repair.
- `functions/`: optional callable backend kept for future migration; it is not used by this app.
- `tests/`: domain/import, component, rules and browser test scripts.

This source package contains no production Firebase credentials, user data, `node_modules` or preconfigured deployment. New trainer accounts remain pending until approved.

## Security model (Spark limitations)

Rules stop inactive, unauthenticated and wrong-role accounts from reading or writing protected collections, validate submitted marks against the configured pass thresholds, and protect the bootstrap owner. They cannot make a browser-written audit/evaluation log tamper-proof: an authenticated malicious trainer could still create a self-attributed audit entry or evaluation snapshot. Keep Firestore backups and use the Admin SDK scripts for authoritative migration/repair records.

## 2.1.0 maintenance upgrade
Read **[UPGRADE-2.1.md](UPGRADE-2.1.md)** before installing or deploying. It supersedes the old deployment/backup notes where behavior differs and records all remaining blockers. The inherited lockfile needs regeneration using `npm install` with registry access.
