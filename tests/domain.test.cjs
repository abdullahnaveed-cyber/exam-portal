const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const Server = require("../functions/domain.cjs");
let D;
before(async () => {
  D = await import("../src/domain.js");
});
const f = {
  absent: false,
  noProject: false,
  viva: 20,
  project: 40,
  feedback: "",
};
test("client and optional server defaults stay in sync", () => {
  assert.deepEqual(D.DEFAULTS, Server.DEFAULTS);
  assert.equal(D.DEFAULTS.vivaMin, 0);
  assert.equal(D.DEFAULTS.projectMin, 0);
});
test("pass is decided only by total vs passTotal", () => {
  assert.equal(D.marks(f).result, "Pass");
  assert.equal(D.marks({ ...f, viva: 0, project: 40 }).result, "Pass");
  assert.equal(D.marks({ ...f, viva: 40 - 30, project: 30 }).result, "Pass");
  assert.equal(D.marks({ ...f, viva: 10, project: 29 }).result, "Fail");
  assert.equal(D.marks({ ...f, viva: 0, project: 39 }).result, "Fail");
  const strict = { ...D.DEFAULTS, vivaMin: 12, projectMin: 20 };
  assert.equal(D.marks({ ...f, viva: 5, project: 35 }, strict).result, "Pass", "old minimums are ignored");
});
test("reject fractional, negative, overflow and malformed marks", () => {
  for (const v of [-1, 30.1, 31, NaN, Infinity, "20", null])
    assert.throws(() => D.marks({ ...f, viva: v }));
  for (const p of [-1, 70.1, 71, NaN, "40"])
    assert.throws(() => D.marks({ ...f, project: p }));
});
test("feedback is optional; absence and missing project force zero", () => {
  assert.equal(D.marks({ ...f, absent: true }).result, "Absent");
  assert.equal(D.marks({ ...f, noProject: true }).projectNotSubmitted, true);
  assert.equal(D.marks({ ...f, viva: 0, project: 0 }).result, "Fail");
  const a = D.marks({ ...f, absent: true, feedback: "Absent" });
  assert.equal(a.total, 0);
  assert.equal(a.result, "Absent");
  assert.equal(a.status, "Absent");
  const noProject = D.marks({ ...f, noProject: true, feedback: "No project" });
  assert.equal(noProject.project, 0);
  assert.equal(noProject.projectNotSubmitted, true);
});
test("settings reject invalid totals, minimums and session ranges", () => {
  assert.deepEqual(D.settings(D.DEFAULTS), D.DEFAULTS);
  for (const patch of [
    { vivaMax: 40 },
    { projectMax: -5 },
    { passTotal: 101 },
    { vivaMin: 31 },
    { projectMin: 71 },
    { sessionMinutes: 2 },
    { sessionMinutes: 121 },
    { vivaMax: 30.5 },
  ])
    assert.throws(() => D.settings({ ...D.DEFAULTS, ...patch }));
});
test("IDs cannot escape document paths", () => {
  for (const id of ["", "../admin", "a/b", "x".repeat(129)])
    assert.throws(() => D.id(id));
  assert.equal(D.id("SMIT-102"), "SMIT-102");
});
