// Client-side validation used by the Spark (no Cloud Functions) client.
// Keep in sync with functions/domain.cjs if the optional callable backend is used.
export const DEFAULTS = {
  vivaMax: 30,
  projectMax: 70,
  passTotal: 40,
  vivaMin: 0,
  projectMin: 0,
  sessionMinutes: 30,
};
export function check(ok, message) {
  if (!ok) throw new Error(message);
}
export function text(v, label, max = 200) {
  check(
    typeof v === "string" && v.trim().length > 0 && v.trim().length <= max,
    `${label} is required (max ${max} characters)`,
  );
  return v.trim();
}
export function id(v) {
  const s = text(v, "ID", 128);
  check(
    /^[A-Za-z0-9_-]+$/.test(s),
    "Use letters, numbers, hyphen or underscore for IDs",
  );
  return s;
}
export function settings(s) {
  const o = {};
  for (const k of Object.keys(DEFAULTS)) {
    check(Number.isInteger(s[k]), `${k} must be an integer`);
    o[k] = s[k];
  }
  check(
    o.vivaMax > 0 && o.projectMax > 0 && o.vivaMax + o.projectMax === 100,
    "Viva + project maximum must equal 100",
  );
  check(o.passTotal > 0 && o.passTotal <= 100, "Pass marks must be 1–100");
  check(o.vivaMin >= 0 && o.vivaMin <= o.vivaMax, "Invalid minimum viva");
  check(
    o.projectMin >= 0 && o.projectMin <= o.projectMax,
    "Invalid minimum project marks",
  );
  check(
    o.sessionMinutes >= 5 && o.sessionMinutes <= 120,
    "Session must be 5–120 minutes",
  );
  return o;
}
export function marks(f, s = DEFAULTS) {
  check(
    typeof f.absent === "boolean" && typeof f.noProject === "boolean",
    "Attendance flags required",
  );
  // Default thresholds so legacy settings documents that predate these fields
  // still grade predictably instead of producing undefined/NaN.
  const vivaMax = s.vivaMax ?? DEFAULTS.vivaMax,
    projectMax = s.projectMax ?? DEFAULTS.projectMax,
    passTotal = s.passTotal ?? DEFAULTS.passTotal,
    vivaMin = s.vivaMin ?? DEFAULTS.vivaMin,
    projectMin = s.projectMin ?? DEFAULTS.projectMin;
  const viva = f.absent ? 0 : f.viva,
    project = f.absent || f.noProject ? 0 : f.project;
  check(
    Number.isInteger(viva) && viva >= 0 && viva <= vivaMax,
    "Invalid viva: whole numbers only",
  );
  check(
    Number.isInteger(project) && project >= 0 && project <= projectMax,
    "Invalid project: whole numbers only",
  );
  check(viva + project <= 100, "Total cannot exceed 100");
  const result = f.absent
    ? "Absent"
    : viva + project >= passTotal
      ? "Pass"
      : "Fail";
  const feedback = typeof f.feedback === "string" ? f.feedback.trim() : "";
  check(feedback.length <= 2000, "Feedback too long");
  return {
    viva,
    project,
    total: viva + project,
    result,
    feedback,
    status: f.absent ? "Absent" : "Evaluated",
    projectNotSubmitted: !f.absent && f.noProject,
    grading: {
      vivaMax,
      projectMax,
      passTotal,
      vivaMin,
      projectMin,
    },
  };
}
