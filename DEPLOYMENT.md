# Exam Portal v2 — Deployment and operations

## What changed

This is the Spark (free-plan) build. The browser uses the Firebase web SDK directly through `src/client-api.js`; `firestore.rules` is the authorization layer. There is no deployed `portal` Cloud Function and no Blaze billing requirement.

Trainer: dashboard; assigned students plus students they evaluated; evaluation detail; submit confirmation; correction requests; notices; profile and reauthenticated password change; inactive-account screen with only Logout.

Admin: create/approve/edit/enable/revoke trainer and admin accounts; password-reset email; student CRUD; direct marks editing with mandatory reason; configurable marks; campus/slot/batch catalog; validated XLSX/CSV import preview; duplicate-safe imports; print/Save PDF marksheets; audit history; reports and full JSON export.

System: paginated Firestore reads (50 per screen); client-side authorization and validation backed by rules; transactional marking with version checks; secure first-admin setup through a trusted Admin SDK script; pending profile creation; mobile hamburger sidebar; session-scoped Auth persistence and configurable idle logout; error/retry/offline/404 screens; dark mode.

Optional public results and full language localization are not enabled. Result records remain private; the interface is English. No public endpoint exposes student details.

## Requirements

- Node.js 22.12+ and npm.
- A Firebase project on the **Spark plan** with Authentication (Email/Password) and Firestore enabled.
- A trusted operator with Firebase Admin SDK credentials for first-admin setup and legacy migration (Application Default Credentials or a securely supplied service account).
- A Vercel project if you deploy the UI there.

Cloud Functions and Blaze billing are **not** required.

## Install and configure

```sh
npm ci
cp .env.example .env.local
```

Fill `VITE_FB_API_KEY`, `VITE_FB_AUTH_DOMAIN`, `VITE_FB_PROJECT_ID`, `VITE_FB_APP_ID` from Firebase Project settings → Web app. These are web SDK configuration, not Admin credentials. Do not put a service-account JSON or private key into Vite/Vercel client environment variables.

`firebase.json` contains only Firestore rules/indexes and emulator settings. Deploy them before enabling users:

```sh
npx firebase login
npx firebase deploy --project YOUR_PROJECT_ID --only firestore:rules,firestore:indexes
```

Wait for composite indexes to finish building before enabling trainer access. The rules validate trainer-submitted marks against the configured pass thresholds, protect the bootstrap owner, and limit avatar/collection access. They do **not** make browser-written audit entries tamper-proof; see “Security model and limits” below.

## First admin — trusted operator only

1. Create your own Email/Password account in Firebase Auth, or use the app's “Request access” form. It initially receives `role: pending`, `active: false`.
2. Configure Application Default Credentials on a trusted machine (for example `gcloud auth application-default login`, or a service-account credential supplied securely through `GOOGLE_APPLICATION_CREDENTIALS`).
3. Run:

```sh
npm ci --prefix functions
node scripts/bootstrap-admin.cjs YOUR_PROJECT_ID owner@example.com
```

The script sets the selected existing Auth account as an active admin, creates default settings and a one-time bootstrap marker in a transaction. The marker prevents repeat setup. There is no “first signup becomes admin” endpoint. The bootstrap owner cannot be deleted, demoted or disabled through the app or the browser rules; a trusted operator must manage owner recovery/transfer with the Admin SDK. Other accounts can be approved from Trainers & Admins.

`npm ci --prefix functions` only installs the Admin SDK used by the trusted scripts; it does not deploy a function.

## Existing data upgrade (important)

Old trainer names do not establish identity. Existing users may also lack `active`, and students lack batch/catalog IDs. Back up before migration, and pause marking during cutover.

1. Export the old database with the trusted backup script below.
2. Bootstrap the designated owner.
3. Copy `scripts/mapping.example.json` to a private mapping file. Map each **exact old trainer name** to its verified Firebase Auth UID. Map old campus/slot/batch values to catalog IDs. List explicitly which existing accounts should become active.
4. Run a dry run, resolve every unmapped record, then apply:

```sh
node scripts/migrate-legacy.cjs YOUR_PROJECT_ID mapping.json
node scripts/migrate-legacy.cjs YOUR_PROJECT_ID mapping.json --apply
```

The script only maps to **active trainer** accounts, does not guess names, and does not reset marks. Student changes are transactional and audited. Catalog entries and explicit profile activation are operator setup operations. Keep the mapping with the migration record. Records already linked by `trainerUid` are skipped; use Admin Edit Student to complete any missing catalog fields on those records. Legacy evaluations embedded in students remain visible, but historical evaluation snapshots cannot be reconstructed; new submissions/edits create history.

## Vercel

- Framework: Vite; project root: the extracted `exam-portal` directory; build: `npm run build`; output: `dist`.
- Set all `.env.example` variables in Vercel for Production (and Preview if used). Rebuild after any Vite environment change.
- Add the exact Vercel production domain and any custom domains to Firebase Authentication → Settings → Authorized domains. Add development/preview domains deliberately; do not assume localhost is already authorized.
- Keep the supplied SPA rewrite. Navigation uses hash routes; unknown routes show a 404 panel.
- Deploy rules/indexes before switching traffic to this frontend.
- Verify password reset mail and sender configuration in the Firebase console.

## 50 simultaneous trainers

The design does not download a live copy of every student to each trainer. Each trainer gets only their assigned/evaluated students, 50 at a time. Dashboard totals use Firestore count queries; the top-performer card uses a small indexed query; there are only two realtime listeners (the current user's profile and exam settings). Reports/export intentionally read all records in pages only when requested.

Firestore rules still evaluate each read/write. Marking touches the selected student plus fresh audit/evaluation documents in one transaction. Transactions reject a second submission to the same record and stale admin edits instead of silently overwriting.

Because there is no server aggregation cache, each dashboard refresh performs several count queries. Deploy the indexes in `firestore.indexes.json` first, and avoid repeatedly running full reports/exports during an exam. Before a real exam, run a staging load test with 50 separate Auth accounts and representative records. Measure login success, error rate, p95/p99 browser/Firestore latency and Firestore quota/billing graphs. Emulator timings do not predict production latency.

At 50 trainers opening one 50-row page, the student page reads are approximately 2,550 documents (one extra record per page to detect next page), plus profile/settings, calendar/catalog and count-query costs. No collection-wide listener fan-out occurs on each submission.

## Security model and limits

Rules enforce:

- Active, role-checked user documents for every app collection.
- Pending self-signup may create only its own inactive `role: pending` profile.
- Only admins create/update students, settings, catalog, announcements and user roles.
- Trainers may evaluate any pending student, but submitted marks must use whole numbers, stay within configured maxima, have a correct `total`, a result recomputed from the configured pass/minimum thresholds, a matching grading snapshot, a self-attributed evaluator, and feedback for Fail/Absent/missing project.
- Correction requests must come from the assigned or evaluating trainer and must reference an evaluated student.
- Avatars are private to the signed-in owner and limited to a small JPEG data URI.
- The bootstrap owner cannot be updated or deleted through client rules.

Spark-only limits:

- Audit and evaluation snapshots are written by the browser. Rules prevent impersonation and arbitrary action names, but an authenticated malicious user can still forge a self-attributed entry. Treat the in-app audit log as an operational history, not a tamper-evident compliance record.
- The browser cannot delete Firebase Auth users. The “Revoke” action disables the Firestore profile (`active: false`, `role: deleted`); the Auth login remains but gains no portal access. Use the Firebase Console or Admin SDK to disable/delete the Auth account itself.
- There is no server-side session revocation. Disabling a profile blocks Firestore access immediately through rules, but an already-open browser tab keeps its Auth token until sign-out/expiry.

## Session/access behavior

The UI signs out after the configured idle period (default 30 minutes, range 5–120). Browser-session Auth storage avoids leaving a persistent login after closing the browser. This is browser inactivity protection, not a server-issued idle-session token. If a shared machine suspends, expiry is checked on resume; never rely on a background tab timer as an account-revocation mechanism.

Disable/revoke sets the Firestore profile inactive first; rules then deny all app reads/writes. Profile changes trigger the inactive-account screen. Pending users cannot select their role. Deleting the Auth account itself requires the Firebase Console or Admin SDK.

## Import and reports

- CSV or XLSX, up to 1,000 rows / 10 MB per import. Save old `.xls` files as XLSX first.
- Headers: `Roll,Name,TrainerUID,CampusID,SlotID,BatchID`. Download valid IDs in Add / Import. Trainer/campus/slot/batch values may be IDs or exact names.
- Roll IDs use letters, digits, hyphens or underscores. Normalize old slash-based roll IDs consistently before import.
- Preview checks required values, active trainers/catalog entries, file duplicates and existing IDs. Confirmation imports valid rows only; each row is a create-only transaction. Existing students/evaluations are never overwritten by import. Partial failures remain visible and can be corrected and re-uploaded.
- Reports: pass/fail summary, trainer UID groups, evaluator groups, campus groups, pass/fail/absent lists, complete CSV export. The onscreen report preview caps at 200 rows; export includes all rows. Counts are based on saved results and are not silently recomputed when settings change.
- Student detail → Print / Save PDF uses the browser print dialog. No external PDF service is required.

## Tests

```sh
npm test
npm run test:components
npm run build
npx firebase emulators:exec --project demo-exam-portal --only firestore "npm run test:rules"
```

Rules tests deliberately clear **only** the hard-coded `demo-exam-portal` emulator database. Never modify these tests to point at production. The optional callable-backend integration test can still be run with `npx firebase emulators:exec --project demo-exam-portal --only auth,firestore,functions "npm run test:integration"` after deploying the optional functions locally; it does not describe the Spark app.

Browser UI checks in `tests/ui.cjs` require a seeded emulator, Playwright Chromium and a reachable Vite server. See TEST-RESULTS.md for the actual execution status of this package.

## Backup and recovery

The Admin Full Export downloads all application collections (including evaluations and user profiles) in paginated JSON. It excludes Auth passwords and provider secrets. It is a live scan, not a point-in-time backup; records may change during scanning.

A trusted operator can export application collections plus non-secret Firebase Auth account metadata:

```sh
node scripts/backup.cjs YOUR_PROJECT_ID backup-2026-11-11.json
```

For disaster recovery, use Firestore managed export/PITR where available and an Auth export/restore process appropriate to your project. Test recovery in a separate project before relying on it. The supplied JSON export is for portability/inspection; there is deliberately no automatic destructive restore button. The backup script handles this app's top-level collection schema; if you add subcollections, extend it accordingly. Store student information securely and restrict downloaded exports.

## Optional Cloud Functions backend

`functions/` contains an older callable backend and matching integration tests. It is **not** wired into this app (`src/firebase.js` exports `api` from `client-api.js`), and `firebase.json` has no `functions` section. Deploying it requires the Blaze plan and code changes. Keep it only if you plan a later migration; otherwise the Spark path above is the supported deployment.
