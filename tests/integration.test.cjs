const adminRequire = require("node:module").createRequire(
  require("node:path").resolve(__dirname, "../functions/package.json"),
);
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
const { initializeApp } = adminRequire("firebase-admin/app");
const { getAuth } = adminRequire("firebase-admin/auth");
const { getFirestore } = adminRequire("firebase-admin/firestore");
const projectId = "demo-exam-portal";
initializeApp({ projectId });
const db = getFirestore(),
  auth = getAuth();
let adminToken,
  tokens = [];
const endpoint = `http://127.0.0.1:5001/${projectId}/us-central1/portal`;
async function login(email) {
  const r = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-key",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: "Test-password-123",
        returnSecureToken: true,
      }),
    },
  );
  const data = await r.json();
  assert.ok(data.idToken, JSON.stringify(data));
  return data.idToken;
}
async function call(token, action, payload = {}) {
  const r = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ data: { action, payload } }),
  });
  const body = await r.json();
  if (body.error) {
    const e = new Error(body.error.message);
    e.code = body.error.status;
    throw e;
  }
  return body.result;
}
const student = (i) => ({
  name: `Student ${i}`,
  trainerUid: `load-trainer-${i}`,
  trainer: `Trainer ${i}`,
  campus: "campus-a",
  slot: "slot-a",
  batch: "batch-a",
  status: "Pending",
  version: 0,
  settingsVersion: 0,
  viva: null,
  project: null,
  result: "",
  total: null,
});
before(async () => {
  await fetch(
    `http://127.0.0.1:8080/emulator/v1/projects/${projectId}/databases/(default)/documents`,
    { method: "DELETE" },
  );
  await fetch(
    `http://127.0.0.1:9099/emulator/v1/projects/${projectId}/accounts`,
    { method: "DELETE" },
  );
  await auth.createUser({
    uid: "owner",
    email: "owner@example.test",
    password: "Test-password-123",
  });
  await db.doc("users/owner").set({
    role: "admin",
    active: true,
    name: "Owner",
    email: "owner@example.test",
  });
  await db.doc("system/bootstrap").set({ ownerUid: "owner" });
  await db
    .doc("settings/exam")
    .set({ ...require("../functions/domain.cjs").DEFAULTS, version: 0 });
  for (const kind of ["campus", "slot", "batch"])
    await db.doc(`catalog/${kind}-a`).set({ name: kind, kind, active: true });
  await Promise.all(
    Array.from({ length: 50 }, async (_, i) => {
      await auth.createUser({
        uid: `load-trainer-${i}`,
        email: `trainer${i}@example.test`,
        password: "Test-password-123",
      });
      await db.doc(`users/load-trainer-${i}`).set({
        name: `Trainer ${i}`,
        email: `trainer${i}@example.test`,
        role: "trainer",
        active: true,
      });
      await db
        .doc(`students/LOAD-${String(i).padStart(3, "0")}`)
        .set(student(i));
    }),
  );
  const start = performance.now();
  tokens = await Promise.all(
    Array.from({ length: 50 }, (_, i) => login(`trainer${i}@example.test`)),
  );
  console.log(
    "50 concurrent emulator logins ms:",
    Math.round(performance.now() - start),
  );
  adminToken = await login("owner@example.test");
});
test("50 trainers list only assigned records and submit concurrently", async () => {
  const durations = [];
  const results = await Promise.all(
    tokens.map(async (token, i) => {
      const start = performance.now();
      const list = await call(token, "list", { collection: "students" });
      assert.equal(list.rows.length, 1);
      assert.equal(list.rows[0].trainerUid, `load-trainer-${i}`);
      const result = await call(token, "mark", {
        id: list.rows[0].id,
        version: 0,
        settingsVersion: 0,
        absent: false,
        noProject: false,
        viva: 20,
        project: 50,
        feedback: "",
      });
      durations.push(performance.now() - start);
      return result;
    }),
  );
  assert.equal(results.filter((r) => r.ok).length, 50);
  durations.sort((a, b) => a - b);
  console.log(
    "50 concurrent list+mark flows p95 ms:",
    Math.round(durations[47]),
    "max ms:",
    Math.round(durations[49]),
  );
  assert.equal((await db.collection("evaluations").get()).size, 50);
});
test("one winner for concurrent submissions to same student", async () => {
  await db.doc("students/RACE").set(student(0));
  const outcomes = await Promise.allSettled(
    Array.from({ length: 10 }, () =>
      call(tokens[0], "mark", {
        id: "RACE",
        version: 0,
        settingsVersion: 0,
        absent: false,
        noProject: false,
        viva: 20,
        project: 50,
        feedback: "",
      }),
    ),
  );
  assert.equal(outcomes.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(
    (await db.collection("evaluations").where("studentId", "==", "RACE").get())
      .size,
    1,
  );
});
test("forbidden reads, role escalation and invalid server marks rejected", async () => {
  await assert.rejects(
    call(tokens[1], "getStudent", { id: "RACE" }),
    (e) => e.code === "PERMISSION_DENIED",
  );
  await assert.rejects(
    call(tokens[0], "settings", { vivaMax: 100 }),
    (e) => e.code === "PERMISSION_DENIED",
  );
  await assert.rejects(
    call(tokens[0], "list", { collection: "users" }),
    (e) => e.code === "PERMISSION_DENIED",
  );
  await db.doc("students/INVALID").set(student(0));
  for (const viva of [-1, 1.5, 31])
    await assert.rejects(
      call(tokens[0], "mark", {
        id: "INVALID",
        version: 0,
        settingsVersion: 0,
        absent: false,
        noProject: false,
        viva,
        project: 50,
        feedback: "",
      }),
    );
  assert.equal(
    (await db.doc("students/INVALID").get()).data().status,
    "Pending",
  );
});
test("pending profile auto-create is idempotent and access is blocked", async () => {
  await auth.createUser({
    uid: "pending-user",
    email: "pending@example.test",
    password: "Test-password-123",
  });
  const token = await login("pending@example.test");
  await Promise.all([
    call(token, "ensureProfile"),
    call(token, "ensureProfile"),
  ]);
  const p = (await db.doc("users/pending-user").get()).data();
  assert.equal(p.role, "pending");
  assert.equal(p.active, false);
  await assert.rejects(
    call(token, "stats"),
    (e) => e.code === "PERMISSION_DENIED",
  );
  await call(adminToken, "manageUser", {
    uid: "pending-user",
    operation: "approve",
    role: "trainer",
    name: "Approved Trainer",
  });
  assert.equal((await call(token, "stats")).total, 0);
});
test("admin correction version lock and history remain consistent", async () => {
  const s = (await db.doc("students/LOAD-000").get()).data();
  const payload = {
    id: "LOAD-000",
    version: s.version,
    settingsVersion: 0,
    absent: false,
    noProject: false,
    viva: 25,
    project: 60,
    feedback: "",
    reason: "Review correction",
  };
  await call(adminToken, "editMarks", payload);
  await assert.rejects(
    call(adminToken, "editMarks", payload),
    (e) => e.code === "ABORTED",
  );
  assert.equal((await db.doc("students/LOAD-000").get()).data().total, 85);
  await call(tokens[0], "correction", {
    studentId: "LOAD-000",
    reason: "Please check project marks",
  });
  const list = await call(tokens[0], "list", {
    collection: "correctionRequests",
  });
  assert.equal(list.rows.length, 1);
  await call(adminToken, "resolveCorrection", {
    id: list.rows[0].id,
    resolution: "Checked and corrected",
  });
  await assert.rejects(
    call(adminToken, "resolveCorrection", {
      id: list.rows[0].id,
      resolution: "Again",
    }),
  );
});
test("duplicate import cannot overwrite existing marks and pagination is bounded", async () => {
  const p = await call(adminToken, "list", { collection: "students" });
  assert.equal(p.rows.length, 50);
  assert.ok(p.next);
  const next = await call(adminToken, "list", {
    collection: "students",
    cursor: p.next,
  });
  assert.ok(next.rows.length > 0);
  assert.equal(
    new Set([...p.rows, ...next.rows].map((x) => x.id)).size,
    p.rows.length + next.rows.length,
  );
  const check = await call(adminToken, "importPreview", {
    ids: ["LOAD-000", "NEW-ONE"],
  });
  assert.deepEqual(check.existing, ["LOAD-000"]);
  await assert.rejects(
    call(adminToken, "saveStudent", {
      ...student(0),
      id: "LOAD-000",
      create: true,
    }),
    (e) => e.code === "ALREADY_EXISTS",
  );
  assert.equal((await db.doc("students/LOAD-000").get()).data().total, 85);
});
test("Auth disable/enable/delete and protected owner", async () => {
  await call(adminToken, "manageUser", {
    uid: "load-trainer-49",
    operation: "disable",
  });
  assert.equal((await auth.getUser("load-trainer-49")).disabled, true);
  await assert.rejects(call(tokens[49], "stats"), (e) =>
    ["PERMISSION_DENIED", "UNAUTHENTICATED"].includes(e.code),
  );
  await call(adminToken, "manageUser", {
    uid: "load-trainer-49",
    operation: "enable",
  });
  assert.equal((await auth.getUser("load-trainer-49")).disabled, false);
  await assert.rejects(
    call(adminToken, "manageUser", { uid: "owner", operation: "delete" }),
  );
  await call(adminToken, "manageUser", {
    uid: "pending-user",
    operation: "delete",
  });
  await assert.rejects(auth.getUser("pending-user"));
  assert.equal(
    (await db.doc("users/pending-user").get()).data().role,
    "deleted",
  );
});
module.exports = { call, login };
