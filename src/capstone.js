// Capstone helpers shared by the UI, import and client API.
// A "student record" is one student in ONE capstone (month). The same roll
// number can therefore have up to 6 records (Capstone 1 ... Capstone 6).
export const DEFAULT_CAPSTONES = [1, 2, 3, 4, 5, 6].map((n) => ({
  id: `capstone-${n}`,
  kind: "capstone",
  name: `Capstone ${n} (Month ${n})`,
}));
// Students that existed before the capstone upgrade belong to Capstone 3.
export const LEGACY_CAPSTONE = "capstone-3";
// Document id for a NEW record. Old records keep their original id (the roll).
export const recordId = (roll, capstone) => `${roll}__${capstone}`;
export const rollOf = (r) => r?.roll || r?.id || "";

// Result filter shown in the UI -> Firestore field filters.
export const RESULT_FILTERS = [
  ["", "All results"],
  ["Pending", "Pending"],
  ["Pass", "Pass"],
  ["Fail", "Fail"],
  ["Absent", "Absent"],
  ["Evaluated", "Present (Pass + Fail)"],
];
export function resultParams(v) {
  if (v === "Pass" || v === "Fail") return { result: v };
  if (v === "Pending" || v === "Absent" || v === "Evaluated") return { status: v };
  return {};
}
// "Month 3", "capstone 3", "3", "capstone-3" -> "capstone-3" if that capstone exists.
export function matchCapstone(list, value) {
  const v = String(value ?? "").trim();
  if (!v) return null;
  const byId = list.find((c) => c.id === v);
  if (byId) return byId;
  const lower = v.toLowerCase();
  const byName = list.find((c) => String(c.name || "").toLowerCase() === lower);
  if (byName) return byName;
  const n = v.match(/^(?:(?:month|capstone)[ -]*)?([1-6])$/i)?.[1];
  return n ? list.find((c) => c.id === `capstone-${Number(n)}`) || null : null;
}
// Read #students?capstone=capstone-3&result=Absent style routes.
export function parseRoute(hash = location.hash) {
  const raw = hash.replace(/^#/, "") || "dashboard";
  const [tab, qs = ""] = raw.split("?");
  return { tab: tab || "dashboard", params: Object.fromEntries(new URLSearchParams(qs)) };
}
export function routeTo(tab, params = {}) {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== "" && v != null),
  ).toString();
  return q ? `${tab}?${q}` : tab;
}
