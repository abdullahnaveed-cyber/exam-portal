const adminRequire = require("node:module").createRequire(
  require("node:path").resolve(__dirname, "../functions/package.json"),
);
// Explicit mapping avoids guessing trainer identities from spelling.
const fs = require("node:fs");
const { initializeApp, applicationDefault } =
  adminRequire("firebase-admin/app");
const { getFirestore, FieldValue } = adminRequire("firebase-admin/firestore");
const D = require("../functions/domain.cjs");
const [projectId, path, flag] = process.argv.slice(2);
if (!projectId || !path)
  throw new Error(
    "Usage: node scripts/migrate-legacy.cjs PROJECT mapping.json [--apply]",
  );
const map = JSON.parse(fs.readFileSync(path));
initializeApp({ projectId, credential: applicationDefault() });
const db = getFirestore();
(async () => {
  const users = await db.collection("users").get();
  const byUid = new Map(users.docs.map((d) => [d.id, d.data()]));
  const students = await db.collection("students").get();
  const plan = [],
    problems = [];
  for (const doc of students.docs) {
    const s = doc.data();
    if (s.trainerUid) continue;
    const uid = map.trainers?.[s.trainer];
    const catalog = {
      campus: map.campuses?.[s.campus],
      slot: map.slots?.[s.slot],
      batch: map.batches?.[s.batch || ""],
    };
    if (
      !uid ||
      byUid.get(uid)?.role !== "trainer" ||
      byUid.get(uid)?.active !== true ||
      Object.values(catalog).some((x) => !x)
    ) {
      problems.push({
        id: doc.id,
        trainer: s.trainer,
        campus: s.campus,
        slot: s.slot,
        batch: s.batch || "",
      });
      continue;
    }
    D.id(uid);
    Object.values(catalog).forEach(D.id);
    plan.push({
      ref: doc.ref,
      before: s,
      patch: {
        trainerUid: uid,
        trainer: byUid.get(uid).name,
        ...catalog,
        version: (s.version || 0) + 1,
      },
    });
  }
  console.log(
    JSON.stringify(
      {
        mode: flag === "--apply" ? "apply" : "dry-run",
        mapped: plan.length,
        unresolved: problems,
      },
      null,
      2,
    ),
  );
  if (problems.length) throw new Error("Resolve every mapping before applying");
  if (flag !== "--apply") return;
  // Existing profile activation is explicit in the mapping, never inferred.
  for (const uid of map.activateUserUids || []) {
    D.check(byUid.has(uid), "Unknown user " + uid);
    await db.doc(`users/${uid}`).update({ active: true });
  }
  for (const entry of map.catalog || []) {
    D.id(entry.id);
    D.check(
      ["campus", "slot", "batch"].includes(entry.kind),
      "Invalid catalog kind",
    );
    await db
      .doc(`catalog/${entry.id}`)
      .set(
        {
          kind: entry.kind,
          name: D.text(entry.name, "Name", 100),
          active: true,
        },
        { merge: true },
      );
  }
  for (const item of plan) {
    await db.runTransaction(async (tx) => {
      const current = await tx.get(item.ref);
      if (JSON.stringify(current.data()) !== JSON.stringify(item.before))
        throw new Error("Student changed during migration: " + item.ref.id);
      for (const key of ["campus", "slot", "batch"]) {
        const cat = await tx.get(db.doc(`catalog/${item.patch[key]}`));
        D.check(
          cat.exists && cat.data().kind === key,
          "Missing catalog: " + item.patch[key],
        );
      }
      tx.update(item.ref, item.patch);
      tx.create(db.collection("auditLog").doc(), {
        actorUid: "trusted-operator",
        action: "legacyMigration",
        target: item.ref.id,
        before: item.before,
        after: item.patch,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
  }
  console.log("Migration complete; existing marks preserved.");
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
