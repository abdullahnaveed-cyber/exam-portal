# Troubleshooting

This is the Spark (free-plan) build. The browser talks to Firestore directly; there is no deployed Cloud Function to check. Most failures fall into a few categories.

## "Account loading: internal" / profile read fails

The app reads `users/<uid>` directly from Firestore. An error here is usually a Firestore or configuration problem, not a missing backend:

1. Confirm the four `VITE_FB_*` values in `.env.local` (or Vercel) match the Firebase web app, especially `VITE_FB_PROJECT_ID`.
2. Confirm `firestore.rules` and `firestore.indexes.json` are deployed to that project:
   ```sh
   npx firebase deploy --project YOUR_PROJECT_ID --only firestore:rules,firestore:indexes
   ```
3. Open the browser Network/Console tab and read the real Firestore error code. The in-app message includes the code (for example `permission-denied`, `failed-precondition`, `unavailable`).
4. Set `VITE_USE_EMULATORS=false` for a real deployment, and redeploy Vercel after any Vite environment change.

Never loosen Firestore rules or grant admin to every signup to bypass an error.

## "Firestore needs a composite index" (`failed-precondition`)

A list/report query needs a composite index that is not deployed yet. Either:

- Deploy the supplied indexes: `npx firebase deploy --project YOUR_PROJECT_ID --only firestore:indexes`, or
- Open the index-creation link printed in the browser console and let Firebase build it.

Wait for the index to finish building (Firebase console → Firestore → Indexes) before retrying. The trainer list, evaluator filter, status/result/campus filters and the top-performer card rely on the indexes in `firestore.indexes.json`.

## "Account Not Active" for an account that worked before

The portal only lets a user in when `users/<uid>` has `active: true` **and** `role` is `admin` or `trainer`. Old data often lacks `active`, or the account was re-created as `role: pending`. The screen prints the email/role/active it sees.

Fix on a trusted machine with Application Default Credentials configured:

```sh
npm ci --prefix functions
node scripts/repair-user.cjs YOUR_PROJECT_ID --list
node scripts/repair-user.cjs YOUR_PROJECT_ID you@example.com admin
node scripts/repair-user.cjs YOUR_PROJECT_ID you@example.com admin --apply
```

Then log out and log in again. Other accounts can be approved from Trainers & Admins in the app. `npm ci --prefix functions` installs only the Admin SDK used by the trusted scripts; it does not deploy a function.

## New signup is stuck on "Pending approval"

This is expected. Self-signup creates an inactive `role: pending` profile. An admin must approve it from Trainers & Admins (set role `trainer` and `active: true`). There is no "first signup becomes admin" path; the owner is created with `scripts/bootstrap-admin.cjs`.

## "You do not have permission to do that"

- The account may be inactive or have the wrong role.
- The action may be outside the role (for example a trainer editing settings or another user).
- The bootstrap owner account cannot be modified through the app; use the Admin SDK.

Re-read the current `firestore.rules` and the account's `users/<uid>` document. Do not weaken rules to work around a role mistake — fix the account instead.

## Revoke does not delete the login

On the free Spark plan the browser cannot delete Firebase Auth users. "Revoke" disables the Firestore profile (`active: false`, `role: deleted`), and rules then deny all app reads/writes immediately. The Auth login still exists; disable or delete it from the Firebase Console or with the Admin SDK if required. An already-open tab keeps its token until sign-out/expiry, but it can no longer read or write data.

## Offline / timeout

`unavailable`/`network` errors mean connectivity. `deadline` means a request timed out; refresh the record before retrying a save so the version check matches. Transactions reject stale edits instead of overwriting them.

## Audit history is not tamper-proof

In this Spark build the browser writes audit/evaluation entries. Rules prevent impersonation and arbitrary action names, but an authenticated malicious user can still forge a self-attributed entry. Treat the in-app audit log as operational history. Use Firestore backups and the Admin SDK scripts when you need authoritative records.

## Optional Cloud Functions backend

`functions/` is a legacy callable backend kept only for a possible future migration. It is not wired into this app (`src/firebase.js` exports `api` from `client-api.js`) and `firebase.json` has no `functions` section. Do not deploy it for the Spark build; deploying it requires the Blaze plan and code changes.
