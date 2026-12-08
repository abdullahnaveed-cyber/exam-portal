const { test, before, after } = require("node:test");
const fs = require("node:fs");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} = require("firebase/firestore");

let env;
const projectId = "demo-exam-portal";
const settings = {
  vivaMax: 30,
  projectMax: 70,
  passTotal: 40,
  vivaMin: 0,
  projectMin: 0,
  sessionMinutes: 30,
  version: 0,
};
const grading = {
  vivaMax: 30,
  projectMax: 70,
  passTotal: 40,
  vivaMin: 0,
  projectMin: 0,
};
const pending = (trainerUid) => ({
  name: "Student",
  trainerUid,
  trainer: "Trainer",
  campus: "campus",
  slot: "slot",
  batch: "batch",
  status: "Pending",
  viva: null,
  project: null,
  total: null,
  result: "",
  feedback: "",
  projectNotSubmitted: false,
  version: 0,
});
const evaluated = (trainerUid) => ({
  ...pending(trainerUid),
  status: "Evaluated",
  viva: 20,
  project: 40,
  total: 60,
  result: "Pass",
  feedback: "",
  version: 1,
  evaluatedBy: "Other",
  evaluatedByUid: trainerUid,
  evaluatedAt: new Date(),
  grading,
});
const patch = (over = {}) => ({
  viva: 20,
  project: 45,
  total: 65,
  result: "Pass",
  feedback: "",
  status: "Evaluated",
  projectNotSubmitted: false,
  grading,
  version: 1,
  evaluatedBy: "Trainer",
  evaluatedByUid: "rulesTrainer",
  evaluatedAt: serverTimestamp(),
  ...over,
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: fs.readFileSync("firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await Promise.all([
      setDoc(doc(db, "users/rulesAdmin"), {
        name: "Admin",
        email: "admin@example.test",
        role: "admin",
        active: true,
      }),
      setDoc(doc(db, "users/rulesTrainer"), {
        name: "Trainer",
        email: "trainer@example.test",
        role: "trainer",
        active: true,
      }),
      setDoc(doc(db, "users/rulesOther"), {
        name: "Other",
        email: "other@example.test",
        role: "trainer",
        active: true,
      }),
      setDoc(doc(db, "users/rulesDisabled"), {
        name: "Disabled",
        email: "disabled@example.test",
        role: "trainer",
        active: false,
      }),
      setDoc(doc(db, "users/rulesEditable"), {
        name: "Editable",
        email: "editable@example.test",
        role: "trainer",
        active: true,
      }),
      setDoc(doc(db, "settings/exam"), settings),
      setDoc(doc(db, "catalog/campus"), {
        kind: "campus",
        name: "Campus",
        active: true,
      }),
      setDoc(doc(db, "system/bootstrap"), { ownerUid: "rulesAdmin" }),
      setDoc(doc(db, "students/rulesOwned"), pending("rulesTrainer")),
      setDoc(doc(db, "students/rulesOtherStudent"), pending("rulesOther")),
      setDoc(doc(db, "students/rulesMarkable"), pending("rulesTrainer")),
      setDoc(doc(db, "students/rulesAbsent"), pending("rulesTrainer")),
      setDoc(doc(db, "students/rulesInvalidResult"), pending("rulesTrainer")),
      setDoc(doc(db, "students/rulesInvalidFeedback"), pending("rulesTrainer")),
      setDoc(doc(db, "students/rulesInvalidActor"), pending("rulesTrainer")),
      setDoc(doc(db, "students/rulesInvalidVersion"), pending("rulesTrainer")),
      setDoc(doc(db, "students/rulesEvaluated"), evaluated("rulesOther")),
    ]);
  });
});
after(async () => env?.cleanup());

const dbFor = (uid) => env.authenticatedContext(uid).firestore();

test("active trainers read any student; disabled and unauthenticated denied", async () => {
  await assertSucceeds(getDoc(doc(dbFor("rulesTrainer"), "students/rulesOwned")));
  await assertSucceeds(
    getDoc(doc(dbFor("rulesTrainer"), "students/rulesOtherStudent")),
  );
  await assertFails(
    getDoc(doc(dbFor("rulesDisabled"), "students/rulesOwned")),
  );
  await assertFails(
    getDoc(doc(env.unauthenticatedContext().firestore(), "students/rulesOwned")),
  );
});

test("trainer cannot write admin-managed collections or settings", async () => {
  for (const [collection, id] of [
    ["settings", "exam"],
    ["catalog", "campus"],
    ["announcements", "notice"],
    ["users", "rulesEditable"],
    ["students", "new-student"],
  ]) {
    await assertFails(
      setDoc(doc(dbFor("rulesTrainer"), collection, id), {
        viva: -1,
        role: "admin",
        active: true,
        status: "Pending",
      }),
    );
  }
  await assertFails(
    updateDoc(doc(dbFor("rulesTrainer"), "settings/exam"), { version: 1 }),
  );
});

test("trainer can submit a valid evaluation but not forged/invalid marks", async () => {
  await assertSucceeds(
    updateDoc(doc(dbFor("rulesTrainer"), "students/rulesMarkable"), patch()),
  );
  await assertFails(
    updateDoc(
      doc(dbFor("rulesTrainer"), "students/rulesInvalidResult"),
      patch({ result: "Fail" }),
    ),
  );
  await assertSucceeds(
    updateDoc(
      doc(dbFor("rulesTrainer"), "students/rulesInvalidFeedback"),
      patch({ viva: 10, project: 5, total: 15, result: "Fail", feedback: "" }),
    ),
  );
  await assertFails(
    updateDoc(
      doc(dbFor("rulesTrainer"), "students/rulesInvalidActor"),
      patch({ evaluatedByUid: "rulesOther" }),
    ),
  );
  await assertFails(
    updateDoc(
      doc(dbFor("rulesTrainer"), "students/rulesInvalidVersion"),
      patch({ version: 5 }),
    ),
  );
  await assertSucceeds(
    updateDoc(
      doc(dbFor("rulesTrainer"), "students/rulesAbsent"),
      patch({
        viva: 0,
        project: 0,
        total: 0,
        result: "Absent",
        status: "Absent",
        feedback: "Absent",
      }),
    ),
  );
  await assertFails(
    updateDoc(
      doc(dbFor("rulesTrainer"), "students/rulesOwned"),
      patch({ evaluatedAt: new Date(0) }),
    ),
  );
});

test("client-written audit and evaluation entries reject impersonation", async () => {
  await assertSucceeds(
    setDoc(doc(dbFor("rulesTrainer"), "auditLog/valid"), {
      actorUid: "rulesTrainer",
      action: "mark",
      target: "rulesMarkable",
      before: null,
      after: null,
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(
    setDoc(doc(dbFor("rulesTrainer"), "auditLog/impersonated"), {
      actorUid: "rulesOther",
      action: "mark",
      target: "rulesMarkable",
      before: null,
      after: null,
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(
    setDoc(doc(dbFor("rulesTrainer"), "auditLog/arbitrary"), {
      actorUid: "rulesTrainer",
      action: "anything",
      target: "rulesMarkable",
      before: null,
      after: null,
      createdAt: serverTimestamp(),
    }),
  );
  await assertSucceeds(
    setDoc(doc(dbFor("rulesTrainer"), "evaluations/valid"), {
      studentId: "rulesAbsent",
      trainerUid: "rulesTrainer",
      actorUid: "rulesTrainer",
      reason: "",
      ...patch({
        viva: 0,
        project: 0,
        total: 0,
        result: "Absent",
        status: "Absent",
        feedback: "Absent",
      }),
    }),
  );
  await assertFails(
    setDoc(doc(dbFor("rulesTrainer"), "evaluations/bad-actor"), {
      studentId: "rulesAbsent",
      trainerUid: "rulesTrainer",
      actorUid: "rulesOther",
      reason: "",
      ...patch(),
    }),
  );
});

test("avatars are private to their owner and size/type validated", async () => {
  await assertSucceeds(
    setDoc(doc(dbFor("rulesTrainer"), "avatars/rulesTrainer"), {
      data: "data:image/jpeg;base64,AAAA",
      updatedAt: serverTimestamp(),
    }),
  );
  await assertSucceeds(
    getDoc(doc(dbFor("rulesTrainer"), "avatars/rulesTrainer")),
  );
  await assertFails(getDoc(doc(dbFor("rulesOther"), "avatars/rulesTrainer")));
  await assertFails(
    setDoc(doc(dbFor("rulesOther"), "avatars/rulesTrainer"), {
      data: "data:image/jpeg;base64,AAAA",
      updatedAt: serverTimestamp(),
    }),
  );
  await assertFails(
    setDoc(doc(dbFor("rulesTrainer"), "avatars/rulesTrainer"), {
      data: "not-an-image",
      updatedAt: serverTimestamp(),
    }),
  );
  await assertSucceeds(
    deleteDoc(doc(dbFor("rulesTrainer"), "avatars/rulesTrainer")),
  );
});

test("corrections only from assigned/evaluating trainer on evaluated records", async () => {
  await assertSucceeds(
    setDoc(doc(dbFor("rulesOther"), "correctionRequests/valid"), {
      studentId: "rulesEvaluated",
      trainerUid: "rulesOther",
      reason: "Please check project marks",
      status: "Open",
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(
    setDoc(doc(dbFor("rulesTrainer"), "correctionRequests/not-mine"), {
      studentId: "rulesEvaluated",
      trainerUid: "rulesTrainer",
      reason: "Please check",
      status: "Open",
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(
    setDoc(doc(dbFor("rulesTrainer"), "correctionRequests/pending"), {
      studentId: "rulesOwned",
      trainerUid: "rulesTrainer",
      reason: "Please check",
      status: "Open",
      createdAt: serverTimestamp(),
    }),
  );
});

test("bootstrap owner is protected while admins manage other accounts", async () => {
  await assertFails(
    updateDoc(doc(dbFor("rulesAdmin"), "users/rulesAdmin"), { name: "Hacked" }),
  );
  await assertSucceeds(
    updateDoc(doc(dbFor("rulesAdmin"), "users/rulesEditable"), {
      name: "Renamed",
      role: "trainer",
      active: true,
    }),
  );
  await assertSucceeds(
    updateDoc(doc(dbFor("rulesTrainer"), "users/rulesTrainer"), {
      name: "Renamed Trainer",
    }),
  );
  await assertSucceeds(
    setDoc(doc(dbFor("rulesAdmin"), "users/rulesNew"), {
      name: "New Trainer",
      email: "new@example.test",
      role: "trainer",
      active: true,
      createdAt: serverTimestamp(),
    }),
  );
});

test("signup can create only its own pending inactive profile", async () => {
  await assertSucceeds(
    setDoc(doc(dbFor("rulesSignup"), "users/rulesSignup"), {
      name: "Signup",
      email: "signup@example.test",
      role: "pending",
      active: false,
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(
    setDoc(doc(dbFor("rulesSignup2"), "users/rulesSignup2"), {
      name: "Signup",
      email: "signup2@example.test",
      role: "trainer",
      active: true,
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(
    setDoc(doc(dbFor("rulesSignup3"), "users/rulesSignup3"), {
      name: "Signup",
      email: "signup3@example.test",
      role: "pending",
      active: false,
      createdAt: serverTimestamp(),
      extra: true,
    }),
  );
});

test("settings updates require admin and a matching version", async () => {
  await assertFails(
    updateDoc(doc(dbFor("rulesTrainer"), "settings/exam"), { version: 1 }),
  );
  await assertSucceeds(
    setDoc(doc(dbFor("rulesAdmin"), "settings/exam"), {
      ...settings,
      version: 1,
    }),
  );
  await assertFails(
    setDoc(doc(dbFor("rulesAdmin"), "settings/exam"), {
      ...settings,
      version: 5,
    }),
  );
});
