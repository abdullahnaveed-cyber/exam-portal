# Validation status — Exam Portal v2 (Spark build)

## Executed here

| Check | Command | Result |
|---|---|---|
| Domain + import tests | `node --test tests/domain.test.cjs tests/import.test.js` | **9/9 pass** |

All nine dependency-free tests pass: client/server default parity, grading boundaries with configurable viva/project minimums, integer/range rejection, feedback required for Fail/Absent/missing project, settings validation, ID path-safety, CSV parsing and import normalization.

## Not executed here

The environment used to assemble this package had no npm and no installed `node_modules`, so these could not be run. They are **not** claimed as passing:

| Check | Command | Status |
|---|---|---|
| Production Vite build | `npm run build` | Not run |
| Firestore rules tests | `npx firebase emulators:exec --project demo-exam-portal --only firestore "npm run test:rules"` | Not run |
| React component tests | `npm run test:components` | Not run |
| Optional backend integration tests | see DEPLOYMENT.md | Not run (legacy backend only) |
| Browser UI checks | `node tests/ui.cjs` (seeded emulator + Playwright) | Not run |

Every JavaScript file (`src/*.js`, `functions/*.cjs`, `scripts/*.cjs`, `tests/*.cjs`, `tests/*.js`) was syntax-checked with `node --check` and parsed cleanly.

## What each suite covers

- `tests/domain.test.cjs`: client `src/domain.js` grading boundaries, configurable viva/project minimums, feedback required for Fail/Absent/missing project, integer/range rejection, settings validation, ID path-safety, and client/server default parity with `functions/domain.cjs`.
- `tests/import.test.js`: CSV parsing (BOM, quotes, CRLF, multiline) and import normalization (duplicates, invalid IDs, unknown trainer, required trainer/catalog IDs).
- `tests/rules.test.cjs`: Spark rules model — active/role gating, self-signup restrictions, admin-managed collections, trainer mark validation (result, feedback, evaluator identity, version), audit/evaluation impersonation rejection, avatar privacy, corrections, bootstrap-owner protection, settings version checks.
- `tests/components.test.jsx`: jsdom + mocked Firebase UI flows (inactive screen, mobile nav, 404 recovery, idle logout, marking confirmation, retained inputs on conflict, retry after load failure). These do not measure real browser layout.
- `tests/ui.cjs`: optional Playwright visual/mobile smoke test; needs a seeded emulator and a reachable Vite server.

## Security-rule tests

`tests/rules.test.cjs` clears **only** the hard-coded `demo-exam-portal` emulator database. Never repoint it at production. Run it under the Firestore emulator as shown above.

## Browser / visual checks

Desktop/mobile visual QA, browser print/PDF layout and real-email password-reset delivery are **unverified**. `tests/ui.cjs` is provided for a normal development or staging environment.

## Optional features

Dark mode is implemented. Full language localization and public result lookup are not enabled. Public results would need an explicit disclosure/authentication design before publishing private student records.

## Reproduce

See DEPLOYMENT.md for install, emulator, component, rules and browser-test commands. A production staging load test with real Auth and Firestore (for example 50 simultaneous trainers) is still required before an exam; emulator timings do not predict production latency.
