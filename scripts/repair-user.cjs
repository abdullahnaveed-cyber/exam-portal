const adminRequire = require("node:module").createRequire(
  require("node:path").resolve(__dirname, "../functions/package.json"),
);
// Trusted operator only. Never deploy this script as an HTTP endpoint.
// Usage:
//   node scripts/repair-user.cjs PROJECT_ID --list
//   node scripts/repair-user.cjs PROJECT_ID EMAIL admin|trainer            (dry run)
//   node scripts/repair-user.cjs PROJECT_ID EMAIL admin|trainer --apply
const { initializeApp, applicationDefault } = adminRequire("firebase-admin/app");
const { getAuth } = adminRequire("firebase-admin/auth");
const { getFirestore, FieldValue } = adminRequire("firebase-admin/firestore");
const { DEFAULTS } = require("../functions/domain.cjs");
const [projectId, a, b, c] = process.argv.slice(2);
if (!projectId || !a)
  throw new Error(
    "Usage: node scripts/repair-user.cjs PROJECT_ID --list | EMAIL admin|trainer [--apply]",
  );
initializeApp({ projectId, credential: applicationDefault() });
const db = getFirestore();
(async () => {
  if (a === "--list") {
    const users = await db.collection("users").get();
    for (const d of users.docs) {
      const u = d.data();
      const ok = u.active === true && ["admin", "trainer"].includes(u.role);
      console.log(
        `${ok ? "OK     " : "BLOCKED"} uid=${d.id} email=${u.email} role=${JSON.stringify(u.role)} active=${JSON.stringify(u.active)}`,
      );
    }
    const boot = await db.doc("system/bootstrap").get();
    console.log("bootstrap marker:", boot.exists ? boot.data().ownerUid : "none");
    return;
  }
  const email = a,
    role = b,
    apply = c === "--apply";
  if (!["admin", "trainer"].includes(role))
    throw new Error("Role must be admin or trainer");
  const user = await getAuth().getUserByEmail(email);
  if (user.disabled) throw new Error("This Auth account is disabled in Firebase Auth. Enable it first.");
  const ref = db.doc(`users/${user.uid}`);
  const before = await ref.get();
  const patch = {
    name: before.data()?.name || user.displayName || email.split("@")[0],
    email: user.email,
    role,
    active: true,
  };
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", uid: user.uid, before: before.data() || null, after: patch }, null, 2));
  if (!apply) return console.log("Nothing written. Add --apply to write.");
  await db.runTransaction(async (tx) => {
    const marker = await tx.get(db.doc("system/bootstrap"));
    const settings = await tx.get(db.doc("settings/exam"));
    tx.set(ref, { ...patch, authSyncPending: FieldValue.delete() }, { merge: true });
    if (!marker.exists && role === "admin")
      tx.create(db.doc("system/bootstrap"), { ownerUid: user.uid, createdAt: FieldValue.serverTimestamp() });
    if (!settings.exists) tx.create(db.doc("settings/exam"), { ...DEFAULTS, version: 0 });
    tx.create(db.collection("auditLog").doc(), {
      actorUid: "trusted-operator",
      action: "repairUser",
      target: user.uid,
      before: before.data() || null,
      after: patch,
      createdAt: FieldValue.serverTimestamp(),
    });
  });
  console.log("Done. Log out and log in again in the portal.");
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
