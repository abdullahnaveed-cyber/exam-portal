// Turns plain text (from .txt, extracted .docx or .pdf) into MCQs.
// Accepted layout (numbering / letter styles are flexible):
//   1. What is 2+2?
//   A) 3
//   B) 4
//   C) 5
//   D) 6
//   Answer: B
// "Ans: B", "Correct answer: B", "Answer - b" and "Answer: B) 4" also work.
const OPT = /^\s*\(?([A-Ha-h])[.)\]:\-]\s+(.+)$/;
const ANS = /^\s*(?:correct\s+)?(?:ans(?:wer)?|key)\s*[:\-=]?\s*\(?([A-Ha-h])\b/i;
const QST = /^\s*(?:q(?:uestion)?\.?\s*)?(\d{1,4})\s*[.)\]:\-]\s*(.+)$/i;
export const LETTERS = "ABCDEFGH";

export function parseMCQ(raw) {
  const lines = String(raw ?? "")
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((l) => l.trimEnd());
  const out = [];
  let cur = null;
  const flush = () => {
    if (!cur) return;
    cur.text = cur.text.replace(/\s+/g, " ").trim();
    const problems = [];
    if (!cur.text) problems.push("Question text missing");
    if (cur.options.length < 2) problems.push("Need at least 2 options");
    if (cur.options.length > 8) problems.push("Maximum 8 options");
    if (cur.correct == null) problems.push("Correct answer missing");
    else if (cur.correct >= cur.options.length) problems.push("Answer letter has no matching option");
    out.push({ text: cur.text, options: cur.options.map((o) => o.replace(/\s+/g, " ").trim()), correct: cur.correct, problems });
    cur = null;
  };
  for (const line of lines) {
    if (!line.trim()) continue;
    const a = line.match(ANS);
    if (a && cur) {
      cur.correct = LETTERS.indexOf(a[1].toUpperCase());
      continue;
    }
    const o = line.match(OPT);
    // An option line only counts inside a question and in A, B, C ... order.
    if (o && cur && LETTERS.indexOf(o[1].toUpperCase()) === cur.options.length) {
      cur.options.push(o[2]);
      continue;
    }
    const q = line.match(QST);
    if (q && (!cur || cur.options.length >= 2 || cur.correct != null)) {
      flush();
      cur = { text: q[2], options: [], correct: null };
      continue;
    }
    if (cur) {
      // Continuation of the question text or of the last option.
      if (cur.options.length) cur.options[cur.options.length - 1] += " " + line.trim();
      else cur.text += " " + line.trim();
    }
  }
  flush();
  return out;
}

// Fisher-Yates with crypto randomness.
export function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
