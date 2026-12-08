import { useEffect, useRef, useState } from "react";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import {
  Users as UsersIcon,
  Clock,
  CircleCheck,
  CircleX,
  UserX,
  ClipboardCheck,
  BadgeCheck,
  Trophy,
  Medal,
  PieChart,
  Building2,
  TrendingUp,
  Zap,
  RefreshCw,
  Camera,
  Trash2,
  Eye,
  Pencil,
  RotateCcw,
} from "../icons";
import { auth, api } from "../firebase";
import {
  ErrorBox,
  Field,
  Select,
  Modal,
  Badge,
  usePage,
  Pager,
  PageState,
  message,
  date,
  download,
  allPages,
} from "../ui";
import Tests from "./Tests";
import { DEFAULT_CAPSTONES, LEGACY_CAPSTONE, RESULT_FILTERS, resultParams, routeTo, rollOf } from "../capstone";
const blank = {
  absent: false,
  noProject: false,
  viva: "",
  project: "",
  feedback: "",
};
function useTask() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [info, setInfo] = useState("");
  return {
    error,
    busy,
    info,
    setError,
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
function Feedback({ task }) {
  return (
    <>
      <ErrorBox error={task.error} />
      {task.info && (
        <div className="toast ok" role="status">
          {task.info}
        </div>
      )}
      {task.busy && <p role="status">Working…</p>}
    </>
  );
}
const COL = { pass: "#8ec745", fail: "#d9534f", absent: "#8a8587", pending: "#cc991d" };
const STAT_META = {
  total: [UsersIcon, "c1", "Student records"],
  present: [CircleCheck, "c5", "Present"],
  pending: [Clock, "c3", "Pending"],
  pass: [CircleCheck, "c5", "Pass"],
  fail: [CircleX, "c6", "Fail"],
  absent: [UserX, "c4", "Absent"],
  checked: [ClipboardCheck, "c1", "Checked by me"],
};
// Where each dashboard card leads: the Students page with matching filters.
const STAT_RESULT = { present: "Evaluated", pending: "Pending", pass: "Pass", fail: "Fail", absent: "Absent" };
function Stats({ data, onOpen }) {
  return (
    <div className="grid g6">
      {Object.keys(STAT_META)
        .filter((k) => data[k] !== undefined)
        .map((k) => {
          const [Icon, c, label] = STAT_META[k];
          const body = (
            <>
              <div className={`ic ${c}`}>
                <Icon size={22} aria-hidden="true" />
              </div>
              <div>
                <b>{data[k]}</b>
                <small>{label}</small>
              </div>
            </>
          );
          return onOpen ? (
            <button className="stat" key={k} onClick={() => onOpen(k)} title={`Show ${label}`}>
              {body}
            </button>
          ) : (
            <div className="stat" key={k}>
              {body}
            </div>
          );
        })}
    </div>
  );
}
// Loads the catalog once (campus / slot / batch / capstone) for filters.
function useCatalog() {
  const [catalog, setCatalog] = useState([]);
  const [error,setError] = useState("");
  useEffect(() => {
    let alive = true;
    allPages("catalog")
      .then((r) => alive && setCatalog(r))
      .catch(e => alive && setError(message(e)));
    return () => {
      alive = false;
    };
  }, []);
  const of = (kind, all = false) =>
    catalog.filter((c) => c.kind === kind && (all || c.active)).sort((x, y) => String(x.name).localeCompare(String(y.name), undefined, { numeric: true }));
  return { catalog, of, error };
}
function Donut({ parts }) {
  const total = parts.reduce((s, p) => s + p.value, 0),
    R = 52,
    C = 2 * Math.PI * R;
  let off = 0;
  return (
    <div className="donut-wrap">
      <svg
        viewBox="0 0 140 140"
        className="donut"
        role="img"
        aria-label="Result distribution"
      >
        <circle cx="70" cy="70" r={R} fill="none" stroke="var(--bd)" strokeWidth="18" />
        {total > 0 &&
          parts
            .filter((p) => p.value > 0)
            .map((p) => {
              const len = (C * p.value) / total,
                el = (
                  <circle
                    key={p.label}
                    cx="70"
                    cy="70"
                    r={R}
                    fill="none"
                    stroke={p.color}
                    strokeWidth="18"
                    strokeDasharray={`${len} ${C - len}`}
                    strokeDashoffset={-off}
                    transform="rotate(-90 70 70)"
                  />
                );
              off += len;
              return el;
            })}
        <text x="70" y="68" textAnchor="middle" className="donut-n">
          {total}
        </text>
        <text x="70" y="86" textAnchor="middle" className="donut-s">
          students
        </text>
      </svg>
      <ul className="legend">
        {parts.map((p) => (
          <li key={p.label}>
            <i style={{ background: p.color }} />
            {p.label} <b>{p.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
function CampusBars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div className="hbar" key={r.name}>
          <span className="hl">{r.name}</span>
          <div
            className="hstack"
            title={`Pass ${r.pass} · Fail ${r.fail} · Absent ${r.absent} · Pending ${r.pending}`}
          >
            {[
              ["pass", r.pass],
              ["fail", r.fail],
              ["absent", r.absent],
              ["pending", r.pending],
            ].map(([k, v]) => (
              <i key={k} style={{ width: `${(100 * v) / max}%`, background: COL[k] }} />
            ))}
          </div>
          <b>{r.total}</b>
        </div>
      ))}
    </div>
  );
}
function TrainerBars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.checked));
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div className="hbar" key={r.name}>
          <span className="hl">{r.name}</span>
          <div className="hstack">
            <i style={{ width: `${(100 * r.checked) / max}%`, background: COL.pending }} />
          </div>
          <b>{r.checked}</b>
        </div>
      ))}
    </div>
  );
}
const MEDAL = ["#f5b301", "#a7b0b9", "#c77d3a"];
function Winners({ top, error, settings }) {
  if (error)
    return (
      <p className="sub">
        Top performers load nahi huay ({error}). Firestore indexes deploy karein:{" "}
        <code>firebase deploy --only firestore:indexes</code>
      </p>
    );
  if (!top.length) return <p className="sub">Abhi koi evaluation nahi hui.</p>;
  return (
    <div className="winners">
      {top.map((s, i) => (
        <div className={`winner w${i + 1}`} key={s.id}>
          <div className="wrank" style={{ background: MEDAL[i] }}>
            {i === 0 ? <Trophy size={20} aria-hidden="true" /> : <Medal size={20} aria-hidden="true" />}
            <span>#{i + 1}</span>
          </div>
          <h4>{s.name}</h4>
          <p className="sub">Roll {rollOf(s)}</p>
          <div className="wscore">
            {s.total}
            <small> / {(s.grading?.vivaMax ?? settings?.vivaMax ?? 30) + (s.grading?.projectMax ?? settings?.projectMax ?? 70)}</small>
          </div>
          <dl>
            <div><dt>Viva</dt><dd>{s.viva}</dd></div>
            <div><dt>Project</dt><dd>{s.project}</dd></div>
            <div><dt>Campus</dt><dd>{s.campusName || s.campus}</dd></div>
            <div><dt>Batch</dt><dd>{s.batchName || s.batch}</dd></div>
            <div><dt>Trainer</dt><dd>{s.trainer}</dd></div>
            <div><dt>Checked by</dt><dd>{s.evaluatedBy || "—"}</dd></div>
          </dl>
        </div>
      ))}
    </div>
  );
}
function Dashboard({ profile, navigate, settings }) {
  const task = useTask(),
    admin = profile.role === "admin",
    [stats, setStats] = useState(null),
    [cap, setCap] = useState(() => localStorage.getItem("dashCapstone") ?? LEGACY_CAPSTONE),
    [batch, setBatch] = useState(() => localStorage.getItem("dashBatch") || ""),
    [campus,setCampus] = useState(() => localStorage.getItem("dashCampus") || ""),
    [slot,setSlot] = useState(() => localStorage.getItem("dashSlot") || ""),
    [trainer,setTrainer] = useState(() => localStorage.getItem("dashTrainer") || ""),
    [trainers,setTrainers] = useState([]),
    cat = useCatalog();
  const request = useRef(0);
  const load = () => { const token=++request.current; setStats(null); return task.run(async () => { const data=await api("stats", {capstone:cap,batch,campus,slot,trainerUid:trainer}); if(token===request.current) setStats(data); }); };
  useEffect(() => { if(admin) allPages("users").then(rows=>setTrainers(rows.filter(u=>u.role==="trainer" && u.active))).catch(e=>task.setError(message(e))); },[admin]);
  useEffect(() => {
    localStorage.setItem("dashCapstone", cap);
    localStorage.setItem("dashBatch", batch);
    localStorage.setItem("dashCampus",campus); localStorage.setItem("dashSlot",slot); localStorage.setItem("dashTrainer",trainer);
    load();
    return () => { request.current++; };
  }, [cap, batch,campus,slot,trainer]);
  const open = (k) =>
    k === "checked"
      ? navigate("evaluations")
      : navigate(routeTo("students", { capstone: cap || "all", batch, campus, slot, trainer, result: STAT_RESULT[k] || "" }));
  return (
    <>
      <div className="hero">
        <small>EXAMINATION WORKSPACE</small>
        <h2>Welcome, {profile.name}</h2>
        <p>
          {profile.role === "trainer"
            ? "All students, your evaluations and notices in one place. You can evaluate any student."
            : "Manage access, track progress and keep evaluations consistent."}
        </p>
        <button className="btn" onClick={() => open("total")}>
          View students →
        </button>
      </div>
      <div className="card">
        <div className="filters">
          <Select label="Capstone" value={cap} onChange={(e) => setCap(e.target.value)}>
            <option value="">All capstones</option>
            {cat.of("capstone", true).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select label="Batch" value={batch} onChange={(e) => setBatch(e.target.value)}>
            <option value="">All batches</option>
            {cat.of("batch", true).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select label="Campus" value={campus} onChange={e=>setCampus(e.target.value)}><option value="">All campuses</option>{cat.of("campus",true).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select label="Slot" value={slot} onChange={e=>setSlot(e.target.value)}><option value="">All slots</option>{cat.of("slot",true).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          {admin && <Select label="Trainer" value={trainer} onChange={e=>setTrainer(e.target.value)}><option value="">All trainers</option>{trainers.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</Select>}
        </div>
        {!cap && <p className="sub">All months counts evaluation records, not unique students.</p>}
        {cat.error && <p role="alert">Catalog: {cat.error}</p>}
        <small>Present = evaluated (Pass + Fail). </small>
        <small>Cards par click karein: Students page usi filter ke saath khulega.</small>
      </div>
      <Feedback task={task} />
      {stats && <Stats data={stats} onOpen={open} />}
      {stats && (
        <div className="grid g2">
          <div className="card">
            <h3><PieChart size={18} aria-hidden="true" /> Result distribution</h3>
            <Donut
              parts={[
                { label: "Pass", value: stats.pass, color: COL.pass },
                { label: "Fail", value: stats.fail, color: COL.fail },
                { label: "Absent", value: stats.absent, color: COL.absent },
                { label: "Pending", value: stats.pending, color: COL.pending },
              ]}
            />
          </div>
          {admin ? (
            <div className="card">
              <h3><Building2 size={18} aria-hidden="true" /> Campus-wise</h3>
              {stats.campusError ? <p role="alert">{stats.campusError}</p> : stats.campuses?.length ? (
                <>
                  <CampusBars rows={stats.campuses} />
                  <ul className="legend row-legend">
                    {Object.entries(COL).map(([k, c]) => (
                      <li key={k}><i style={{ background: c }} />{k}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="sub">Campus add karein, phir yahan chart dikhega.</p>
              )}
            </div>
          ) : (
            <div className="card">
              <h3><Zap size={18} aria-hidden="true" /> Quick actions</h3>
              <div className="quick">
                <button className="btn" onClick={() => navigate("mark")}><ClipboardCheck size={18} aria-hidden="true" /> Mark a student</button>
                <button className="btn sec" onClick={() => navigate("students")}><UsersIcon size={18} aria-hidden="true" /> All students</button>
                <button className="btn sec" onClick={() => navigate("evaluations")}><BadgeCheck size={18} aria-hidden="true" /> My evaluations</button>
              </div>
            </div>
          )}
        </div>
      )}
      {stats && admin && (
        <div className="card">
          <h3><TrendingUp size={18} aria-hidden="true" /> Trainer-wise evaluations checked</h3>
          {stats.trainerError ? <p role="alert">{stats.trainerError}</p> : stats.trainers?.length ? <TrainerBars rows={stats.trainers} /> : <p className="sub">Abhi koi trainer evaluation nahi hui.</p>}
        </div>
      )}
      {stats && (
        <div className="card">
          <h3><Trophy size={18} aria-hidden="true" /> Top 3 performers</h3>
          <Winners top={stats.top || []} error={stats.topError} settings={settings} />
        </div>
      )}
      <div className="card">
        <h3>Evaluation progress</h3>
        <div className="bar">
          <i
            style={{
              width: stats?.total
                ? `${(100 * (stats.total - stats.pending)) / stats.total}%`
                : "0%",
            }}
          />
        </div>
        <p>
          {stats
            ? `${stats.total - stats.pending} of ${stats.total} completed`
            : "Loading totals…"}
        </p>
        <button className="btn sec" disabled={task.busy} onClick={load}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh totals
        </button>
      </div>
    </>
  );
}
function toAvatar(file) {
  return new Promise((res, rej) => {
    if (!/^image\//.test(file.type)) return rej(new Error("Please choose an image file"));
    const img = new Image(),
      url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const S = 256,
        c = document.createElement("canvas");
      c.width = c.height = S;
      const x = c.getContext("2d"),
        m = Math.min(img.width, img.height);
      x.fillStyle = "#fff";
      x.fillRect(0, 0, S, S);
      x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S);
      let q = 0.85,
        d = c.toDataURL("image/jpeg", q);
      while (d.length > 70000 && q > 0.4) {
        q -= 0.1;
        d = c.toDataURL("image/jpeg", q);
      }
      res(d);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error("Could not read this image"));
    };
    img.src = url;
  });
}
function Profile({ profile, avatar, setAvatar }) {
  const task = useTask(),
    [name, setName] = useState(profile.name || ""),
    [old, setOld] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState("");
  return (
    <div className="grid g2">
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          task.run(async () => {
            await api("profile", { name });
            task.setInfo("Profile updated.");
          });
        }}
      >
        <h3>My Profile</h3>
        <div className="avatar-row">
          {avatar ? (
            <img className="avatar-lg" src={avatar} alt="Profile" />
          ) : (
            <div className="avatar-lg ph">{profile.name?.[0] || "U"}</div>
          )}
          <div className="avatar-actions">
            <label className="btn sec sm">
              <Camera size={16} aria-hidden="true" /> {avatar ? "Change photo" : "Upload photo"}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files[0];
                  e.target.value = "";
                  if (f)
                    task.run(async () => {
                      const d = await toAvatar(f);
                      await api("saveAvatar", { data: d });
                      setAvatar?.(d);
                      task.setInfo("Profile photo updated.");
                    });
                }}
              />
            </label>
            {avatar && (
              <button
                type="button"
                className="btn red sm"
                onClick={() =>
                  task.run(async () => {
                    await api("saveAvatar", { data: null });
                    setAvatar?.(null);
                    task.setInfo("Profile photo removed.");
                  })
                }
              >
                <Trash2 size={16} aria-hidden="true" /> Remove
              </button>
            )}
            <small>Photo automatically square-crop hoti hai.</small>
          </div>
        </div>
        <p>{profile.email}</p>
        <Field
          label="Display name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={100}
        />
        <button className="btn" disabled={task.busy}>
          Save profile
        </button>
        <Feedback task={task} />
      </form>
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          task.run(async () => {
            if (password !== confirm) throw new Error("Passwords do not match");
            await reauthenticateWithCredential(
              auth.currentUser,
              EmailAuthProvider.credential(profile.email, old),
            );
            await updatePassword(auth.currentUser, password);
            setOld("");
            setPassword("");
            setConfirm("");
            task.setInfo("Password changed.");
          });
        }}
      >
        <h3>Change Password</h3>
        <Field
          label="Current password"
          type="password"
          required
          autoComplete="current-password"
          value={old}
          onChange={(e) => setOld(e.target.value)}
        />
        <Field
          label="New password"
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Field
          label="Confirm new password"
          type="password"
          required
          minLength={10}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <button className="btn" disabled={task.busy}>
          Change password
        </button>
      </form>
    </div>
  );
}
function MarkForm({ student, settings, admin, onSaved, onCancel }) {
  const [f, setF] = useState(
      admin
        ? {
            absent: student.status === "Absent",
            noProject: !!student.projectNotSubmitted,
            viva: student.viva ?? "",
            project: student.project ?? "",
            feedback: student.feedback || "",
          }
        : blank,
    ),
    [confirm, setConfirm] = useState(false),
    [reason, setReason] = useState("");
  const task = useTask();
  const viva = f.absent ? 0 : Number(f.viva),
    project = f.absent || f.noProject ? 0 : Number(f.project),
    total = viva + project,
    result = f.absent
      ? "Absent"
      : total >= settings.passTotal
        ? "Pass"
        : "Fail";
  function review(e) {
    e.preventDefault();
    task.setError("");
    if (
      (!f.absent &&
        (f.viva === "" ||
          !Number.isInteger(viva) ||
          viva < 0 ||
          viva > settings.vivaMax)) ||
      (!f.absent &&
        !f.noProject &&
        (f.project === "" ||
          !Number.isInteger(project) ||
          project < 0 ||
          project > settings.projectMax)) ||
      total > 100
    )
      return task.setError(
        "Enter valid whole-number marks within the configured maximum.",
      );
    setConfirm(true);
  }
  async function save() {
    await task.run(async () => {
      const send = (version) =>
        api(admin ? "editMarks" : "mark", {
          id: student.id,
          version,
          settingsVersion: settings.version || 0,
          ...f,
          viva,
          project,
          reason,
        });
      try {
        await send(student.version || 0);
      } catch (e) {
        // The row on screen was older than the database (e.g. an admin used bulk edit
        // meanwhile). For a trainer marking a still-Pending student that is safe to retry once.
        if (admin || e?.code !== "aborted" || !String(e.message).startsWith("Record changed")) throw e;
        const fresh = await api("getStudent", { id: rollOf(student), capstone: student.capstone });
        if (fresh.status !== "Pending") throw new Error("Ye student pehle hi evaluate ho chuka hai. List refresh karein.");
        await send(fresh.version || 0);
      }
      setConfirm(false);
      onSaved();
    });
  }
  return (
    <form onSubmit={review}>
      <div className="row">
        <label className="chk">
          <input
            type="checkbox"
            checked={f.absent}
            onChange={(e) => setF({ ...f, absent: e.target.checked })}
          />
          Absent
        </label>
        <label className="chk">
          <input
            type="checkbox"
            disabled={f.absent}
            checked={f.noProject}
            onChange={(e) => setF({ ...f, noProject: e.target.checked })}
          />
          Project not submitted
        </label>
      </div>
      {!f.absent && (
        <div className="fg">
          <Field
            label={`Viva / ${settings.vivaMax}`}
            type="number"
            min={0}
            max={settings.vivaMax}
            step={1}
            required
            value={f.viva}
            onChange={(e) => setF({ ...f, viva: e.target.value })}
          />
          {!f.noProject && (
            <Field
              label={`Project / ${settings.projectMax}`}
              type="number"
              min={0}
              max={settings.projectMax}
              step={1}
              required
              value={f.project}
              onChange={(e) => setF({ ...f, project: e.target.value })}
            />
          )}
        </div>
      )}
      <div className="preview">
        <b>{total} / 100</b>
        <b>{result}</b>
      </div>
      <label className="f">
        Feedback (optional)
        <textarea
          maxLength={2000}
          value={f.feedback}
          onChange={(e) => setF({ ...f, feedback: e.target.value })}
        />
      </label>
      {admin && (
        <Field
          label="Reason for direct marks edit"
          required
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      )}
      <Feedback task={task} />
      <div className="row">
        <button className="btn" disabled={task.busy}>
          Review & submit
        </button>
        <button className="btn sec" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {confirm && (
        <Modal
          title="Confirm evaluation"
          onClose={() => !task.busy && setConfirm(false)}
        >
          <p>
            <b>{student.name}</b> · {rollOf(student)}
          </p>
          <p>
            Viva {viva} + Project {project} ={" "}
            <b>
              {total}/100 · {result}
            </b>
          </p>
          <p>{f.feedback}</p>
          <p>
            {admin
              ? "This edit and its reason will be recorded in the audit log."
              : "Once submitted, only an admin can change these marks."}
          </p>
          <ErrorBox error={task.error} />
          <button
            className="btn"
            type="button"
            disabled={task.busy}
            onClick={save}
          >
            {task.busy ? "Saving…" : "Confirm submission"}
          </button>
        </Modal>
      )}
    </form>
  );
}
function Detail({ student: s, profile, settings, onClose, onChanged, onEditRecord }) {
  const [edit, setEdit] = useState(false),
    [reason, setReason] = useState(""),
    [request, setRequest] = useState(false),
    [history, setHistory] = useState([]),
    [historyError,setHistoryError] = useState("");
  useEffect(() => {
    api("studentHistory", { roll: rollOf(s) })
      .then((r) => setHistory(r.rows))
      .catch(e => setHistoryError(message(e)));
  }, [s.id]);
  const task = useTask(),
    admin = profile.role === "admin";
  return (
    <Modal title={edit ? "Edit marks" : "Evaluation detail"} onClose={onClose}>
      <div className="marksheet">
        <div className="print-heading">
          <h1>Exam Portal · Student Marksheet</h1>
        </div>
        <h3>
          {s.name} <Badge row={s} />
        </h3>
        <div className="info">
          {[
            ["Roll", rollOf(s)],
            ["Capstone", s.capstoneName || s.capstone],
            ["Campus", s.campusName || s.campus],
            ["Slot", s.slotName || s.slot],
            ["Batch", s.batchName || s.batch],
            ["Assigned Trainer", s.trainer],
            ["Evaluated by", s.evaluatedBy],
            ["Evaluation time", date(s.evaluatedAt)],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{v || "—"}</b>
            </div>
          ))}
        </div>
        {!edit && (
          <>
            <table>
              <thead>
                <tr>
                  <th>Viva</th>
                  <th>Project</th>
                  <th>Total</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    {s.viva ?? "—"} / {s.grading?.vivaMax ?? settings.vivaMax}
                  </td>
                  <td>
                    {s.project ?? "—"} /{" "}
                    {s.grading?.projectMax ?? settings.projectMax}
                  </td>
                  <td>{s.total ?? "—"} / 100</td>
                  <td>{s.result || "Pending"}</td>
                </tr>
              </tbody>
            </table>
            <p>Feedback: {s.feedback || "—"}</p>
            <p>Project not submitted: {s.projectNotSubmitted ? "Yes" : "No"}</p>
            {historyError && <p role="alert">History: {historyError}</p>}
            {!historyError && (
              <>
                <h4>All capstones of this student</h4>
                <table>
                  <thead>
                    <tr><th>Capstone</th><th>Trainer</th><th>Viva</th><th>Project</th><th>Total</th><th>Result</th></tr>
                  </thead>
                  <tbody>
                    {DEFAULT_CAPSTONES.map(c=>history.find(h=>h.capstone===c.id) || (s.capstone===c.id?s:{id:c.id,capstoneName:c.name,status:"Not yet created"})).map((h) => (
                        <tr key={h.id}>
                          <td>{h.capstoneName || h.capstone}</td>
                          <td>{h.trainer || "—"}</td>
                          <td>{h.viva ?? "—"}</td><td>{h.project ?? "—"}</td><td>{h.total ?? "—"}</td>
                          <td>{h.result || h.status}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}
      </div>
      {edit ? (
        <MarkForm
          student={s}
          settings={settings}
          admin
          onSaved={onChanged}
          onCancel={() => setEdit(false)}
        />
      ) : (
        <div className="row no-print">
          {admin && (
            <button className="btn" onClick={() => setEdit(true)}>
              Edit marks
            </button>
          )}
          {admin && onEditRecord && (
            <button className="btn sec" onClick={() => onEditRecord(s)}>
              Edit student record
            </button>
          )}
          {s.status !== "Pending" && (
            <button className="btn sec" onClick={() => window.print()}>
              Print / Save PDF
            </button>
          )}
          {!admin && s.status !== "Pending" && (
            <button className="btn sec" onClick={() => setRequest(!request)}>
              Request correction
            </button>
          )}
        </div>
      )}
      {request && (
        <form
          className="no-print"
          onSubmit={(e) => {
            e.preventDefault();
            task.run(async () => {
              await api("correction", { studentId: s.id, reason });
              setRequest(false);
              task.setInfo("Correction request submitted.");
            });
          }}
        >
          <Field
            label="Explain the correction needed"
            required
            maxLength={2000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <button className="btn" disabled={task.busy}>
            Send request
          </button>
        </form>
      )}
      <Feedback task={task} />
    </Modal>
  );
}
function Students({ profile, settings, mode = "students", navigate, params = {} }) {
  const admin = profile.role === "admin",
    cat = useCatalog(),
    [users, setUsers] = useState([]),
    [f, setF] = useState({
      capstone: params.capstone === "all" ? "" : params.capstone ?? localStorage.getItem("dashCapstone") ?? LEGACY_CAPSTONE,
      batch: params.batch || "",
      campus: params.campus || "",
      slot: params.slot || "",
      trainer: params.trainer || "",
      result: params.result ?? (mode === "evaluations" ? "Evaluated" : mode === "mark" ? "Pending" : ""),
    }),
    [roll, setRoll] = useState(""),
    [search,setSearch] = useState(params.search || ""),
    [userError,setUserError] = useState(""),
    [selected, setSelected] = useState(null),
    [mark, setMark] = useState(null),
    [resetRow, setResetRow] = useState(null),
    [sel, setSel] = useState(new Set()),
    [bulk, setBulk] = useState({ trainerUid: "__keep", campus: "", slot: "", batch: "" }),
    [confirmBulk, setConfirmBulk] = useState(false),
    [bulkPlan,setBulkPlan] = useState(null),
    [rollbackId,setRollbackId] = useState(""),
    [progress, setProgress] = useState(0);
  useEffect(() => {
    if (admin) allPages("users").then(setUsers).catch(e => setUserError(message(e)));
  }, [admin]);
  const trainers = users.filter((u) => u.role === "trainer" && u.active);
  const query = {
    ...(search.trim() ? {search:search.trim()} : {}),
    ...(f.capstone ? { capstone: f.capstone } : {}),
    ...(f.batch ? { batch: f.batch } : {}),
    ...(f.campus ? { campus: f.campus } : {}),
    ...(f.slot ? { slot: f.slot } : {}),
    ...(f.trainer === "__none" ? { unassigned: true } : f.trainer ? { trainerUid: f.trainer } : {}),
    ...resultParams(f.result),
    ...(mode === "evaluations" ? { evaluatedByUid: profile.uid } : {}),
  };
  const page = usePage("students", query),
    task = useTask(),
    queryKey = JSON.stringify(query);
  // Keep the address bar shareable and drop the selection when filters change.
  useEffect(() => {
    setSel(new Set()); setConfirmBulk(false);setBulkPlan(null);
    const shown = {...Object.fromEntries(Object.entries(f).filter(([, v]) => v)),capstone:f.capstone || "all",search};
    history.replaceState(null, "", "#" + routeTo(mode, shown));
  }, [queryKey]);
  const label = (kind, id) => cat.catalog.find((c) => c.id === id)?.name || id;
  const chips = [
    f.capstone && ["capstone", "Capstone: " + label("capstone", f.capstone)],
    f.batch && ["batch", "Batch: " + label("batch", f.batch)],
    f.campus && ["campus", "Campus: " + label("campus", f.campus)],
    f.slot && ["slot", "Slot: " + label("slot", f.slot)],
    f.trainer &&
      ["trainer", "Trainer: " + (f.trainer === "__none" ? "Unassigned" : f.trainer === profile.uid ? "Me" : users.find((u) => u.id === f.trainer)?.name || f.trainer)],
    f.result && ["result", "Result: " + f.result],
  ].filter(Boolean);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ids = page.rows.map((r) => r.id),
    allOnPage = ids.length > 0 && ids.every((id) => sel.has(id));
  const toggle = (id) =>
    setSel((s0) => {
      const n = new Set(s0);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const togglePage = () =>
    setSel((s0) => {
      const n = new Set(s0);
      ids.forEach((id) => (allOnPage ? n.delete(id) : n.add(id)));
      return n;
    });
  function editRecord(r) {
    sessionStorage.setItem("editStudent", JSON.stringify({ ...r, roll: rollOf(r) }));
    navigate("add");
  }
  async function lookup(e) {
    e.preventDefault();
    task.run(async () => {
      const r = await api("getStudent", { id: roll.trim(), capstone: f.capstone });
      if (mode === "mark" && r.status === "Pending") setMark(r);
      else setSelected(r);
    });
  }
  const bulkSummary = [
    bulk.trainerUid !== "__keep" &&
      "Trainer → " + (bulk.trainerUid === "" ? "Unassigned" : trainers.find((t) => t.id === bulk.trainerUid)?.name),
    bulk.campus && "Campus → " + label("campus", bulk.campus),
    bulk.slot && "Slot → " + label("slot", bulk.slot),
    bulk.batch && "Batch → " + label("batch", bulk.batch),
  ].filter(Boolean);
  const opts = (kind) =>
    cat.of(kind).map((c) => (
      <option key={c.id} value={c.id}>
        {c.name}
      </option>
    ));
  return (
    <>
      <div className="card">
        <div className="row between">
          <div>
            <h3>{admin ? "Student records" : mode === "mark" ? "Marking: pending students" : mode === "evaluations" ? "My evaluations" : "All students"}</h3>
            <p className="sub">
              {admin
                ? "Filter by capstone, batch, campus, slot, trainer or result, then select students for bulk edit."
                : "Filter the list, then Mark any pending student."}
            </p>
          </div>
          {admin && (
            <button className="btn" onClick={() => navigate("add")}>
              Add / Import
            </button>
          )}
        </div>
        <div className="filters">
          <Select label="Capstone" value={f.capstone} onChange={set("capstone")}>
            <option value="">All capstones</option>
            {cat.of("capstone", true).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select label="Batch" value={f.batch} onChange={set("batch")}>
            <option value="">All batches</option>
            {cat.of("batch", true).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select label="Campus" value={f.campus} onChange={set("campus")}>
            <option value="">All campuses</option>
            {cat.of("campus", true).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select label="Slot" value={f.slot} onChange={set("slot")}>
            <option value="">All slots</option>
            {cat.of("slot", true).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select label="Trainer" value={f.trainer} onChange={set("trainer")}>
            <option value="">All trainers</option>
            {!admin && <option value={profile.uid}>My assigned students</option>}
            <option value="__none">Unassigned (no trainer)</option>
            {trainers.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </Select>
          <Select label="Result" value={f.result} onChange={set("result")}>
            {RESULT_FILTERS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </Select>
        </div>
        {chips.length > 0 && (
          <div className="chips">
            {chips.map(([k, l]) => (
              <button key={k} className="chip" onClick={() => setF({ ...f, [k]: "" })} aria-label={`Remove filter ${l}`}>
                {l} ✕
              </button>
            ))}
            <button
              className="btn sec sm"
              onClick={() => {setF({ capstone: "", batch: "", campus: "", slot: "", trainer: "", result: "" });setSearch("");}}
            >
              Clear all
            </button>
          </div>
        )}
        {cat.error && <p role="alert">Catalog: {cat.error}</p>}
        {userError && <p role="alert">Trainer list: {userError}</p>}
        <div className="row"><button className="btn sec sm" onClick={()=>navigate("dashboard")}>← Dashboard</button><input aria-label="Search students" placeholder="Search name or roll number" value={search} onChange={e=>setSearch(e.target.value)} />{search && <button className="btn sec sm" onClick={()=>setSearch("")}>Clear search</button>}</div>
        <form className="row" onSubmit={lookup}>
          <input
            aria-label="Exact roll number"
            placeholder="Exact roll number"
            required
            value={roll}
            onChange={(e) => setRoll(e.target.value)}
          />
          <button className="btn" disabled={task.busy}>
            Find student
          </button>
          <button
            type="button"
            className="btn sec"
            disabled={task.busy}
            onClick={() =>
              task.run(async () => {
                const rows = await allPages("students", "list", query, setProgress);
                download(
                  "students-filtered.csv",
                  csv(
                    rows.map((r) => ({
                      Roll: rollOf(r),
                      Name: r.name,
                      Capstone: r.capstoneName || r.capstone || "",
                      Batch: r.batchName || r.batch || "",
                      Campus: r.campusName || r.campus || "",
                      Slot: r.slotName || r.slot || "",
                      Trainer: r.trainer || "",
                      Status: r.status,
                      Viva: r.viva ?? "",
                      Project: r.project ?? "",
                      Total: r.total ?? "",
                      Result: r.result || "",
                    })),
                  ),
                  "text/csv;charset=utf-8",
                );
                task.setInfo(`${rows.length} students exported.`);
              })
            }
          >
            Export filtered list (CSV)
          </button>
        </form>
        <Feedback task={task} />
        {task.busy && progress > 0 && <p role="status">Read {progress} students…</p>}
        {admin && sel.size > 0 && (
          <div className="bulkbar" role="region" aria-label="Bulk edit">
            <div className="row between">
              <b>{sel.size} students selected</b>
              <button className="btn sec sm" onClick={() => setSel(new Set())}>
                Clear selection
              </button>
            </div>
            <div className="fg">
              <Select label="Assign trainer" value={bulk.trainerUid} onChange={(e) => setBulk({ ...bulk, trainerUid: e.target.value })}>
                <option value="__keep">— don't change —</option>
                <option value="">Unassigned (remove trainer)</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </Select>
              <Select label="Change campus" value={bulk.campus} onChange={(e) => setBulk({ ...bulk, campus: e.target.value })}>
                <option value="">— don't change —</option>
                {opts("campus")}
              </Select>
              <Select label="Change slot" value={bulk.slot} onChange={(e) => setBulk({ ...bulk, slot: e.target.value })}>
                <option value="">— don't change —</option>
                {opts("slot")}
              </Select>
              <Select label="Change batch" value={bulk.batch} onChange={(e) => setBulk({ ...bulk, batch: e.target.value })}>
                <option value="">— don't change —</option>
                {opts("batch")}
              </Select>
            </div>
            <button className="btn" disabled={!bulkSummary.length || task.busy} onClick={() => task.run(async()=>{const plan=await api("bulkUpdate",{ids:[...sel],set:bulk,preview:true});setBulkPlan(plan);setConfirmBulk(true);})}>
              Preview changes for to {sel.size} students
            </button>
          </div>
        )}
        {admin && allOnPage && page.next && sel.size < 2000 && (
          <p>
            Is page ke {ids.length} students select hain.{" "}
            <button
              className="btn sec sm"
              disabled={task.busy}
              onClick={() =>
                task.run(async () => {
                  const rows = await allPages("students", "list", query, setProgress);
                  if (rows.length > 2000) throw new Error("Filter se 2000 se zyada students aaye. Filter narrow karein.");
                  setSel(new Set(rows.map((r) => r.id)));
                  task.setInfo(`${rows.length} students (all pages) selected.`);
                })
              }
            >
              Select ALL students matching these filters
            </button>
          </p>
        )}
        {admin && <details><summary>Recover a previous bulk edit</summary><p>Enter the operation ID from your downloaded report. Records changed since the operation will be skipped.</p><div className="row"><input aria-label="Bulk operation ID" placeholder="Operation ID" value={rollbackId} onChange={e=>setRollbackId(e.target.value)}/><button className="btn sec sm" disabled={task.busy||!rollbackId.trim()} onClick={()=>task.run(async()=>{const operationId=rollbackId.trim();const plan=await api("rollbackBulk",{operationId});if(!confirm(`Restore ${plan.eligible} unchanged records; skip ${plan.skipped.length}?`))return;const result=await api("rollbackBulk",{operationId,commit:true});download("bulk-rollback-report.json",result);page.reload();task.setInfo(`${result.restored} restored; ${result.skipped.length} skipped.`);})}>Preview & restore</button></div></details>}
        <PageState page={page} />
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {admin && (
                  <th className="chk">
                    <input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={togglePage} />
                  </th>
                )}
                <th>Roll</th>
                <th>Name</th>
                <th>Capstone / Campus / Batch</th>
                <th>Trainer / Slot</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((r) => (
                <tr key={r.id}>
                  {admin && (
                    <td className="chk">
                      <input type="checkbox" aria-label={`Select ${r.name}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} />
                    </td>
                  )}
                  <td>{rollOf(r)}</td>
                  <td>{r.name}</td>
                  <td>
                    <b>{r.capstoneName || r.capstone || "—"}</b>
                    <br />
                    {r.campusName || r.campus}
                    <br />
                    <small>{r.batchName || r.batch}</small>
                  </td>
                  <td>
                    {r.trainer || <i>Unassigned</i>}
                    <br />
                    <small>{r.slotName || r.slot}</small>
                  </td>
                  <td>
                    <Badge row={r} />
                  </td>
                  <td>
                    <div className="row">
                      <button className="btn sec sm icon-btn" title="View" aria-label={`View ${r.name}`} onClick={() => setSelected(r)}>
                        <Eye size={16} aria-hidden="true" />
                      </button>
                      {!admin && r.status === "Pending" && (
                        <button className="btn sm" onClick={() => setMark(r)}>
                          Mark
                        </button>
                      )}
                      {admin && (
                        <>
                          <button className="btn sec sm icon-btn" title="Edit" aria-label={`Edit ${r.name}`} onClick={() => editRecord(r)}>
                            <Pencil size={16} aria-hidden="true" />
                          </button>
                          <button className="btn sec sm icon-btn" title="Reset to Pending" aria-label={`Reset ${r.name}`} onClick={() => setResetRow(r)}>
                            <RotateCcw size={16} aria-hidden="true" />
                          </button>
                          <button
                            className="btn red sm icon-btn"
                            title="Delete"
                            aria-label={`Delete ${r.name}`}
                            onClick={() => {
                              const reason = prompt("Delete student? Enter reason to confirm:");
                              if (reason)
                                task.run(async () => {
                                  await api("deleteStudent", {
                                    id: r.id,
                                    version: r.version || 0,
                                    reason,
                                  });
                                  page.reload();
                                });
                            }}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} />
      </div>
      {confirmBulk && (
        <Modal title="Confirm bulk edit" onClose={() => setConfirmBulk(false)}>
          <p>
            <b>{sel.size} students</b> in {f.capstone || "ALL capstones"} will be changed. Existing assignments may be replaced; marks will not change.
          </p>
          {bulkPlan && <><p>{bulkPlan.count} records reviewed. Download exact before/after values before applying.</p><button className="btn sec sm" onClick={()=>download("bulk-edit-preview.json",bulkPlan)}>Download preview</button></>}
          <ul>
            {bulkSummary.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <div className="row">
            <button
              className="btn"
              disabled={task.busy}
              onClick={() => {
                setConfirmBulk(false);
                task.run(async () => {
                  const r = await api("bulkUpdate", { ids: [...sel], set: bulk, expected:Object.fromEntries((bulkPlan?.changes || []).map(c=>[c.id,c.version])), onProgress: setProgress });
                  if(r.failed.length) {
                    download("bulk-edit-report.json",r); setSel(new Set(r.failed.map(x=>x.id))); page.reload(); task.setError(`${r.updated} updated; ${r.failed.length} not updated. Report downloaded; retry remaining selection after refresh.`); return;
                  }
                  download("bulk-edit-report.json",r); setSel(new Set());
                  setBulk({ trainerUid: "__keep", campus: "", slot: "", batch: "" });
                  page.reload();
                  task.setInfo(`${r.updated} students updated. Operation ID: ${r.operationId}`);
                });
              }}
            >
              Yes, apply
            </button>
            <button className="btn sec" onClick={() => setConfirmBulk(false)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
      {selected && (
        <Detail
          student={selected}
          profile={profile}
          settings={settings}
          onEditRecord={admin ? editRecord : undefined}
          onClose={() => setSelected(null)}
          onChanged={() => {
            setSelected(null);
            page.reload();
            task.setInfo("Marks updated.");
          }}
        />
      )}
      {resetRow && (
        <Modal title="Are you sure you want to reset?" onClose={() => setResetRow(null)}>
          <p>
            <b>{resetRow.name}</b> ({rollOf(resetRow)}) ke marks aur feedback clear ho jayenge aur
            student dobara <b>Pending</b> ho jayega.
          </p>
          <div className="row">
            <button
              className="btn red"
              disabled={task.busy}
              onClick={() => {
                const r = resetRow;
                setResetRow(null);
                task.run(async () => {
                  await api("resetStudent", { id: r.id, version: r.version || 0 });
                  page.reload();
                });
              }}
            >
              Yes
            </button>
            <button className="btn sec" onClick={() => setResetRow(null)}>
              No
            </button>
          </div>
        </Modal>
      )}
      {mark && (
        <Modal title={`Evaluate ${mark.name} · ${rollOf(mark)}`} onClose={() => setMark(null)}>
          <MarkForm
            student={mark}
            settings={settings}
            onCancel={() => setMark(null)}
            onSaved={() => {
              setMark(null);
              page.reload();
              task.setInfo("Evaluation submitted successfully.");
            }}
          />
        </Modal>
      )}
    </>
  );
}
function Users({ profile }) {
  const page = usePage("users"),
    task = useTask(),
    [f, setF] = useState({
      name: "",
      email: "",
      password: "",
      role: "trainer",
    }),
    [editing, setEditing] = useState(null);
  async function manage(user, operation) {
    await task.run(async () => {
      await api("manageUser", {
        uid: user.id,
        operation,
        name: user.name,
        role: user.role === "pending" ? "trainer" : user.role,
      });
      page.reload();
      task.setInfo("Account updated.");
    });
  }
  return (
    <>
      <div className="card">
        <h3>Create Trainer / Admin</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            task.run(async () => {
              await api("createUser", f);
              setF({ name: "", email: "", password: "", role: "trainer" });
              page.reload();
              task.setInfo("Account created.");
            });
          }}
        >
          <div className="fg">
            {["name", "email", "password"].map((k) => (
              <Field
                key={k}
                label={k}
                type={k === "name" ? "text" : k}
                minLength={k === "password" ? 10 : undefined}
                required
                value={f[k]}
                onChange={(e) => setF({ ...f, [k]: e.target.value })}
              />
            ))}
            <Select
              label="Role"
              value={f.role}
              onChange={(e) => setF({ ...f, role: e.target.value })}
            >
              <option value="trainer">Trainer</option>
              <option value="admin">Admin</option>
            </Select>
          </div>
          <button className="btn" disabled={task.busy}>
            Create account
          </button>
        </form>
        <Feedback task={task} />
      </div>
      <div className="card">
        <h3>Accounts & approval queue</h3>
        <PageState page={page} />
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Name / email</th>
                <th>Role</th>
                <th>Access</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((u) => (
                <tr key={u.id}>
                  <td>
                    {u.name}
                    <br />
                    <small>{u.email}</small>
                  </td>
                  <td>{u.role}</td>
                  <td>
                    {u.active ? "Active" : "Inactive"}
                  </td>
                  <td>
                    {u.id !== profile.uid && u.role !== "deleted" && (
                      <div className="row">
                        <button
                          className="btn sec sm"
                          disabled={task.busy}
                          onClick={() =>
                            setEditing({
                              ...u,
                              wasPending: u.role === "pending",
                            })
                          }
                        >
                          Edit
                        </button>
                        {u.role === "pending" && (
                          <button
                            className="btn sm"
                            disabled={task.busy}
                            onClick={() => manage(u, "approve")}
                          >
                            Approve trainer
                          </button>
                        )}
                        <button
                          className="btn sec sm"
                          disabled={task.busy}
                          onClick={() => manage(u, u.active ? "disable" : "enable")}
                        >
                          {u.active ? "Disable" : "Enable"}
                        </button>
                        <button
                          className="btn sec sm"
                          disabled={task.busy}
                          onClick={() =>
                            task.run(async () => {
                              await sendPasswordResetEmail(auth, u.email);
                              task.setInfo("Password reset email requested.");
                            })
                          }
                        >
                          Reset password
                        </button>
                        <button
                          className="btn red sm"
                          disabled={task.busy}
                          onClick={() => {
                            if (
                              confirm(
                                `Revoke portal access for ${u.email}? This blocks the account in Firestore. The Firebase Auth login is kept (the free Spark plan cannot delete Auth users from the browser). Historical evaluations remain.`,
                              )
                            )
                              manage(u, "delete");
                          }}
                        >
                          Revoke
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} />
      </div>
      {editing && (
        <Modal title="Edit account" onClose={() => setEditing(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              task.run(async () => {
                await api("manageUser", {
                  uid: editing.id,
                  operation: editing.wasPending ? "approve" : "edit",
                  name: editing.name,
                  role: editing.role === "pending" ? "trainer" : editing.role,
                });
                setEditing(null);
                page.reload();
              });
            }}
          >
            <Field
              label="Name"
              required
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
            <Select
              label="Role"
              value={editing.role === "pending" ? "trainer" : editing.role}
              onChange={(e) => setEditing({ ...editing, role: e.target.value })}
            >
              <option value="trainer">Trainer</option>
              <option value="admin">Admin</option>
            </Select>
            <p>
              Email is the login identifier. Use password reset to restore
              access.
            </p>
            <ErrorBox error={task.error} />
            <button className="btn" disabled={task.busy}>
              Save account
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
function Settings({ settings }) {
  const [f, setF] = useState(settings);
  const task = useTask();
  useEffect(() => setF(settings), [settings]);
  return (
    <form
      className="card narrow"
      onSubmit={(e) => {
        e.preventDefault();
        task.run(async () => {
          await api("settings", f);
          task.setInfo(
            "Settings saved. Existing evaluations keep their original grading criteria.",
          );
        });
      }}
    >
      <h3>Exam Settings</h3>
      <p>
        Viva and project maximum must add up to 100. These settings apply to new
        submissions and direct marks edits. Passing is based on total marks only; legacy component minima are informational.
      </p>
      {Object.entries({
        vivaMax: "Viva maximum",
        projectMax: "Project maximum",
        passTotal: "Total pass marks",
        sessionMinutes: "Idle auto logout (minutes)",
      }).map(([k, l]) => (
        <Field
          key={k}
          label={l}
          type="number"
          required
          step={1}
          value={f[k]}
          onChange={(e) => setF({ ...f, [k]: Number(e.target.value) })}
        />
      ))}
      <Feedback task={task} />
      <button className="btn" disabled={task.busy}>
        Save settings
      </button>
    </form>
  );
}
function CapstoneSetup({ onDone }) {
  const task = useTask(),
    [target, setTarget] = useState(LEGACY_CAPSTONE),
    [n, setN] = useState(0),
    [from,setFrom] = useState(LEGACY_CAPSTONE),
    [batch,setBatch] = useState(""), cat=useCatalog();
  return (
    <div className="card">
      <h3>Capstone setup (one time)</h3>
      <p>
        Ye button Capstone 1 se 6 tak catalog me bana deta hai, aur jin students ka abhi koi capstone nahi hai
        (yani maujooda data) unko neeche chuna hua capstone me daal deta hai. Marks wahi rehte hain. Dobara
        chalane se kuch double nahi hota.
      </p>
      <div className="row">
        <select aria-label="Move existing students to" value={target} onChange={(e) => setTarget(e.target.value)}>
          {DEFAULT_CAPSTONES.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button
          className="btn"
          disabled={task.busy}
          onClick={() =>
            task.run(async () => {
              const plan=await api("setupCapstones",{assignTo:target,preview:true});
              if(plan.conflicts.length) throw new Error("Conflicts: "+plan.conflicts.join(", "));
              if(!confirm(`Move ${plan.moved} untagged records to ${target}? Normalize ${plan.normalize} missing legacy fields. Existing tagged records remain unchanged: ${JSON.stringify(plan.tagged)}. Confirm only after backup.`)) return;
              const r = await api("setupCapstones", { assignTo: target, onProgress: setN });
              task.setInfo(`Done. ${r.moved} existing students moved to the selected capstone.`);
              onDone();
            })
          }
        >
          Create capstones & move existing students
        </button>
      </div>
      <hr/><h3>Create next capstone</h3><p>Copy the selected roster into the next month as Pending. Existing records and marks stay unchanged.</p>
      <div className="filters"><Select label="Source month" value={from} onChange={e=>setFrom(e.target.value)}>{DEFAULT_CAPSTONES.slice(2,5).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select><Select label="Batch" value={batch} onChange={e=>setBatch(e.target.value)}><option value="">All batches</option>{cat.of("batch",true).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
      <button className="btn" disabled={task.busy} onClick={()=>task.run(async()=>{const plan=await api("rolloverCapstone",{from,batch});if(!confirm(`Create ${plan.create} Pending records in ${plan.target}; skip ${plan.skip} existing?`))return;const result=await api("rolloverCapstone",{from,batch,commit:true});download("capstone-rollover-report.json",result);task.setInfo(`${result.created} created, ${result.errors.length} errors.`);})}>Preview & create next month</button>
      {task.busy && <p role="status">Working… {n} students updated</p>}
      <Feedback task={task} />
    </div>
  );
}
function Catalog() {
  const page = usePage("catalog"),
    task = useTask(),
    [f, setF] = useState({ kind: "campus", name: "", active: true });
  return (
    <>
    <CapstoneSetup onDone={page.reload} />
    <div className="card">
      <h3>Campus / Slot / Batch / Capstone Management</h3>
      <p>
        Deactivate old entries to prevent new assignments. Existing student
        records stay intact.
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          task.run(async () => {
            await api("catalog", f);
            setF({ kind: f.kind, name: "", active: true });
            page.reload();
          });
        }}
      >
        <select
          aria-label="Type"
          value={f.kind}
          onChange={(e) => setF({ ...f, kind: e.target.value })}
        >
          {["campus", "slot", "batch", "capstone"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <input
          aria-label="Name"
          placeholder="Name, e.g. Gulshan / Morning / Batch 12"
          required
          maxLength={100}
          value={f.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
        />
        <button className="btn" disabled={task.busy}>
          {f.id ? "Update" : "Add"}
        </button>
      </form>
      <Feedback task={task} />
      <PageState page={page} />
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Kind</th>
              <th>Name</th>
              <th>ID (for import)</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {page.rows.map((r) => (
              <tr key={r.id}>
                <td>{r.kind}</td>
                <td>{r.name}</td>
                <td>{r.id}</td>
                <td>{r.active ? "Active" : "Inactive"}</td>
                <td className="row">
                  <button className="btn sec sm" onClick={() => setF(r)}>
                    Rename
                  </button>
                  <button
                    className="btn sec sm"
                    disabled={task.busy}
                    onClick={() =>
                      task.run(async () => {
                        await api("catalog", { ...r, active: !r.active });
                        page.reload();
                      })
                    }
                  >
                    {r.active ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    className="btn red sm"
                    disabled={task.busy}
                    onClick={() => {
                      if (
                        confirm(
                          `Delete ${r.kind} "${r.name}"? Existing students keep their saved name; you just cannot assign it again.`,
                        )
                      )
                        task.run(async () => {
                          await api("catalog", { ...r, remove: true });
                          page.reload();
                        });
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} />
    </div>
    </>
  );
}
function Announcements({ profile }) {
  const page = usePage("announcements"),
    task = useTask(),
    [f, setF] = useState({ title: "", body: "" }),
    admin = profile.role === "admin";
  return (
    <>
      {admin && (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            task.run(async () => {
              await api("announcement", f);
              setF({ title: "", body: "" });
              page.reload();
            });
          }}
        >
          <h3>{f.id ? "Edit announcement" : "Publish announcement"}</h3>
          <Field
            label="Title"
            required
            maxLength={150}
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
          />
          <label className="f">
            Message
            <textarea
              required
              maxLength={5000}
              value={f.body}
              onChange={(e) => setF({ ...f, body: e.target.value })}
            />
          </label>
          <button className="btn" disabled={task.busy}>
            Publish
          </button>
          <Feedback task={task} />
        </form>
      )}
      <PageState page={page} />
      {page.rows.map((r) => (
        <article className="card" key={r.id}>
          <small>{date(r.updatedAt)}</small>
          <h3>{r.title}</h3>
          <p className="prewrap">{r.body}</p>
          {admin && (
            <div className="row">
              <button className="btn sec sm" onClick={() => setF(r)}>
                Edit
              </button>
              <button
                className="btn red sm"
                disabled={task.busy}
                onClick={() => {
                  if (confirm("Delete this announcement?"))
                    task.run(async () => {
                      await api("announcement", { ...r, remove: true });
                      page.reload();
                    });
                }}
              >
                Delete
              </button>
            </div>
          )}
        </article>
      ))}
      <Pager page={page} />
    </>
  );
}
function Corrections({ profile }) {
  const page = usePage("correctionRequests"),
    task = useTask();
  return (
    <div className="card">
      <h3>Correction requests</h3>
      <p>
        {profile.role === "admin"
          ? "Edit marks from the student detail screen, then close the request with a resolution."
          : "Open an evaluated student to request a correction."}
      </p>
      <Feedback task={task} />
      <PageState page={page} />
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Requested</th>
              <th>Reason</th>
              <th>Status / resolution</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {page.rows.map((r) => (
              <tr key={r.id}>
                <td>{r.studentId}</td>
                <td>{date(r.createdAt)}</td>
                <td className="wr">{r.reason}</td>
                <td>
                  {r.status}
                  <p>{r.resolution}</p>
                </td>
                <td>
                  {profile.role === "admin" && r.status === "Open" && (
                    <button
                      className="btn sec sm"
                      disabled={task.busy}
                      onClick={() => {
                        const resolution = prompt(
                          "Resolution / reason for closing:",
                        );
                        if (resolution)
                          task.run(async () => {
                            await api("resolveCorrection", {
                              id: r.id,
                              resolution,
                            });
                            page.reload();
                          });
                      }}
                    >
                      Close request
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} />
    </div>
  );
}
function Audit() {
  const page = usePage("auditLog");
  return (
    <div className="card">
      <h3>Audit Log</h3>
      <p>
        Entries record actor, target and before/after values. On the free plan
        these are written by the browser, so they are operational history rather
        than a tamper-proof record. Use Full Export for the complete history.
      </p>
      <PageState page={page} />
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Actor UID</th>
              <th>Action</th>
              <th>Target</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {page.rows.map((r) => (
              <tr key={r.id}>
                <td>{date(r.createdAt)}</td>
                <td>{r.actorUid}</td>
                <td>{r.action}</td>
                <td>{r.target}</td>
                <td>
                  <details>
                    <summary>Before / after</summary>
                    <pre>
                      {JSON.stringify(
                        { before: r.before, after: r.after },
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} />
    </div>
  );
}
function csv(rows) {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  const escape = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return (
    "\uFEFF" +
    [
      keys.map(escape).join(","),
      ...rows.map((r) => keys.map((k) => escape(r[k])).join(",")),
    ].join("\r\n")
  );
}
function Reports() {
  const task = useTask(),
    [rows, setRows] = useState(null),
    [kind, setKind] = useState("summary"),
    [cap, setCap] = useState(""),
    cat = useCatalog(),
    [progress, setProgress] = useState(0);
  const load = () =>
    task.run(async () => {
      setProgress(0);
      setRows(await allPages("students", "list", cap ? { capstone: cap } : {}, setProgress));
    });
  useEffect(() => {
    load();
  }, [cap]);
  const groups = (key, labelKey, src = rows) =>
    Object.entries(
      (src || []).reduce((a, r) => {
        const id = r[key] || "Unassigned";
        const x =
          a[id] ||
          (a[id] = {
            Group: (labelKey && r[labelKey]) || id,
            Total: 0,
            Pass: 0,
            Fail: 0,
            Absent: 0,
            Pending: 0,
          });
        x.Total++;
        x[r.result || r.status || "Pending"]++;
        return a;
      }, {}),
    ).map(([, v]) => v);
  const list = rows
    ? kind === "checked"
      ? groups(
          "evaluatedByUid",
          "evaluatedBy",
          (rows || []).filter((r) => r.evaluatedByUid),
        )
      : kind === "trainer"
      ? groups("trainerUid", "trainer")
      : kind === "capstone"
        ? groups("capstone", "capstoneName")
      : kind === "campus"
        ? groups("campus", "campusName")
        : kind === "summary"
          ? [
              {
                Total: rows.length,
                Pass: rows.filter((r) => r.result === "Pass").length,
                Fail: rows.filter((r) => r.result === "Fail").length,
                Absent: rows.filter((r) => r.status === "Absent").length,
                Pending: rows.filter((r) => r.status === "Pending").length,
              },
            ]
          : kind === "all"
            ? rows.map((r) => ({
                Roll: rollOf(r),
                Name: r.name,
                Capstone: r.capstoneName || r.capstone || "",
                Campus: r.campusName || r.campus,
                Slot: r.slotName || r.slot,
                Batch: r.batchName || r.batch || "",
                Trainer: r.trainer,
                Status: r.status,
                Viva: r.viva,
                Project: r.project,
                Total: r.total,
                Result: r.result,
                Feedback: r.feedback || "",
              }))
            : rows
              .filter((r) => r.result === kind)
              .map((r) => ({
                Roll: rollOf(r),
                Name: r.name,
                Capstone: r.capstoneName || r.capstone || "",
                Campus: r.campus,
                Trainer: r.trainer,
                TrainerUID: r.trainerUid,
                Viva: r.viva,
                Project: r.project,
                Total: r.total,
                Result: r.result,
              }))
    : [];
  return (
    <div className="card">
      <h3>Reports</h3>
      <p>
        Report data automatically load hota hai jab aap ye page kholte hain. Ye
        live scan hai, point-in-time snapshot nahi.
      </p>
      <button className="btn sec" disabled={task.busy} onClick={load}>
        <RefreshCw size={16} aria-hidden="true" /> Refresh report data
      </button>
      {task.busy && <p>Read {progress} students…</p>}
      <Feedback task={task} />
      <Select label="Capstone" value={cap} onChange={(e) => setCap(e.target.value)}>
        <option value="">All capstones</option>
        {cat.of("capstone", true).map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </Select>
      <Select
        label="Report"
        value={kind}
        onChange={(e) => setKind(e.target.value)}
      >
        {[
          ["summary", "Pass / Fail summary"],
          ["all", "All students (full list)"],
          ["trainer", "Trainer-wise (assigned UID)"],
          ["checked", "Checked-by (evaluator-wise)"],
          ["campus", "Campus-wise"],
          ["capstone", "Capstone-wise"],
          ["Pass", "Pass list"],
          ["Fail", "Fail list"],
          ["Absent", "Absent list"],
        ].map(([v, l]) => (
          <option value={v} key={v}>
            {l}
          </option>
        ))}
      </Select>
      {rows && (
        <>
          <button
            className="btn sec"
            disabled={!list.length}
            onClick={() =>
              download(
                `report-${kind}.csv`,
                csv(list),
                "text/csv;charset=utf-8",
              )
            }
          >
            Export complete CSV
          </button>{" "}
          <button
            className="btn"
            disabled={!list.length || task.busy}
            onClick={() =>
              task.run(async () => {
                const ExcelJS = await import("exceljs");
                const wb = new ExcelJS.default.Workbook();
                const ws = wb.addWorksheet("Report");
                const keys = Object.keys(list[0]);
                ws.columns = keys.map((k) => ({
                  header: k,
                  key: k,
                  width: Math.min(
                    40,
                    Math.max(
                      k.length + 2,
                      ...list.slice(0, 200).map((r) => String(r[k] ?? "").length + 2),
                    ),
                  ),
                }));
                ws.getRow(headerRow).font = { bold: true };
                ws.views = [{ state: "frozen", ySplit: 1 }];
                list.forEach((r) => ws.addRow(keys.map((k) => r[k] ?? "")));
                const buf = await wb.xlsx.writeBuffer();
                const url = URL.createObjectURL(
                  new Blob([buf], {
                    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                  }),
                );
                const a = document.createElement("a");
                a.href = url;
                a.download = `report-${kind}.xlsx`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              })
            }
          >
            Download Excel (.xlsx)
          </button>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {Object.keys(list[0] || {}).map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.slice(0, 200).map((r, i) => (
                  <tr key={i}>
                    {Object.entries(r).map(([k, v]) => (
                      <td key={k}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!list.length && <p>No matching records.</p>}
          {list.length > 200 && (
            <p>Showing first 200. CSV includes all {list.length} rows.</p>
          )}
        </>
      )}
    </div>
  );
}
function Backup() {
  const task = useTask(),
    [progress, setProgress] = useState("");
  return (
    <div className="card narrow">
      <h3>Full Data Export</h3>
      <p>
        Download students, evaluation history, trainer/admin profiles, settings,
        catalog, announcements, correction requests, audit logs and nested MCQ exam data. Firebase
        Auth passwords are never included.
      </p>
      <p>
        This paginated live export is not a transactional backup. For disaster
        recovery, use the Admin SDK backup command and the deployment guide.
      </p>
      <button
        className="btn"
        disabled={task.busy}
        onClick={() =>
          task.run(async () => {
            const data = {
              schemaVersion: 3,
              exportedAt: new Date().toISOString(),
              collections: {},
            };
            for (const collection of [
              "students",
              "evaluations",
              "users",
              "settings",
              "catalog",
              "announcements",
              "correctionRequests",
              "auditLog",
              "system",
              "tests",
            ])
              data.collections[collection] = await allPages(
                collection,
                "backupPage",
                {},
                (n) => setProgress(`${collection}: ${n}`),
              );
            for(const t of data.collections.tests) for(const sub of ["questions","keys","roster","attempts","sessions","attemptArchive"]) {const path=`tests/${t.id}/${sub}`;data.collections[path]=await allPages(path,"backupPage",{},n=>setProgress(`${path}: ${n}`));}
            download("exam-portal-backup.json", data);
            task.setInfo("Export downloaded. Store securely.");
          })
        }
      >
        Download full JSON export
      </button>
      <p>{progress}</p>
      <Feedback task={task} />
    </div>
  );
}
function AddStudent({ settings }) {
  const task = useTask(),
    [users, setUsers] = useState([]),
    [catalog, setCatalog] = useState([]),
    [ready, setReady] = useState(false),
    [preview, setPreview] = useState([]),
    [loaded, setLoaded] = useState(false),
    [defaultCap, setDefaultCap] = useState(LEGACY_CAPSTONE),
    [importMode,setImportMode] = useState("create"),
    [sheetIndex,setSheetIndex] = useState(1),
    [headerRow,setHeaderRow] = useState(1);
  const empty = {
    id: "",
    roll: "",
    name: "",
    trainerUid: "",
    campus: "",
    slot: "",
    batch: "",
    capstone: "",
    create: true,
  };
  const [f, setF] = useState(() => {
    const saved = sessionStorage.getItem("editStudent");
    sessionStorage.removeItem("editStudent");
    try {
      return saved ? { ...JSON.parse(saved), create: false } : empty;
    } catch {
      return empty;
    }
  });
  const load = () =>
    task.run(async () => {
      const [u, c] = await Promise.all([
        allPages("users"),
        allPages("catalog"),
      ]);
      setUsers(u);
      setCatalog(c);
      setReady(true);
    });
  useEffect(() => {
    load();
  }, []);
  async function importFile(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setLoaded(false);
    setPreview([]);
    await task.run(async () => {
      if (file.size > 10 * 1024 * 1024) throw new Error("File limit is 10 MB");
      const { parseCSV, normalizeImport, normalizeAssignments } = await import("../import-utils");
      let rows;
      if (file.name.toLowerCase().endsWith(".csv"))
        rows = parseCSV(await file.text());
      else {
        const ExcelJS = await import("exceljs");
        const workbook = new ExcelJS.default.Workbook();
        await workbook.xlsx.load(await file.arrayBuffer());
        const sheet = workbook.worksheets[sheetIndex-1];
        if (!sheet) throw new Error("Workbook is empty");
        const headers = sheet
          .getRow(1)
          .values.slice(1)
          .map((v) => String(v ?? "").trim());
        if(headers.some(h=>!h) || new Set(headers.map(h=>h.toLowerCase().replace(/[^a-z0-9]/g,""))).size!==headers.length) throw new Error("Blank or duplicate worksheet headers");
        rows = [];
        sheet.eachRow((row, n) => {
          if (n > headerRow)
            rows.push(
              Object.fromEntries(
                headers.map((h, i) => [h, row.getCell(i + 1).text]),
              ),
            );
        });
      }
      if (!rows.length || rows.length > 1000)
        throw new Error("Import 1–1000 rows per file");
      const out = importMode === "assign" ? normalizeAssignments(rows,users,catalog,defaultCap) : normalizeImport(rows, users, catalog, settings, defaultCap);
      const items = out
        .filter((r) => !r.errors.length)
        .map((r) => ({ roll: r.id, capstone: r.capstone }));
      const existing = new Map();
      for (let i = 0; i < items.length; i += 100) {
        const r = await api("importPreview", { items: items.slice(i, i + 100) });
        r.records.forEach(x=>existing.set(x.key,x));
      }
      setPreview(
        out.map(r=>{const old=existing.get(`${r.id}|${r.capstone}`); return {...r, existingId:old?.id, version:old?.version || 0, oldTrainer:old?.trainer || "Unassigned", name:r.name || old?.name || "", errors:[...r.errors,...(importMode==="assign" ? (!old ? ["Existing student not found"] : old.ambiguous ? ["Duplicate existing records"] : []) : old ? ["Duplicate: already in this capstone"] : [])]};})
      );
      setLoaded(true);
    });
  }
  async function commit() {
    await task.run(async () => {
      const warnings=preview.filter(r=>!r.saved&&!r.errors.length&&r.warnings?.length).length;
      if(!confirm(`Apply ${importMode === "assign" ? "trainer assignments only (marks unchanged)" : "new student records"} to valid rows? ${warnings} rows have trainer warnings and will be imported as unassigned.`)) return;
      let saved = 0;
      const next = [...preview];
      for (let i = 0; i < next.length; i++) {
        if (next[i].errors.length || next[i].saved) continue;
        try {
          if(importMode === "assign") await api("assignImportedTrainer", {...next[i],id:next[i].existingId});
          else await api("saveStudent", next[i]);
          next[i] = { ...next[i], saved: true };
          saved++;
        } catch (e) {
          next[i] = { ...next[i], errors: [message(e)] };
        }
        setPreview([...next]);
      }
      task.setInfo(
        `${saved} rows saved. Invalid rows were not overwritten. Re-upload corrected rows to retry.`,
      );
    });
  }
  return (
    <>
      <div className="card">
        <h3>{f.create ? "Add student" : `Edit student: ${f.roll || f.id} (${f.capstoneName || f.capstone || ""})`}</h3>
        <Feedback task={task} />
        {!ready && (
          <button className="btn sec" disabled={task.busy} onClick={load}>
            Reload trainers & catalog
          </button>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            task.run(async () => {
              await api("saveStudent", f);
              setF(empty);
              task.setInfo("Student saved.");
            });
          }}
        >
          <div className="fg">
            <Field
              label="Roll number (letters / digits / - / _)"
              disabled={!f.create}
              required
              pattern="[A-Za-z0-9_-]+"
              value={f.roll || ""}
              onChange={(e) => setF({ ...f, roll: e.target.value, id: e.target.value })}
            />
            <Field
              label="Student name"
              required
              maxLength={100}
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
            />
            <Select
              label="Assigned trainer (optional)"
              value={f.trainerUid || ""}
              onChange={(e) => setF({ ...f, trainerUid: e.target.value })}
            >
              <option value="">Unassigned</option>
              {users
                .filter((u) => u.role === "trainer" && u.active)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} · {u.email}
                  </option>
                ))}
            </Select>
            {["capstone", "campus", "slot", "batch"].map((k) => (
              <Select
                key={k}
                label={k}
                disabled={k === "capstone" && !f.create}
                required
                value={f[k]}
                onChange={(e) => setF({ ...f, [k]: e.target.value })}
              >
                <option value="">Choose {k}</option>
                {catalog
                  .filter((c) => c.kind === k && c.active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </Select>
            ))}
          </div>
          <div className="row">
            <button className="btn" disabled={task.busy || !ready}>
              Save student
            </button>
            {!f.create && (
              <button
                type="button"
                className="btn sec"
                onClick={() => setF(empty)}
              >
                Cancel edit
              </button>
            )}
          </div>
        </form>
      </div>
      <div className="card">
        <h3>Excel / CSV import</h3>
        <div className="fg"><Select label="Import mode" value={importMode} disabled={task.busy} onChange={e=>{setImportMode(e.target.value);setLoaded(false);setPreview([]);}}><option value="create">Create new capstone records</option><option value="assign">Update existing trainer assignments only</option></Select><Field label="XLSX worksheet number" type="number" min="1" value={sheetIndex} disabled={task.busy} onChange={e=>{setSheetIndex(Number(e.target.value));setLoaded(false);setPreview([]);}}/><Field label="XLSX header row" type="number" min="1" value={headerRow} disabled={task.busy} onChange={e=>{setHeaderRow(Number(e.target.value));setLoaded(false);setPreview([]);}}/></div>
        {importMode === "assign" && <p>Use Roll, Capstone and TrainerEmail (or TrainerUID/TrainerName). Only assignments change; no marks or new records are written.</p>}
        <p>
          CSV ya XLSX · 1,000 rows tak · 10 MB. Zaroori columns: <b>Roll, Name, CampusID, SlotID, BatchID</b>.
          Optional: <b>Capstone</b> (jaise "Capstone 1", "Month 2" ya sirf 2), <b>TrainerID</b> (naam / email / ID;
          khali ya na milne par student "Unassigned" import hota hai, baad me Students page se bulk assign karein),
          aur purane results ke liye <b>Viva, Project, Result</b> (Result: Pass / Fail / Absent).
        </p>
        <div className="row">
          <select aria-label="Default capstone for rows without a Capstone column" value={defaultCap} disabled={task.busy} onChange={(e) => {setDefaultCap(e.target.value);setLoaded(false);setPreview([]);}}>
            <option value="">Capstone column file me hai</option>
            {catalog.filter((c) => c.kind === "capstone" && c.active).map((c) => (
              <option key={c.id} value={c.id}>Sab rows: {c.name}</option>
            ))}
          </select>
        </div>
        <div className="row">
          <button
            className="btn sec"
            disabled={!ready}
            onClick={() =>
              download("import-reference.json", {
                columns: ["Roll", "Name", "Capstone", "TrainerEmail", "CampusID", "SlotID", "BatchID", "Viva", "Project", "Result", "Feedback"],
                trainers: users
                  .filter((u) => u.active && u.role === "trainer")
                  .map((u) => ({ uid: u.id, name: u.name, email: u.email })),
                catalog,
              })
            }
          >
            Download IDs reference
          </button>
          <button
            className="btn sec"
            onClick={() =>
              download(
                "students-template.csv",
                "Roll,Name,Capstone,TrainerEmail,CampusID,SlotID,BatchID,Viva,Project,Result,Feedback\r\n",
                "text/csv",
              )
            }
          >
            CSV template
          </button>
          <input
            aria-label="Import students file"
            type="file"
            accept=".csv,.xlsx"
            disabled={task.busy || !ready}
            onChange={importFile}
          />
        </div>
        {loaded && (
          <>
            <p>
              {preview.filter((r) => !r.errors.length && !r.saved).length} ready
              · {preview.filter((r) => r.errors.length).length}{" "}
              invalid/duplicate · {preview.filter((r) => r.saved).length} saved
            </p>
            <div className="scroll import-preview">
              <table>
                <thead>
                  <tr>
                    <th>Line</th>
                    <th>Roll</th>
                    <th>Name</th>
                    <th>Capstone</th>
                    <th>Result</th>
                    <th>Trainer assignment</th><th>Validation</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((r, i) => (
                    <tr key={i}>
                      <td>{r.line}</td>
                      <td>{r.id}</td>
                      <td>{r.name}</td>
                      <td>{catalog.find((c) => c.id === r.capstone)?.name || r.capstone || "—"}</td>
                      <td>{r.history ? (r.history.kind === "marks" ? `${r.history.viva}+${r.history.project}` : r.history.result || "Absent") : "Pending"}</td>
                      <td>{importMode === "assign" ? `${r.oldTrainer} → ${r.trainerName}` : users.find(u=>u.id===r.trainerUid)?.name || "Unassigned"}</td>
                      <td>
                        {r.saved ? "Saved" : r.errors.join("; ") || "Ready"}
                        {!r.saved && r.warnings?.length > 0 && <small> ⚠ {r.warnings.join("; ")}</small>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="btn sec" disabled={task.busy} onClick={()=>download("import-validation.json",preview)}>Download validation report</button>
            <button
              className="btn"
              disabled={
                task.busy || !preview.some((r) => !r.errors.length && !r.saved)
              }
              onClick={commit}
            >
              Confirm import of valid rows
            </button>
          </>
        )}
      </div>
    </>
  );
}
export default function Portal(props) {
  switch (props.tab) {
    case "dashboard":
      return <Dashboard {...props} />;
    case "profile":
      return <Profile {...props} />;
    case "students":
    case "mark":
    case "evaluations":
      return <Students {...props} mode={props.tab} />;
    case "users":
      return <Users {...props} />;
    case "settings":
      return <Settings {...props} />;
    case "catalog":
      return <Catalog />;
    case "announcements":
      return <Announcements {...props} />;
    case "corrections":
      return <Corrections {...props} />;
    case "tests":
      return props.profile?.role === "admin" ? <Tests /> : null;
    case "audit":
      return <Audit />;
    case "reports":
      return <Reports />;
    case "backup":
      return <Backup />;
    case "add":
      return <AddStudent {...props} />;
    default:
      return null;
  }
}
