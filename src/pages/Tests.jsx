// Admin: MCQ tests (create, questions by hand or from txt/docx/pdf, roster, publish, results).
import { useEffect, useState } from "react";
import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import { ErrorBox, Field, Select, Modal, message, download, allPages, date } from "../ui";
import { parseMCQ, LETTERS } from "../mcq-parser";
import { fileToText } from "../mcq-files";
import { rollOf } from "../capstone";
import { rosterHash, randomSalt } from "../test-utils";

const row = (d) => ({ ...d.data(), id: d.id });
const tcol = (t, n) => collection(db, "tests", t, n);
const toTs = (v) => (v ? Timestamp.fromDate(new Date(v)) : null);
const fromTs = (t) => {
  const d = t?.toDate?.();
  return d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
};
function useTask() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [info, setInfo] = useState("");
  return {
    error,
    busy,
    info,
    setInfo,
    run: async (fn) => {
      setBusy(true);
      setError("");
      setInfo("");
      try {
        return await fn();
      } catch (e) {
        setError(message(e));
        return null;
      } finally {
        setBusy(false);
      }
    },
  };
}
const Msg = ({ task }) => (
  <>
    <ErrorBox error={task.error} />
    {task.info && <div className="toast ok" role="status">{task.info}</div>}
    {task.busy && <p role="status">Working…</p>}
  </>
);
const blankTest = {
  title: "",
  instructions: "",
  durationMin: 30,
  marksPerQuestion: 1,
  passPercent: 40,
  maxViolations: 3,
  shuffleQuestions: true,
  shuffleOptions: true,
  showResult: false,
  published: false,
  startAt: "",
  endAt: "",
  capstone: "",
  batch: "",
  campus: "",
  slot: "",
};

export default function Tests() {
  const [list, setList] = useState([]),
    [open, setOpen] = useState(null),
    task = useTask();
  const load = () =>
    task.run(async () => {
      const s = await getDocs(collection(db, "tests"));
      setList(s.docs.map(row).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    });
  useEffect(() => {
    load();
  }, []);
  if (open) return <Editor id={open === "new" ? null : open} onBack={() => { setOpen(null); load(); }} />;
  return (
    <div className="card">
      <div className="row between">
        <div>
          <h3>MCQ Tests</h3>
          <p className="sub">Test banayein, questions add/import karein, roster banayein, phir student link share karein.</p>
        </div>
        <button className="btn" onClick={() => setOpen("new")}>+ New test</button>
      </div>
      <Msg task={task} />
      <div className="scroll">
        <table>
          <thead>
            <tr><th>Title</th><th>Questions</th><th>Time</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.id}>
                <td>{t.title}</td>
                <td>{t.qIds?.length || 0}</td>
                <td>{t.durationMin} min</td>
                <td>{t.published ? "Published" : "Draft"}</td>
                <td><button className="btn sec sm" onClick={() => setOpen(t.id)}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && !task.busy && <p className="empty">Abhi koi test nahi.</p>}
    </div>
  );
}

function Editor({ id, onBack }) {
  const task = useTask(),
    [testId, setTestId] = useState(id),
    [t, setT] = useState(blankTest),
    [qs, setQs] = useState([]),
    [keys, setKeys] = useState({}),
    [tab, setTab] = useState("settings"),
    [catalog, setCatalog] = useState([]),
    [locked,setLocked] = useState(false),
    [loaded,setLoaded] = useState(!id);
  const load = (tid = testId) =>
    task.run(async () => {
      setCatalog(await allPages("catalog"));
      if (!tid) return;
      const [ts, qSnap, kSnap] = await Promise.all([getDoc(doc(db, "tests", tid)), getDocs(tcol(tid, "questions")), getDocs(tcol(tid, "keys"))]);
      const d = ts.data();
      setLocked(!!(d.published || d.locked)); setLoaded(true);
      setT({ ...blankTest, ...d, startAt: fromTs(d.startAt), endAt: fromTs(d.endAt) });
      setQs(qSnap.docs.map(row).sort((a, b) => (a.order || 0) - (b.order || 0)));
      setKeys(Object.fromEntries(kSnap.docs.map((k) => [k.id, k.data().correct])));
    });
  useEffect(() => {
    load();
  }, []);
  const set = (k) => (e) => setT({ ...t, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const link = testId ? `${location.origin}${location.pathname}#take?t=${testId}` : "";
  // Rewrites the summary fields that students read (question IDs, option counts and total).
  async function sync(tid, data = t) {
    const qSnap = await getDocs(tcol(tid, "questions"));
    const questions = qSnap.docs.map(row).sort((a, b) => (a.order || 0) - (b.order || 0));
    const salt = data.salt || randomSalt();
    for (let i = 0; i < questions.length; i += 200) {
      const b = writeBatch(db);
      for (const q of questions.slice(i, i + 200)) {
        b.set(doc(db, "tests", tid, "questions", q.id), { text: q.text, options: q.options, order: q.order || 0 });
      }
      await b.commit();
    }
    return {
      salt,
      qIds: questions.map((q) => q.id),
      qMeta: Object.fromEntries(questions.map((q) => [q.id, q.options.length])),
      total: questions.length,
    };
  }
  async function save(extra = {}) {
    if(locked || !loaded) throw new Error("Published exams are immutable; create a new test for changes.");
    const data = { ...t, ...extra };
    const num = (v, lo, hi, label) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(`${label} must be a whole number ${lo}–${hi}`);
      return n;
    };
    if (!data.title.trim()) throw new Error("Test title required");
    const tid = testId || doc(collection(db, "tests")).id;
    const base = {
      title: data.title.trim(),
      instructions: data.instructions || "",
      durationMin: num(data.durationMin, 1, 300, "Duration (minutes)"),
      marksPerQuestion: num(data.marksPerQuestion, 1, 100, "Marks per question"),
      passPercent: num(data.passPercent, 0, 100, "Pass %"),
      maxViolations: num(data.maxViolations, 0, 50, "Max violations"),
      shuffleQuestions: !!data.shuffleQuestions,
      shuffleOptions: !!data.shuffleOptions,
      showResult: false,
      requiresAccessCode: true,
      locked: !!data.published,
      published: !!data.published,
      startAt: toTs(data.startAt),
      endAt: toTs(data.endAt),
      capstone: data.capstone || "",
      batch: data.batch || "",
      campus: data.campus || "",
      slot: data.slot || "",
      salt: data.salt || randomSalt(),
    };
    if (base.startAt && base.endAt && base.endAt <= base.startAt) throw new Error("End time must be after start time");
    if (!testId) {
      if(base.published) throw new Error("Save as draft, add questions and build roster before publishing");
      await setDoc(doc(db, "tests", tid), { ...base, qIds: [], qMeta: {}, total: 0, createdAt: serverTimestamp() });
    }
    const summary = await sync(tid, base);
    if(base.published) {
      if(!summary.total || summary.qIds.some(q=>!Number.isInteger(keys[q]) || keys[q]<0 || keys[q]>=summary.qMeta[q])) throw new Error("Every question must have a valid answer key before publishing");
      const roster=await getDocs(tcol(tid,"roster"));
      if(roster.empty || roster.docs.some(d=>d.data().accessCodeRequired!==true)) throw new Error("Build the private access-code roster before publishing");
      const scope=["capstone","batch","campus","slot"].filter(k=>base[k]).map(k=>[k,base[k]]);
      const eligible=await allPages("students","list",Object.fromEntries(scope));
      const expected=new Set(eligible.map(rollOf));
      if(expected.size!==roster.size || roster.docs.some(d=>!expected.has(d.id))) throw new Error("Roster no longer matches the selected scope. Save draft and rebuild roster.");
    }
    await setDoc(doc(db, "tests", tid), { ...base, ...summary }, { merge: true });
    setTestId(tid); setLocked(base.locked); setT({...t,...base,startAt:data.startAt,endAt:data.endAt});
    return tid;
  }
  const afterQuestionChange = async () => {
    const summary = await sync(testId, t);
    await setDoc(doc(db, "tests", testId), summary, { merge: true });
    await load();
  };
  const cat = (k) => catalog.filter((c) => c.kind === k && c.active);
  return (
    <>
      <div className="card">
        <div className="row between">
          <h3>{testId ? t.title || "Test" : "New test"}</h3>
          <button className="btn sec" onClick={onBack}>← All tests</button>
        </div>
        <Msg task={task} />
        <div className="row">
          {[["settings", "Settings"], ["questions", `Questions (${qs.length})`], ["roster", "Roster"], ["results", "Results"]].map(([k, l]) => (
            <button key={k} className={`btn sm ${tab === k ? "" : "sec"}`} disabled={!loaded || (k !== "settings" && !testId) || (locked && ["questions","roster"].includes(k))} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
      </div>
      {locked && <div className="card"><h3>Published exam · locked</h3><p>Questions, answer keys, settings and roster cannot be edited. Create a new test for a new version. {t.showResult && "Legacy answer hashes must be removed by an authorized operator before further use."}</p><p>Student link: <code>{link}</code></p><button className="btn sec" onClick={()=>navigator.clipboard.writeText(link)}>Copy link</button></div>}
      {tab === "settings" && !locked && loaded && (
        <div className="card">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              task.run(async () => {
                await save();
                task.setInfo("Saved.");
              });
            }}
          >
            <div className="fg">
              <Field label="Title" required maxLength={150} value={t.title} onChange={set("title")} />
              <Field label="Duration (minutes)" type="number" min="1" max="300" value={t.durationMin} onChange={set("durationMin")} />
              <Field label="Marks per question" type="number" min="1" value={t.marksPerQuestion} onChange={set("marksPerQuestion")} />
              <Field label="Pass percentage" type="number" min="0" max="100" value={t.passPercent} onChange={set("passPercent")} />
              <Field label="Auto-submit after N violations (0 = never)" type="number" min="0" max="50" value={t.maxViolations} onChange={set("maxViolations")} />
              <Field label="Opens at (optional)" type="datetime-local" value={t.startAt} onChange={set("startAt")} />
              <Field label="Closes at (optional)" type="datetime-local" value={t.endAt} onChange={set("endAt")} />
            </div>
            <label className="f">Instructions for students<textarea rows={3} maxLength={2000} value={t.instructions} onChange={set("instructions")} /></label>
            <div className="row">
              <label><input type="checkbox" checked={t.shuffleQuestions} onChange={set("shuffleQuestions")} /> Shuffle questions</label>
              <label><input type="checkbox" checked={t.shuffleOptions} onChange={set("shuffleOptions")} /> Shuffle answers (options)</label>

            </div>
            <p className="sub">
              Scores are available to authorized admins only. Answer keys are never sent to students. Every new exam requires an individually distributed private access code.
            </p>
            <h4>Kin students ke liye (roster filter)</h4>
            <div className="fg">
              {[["capstone", "Capstone"], ["batch", "Batch"], ["campus", "Campus"], ["slot", "Slot"]].map(([k, l]) => (
                <Select key={k} label={l} value={t[k]} onChange={set(k)}>
                  <option value="">All</option>
                  {cat(k).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              ))}
            </div>
            <div className="row">
              <button className="btn" disabled={task.busy}>Save</button>
              <label><input type="checkbox" checked={t.published} onChange={set("published")} /> Published (students link se test de sakte hain)</label>
            </div>
          </form>
          {link && (
            <p>
              Student link: <code>{link}</code>{" "}
              <button className="btn sec sm" onClick={() => navigator.clipboard?.writeText(link)}>Copy</button>
            </p>
          )}
        </div>
      )}
      {tab === "questions" && testId && !locked && (
        <Questions testId={testId} qs={qs} keys={keys} task={task} reload={afterQuestionChange} />
      )}
      {tab === "roster" && testId && !locked && <Roster testId={testId} t={t} task={task} />}
      {tab === "results" && testId && <Results testId={testId} t={t} qs={qs} keys={keys} task={task} />}
    </>
  );
}

function Questions({ testId, qs, keys, task, reload }) {
  const empty = { id: "", text: "", options: ["", "", "", ""], correct: 0 };
  const [f, setF] = useState(empty),
    [paste, setPaste] = useState(""),
    [parsed, setParsed] = useState(null);
  const nextOrder = () => Math.max(0, ...qs.map((q) => q.order || 0)) + 1;
  const writeQ = async (b, q, order) => {
    const qid = q.id || doc(tcol(testId, "questions")).id;
    b.set(doc(db, "tests", testId, "questions", qid), { text: q.text.trim(), options: q.options.map((o) => o.trim()), order });
    b.set(doc(db, "tests", testId, "keys", qid), { correct: q.correct });
  };
  function checkQ(q) {
    if (!q.text.trim()) return "Question text required";
    const opts = q.options.map((o) => o.trim());
    if (opts.length < 2 || opts.some((o) => !o)) return "Kam az kam 2 options chahiye aur khali option nahi hona chahiye";
    if (q.correct == null || q.correct >= opts.length) return "Correct answer select karein";
    return "";
  }
  async function readFile(file) {
    if (!file) return;
    task.run(async () => setParsed(parseMCQ(await fileToText(file))));
  }
  return (
    <>
      <div className="card">
        <h3>{f.id ? "Edit question" : "Add question manually"}</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            task.run(async () => {
              const err = checkQ(f);
              if (err) throw new Error(err);
              const b = writeBatch(db);
              await writeQ(b, f, f.id ? qs.find((q) => q.id === f.id)?.order || nextOrder() : nextOrder());
              await b.commit();
              setF(empty);
              await reload();
              task.setInfo("Question saved.");
            });
          }}
        >
          <label className="f">Question<textarea rows={2} required value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></label>
          {f.options.map((o, i) => (
            <div className="row" key={i}>
              <label><input type="radio" name="correct" checked={f.correct === i} onChange={() => setF({ ...f, correct: i })} /> {LETTERS[i]} (correct)</label>
              <input aria-label={`Option ${LETTERS[i]}`} value={o} onChange={(e) => setF({ ...f, options: f.options.map((x, j) => (j === i ? e.target.value : x)) })} />
              {f.options.length > 2 && (
                <button type="button" className="btn sec sm" onClick={() => setF({ ...f, options: f.options.filter((_, j) => j !== i), correct: f.correct === i ? 0 : f.correct > i ? f.correct - 1 : f.correct })}>✕</button>
              )}
            </div>
          ))}
          <div className="row">
            {f.options.length < 8 && <button type="button" className="btn sec sm" onClick={() => setF({ ...f, options: [...f.options, ""] })}>+ Option</button>}
            <button className="btn" disabled={task.busy}>{f.id ? "Update question" : "Add question"}</button>
            {f.id && <button type="button" className="btn sec" onClick={() => setF(empty)}>Cancel</button>}
          </div>
        </form>
      </div>
      <div className="card">
        <h3>Import from file / Notepad paste</h3>
        <p className="sub">
          Format: <code>1. Question?</code> phir <code>A) option</code> ... <code>D) option</code> phir <code>Answer: B</code>.
          .txt, .docx aur .pdf (text wali) support hain. Answer line se correct answer khud lag jata hai.
        </p>
        <input type="file" accept=".txt,.docx,.pdf,.md" aria-label="MCQ file" onChange={(e) => { readFile(e.target.files[0]); e.target.value = ""; }} />
        <label className="f">Ya yahan paste karein<textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} /></label>
        <button className="btn sec" disabled={!paste.trim()} onClick={() => setParsed(parseMCQ(paste))}>Preview pasted text</button>
        {parsed && (
          <>
            <p>
              {parsed.filter((q) => !q.problems.length).length} ready · {parsed.filter((q) => q.problems.length).length} need fixing.
              Jin me "Correct answer missing" hai unka answer yahin chun lein.
            </p>
            <div className="scroll import-preview">
              <table>
                <thead><tr><th>#</th><th>Question</th><th>Options</th><th>Correct</th><th>Issues</th></tr></thead>
                <tbody>
                  {parsed.map((q, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>{q.text}</td>
                      <td>{q.options.map((o, j) => <div key={j}>{LETTERS[j]}) {o}</div>)}</td>
                      <td>
                        <select aria-label={`Correct answer ${i + 1}`} value={q.correct ?? ""} onChange={(e) => setParsed(parsed.map((x, j) => {
                          if (j !== i) return x;
                          const y = { ...x, correct: e.target.value === "" ? null : Number(e.target.value) };
                          y.problems = x.problems.filter((p) => !p.startsWith("Correct answer") && !p.startsWith("Answer letter"));
                          if (y.correct == null) y.problems.push("Correct answer missing");
                          else if (y.correct >= y.options.length) y.problems.push("Answer letter has no matching option");
                          return y;
                        }))}>
                          <option value="">—</option>
                          {q.options.map((_, j) => <option key={j} value={j}>{LETTERS[j]}</option>)}
                        </select>
                      </td>
                      <td>{q.problems.join("; ") || "OK"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="btn"
              disabled={task.busy || !parsed.some((q) => !q.problems.length)}
              onClick={() =>
                task.run(async () => {
                  const good = parsed.filter((q) => !q.problems.length);
                  let order = nextOrder();
                  for (let i = 0; i < good.length; i += 200) {
                    const b = writeBatch(db);
                    for (const q of good.slice(i, i + 200)) await writeQ(b, { ...q, id: "" }, order++);
                    await b.commit();
                  }
                  setParsed(null);
                  setPaste("");
                  await reload();
                  task.setInfo(`${good.length} questions import ho gaye.`);
                })
              }
            >
              Import {parsed.filter((q) => !q.problems.length).length} valid questions
            </button>
          </>
        )}
      </div>
      <div className="card">
        <h3>Questions ({qs.length})</h3>
        <div className="scroll">
          <table>
            <thead><tr><th>#</th><th>Question</th><th>Answer</th><th>Action</th></tr></thead>
            <tbody>
              {qs.map((q, i) => (
                <tr key={q.id}>
                  <td>{i + 1}</td>
                  <td>{q.text}<br /><small>{q.options.map((o, j) => `${LETTERS[j]}) ${o}`).join("   ")}</small></td>
                  <td>{keys[q.id] != null ? LETTERS[keys[q.id]] : "—"}</td>
                  <td className="row">
                    <button className="btn sec sm" onClick={() => setF({ id: q.id, text: q.text, options: [...q.options], correct: keys[q.id] ?? 0 })}>Edit</button>
                    <button
                      className="btn red sm"
                      onClick={() =>
                        confirm("Delete this question?") &&
                        task.run(async () => {
                          const b = writeBatch(db);
                          b.delete(doc(db, "tests", testId, "questions", q.id));
                          b.delete(doc(db, "tests", testId, "keys", q.id));
                          await b.commit();
                          await reload();
                          task.setInfo("Question deleted.");
                        })
                      }
                    >Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Roster({ testId, t, task }) {
  const [count, setCount] = useState(null);
  const load = () => task.run(async () => setCount((await getDocs(tcol(testId, "roster"))).size));
  useEffect(() => {
    load();
  }, []);
  return (
    <div className="card">
      <h3>Roster (kon test de sakta hai)</h3>
      <p className="sub">
        Roster me wo students aate hain jo portal me pehle se hain (Settings me chuna hua Capstone / Batch / Campus / Slot ke mutabiq).
        Students need their name, roll number and private access code. Rebuilding replaces codes for all eligible students. Download and distribute the new codes privately; old codes stop working.
      </p>
      <p>Abhi roster me: <b>{count ?? "…"}</b> students</p>
      <button
        className="btn"
        disabled={task.busy}
        onClick={() =>
          task.run(async () => {
            const q = {};
            ["capstone", "batch", "campus", "slot"].forEach((k) => t[k] && (q[k] = t[k]));
            const rows = await allPages("students", "list", q);
            const seen = new Map();
            rows.forEach((r) => seen.set(rollOf(r), r));
            const items = [...seen.values()];
            const [old, attempts] = await Promise.all([getDocs(tcol(testId,"roster")),getDocs(tcol(testId,"attempts"))]);
            if(!attempts.empty) throw new Error("Cannot rebuild roster after attempts have started");
            const removed=old.docs.filter(d=>!seen.has(d.id));
            if(!confirm(`Build roster: ${items.length} eligible, ${removed.length} stale entries removed. All access codes will be regenerated.`))return;
            const credentials=[];
            // Codes are high-entropy bearer credentials; only their hash is stored.
            for(const r of items) credentials.push({roll:rollOf(r),name:r.name,code:randomSalt(),r});
            // Export before writes, so a partially interrupted rebuild can be diagnosed.
            download(`${testId}-private-access-codes.json`,credentials.map(({roll,name,code})=>({roll,name,code})));
            for(let i=0;i<credentials.length;i+=200) {
              const b=writeBatch(db);
              for(const {roll,name,code,r} of credentials.slice(i,i+200)) b.set(doc(db,"tests",testId,"roster",roll),{h:await rosterHash(testId,roll,name,code),accessCodeRequired:true,name,campusName:r.campusName||"",batchName:r.batchName||"",capstoneName:r.capstoneName||""});
              await b.commit();
            }
            for(let i=0;i<removed.length;i+=200){const b=writeBatch(db);removed.slice(i,i+200).forEach(d=>b.delete(d.ref));await b.commit();}
            await load();
            task.setInfo(`${items.length} roster entries saved; ${removed.length} stale removed. Keep the downloaded codes private.`);
          })
        }
      >
        Build / refresh roster from Students
      </button>
    </div>
  );
}

function Results({ testId, t, qs, keys, task }) {
  const [rows, setRows] = useState(null);
  const load = () =>
    task.run(async () => {
      const [a, r] = await Promise.all([getDocs(tcol(testId, "attempts")), getDocs(tcol(testId, "roster"))]);
      const roster = Object.fromEntries(r.docs.map((d) => [d.id, d.data()]));
      const marks = Number(t.marksPerQuestion) || 1;
      setRows(
        a.docs.map((d) => {
          const x = d.data();
          // Authoritative grading: answers (original option index) vs the secret keys.
          const correct = qs.filter((q) => keys[q.id] != null && x.answers?.[q.id] === keys[q.id]).length;
          const total = qs.length * marks,
            score = correct * marks,
            pct = total ? Math.round((score / total) * 100) : 0;
          return {
            roll: d.id,
            name: roster[d.id]?.name || x.nameEntered,
            batch: roster[d.id]?.batchName || "",
            answered: Object.keys(x.answers || {}).length,
            score,
            total,
            pct,
            result: pct >= t.passPercent ? "Pass" : "Fail",
            violations: x.violations || 0,
            state: x.submitted ? `Submitted (${x.finishReason || "manual"})` : Date.now() > (x.startedAt?.toMillis?.() || Date.now()) + t.durationMin * 60000 + 30000 ? "Expired · last saved answers" : "In progress",
            started: date(x.startedAt),
            submitted: date(x.submittedAt),
          };
        }).sort((p, q) => q.score - p.score),
      );
    });
  useEffect(() => {
    load();
  }, []);
  const csv = (rs) =>
    [Object.keys(rs[0]).join(","), ...rs.map((r) => Object.values(r).map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))].join("\r\n");
  return (
    <div className="card">
      <h3>Results</h3>
      <div className="row">
        <button className="btn sec" onClick={load} disabled={task.busy}>Refresh</button>
        <button className="btn" disabled={!rows?.length} onClick={() => download(`${t.title || "test"}-results.csv`, csv(rows), "text/csv;charset=utf-8")}>Export CSV</button>
      </div>
      <div className="scroll">
        <table>
          <thead><tr><th>Roll</th><th>Name</th><th>Batch</th><th>Answered</th><th>Score</th><th>%</th><th>Result</th><th>Violations</th><th>State</th><th>Action</th></tr></thead>
          <tbody>
            {(rows || []).map((r) => (
              <tr key={r.roll}>
                <td>{r.roll}</td><td>{r.name}</td><td>{r.batch}</td><td>{r.answered}/{qs.length}</td>
                <td>{r.score}/{r.total}</td><td>{r.pct}</td><td>{r.result}</td><td>{r.violations}</td><td>{r.state}</td>
                <td>
                  <button
                    className="btn red sm"
                    onClick={() =>
                      confirm(`${r.name} ka attempt delete karke dobara test dene ki ijazat dein?`) &&
                      task.run(async () => {
                        const at = await getDoc(doc(db, "tests", testId, "attempts", r.roll));
                        if (!at.exists()) throw new Error("Attempt no longer exists");
                        const b=writeBatch(db);
                        b.set(doc(tcol(testId,"attemptArchive")),{...at.data(),roll:r.roll,archivedAt:serverTimestamp(),reason:"Retake authorized"});
                        if(at.data().uid)b.delete(doc(db,"tests",testId,"sessions",at.data().uid));
                        b.delete(at.ref); await b.commit();
                        await load();
                      })
                    }
                  >Allow retake</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows && !rows.length && <p className="empty">Abhi kisi ne test nahi diya.</p>}
    </div>
  );
}
