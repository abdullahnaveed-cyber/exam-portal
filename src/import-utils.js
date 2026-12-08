import * as D from "./domain.js";
import { matchCapstone } from "./capstone.js";
export function parseCSV(text) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw new Error("Unclosed CSV quote");
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  if (!rows.length) return [];
  const headers = rows.shift().map((s) => s.trim().replace(/^\uFEFF/, ""));
  if (headers.some(h => !h) || new Set(headers.map(hkey)).size !== headers.length)
    throw new Error("Duplicate CSV headers");
  return rows.map((r) =>
    Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])),
  );
}
// Header names are matched loosely: "Campus ID", "CampusID", "campus_id" and "Campus" are the same column.
const hkey = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
function pick(row, aliases) {
  for (const alias of aliases) {const k=Object.keys(row).find(h=>hkey(h)===alias && String(row[h] ?? "").trim()!=="");if(k!==undefined)return row[k];}
  return "";
}
// "Batch 22" and "22" are the same batch; same idea for "Slot ..." / "Campus ...".
const bare = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ").replace(/^(batch|slot|campus)\s+/, "");
const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
// ID ya naam (exact, case-insensitive) se match. Ek se zyada match ho to ambiguous.
function resolve(list, value, keys) {
  const fuzzy = (a) => bare(a);
  const v = String(value ?? "").trim();
  if (!v) return { miss: true };
  const byId = list.find((x) => x.id === v);
  if (byId) return { item: byId };
  const nv = norm(v);
  let m = list.filter((x) => keys(x).some((k) => k && norm(k) === nv));
  if (!m.length) m = list.filter((x) => keys(x).some((k) => k && fuzzy(k) === fuzzy(v)));
  if (m.length === 1) return { item: m[0] };
  return m.length ? { ambiguous: true } : { miss: true };
}
const num = (v) => {
  const t = String(v ?? "").trim();
  return t === "" ? null : /^\d+$/.test(t) ? Number(t) : NaN;
};
// Optional 5th argument: default capstone id for rows without a Capstone column.
export function normalizeImport(input, users, catalog, settings = D.DEFAULTS, defaultCapstone = "") {
  const seen = new Set();
  const trainers = users.filter((u) => u.role === "trainer" && u.active);
  const capstones = catalog.filter((x) => x.kind === "capstone" && x.active);
  return input.map((r, i) => {
    const raw = {
      trainer: String(pick(r, ["traineruid", "trainerid", "traineremail", "trainer", "trainername"])).trim(),
      campus: String(pick(r, ["campusid", "campus", "campusname"])).trim(),
      slot: String(pick(r, ["slotid", "slot", "slotname"])).trim(),
      batch: String(pick(r, ["batchid", "batch", "batchname"])).trim(),
      capstone: String(pick(r, ["capstoneid", "capstone", "capstonename", "month"])).trim(),
      viva: pick(r, ["viva", "vivamarks"]),
      project: pick(r, ["project", "projectmarks"]),
      result: String(pick(r, ["result", "status"])).trim(),
      feedback: String(pick(r, ["feedback", "remarks"])).trim(),
    };
    const roll = String(pick(r, ["roll", "rollno", "rollnumber"])).trim();
    const d = {
      id: roll,
      roll,
      name: String(pick(r, ["name", "studentname"])).trim(),
      trainerUid: "",
      campus: "",
      slot: "",
      batch: "",
      capstone: "",
      history: null,
      create: true,
    };
    const errors = [],
      warnings = [];
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(d.id)) errors.push("Invalid roll ID");
    if (!d.name || d.name.length > 100) errors.push("Name required / max 100");
    // Capstone is only required once capstones exist in the catalog.
    if (capstones.length) {
      const cap = raw.capstone ? matchCapstone(capstones, raw.capstone) : capstones.find((c) => c.id === defaultCapstone);
      if (cap) d.capstone = cap.id;
      else errors.push(raw.capstone ? `Unknown capstone: "${raw.capstone}"` : "Capstone missing (add a Capstone column or choose one above)");
    }
    const key = `${d.capstone}|${d.id}`;
    if (seen.has(key)) errors.push("Duplicate in file");
    seen.add(key);
    // A trainer is optional: unknown/blank trainers are imported as Unassigned
    // and can be assigned later with Bulk edit on the Students page.
    if (raw.trainer) {
      const t = resolve(trainers, raw.trainer, (u) => [u.email]);
      const matched = t.miss ? resolve(trainers, raw.trainer, (u) => [u.name]) : t;
      if (matched.item) d.trainerUid = matched.item.id;
      else
        warnings.push(
          matched.ambiguous
            ? `Trainer "${raw.trainer}" matches more than one account: imported as Unassigned`
            : `Trainer "${raw.trainer}" not found: imported as Unassigned`,
        );
    }
    for (const k of ["campus", "slot", "batch"]) {
      const c = resolve(
        catalog.filter((x) => x.kind === k && x.active),
        raw[k],
        (x) => [x.name],
      );
      if (c.item) d[k] = c.item.id;
      else
        errors.push(
          c.ambiguous
            ? `${k} "${raw[k]}" matches more than one catalog entry`
            : `Unknown/inactive ${k} ID: "${raw[k]}" (pehle Catalog mein add karein)`,
        );
    }
    // Optional past results (for Month 1 / Month 2 uploads).
    const viva = num(raw.viva),
      project = num(raw.project),
      res = raw.result.toLowerCase();
    if (res && !["pass", "fail", "absent", "a", "pending"].includes(res)) errors.push(`Unknown result "${raw.result}"`);
    if ((viva === null) !== (project === null)) errors.push("Provide both Viva and Project marks (or leave both blank)");
    if (res === "pending" && (viva !== null || project !== null)) errors.push("Pending conflicts with supplied marks");
    if (["absent", "a"].includes(res) && ((viva ?? 0) !== 0 || (project ?? 0) !== 0)) errors.push("Absent conflicts with nonzero marks");
    if (Number.isNaN(viva) || Number.isNaN(project)) errors.push("Viva/Project must be whole numbers");
    else if (res === "absent" || res === "a") d.history = { kind: "absent", viva: 0, project: 0, feedback: raw.feedback };
    else if (viva !== null) {
      d.history = { kind: "marks", viva, project: project ?? 0, noProject: project === null, feedback: raw.feedback };
      try {
        const grade = D.marks({ absent: false, noProject: project === null, viva, project: project ?? 0, feedback: raw.feedback }, settings);
        if (["pass", "fail"].includes(res) && grade.result.toLowerCase() !== res) errors.push("Result conflicts with supplied marks and passing threshold");
      } catch (e) {
        errors.push(e.message);
      }
    } else if (res === "pass" || res === "fail")
      d.history = { kind: "result", result: res === "pass" ? "Pass" : "Fail", feedback: raw.feedback };
    else if (res && res !== "pending") errors.push(`Unknown result "${raw.result}" (use Pass / Fail / Absent / Pending)`);
    return { ...d, line: i + 2, errors, warnings };
  });
}

// Assignment-only import: ignores historical marks and never creates students.
export function normalizeAssignments(input, users, catalog, defaultCapstone = "") {
  const trainers = users.filter(u => u.role === "trainer" && u.active);
  const caps = catalog.filter(c => c.kind === "capstone" && c.active);
  const seen = new Set();
  return input.map((r,i) => {
    const roll = String(pick(r,["roll","rollno","rollnumber"])).trim();
    const cap = matchCapstone(caps,pick(r,["capstone","capstoneid","month"]) || defaultCapstone);
    const raw = String(pick(r,["traineruid","trainerid","traineremail","trainer","trainername"])).trim();
    const first = resolve(trainers,raw,u => [u.email]);
    const t = first.miss ? resolve(trainers,raw,u => [u.name]) : first;
    const errors = [];
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(roll)) errors.push("Invalid roll");
    if (!cap) errors.push("Select a valid capstone");
    if (!t.item) errors.push("Missing, inactive or ambiguous trainer: " + raw);
    const key = `${roll}|${cap?.id}`;
    if (seen.has(key)) errors.push("Duplicate in file");
    seen.add(key);
    return { id:roll, roll, capstone:cap?.id || "", trainerUid:t.item?.id || "", trainerName:t.item?.name || raw, name:String(pick(r,["name","studentname"])), line:i+2, errors, warnings:[] };
  });
}
