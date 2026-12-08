// Shared helpers for MCQ tests (admin editor + student exam page).
export async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const normName = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
// Server-side (rules) compares this with the roster entry, so Name + Roll must match.
export const rosterHash = (testId, roll, name, code = "") => sha256Hex(`${testId}:${String(roll).trim()}:${normName(name)}${code ? `:${String(code).trim()}` : ""}`);
// Only used when "show score to student" is ON; the admin page always re-grades from the secret keys.
export const answerHash = (salt, qid, index) => sha256Hex(`${salt}:${qid}:${index}`);
export const randomSalt = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const mmss = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
