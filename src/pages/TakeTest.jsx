// Student exam page: #take?t=TESTID. No portal login; the student signs in anonymously
// through a SEPARATE Firebase app so the normal portal auth/profile flow is untouched.
import { useEffect, useRef, useState } from "react";
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, signInAnonymously, connectAuthEmulator } from "firebase/auth";
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  collection,
  writeBatch,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import { firebaseConfig } from "../firebase";
import { shuffled, LETTERS } from "../mcq-parser";
import { rosterHash, mmss } from "../test-utils";

let cached;
function studentFb() {
  if (cached) return cached;
  const app = getApps().find((a) => a.name === "student") ? getApp("student") : initializeApp(firebaseConfig, "student");
  const auth = getAuth(app),
    db = getFirestore(app);
  if (import.meta.env.VITE_USE_EMULATORS === "true") {
    try {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
      connectFirestoreEmulator(db, "127.0.0.1", 8080);
    } catch {}
  }
  return (cached = { auth, db });
}
const fsActive = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
async function goFullscreen() {
  const el = document.documentElement;
  try {
    await (el.requestFullscreen?.() || el.webkitRequestFullscreen?.());
  } catch {}
}

export default function TakeTest({ testId }) {
  const [stage, setStage] = useState("loading"), // loading | login | running | done | error
    [err, setErr] = useState(""),
    [test, setTest] = useState(null),
    [form, setForm] = useState({ name: "", roll: "", code: "" }),
    [busy, setBusy] = useState(false),
    [session, setSession] = useState(null), // { attempt, questions, deadline, skew }
    [result, setResult] = useState(null);
  const fb = useRef(null);
  useEffect(() => {
    (async () => {
      try {
        if (!testId) throw new Error("Test link galat hai.");
        fb.current = studentFb();
        if (!fb.current.auth.currentUser) await signInAnonymously(fb.current.auth);
        const s = await getDoc(doc(fb.current.db, "tests", testId));
        if (!s.exists()) throw new Error("Ye test available nahi hai ya abhi publish nahi hua.");
        setTest({ id: s.id, ...s.data() });
        setStage("login");
      } catch (e) {
        setErr(
          e.code === "auth/operation-not-allowed" || e.code === "auth/admin-restricted-operation"
            ? "Firebase me Anonymous sign-in enable nahi hai (Authentication → Sign-in method → Anonymous)."
            : e.code === "permission-denied"
              ? "Ye test available nahi hai ya abhi publish nahi hua."
              : e.message,
        );
        setStage("error");
      }
    })();
  }, [testId]);

  async function begin(e) {
    e.preventDefault();
    setErr("");
    const roll = form.roll.trim(),
      name = form.name.trim();
    if (!name || !/^[A-Za-z0-9_-]{1,128}$/.test(roll)) return setErr("Name aur sahi Roll Number likhein.");
    if(test.requiresAccessCode && !/^[a-f0-9]{24}$/i.test(form.code.trim())) return setErr("Enter your private exam access code.");
    const now = Date.now(),
      st = test.startAt?.toMillis?.(),
      en = test.endAt?.toMillis?.();
    if (st && now < st) return setErr("Test abhi shuru nahi hua: " + new Date(st).toLocaleString());
    if (en && now > en) return setErr("Test ka waqt khatam ho chuka hai.");
    // Must happen inside the click so the browser allows it.
    await goFullscreen();
    setBusy(true);
    try {
      const { db, auth } = fb.current,
        uid = auth.currentUser.uid,
        aref = doc(db, "tests", test.id, "attempts", roll);
      let existing = null;
      try {
        const s = await getDocFromServer(aref);
        if (s.exists()) existing = s.data();
      } catch (e2) {
        if (e2.code === "permission-denied")
          throw new Error("Is Roll Number se test pehle hi start/complete ho chuka hai (shayad kisi aur device se). Admin se rabta karein.");
        throw e2;
      }
      let attempt;
      if (existing) {
        if (existing.submitted) {
          setResult({ already: true });
          return setStage("done");
        }
        attempt = existing;
      } else {
        const qIds = test.qIds || [];
        if (!qIds.length) throw new Error("Is test me abhi questions nahi hain.");
        const qOrder = test.shuffleQuestions ? shuffled(qIds) : qIds;
        const optOrder = Object.fromEntries(
          qIds.map((id) => {
            const idx = [...Array(test.qMeta[id]).keys()];
            return [id, test.shuffleOptions ? shuffled(idx) : idx];
          }),
        );
        const b = writeBatch(db);
        b.set(aref, {
          uid,
          roll,
          nameEntered: name,
          nameHash: await rosterHash(test.id, roll, name, test.requiresAccessCode ? form.code.trim().toLowerCase() : ""),
          startedAt: serverTimestamp(),
          submitted: false,
          answers: {},
          qOrder,
          optOrder,
          violations: 0,
        });
        const sref = doc(db, "tests", test.id, "sessions", uid);
        if (!(await getDoc(sref)).exists()) b.set(sref, { roll });
        try {
          await b.commit();
        } catch (e3) {
          throw e3.code === "permission-denied"
            ? new Error("Name ya Roll Number hamare record se match nahi hua, ya test abhi open nahi hai. Dobara check karein.")
            : e3;
        }
        attempt = (await getDocFromServer(aref)).data();
      }
      const qDocs = await Promise.all((test.qIds || []).map(id=>getDocFromServer(doc(db,"tests",test.id,"questions",id))));
      const questions = Object.fromEntries(qDocs.filter(d=>d.exists()).map(d=>[d.id,{id:d.id,...d.data()}]));
      if(!test.qIds?.every(id=>questions[id])) throw new Error("Exam questions are unavailable or legacy security remediation is required. Contact admin.");
      const started = attempt.startedAt.toMillis();
      setSession({
        attempt,
        roll,
        questions,
        deadline: started + test.durationMin * 60000,
        // Local clock vs server clock, measured when the attempt was created.
        skew: existing ? 0 : Date.now() - started,
      });
      setStage("running");
    } catch (e4) {
      setErr(e4.message);
    } finally {
      setBusy(false);
    }
  }

  if (stage === "loading") return <Shell><p role="status">Loading…</p></Shell>;
  if (stage === "error") return <Shell><h2>Test open nahi ho saka</h2><p className="err">{err}</p></Shell>;
  if (stage === "done")
    return (
      <Shell>
        <h2>{result?.already ? "Test pehle hi submit ho chuka hai" : "Test submit ho gaya ✔"}</h2>
        {result?.score != null && (
          <p className="exam-score">
            Aapka score: <b>{result.score}</b> / {result.total} ({result.pct}%)
          </p>
        )}
        {!result?.already && result?.score == null && <p>Aapke answers jama ho gaye hain. Result admin share karega.</p>}
        {result?.note && <p className="sub">{result.note}</p>}
        <p>Ab aap ye window band kar sakte hain.</p>
      </Shell>
    );
  if (stage === "running")
    return (
      <Runner
        fb={fb.current}
        test={test}
        session={session}
        onDone={(r) => {
          if (fsActive()) (document.exitFullscreen?.() || document.webkitExitFullscreen?.())?.catch?.(() => {});
          setResult(r);
          setStage("done");
        }}
      />
    );
  return (
    <Shell>
      <h2>{test.title}</h2>
      <p>
        Questions: <b>{test.total}</b> · Time: <b>{test.durationMin} minutes</b> · Total marks: <b>{test.total * test.marksPerQuestion}</b>
      </p>
      {test.instructions && <p style={{ whiteSpace: "pre-wrap" }}>{test.instructions}</p>}
      <ul className="exam-rules">
        <li>Test fullscreen me chalega. Fullscreen se bahar jana, tab/window badalna, copy-paste ya right-click violation count hota hai.</li>
        {test.maxViolations > 0 && <li><b>{test.maxViolations}</b> violations par test khud submit ho jayega.</li>}
        <li>Timer khatam hote hi test auto-submit ho jayega. Page refresh karne se timer ruk nahi jata.</li>
      </ul>
      <form onSubmit={begin}>
        <label className="f">Name (jaisa college record me hai)<input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="off" /></label>
        <label className="f">Roll Number<input required maxLength={128} value={form.roll} onChange={(e) => setForm({ ...form, roll: e.target.value })} autoComplete="off" /></label>
        {test.requiresAccessCode && <label className="f">Private access code<input required type="password" autoComplete="off" maxLength={24} value={form.code} onChange={e=>setForm({...form,code:e.target.value})}/></label>}
        {err && <div className="toast err" role="alert">{err}</div>}
        <button className="btn big" disabled={busy}>{busy ? "Please wait…" : "Start test"}</button>
      </form>
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <div className="exam-shell">
      <div className="card exam-card">{children}</div>
    </div>
  );
}

function Runner({ fb, test, session, onDone }) {
  const { db } = fb;
  const aref = doc(db, "tests", test.id, "attempts", session.roll);
  const order = session.attempt.qOrder.filter((id) => session.questions[id]);
  const [answers, setAnswers] = useState(session.attempt.answers || {}),
    [i, setI] = useState(0),
    [left, setLeft] = useState(session.deadline - (Date.now() - session.skew)),
    [viol, setViol] = useState(session.attempt.violations || 0),
    [blocked, setBlocked] = useState(!fsActive() && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)),
    [warn, setWarn] = useState(""),
    [confirm, setConfirm] = useState(false),
    [saving, setSaving] = useState(false),
    [saveError,setSaveError] = useState(""),
    [savedAnswers,setSavedAnswers] = useState(JSON.stringify(session.attempt.answers || {})),
    [retry,setRetry] = useState(0);
  const ref = useRef({ answers, viol, log: session.attempt.violationLog || [], last: 0, done: false });
  ref.current.answers = answers;
  const submit = async (reason) => {
    if (ref.current.done) return;
    ref.current.done = true;
    setSaving(true);
    const a = ref.current.answers;
    const payload = {
      answers: a,
      violations: ref.current.viol,
      violationLog: ref.current.log.slice(-30),
      submitted: true,
      submittedAt: serverTimestamp(),
      finishReason: reason,
    };
    for(let attempt=0;attempt<3;attempt++){
      try {await updateDoc(aref,payload);onDone({});return;}
      catch(e){
        if(e.code==="permission-denied") {setSaveError("Submission not acknowledged (deadline or permissions). Contact admin; only server-saved answers are available.");break;}
        setSaveError("Submission not acknowledged. Check connection and retry.");
        await new Promise(r=>setTimeout(r,1000*(attempt+1)));
      }
    }
    ref.current.done=false; ref.current.autoFailed=true;setSaving(false);setConfirm(false);
  };
  const violation = (why) => {
    const r = ref.current,
      now = Date.now();
    if (r.done || now - r.last < 1500) return;
    r.last = now;
    r.viol += 1;
    r.log.push({ t: now, why });
    setViol(r.viol);
    setWarn(`Warning: ${why}${test.maxViolations ? ` (${r.viol}/${test.maxViolations})` : ""}`);
    updateDoc(aref, { violations: r.viol, violationLog: r.log.slice(-30) }).catch(() => {});
    if (test.maxViolations > 0 && r.viol >= test.maxViolations) submit("violations");
  };
  // Timer
  useEffect(() => {
    const t = setInterval(() => {
      const l = session.deadline - (Date.now() - session.skew);
      setLeft(l);
      if (l <= 0 && !ref.current.autoFailed) submit("time");
    }, 500);
    return () => clearInterval(t);
  }, []);
  // Autosave answers
  useEffect(() => {
    const t = setTimeout(() => {
      if (ref.current.done) return;
      setSaving(true);
      updateDoc(aref, { answers }).then(()=>{setSavedAnswers(JSON.stringify(answers));setSaveError("");}).catch(e=>setSaveError("Answers not saved: "+e.message)).finally(() => setSaving(false));
    }, 2500);
    return () => clearTimeout(t);
  }, [answers,retry]);
  // Screen blocking + anti-cheat
  useEffect(() => {
    const stop = (e) => e.preventDefault();
    const onVis = () => {
      if (document.hidden) {
        violation("Tab/window badla gaya");
        setBlocked(true);
      }
    };
    const onBlur = () => {
      violation("Window se focus hata");
      setBlocked(true);
    };
    const onFs = () => {
      if (!fsActive()) {
        violation("Fullscreen se bahar nikle");
        setBlocked(true);
      }
    };
    const onKey = (e) => {
      const k = e.key?.toLowerCase();
      if (
        e.key === "F12" ||
        e.key === "PrintScreen" ||
        (e.ctrlKey && ["u", "s", "p", "c", "x", "v", "a"].includes(k)) ||
        (e.ctrlKey && e.shiftKey && ["i", "j", "c"].includes(k)) ||
        (e.metaKey && ["c", "x", "v", "p", "s"].includes(k))
      ) {
        e.preventDefault();
        if (e.key === "PrintScreen") navigator.clipboard?.writeText("").catch(() => {});
        violation("Blocked shortcut: " + (e.key === "PrintScreen" ? "PrintScreen" : (e.ctrlKey ? "Ctrl+" : e.metaKey ? "Cmd+" : "") + e.key));
      }
    };
    const beforeUnload = (e) => {
      if (!ref.current.done) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    ["copy", "cut", "paste", "contextmenu", "dragstart", "selectstart"].forEach((n) => document.addEventListener(n, stop));
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("webkitfullscreenchange", onFs);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      ["copy", "cut", "paste", "contextmenu", "dragstart", "selectstart"].forEach((n) => document.removeEventListener(n, stop));
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("webkitfullscreenchange", onFs);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, []);
  const qid = order[i],
    q = session.questions[qid],
    opts = session.attempt.optOrder[qid] || [];
  const answered = order.filter((id) => answers[id] != null).length;
  return (
    <div className="exam-run" onContextMenu={(e) => e.preventDefault()}>
      <header className="exam-top">
        <b>{test.title}</b>
        <span>Answered {answered}/{order.length}</span>
        <span className={`exam-timer ${left < 300000 ? "low" : ""}`} role="timer">⏱ {mmss(left)}</span>
        {test.maxViolations > 0 && <span>Violations {viol}/{test.maxViolations}</span>}
        <small>{saveError ? "Not saved" : saving ? "Saving…" : savedAnswers === JSON.stringify(answers) ? "Saved" : "Unsaved changes"}</small>
      </header>
      {saveError && <div className="toast err" role="alert">{saveError} <button className="btn sec sm" onClick={()=>setRetry(n=>n+1)}>Retry save</button> <button className="btn sec sm" onClick={()=>submit("manual")}>Retry submit</button></div>}
      {warn && <div className="toast err" role="alert" onClick={() => setWarn("")}>{warn}</div>}
      <main className="exam-body">
        <p className="exam-q"><b>Q{i + 1}.</b> {q.text}</p>
        {opts.map((orig, di) => (
          <label key={orig} className={`exam-opt ${answers[qid] === orig ? "on" : ""}`}>
            <input type="radio" name={qid} disabled={left <= 0 || ref.current.done} checked={answers[qid] === orig} onChange={() => setAnswers({ ...answers, [qid]: orig })} />
            <b>{LETTERS[di]}.</b> {q.options[orig]}
          </label>
        ))}
        <div className="row">
          <button className="btn sec" disabled={i === 0} onClick={() => setI(i - 1)}>← Previous</button>
          <button className="btn sec" disabled={left <= 0 || ref.current.done || answers[qid] == null} onClick={() => { const a = { ...answers }; delete a[qid]; setAnswers(a); }}>Clear answer</button>
          {i < order.length - 1 ? <button className="btn" onClick={() => setI(i + 1)}>Next →</button> : <button className="btn" onClick={() => setConfirm(true)}>Finish</button>}
        </div>
        <div className="exam-nav" aria-label="Question navigator">
          {order.map((id, n) => (
            <button key={id} className={`${n === i ? "cur" : ""} ${answers[id] != null ? "ans" : ""}`} onClick={() => setI(n)} aria-label={`Question ${n + 1}`}>{n + 1}</button>
          ))}
        </div>
        <button className="btn red" onClick={() => setConfirm(true)}>Submit test</button>
      </main>
      {confirm && (
        <div className="exam-block" role="dialog" aria-modal="true">
          <div className="card exam-card">
            <h3>Submit karna chahte hain?</h3>
            <p>{answered} / {order.length} questions attempt hue hain. Submit ke baad badlav nahi hoga.</p>
            <div className="row">
              <button className="btn" onClick={() => submit("manual")}>Yes, submit</button>
              <button className="btn sec" onClick={() => setConfirm(false)}>Wapas jayein</button>
            </div>
          </div>
        </div>
      )}
      {blocked && !ref.current.done && (
        <div className="exam-block" role="alertdialog" aria-modal="true">
          <div className="card exam-card">
            <h3>Test screen blocked</h3>
            <p>Test fullscreen me hi jari rakh sakte hain. Timer chalta rahega.</p>
            <button
              className="btn big"
              onClick={async () => {
                await goFullscreen();
                setBlocked(false);
              }}
            >
              Return to fullscreen & continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
