const adminRequire = require("node:module").createRequire(
  require("node:path").resolve(__dirname, "../functions/package.json"),
);
// Trusted operator only. Never deploy this script as an HTTP endpoint.
const { initializeApp, applicationDefault } =
  adminRequire("firebase-admin/app");
const { getAuth } = adminRequire("firebase-admin/auth");
const { getFirestore, FieldValue } = adminRequire("firebase-admin/firestore");
const { DEFAULTS } = require("../functions/domain.cjs");
const [projectId, email] = process.argv.slice(2);
if (!projectId || !email)
  throw new Error(
    "Usage: node scripts/bootstrap-admin.cjs PROJECT_ID EXISTING_AUTH_EMAIL",
  );
initializeApp({ projectId, credential: applicationDefault() });
(async () => {
  const user = await getAuth().getUserByEmail(email);
  if (user.disabled) throw new Error("Enable the selected Auth account first");
  const db = getFirestore();
  await db.runTransaction(async (tx) => {
    const ref = db.doc("system/bootstrap"),
      s = await tx.get(ref),
      settings = await tx.get(db.doc("settings/exam"));
    if (s.exists)
      throw new Error("Setup already completed. Owner: " + s.data().ownerUid);
    const data = {
      name: user.displayName || email.split("@")[0],
      email: user.email,
      role: "admin",
      active: true,
    };
    tx.set(db.doc(`users/${user.uid}`), data, { merge: true });
    tx.create(ref, {
      ownerUid: user.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    if (!settings.exists)
      tx.create(db.doc("settings/exam"), { ...DEFAULTS, version: 0 });
    tx.create(db.collection("auditLog").doc(), {
      actorUid: "trusted-operator",
      action: "bootstrapAdmin",
      target: user.uid,
      after: data,
      createdAt: FieldValue.serverTimestamp(),
    });
  });
  console.log("Admin setup complete for " + email);
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
