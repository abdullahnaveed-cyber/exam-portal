import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMCQ } from "../src/mcq-parser.js";
test("parses numbered questions, lettered options and answer lines", () => {
  const r = parseMCQ(`1. What is 2+2?
A) 3
B) 4
C) 5
D) 6
Answer: B

Q2) Capital of
Pakistan?
a. Lahore
b. Karachi
c. Islamabad
Ans - C

3. Missing answer
A) x
B) y`);
  assert.equal(r.length, 3);
  assert.deepEqual(r[0].options, ["3", "4", "5", "6"]);
  assert.equal(r[0].correct, 1);
  assert.equal(r[1].text, "Capital of Pakistan?");
  assert.equal(r[1].correct, 2);
  assert.ok(r[2].problems.includes("Correct answer missing"));
});
test("a numbered option line is not mistaken for a new question", () => {
  const r = parseMCQ("1. Pick the year\nA) 1947\nB) 1971\nAnswer: A\n2. Next?\nA) yes\nB) no\nAnswer: B");
  assert.equal(r.length, 2);
  assert.equal(r[0].options[0], "1947");
});
