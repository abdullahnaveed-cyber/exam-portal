const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const {
  getFirestore,
  FieldValue,
  FieldPath,
} = require("firebase-admin/firestore");
const D = require("./domain.cjs");
initializeApp();
const db = getFirestore(),
  auth = getAuth(),
  stamp = () => FieldValue.serverTimestamp();
const options = {
  region: process.env.FUNCTION_REGION || "us-central1",
  maxInstances: 10,
  concurrency: 80,
  timeoutSeconds: 120,
  memory: "256MiB",
};
const fail = (code, msg) => {
  throw new HttpsError(code, msg);
};
const row = (d) => ({ id: d.id, ...d.data() });
const pending = {
  status: "Pending",
  viva: null,
  project: null,
  total: null,
  result: "",
  feedback: "",
  projectNotSubmitted: false,
  evaluatedBy: "",
  evaluatedByUid: "",
  evaluatedAt: null,
};
function audit(tx, uid, action, target, before, after) {
  tx.create(db.collection("auditLog").doc(), {
    actorUid: uid,
    action,
    target,
    before: before || null,
    after: after || null,
    createdAt: stamp(),
  });
}
async function actor(uid, tx) {
  const r = db.doc(`users/${uid}`),
    snap = tx ? await tx.get(r) : await r.get();
  const u = snap.data();
  if (!u || u.active !== true || !["admin", "trainer"].includes(u.role))
    fail("permission-denied", "Account is not active. Contact admin.");
  return u;
}
function admin(u) {
  if (u.role !== "admin") fail("permission-denied", "Admin access required");
}
// Dashboard summary cache (per instance, 60 seconds). Cleared after any write
// made through mutate() on the same instance.
const summaryCache = new Map();
async function mutate(uid, action, target, fn) {
  const out = await db.runTransaction(async (tx) => {
    const u = await actor(uid, tx);
    return fn(tx, u);
  });
  summaryCache.clear();
  return out;
}
// Aggregates everything the dashboard charts need on the server, so the browser
// does not download every student record. scopeUid = trainer uid (trainers only
// see their own students) or null for admins.
async function dashboardSummary(scopeUid) {
  const key = scopeUid || "admin",
    hit = summaryCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.data;
  const counts = { Pass: 0, Fail: 0, Absent: 0, Pending: 0 },
    buckets = [0, 0, 0, 0, 0],
    campuses = {},
    passed = [];
  let last = null;
  for (;;) {
    let q = db.collection("students");
    if (scopeUid) q = q.where("trainerUid", "==", scopeUid);
    q = q
      .select(
        "name",
        "campus",
        "campusName",
        "batch",
        "batchName",
        "status",
        "result",
        "total",
        "viva",
        "project",
        "evaluatedBy",
      )
      .orderBy(FieldPath.documentId())
      .limit(1000);
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    snap.docs.forEach((d) => {
      const r = row(d),
        k =
          r.status === "Absent" || r.result === "Absent"
            ? "Absent"
            : r.result === "Pass"
              ? "Pass"
              : r.result === "Fail"
                ? "Fail"
                : "Pending";
      counts[k]++;
      const name = r.campusName || r.campus || "Unassigned";
      const c = (campuses[name] ||= {
        name,
        Pass: 0,
        Fail: 0,
        Absent: 0,
        Pending: 0,
        total: 0,
      });
      c[k]++;
      c.total++;
      const t = Number(r.total);
      if ((k === "Pass" || k === "Fail") && r.total != null && Number.isFinite(t))
        buckets[Math.max(0, Math.min(4, Math.floor(t / 20)))]++;
      if (k === "Pass" && Number.isFinite(t)) passed.push(r);
    });
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < 1000) break;
  }
  const data = {
    counts,
    buckets,
    winners: passed
      .sort(
        (a, b) =>
          Number(b.total) - Number(a.total) ||
          Number(b.viva ?? 0) - Number(a.viva ?? 0) ||
          Number(b.project ?? 0) - Number(a.project ?? 0),
      )
      .slice(0, 3),
    campusList: Object.values(campuses)
      .sort((a, b) => b.total - a.total)
      .slice(0, 8),
  };
  summaryCache.set(key, { at: Date.now(), data });
  return data;
}
exports.portal = onCall(options, async (req) => {
  try {
    if (!req.auth) fail("unauthenticated", "Please login");
    const uid = req.auth.uid,
      a = req.data?.action,
      p = req.data?.payload || {};
    // Reject disabled/revoked accounts even if an old ID token is presented.
    const au = await auth.getUser(uid);
    if (au.disabled) fail("permission-denied", "Account disabled");
    if (
      au.tokensValidAfterTime &&
      req.auth.token.auth_time * 1000 < Date.parse(au.tokensValidAfterTime)
    )
      fail("unauthenticated", "Session revoked. Login again.");
    if (a === "ensureProfile") {
      await db.runTransaction(async (tx) => {
        const ref = db.doc(`users/${uid}`),
          s = await tx.get(ref);
        if (!s.exists)
          tx.create(ref, {
            name: au.displayName || au.email?.split("@")[0] || "New user",
            email: au.email || "",
            role: "pending",
            active: false,
            createdAt: stamp(),
          });
      });
      return { ok: true };
    }
    const u = await actor(uid);
    if (a === "list") {
      const allowed = [
        "students",
        "users",
        "announcements",
        "correctionRequests",
        "auditLog",
        "catalog",
      ];
      D.check(allowed.includes(p.collection), "Invalid collection");
      if (
        ["users", "auditLog", "catalog"].includes(p.collection) &&
        p.collection !== "catalog"
      )
        admin(u);
      let q = db.collection(p.collection);
      if (p.collection === "students") {
        if (u.role !== "admin") q = q.where("trainerUid", "==", uid);
        if (p.status) q = q.where("status", "==", p.status);
        if (p.result) q = q.where("result", "==", p.result);
        if (p.campus) q = q.where("campus", "==", p.campus);
        if (u.role === "admin" && p.trainerUid)
          q = q.where("trainerUid", "==", p.trainerUid);
      }
      if (p.collection === "correctionRequests" && u.role !== "admin")
        q = q.where("trainerUid", "==", uid);
      q = q.orderBy(FieldPath.documentId());
      if (p.cursor) q = q.startAfter(p.cursor);
      const size = Math.min(100, Math.max(1, Number(p.limit) || 50)),
        s = await q.limit(size + 1).get();
      return {
        rows: s.docs.slice(0, size).map(row),
        next: s.size > size ? s.docs[size - 1].id : null,
      };
    }
    if (a === "importPreview") {
      admin(u);
      D.check(Array.isArray(p.ids) && p.ids.length <= 100, "Maximum 100 IDs");
      if (!p.ids.length) return { existing: [] };
      const docs = await db.getAll(
        ...p.ids.map((v) => db.doc(`students/${D.id(v)}`)),
      );
      return { existing: docs.filter((d) => d.exists).map((d) => d.id) };
    }
    if (a === "getStudent") {
      const snap = await db.doc(`students/${D.id(p.id)}`).get();
      if (!snap.exists) fail("not-found", "Student not found");
      const s = snap.data();
      if (u.role !== "admin" && s.trainerUid !== uid)
        fail("permission-denied", "Student is not assigned to you");
      return row(snap);
    }
    if (a === "stats") {
      let q = db.collection("students");
      if (u.role !== "admin") q = q.where("trainerUid", "==", uid);
      const counts = await Promise.all(
        [
          q,
          q.where("status", "==", "Pending"),
          q.where("result", "==", "Pass"),
          q.where("result", "==", "Fail"),
          q.where("status", "==", "Absent"),
        ].map((x) => x.count().get()),
      );
      return Object.fromEntries(
        ["total", "pending", "pass", "fail", "absent"].map((k, i) => [
          k,
          counts[i].data().count,
        ]),
      );
    }
    if (a === "dashboardSummary")
      return await dashboardSummary(u.role === "admin" ? null : uid);
    if (a === "profile")
      return await mutate(uid, a, uid, async (tx) => {
        const ref = db.doc(`users/${uid}`);
        const patch = { name: D.text(p.name, "Name", 100) };
        tx.update(ref, patch);
        audit(tx, uid, a, uid, null, patch);
        return { ok: true };
      });
    if (a === "mark" || a === "editMarks")
      return await mutate(uid, a, p.id, async (tx, user) => {
        if (a === "editMarks") admin(user);
        const ref = db.doc(`students/${D.id(p.id)}`);
        const [snap, ss] = await Promise.all([
          tx.get(ref),
          tx.get(db.doc("settings/exam")),
        ]);
        if (!snap.exists) fail("not-found", "Student not found");
        const s = snap.data();
        if (a === "mark" && (user.role !== "trainer" || s.trainerUid !== uid))
          fail("permission-denied", "Not assigned to you");
        if (a === "mark" && s.status !== "Pending")
          fail(
            "already-exists",
            "Already evaluated. Refresh or request a correction.",
          );
        if ((s.version || 0) !== p.version)
          fail("aborted", "Record changed. Reload before saving.");
        if ((ss.data()?.version || 0) !== p.settingsVersion)
          fail(
            "aborted",
            "Grading settings changed. Refresh and review the marks again.",
          );
        const reason =
          a === "editMarks" ? D.text(p.reason, "Correction reason", 1000) : "";
        const grading = D.marks(p, ss.exists ? ss.data() : D.DEFAULTS);
        const patch = {
          ...grading,
          version: (s.version || 0) + 1,
          evaluatedBy: user.name,
          evaluatedByUid: uid,
          evaluatedAt: stamp(),
        };
        tx.update(ref, patch);
        tx.create(db.collection("evaluations").doc(), {
          studentId: p.id,
          trainerUid: s.trainerUid,
          actorUid: uid,
          ...patch,
          reason,
        });
        audit(tx, uid, a, p.id, s, { ...patch, reason });
        return { ok: true, result: grading.result };
      });
    if (a === "saveStudent")
      return await mutate(uid, a, p.id, async (tx, user) => {
        admin(user);
        const ref = db.doc(`students/${D.id(p.id)}`),
          trainerRef = db.doc(`users/${D.id(p.trainerUid)}`);
        const [old, trainer, ...catalog] = await Promise.all([
          tx.get(ref),
          tx.get(trainerRef),
          ...["campus", "slot", "batch"].map((k) =>
            tx.get(db.doc(`catalog/${D.id(p[k])}`)),
          ),
        ]);
        D.check(
          trainer.exists &&
            trainer.data().role === "trainer" &&
            trainer.data().active === true,
          "Choose an active trainer",
        );
        ["campus", "slot", "batch"].forEach((k, i) =>
          D.check(
            catalog[i].exists &&
              catalog[i].data().kind === k &&
              catalog[i].data().active === true,
            `Choose an active ${k}`,
          ),
        );
        if (p.create && old.exists)
          fail("already-exists", "Duplicate roll number: " + p.id);
        if (
          !p.create &&
          (!old.exists || (old.data().version || 0) !== p.version)
        )
          fail("aborted", "Record changed. Refresh before editing.");
        const info = {
          name: D.text(p.name, "Student name", 100),
          trainerUid: p.trainerUid,
          trainer: trainer.data().name,
          campus: p.campus,
          slot: p.slot,
          batch: p.batch,
          campusName: catalog[0].data().name,
          slotName: catalog[1].data().name,
          batchName: catalog[2].data().name,
          version: old.exists ? (old.data().version || 0) + 1 : 0,
        };
        const data = old.exists
          ? info
          : { ...info, ...pending, createdAt: stamp() };
        tx.set(ref, data, { merge: true });
        audit(tx, uid, a, p.id, old.data(), data);
        return { ok: true };
      });
    if (a === "deleteStudent" || a === "resetStudent")
      return await mutate(uid, a, p.id, async (tx, user) => {
        admin(user);
        const ref = db.doc(`students/${D.id(p.id)}`),
          s = await tx.get(ref);
        D.check(s.exists, "Student missing");
        if ((s.data().version || 0) !== p.version)
          fail("aborted", "Record changed. Refresh");
        const reason = D.text(p.reason, "Reason", 1000);
        if (a === "deleteStudent") tx.delete(ref);
        else
          tx.update(ref, { ...pending, version: (s.data().version || 0) + 1 });
        audit(tx, uid, a, p.id, s.data(), { reason });
        return { ok: true };
      });
    if (a === "correction")
      return await mutate(uid, a, p.studentId, async (tx, user) => {
        const s = await tx.get(db.doc(`students/${D.id(p.studentId)}`));
        D.check(
          s.exists && s.data().status !== "Pending",
          "An evaluation is required",
        );
        if (user.role !== "trainer" || s.data().trainerUid !== uid)
          fail("permission-denied", "Not assigned");
        const ref = db.collection("correctionRequests").doc();
        const data = {
          studentId: p.studentId,
          trainerUid: uid,
          reason: D.text(p.reason, "Reason", 2000),
          status: "Open",
          createdAt: stamp(),
        };
        tx.create(ref, data);
        audit(tx, uid, a, p.studentId, null, data);
        return { ok: true };
      });
    if (a === "resolveCorrection")
      return await mutate(uid, a, p.id, async (tx, user) => {
        admin(user);
        const ref = db.doc(`correctionRequests/${D.id(p.id)}`),
          s = await tx.get(ref);
        D.check(
          s.exists && s.data().status === "Open",
          "Request already closed",
        );
        const patch = {
          status: "Closed",
          resolution: D.text(p.resolution, "Resolution", 2000),
          resolvedBy: uid,
          resolvedAt: stamp(),
        };
        tx.update(ref, patch);
        audit(tx, uid, a, p.id, s.data(), patch);
        return { ok: true };
      });
    if (a === "settings")
      return await mutate(uid, a, "exam", async (tx, user) => {
        admin(user);
        const ref = db.doc("settings/exam"),
          s = await tx.get(ref);
        const data = {
          ...D.settings(p),
          version: (s.data()?.version || 0) + 1,
        };
        if ((s.data()?.version || 0) !== p.version)
          fail("aborted", "Settings changed. Reload");
        tx.set(ref, data);
        audit(tx, uid, a, "exam", s.data(), data);
        return { ok: true };
      });
    if (a === "catalog" || a === "announcement")
      return await mutate(uid, a, p.id, async (tx, user) => {
        admin(user);
        const col = a === "catalog" ? "catalog" : "announcements";
        const ref = p.id
            ? db.doc(`${col}/${D.id(p.id)}`)
            : db.collection(col).doc(),
          old = await tx.get(ref);
        let data;
        if (a === "catalog") {
          D.check(["campus", "slot", "batch"].includes(p.kind), "Invalid kind");
          data = {
            kind: p.kind,
            name: D.text(p.name, "Name", 100),
            active: p.active === true,
          };
        } else
          data = {
            title: D.text(p.title, "Title", 150),
            body: D.text(p.body, "Message", 5000),
            authorUid: uid,
            updatedAt: stamp(),
          };
        if (p.remove) {
          D.check(old.exists, "Record missing");
          tx.delete(ref);
        } else tx.set(ref, data);
        audit(tx, uid, a, ref.id, old.data(), p.remove ? null : data);
        return { ok: true };
      });
    if (a === "createUser") {
      admin(u);
      D.check(["admin", "trainer"].includes(p.role), "Invalid role");
      const name = D.text(p.name, "Name", 100),
        email = D.text(p.email, "Email", 200),
        password = D.text(p.password, "Password", 128);
      D.check(password.length >= 10, "Use at least 10 password characters");
      const created = await auth.createUser({
        email,
        password,
        displayName: name,
      });
      try {
        await db.runTransaction(async (tx) => {
          admin(await actor(uid, tx));
          const data = {
            name,
            email,
            role: p.role,
            active: true,
            createdAt: stamp(),
          };
          tx.create(db.doc(`users/${created.uid}`), data);
          audit(tx, uid, a, created.uid, null, { name, email, role: p.role });
        });
      } catch (e) {
        await auth.deleteUser(created.uid);
        throw e;
      }
      return { ok: true };
    }
    if (a === "manageUser") {
      admin(u);
      const target = D.id(p.uid);
      D.check(target !== uid, "You cannot change your own access");
      D.check(
        ["edit", "disable", "enable", "delete", "approve"].includes(
          p.operation,
        ),
        "Invalid operation",
      );
      const ref = db.doc(`users/${target}`);
      const lock = db.doc("system/bootstrap");
      // Firestore access is disabled first. Failed Auth operations can safely be retried.
      await db.runTransaction(async (tx) => {
        admin(await actor(uid, tx));
        const [s, b] = await Promise.all([tx.get(ref), tx.get(lock)]);
        D.check(s.exists, "User missing");
        D.check(
          !s.data().authSyncPending || s.data().authSyncPending === p.operation,
          "Finish pending Auth sync first",
        );
        D.check(
          b.data()?.ownerUid !== target,
          "Bootstrap owner access is protected",
        );
        let patch = {};
        if (["disable", "delete"].includes(p.operation))
          patch = { active: false, authSyncPending: p.operation };
        if (p.operation === "enable")
          patch = { active: false, authSyncPending: "enable" };
        if (["approve", "edit"].includes(p.operation)) {
          D.check(["trainer", "admin"].includes(p.role), "Invalid role");
          patch = {
            name: D.text(p.name, "Name", 100),
            role: p.role,
            ...(p.operation === "approve" ? { active: true } : {}),
          };
        }
        tx.update(ref, patch);
        audit(tx, uid, a, target, s.data(), {
          ...patch,
          operation: p.operation,
        });
      });
      if (["disable", "delete", "enable"].includes(p.operation)) {
        try {
          if (p.operation === "delete") {
            try {
              await auth.deleteUser(target);
            } catch (e) {
              if (e.code !== "auth/user-not-found") throw e;
            }
          } else {
            await auth.updateUser(target, {
              disabled: p.operation === "disable",
            });
            if (p.operation === "disable")
              await auth.revokeRefreshTokens(target);
          }
          await db.runTransaction(async (tx) => {
            const s = await tx.get(ref);
            if (s.data()?.authSyncPending !== p.operation)
              fail("aborted", "Account operation changed. Refresh");
            const patch = {
              authSyncPending: FieldValue.delete(),
              active: p.operation === "enable",
              ...(p.operation === "delete"
                ? { role: "deleted", deletedAt: stamp() }
                : {}),
            };
            tx.update(ref, patch);
            audit(tx, uid, "authSyncCompleted", target, null, {
              operation: p.operation,
            });
          });
        } catch (e) {
          fail(
            "unavailable",
            "Auth sync incomplete; access stays blocked. Retry the same operation. " +
              e.message,
          );
        }
      }
      return { ok: true };
    }
    if (a === "backupPage") {
      admin(u);
      D.check(
        [
          "students",
          "evaluations",
          "users",
          "settings",
          "catalog",
          "announcements",
          "correctionRequests",
          "auditLog",
          "system",
        ].includes(p.collection),
        "Invalid export collection",
      );
      let q = db.collection(p.collection).orderBy(FieldPath.documentId());
      if (p.cursor) q = q.startAfter(p.cursor);
      const s = await q.limit(101).get();
      return {
        rows: s.docs.slice(0, 100).map(row),
        next: s.size > 100 ? s.docs[99].id : null,
      };
    }
    fail("invalid-argument", "Unknown action");
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    console.error(e);
    throw new HttpsError("invalid-argument", e.message || "Request failed");
  }
});
