# Exam Portal 2.1.0 — charcoal / gold maintenance release

This archive is a source-code upgrade of the supplied 2.0.1 ZIP. No production database, Vercel project or Firebase project was accessed, migrated or deployed. The original archive is unchanged.

## Theme and functionality
- Primary brand colors: charcoal `#353434`, gold `#cc991d`, darker gold `#ad831a`, white `#ffffff`. Dark text on gold for contrast; white on charcoal; semantic green/red for result status. Light and dark themes retained.
- Dashboard uses Month 3 by default, adds Present (= Evaluated), campus/slot/assigned-trainer scope, matching student-list drill-downs, corrected scoped ranking, visible chart errors and stale-response protection.
- Students: combined capstone/campus/batch/slot/trainer/result filters, name/roll substring search, legacy null/missing trainer matching, multi-page selection, bulk preflight before/after download, version checks, per-record audit, partial failure report and guarded rollback by operation ID. Scan-based searches/unassigned queries incur scoped Firestore reads; use campus/month filters for large rosters.
- Excel: TrainerEmail/Trainer UID/name resolution, normalized duplicate header detection, partial and contradictory marks validation, worksheet number/header row, preview invalidation on option change, create mode and assignment-only update mode. Update mode requires an existing roll + capstone, never changes marks, and rejects ambiguous/inactive trainer mapping. New imports with unresolved names require explicit confirmation to import as Unassigned.
- Capstones: six-month catalog, dry-run duplicate check, tagged-record inventory, normalize missing roll/assignment fields, legacy Month 3 migration preserving original document IDs/marks, next-month roster creation from Month 3/4/5 (optional batch scope), skip existing records, detailed six-month marks history. Rollover copies all records in selected batch; withdrawal/exclusion workflow is not implemented. Use separate batches or review eligibility manually. No automatic retag of previously tagged records: reconcile against real records before changing.
- MCQs: new exams require privately distributed random per-student codes; only hashes stored in roster. Roster rebuild removes stale entries and regenerates codes; published tests are locked in UI and proposed rules. Client score/hash publication is disabled; admins grade with private keys. Failed autosaves/submission are visible; no success screen until a write is acknowledged; retakes archive previous attempts. Expired attempts are reported as last server-saved answers. No server-side background finalizer, invigilation or cryptographically trustworthy audit service is supplied.
- Backup: UI includes known nested MCQ collections; Admin SDK script recursively traverses subcollections. Both are live JSON exports, not point-in-time backups or verified restore formats. Use managed export/PITR or tested restore procedure for production recovery. Auth passwords are not included.
- Removed unused duplicate source files (entry point remains `src/main.jsx` -> `src/App.jsx` -> `src/pages/Portal.jsx`). Optional callable backend remains inactive, unchanged. Original tests and two CSV templates included.

## Deployment gate — do not deploy directly to production
1. Use Node 22.12+ and copy `.env.example` to `.env.local` with staging Firebase web configuration. Do not commit credentials. Original `package-lock.json` is incomplete: it lacks `mammoth` and `pdfjs-dist` even though package.json imports them. With registry access, run `npm install` to regenerate the lock, then `npm ci`, `npm run build`, and `npm test`. Commit the regenerated lock only after reviewing it. This environment had DNS/registry and npm-cache failures, so no dependency installation/build was verified.
2. Back up the actual project with the Admin SDK (`cd functions && npm install` then `node scripts/backup.cjs PROJECT_ID output.json` from root, using authorized ADC). Protect backup files. Test restoration separately. Keep an exam-free maintenance window during migration. Verify staging Firestore indexes and rules using `npm run test:rules`, `npm run test:components`, `npm run test:integration`, and browser tests. The rule changes have not been compiled/tested in an emulator here.
3. Existing published exams containing public `h` fields will be denied question reads by the proposed rules. Before rollout, inventory published exams and finish active attempts. Authorized operator should remove `h` fields and set `showResult:false` using Admin SDK in maintenance mode; do not modify questions/keys or active attempts. Legacy name/roll-only published exams remain weak; retire them and create new access-code exams. New exam draft: save settings, add questions, build roster, privately distribute downloaded codes, publish. Published tests cannot be modified; create a new version as a new exam.
4. Deploy rules/indexes to staging (`firebase deploy --only firestore:rules,firestore:indexes`), wait for indexes, then deploy frontend. Test admin/trainer roles, every dashboard/filter combination, bulk preview/apply/rollback, assignment import, rollover, MCQ attempt access, score confidentiality, deadline/network loss, backup and desktop/mobile layout. Do not deploy to production before all pass and active exams are resolved.
5. Catalog → Capstone setup → Month 3 → review inventory and duplicate checks → confirm only after backup. Already-tagged records remain unchanged. Reconcile real data, then import Month 1 and 2 separately with chosen month. Select `Update existing trainer assignments only` for the prior Excel mapping file; minimum columns Roll, Capstone (or choose default), TrainerEmail. Review old/new and invalid rows. Keep original rolls as text (leading zeros). For later months use Catalog → Create next capstone, verify selected batch, confirm. No real records were changed by this release.

## Report issue disposition (source changes, not production certification)
| ID | Status | Remaining validation or limitation |
|---|---|---|
| B01 | Implemented | Actual Excel and trainer accounts needed |
| B02 | Implemented | Historical grading policy remains current total-pass setting; partial marks rejected |
| B03 | Implemented | Assignment-only mode, not arbitrary historical marks overwrite |
| B04 | Improved | Versioned chunks, preview, operation ID, failed IDs and guarded rollback; not globally atomic or trusted audit |
| B05 | Implemented | Scoped scan and legacy normalization; check reads/indexes |
| B06 | Improved | Worksheet/header selection and preview invalidation; no arbitrary column-mapping UI |
| B07 | Implemented | Present = Evaluated, not separate attendance |
| B08 | Implemented | Scope before ranking; reads all scoped evaluated records |
| B09 | Improved | Explicit record-count label, default Month 3; no unique-person all-month KPI |
| B10 | Improved | Dry-run, duplicates and version checks; existing tagged months need reconciliation; chunks not globally atomic |
| B11 | Implemented | Routine roll/month immutable in client API/UI; transfer/merge not provided |
| B12 | Improved | Visible errors and stale response handling; browser integration not verified |
| B13 | Mitigated | Private keys and no instant scoring; trusted backend not implemented; old public hashes need cleanup |
| B14 | Improved | Private codes for new exams and tighter attempt validation; browser monitoring bypassable, legacy name/roll remains |
| B15 | Implemented | Draft roster reconcile and freeze at publish; failed rebuild requires retry |
| B16 | Improved | Published exam immutable rules/UI; no new-version cloning, no trusted server snapshot |
| B17 | Improved | Save acknowledgement/retry/expired state; no durable offline queue or server-side automatic finalizer |
| B18 | Improved | Recursive JSON backup and UI nested export; restore test not performed |
| B19 | Open | Existing cross-campus trainer access preserved intentionally; need approved scope and migration |
| B20 | Improved | Per-record audit, restricted admin-only action types; trusted audit backend still required |
| B21 | Clarified | Total-only pass policy preserved; minima informational |
| B22 | Partial | Removed inactive duplicates; large Portal component remains, needs modularization |

## QA performed
17/17 dependency-free tests passed (original 12 plus five new regressions). TypeScript parser reported zero JS/JSX syntax diagnostics across active src files. No production build, rule-emulator, component, integration, visual browser, live-data, restore or load testing completed. This is a staging candidate, not a claim all defects are resolved.
