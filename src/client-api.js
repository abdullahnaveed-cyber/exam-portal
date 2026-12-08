// Free-plan (Spark) version: no Cloud Functions. Every operation talks to
// Firestore directly; firestore.rules is what enforces who may do what.
import {
  collection,
  doc,
  getDoc,
  query,
  where,
  orderBy,
  limit as lim,
  startAfter,
  documentId,
  runTransaction,
  serverTimestamp,
  getCountFromServer,
  getDocs,
  setDoc,
  deleteDoc,
  writeBatch,
} from "firebase/firestore";
import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signOut,
  connectAuthEmulator,
} from "firebase/auth";
import { auth, db, firebaseConfig } from "./firebase";
import * as D from "./domain";
import { DEFAULT_CAPSTONES, LEGACY_CAPSTONE, recordId } from "./capstone";

const fail = (code, msg) => {
  throw Object.assign(new Error(msg), { code });
};
const col = (n) => collection(db, n);
const ref = (path) => doc(db, path);
const row = (d) => ({ ...d.data(), id: d.id });
const pending = {
  status: "Pending",
  viva: null,
  project: null,
  total: null,
  result: "",
  feedback: "",
  projectNotSubmitted: false,
  evaluatedBy: "",
  evaluatedByUid: "",
  evaluatedAt: null,
};
function audit(tx, uid, action, target, before, after) {
  tx.set(doc(col("auditLog")), {
    actorUid: uid,
    action,
    target: target ?? null,
    before: before ?? null,
    after: after ?? null,
    createdAt: serverTimestamp(),
  });
}
async function actor(uid, tx) {
  const s = tx ? await tx.get(ref(`users/${uid}`)) : await getDoc(ref(`users/${uid}`));
  const u = s.data();
  if (!u || u.active !== true || !["admin", "trainer"].includes(u.role))
    fail("permission-denied", "Account is not active. Contact admin.");
  return u;
}
const admin = (u) => {
  if (u.role !== "admin") fail("permission-denied", "Admin access required");
};
const mutate = (uid, fn) =>
  runTransaction(db, async (tx) => fn(tx, await actor(uid, tx)));

// Wrapper that remembers which action failed so error messages can say so.
export async function api(a, p = {}) {
  try {
    return await apiInner(a, p);
  } catch (e) {
    if (e && typeof e === "object" && !e.action) e.action = a;
    throw e;
  }
}
async function apiInner(a, p = {}) {
  const user = auth?.currentUser;
  if (!user) fail("unauthenticated", "Please login");
  const uid = user.uid;

  if (a === "ensureProfile") {
    const r = ref(`users/${uid}`);
    if (!(await getDoc(r)).exists())
      await setDoc(r, {
        name: user.displayName || user.email?.split("@")[0] || "New user",
        email: user.email || "",
        role: "pending",
        active: false,
        createdAt: serverTimestamp(),
      });
    return { ok: true };
  }

  const u = await actor(uid);

  if (a === "list") {
    const allowed = ["students", "users", "announcements", "correctionRequests", "auditLog", "catalog"];
    D.check(allowed.includes(p.collection), "Invalid collection");
    if (["users", "auditLog"].includes(p.collection)) admin(u);
    const size = Math.min(100, Math.max(1, Number(p.limit) || 50));
    const base = [];
    if (p.collection === "students") {
      if (p.status) base.push(where("status", "==", p.status));
      if (p.result) base.push(where("result", "==", p.result));
      if (p.capstone) base.push(where("capstone", "==", p.capstone));
      if (p.batch) base.push(where("batch", "==", p.batch));
      if (p.campus) base.push(where("campus", "==", p.campus));
      if (p.slot) base.push(where("slot", "==", p.slot));
      // Every active trainer may see and evaluate every student.
      if (p.trainerUid) base.push(where("trainerUid", "==", p.trainerUid));
      // Missing and null legacy assignment fields are included below.
      if (p.evaluatedByUid) base.push(where("evaluatedByUid", "==", p.evaluatedByUid));
    }
    if (p.collection === "correctionRequests" && u.role !== "admin")
      base.push(where("trainerUid", "==", uid));
    const mk = (...first) => {
      const c = [...first, ...base, orderBy(documentId())];
      if (p.cursor) c.push(startAfter(p.cursor));
      c.push(lim(size + 1));
      return query(col(p.collection), ...c);
    };
    if (p.collection === "students" && (p.unassigned || p.search)) {
      // Legacy missing fields cannot be matched by an equality query. Scan the scoped query, not all campuses.
      const matches = [];
      let cursor = p.cursor;
      do {
        const scan = await getDocs(query(col("students"), ...base, orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), lim(200)));
        for (const d of scan.docs) {
          const r = row(d), needle = String(p.search || "").trim().toLowerCase();
          if ((!p.unassigned || !r.trainerUid) && (!needle || `${r.roll || r.id} ${r.name || ""}`.toLowerCase().includes(needle))) matches.push(r);
          if (matches.length > size) return {rows:matches.slice(0,size), next:matches[size-1].id};
        }
        cursor = scan.size === 200 ? scan.docs.at(-1).id : null;
      } while (cursor);
      return {rows:matches, next:null};
    }
    const s = await getDocs(mk());
    return {
      rows: s.docs.slice(0, size).map(row),
      next: s.size > size ? s.docs[size - 1].id : null,
    };
  }
  if (a === "importPreview") {
    admin(u);
    // Duplicate = same roll number already present in the SAME capstone.
    D.check(Array.isArray(p.items) && p.items.length <= 100, "Maximum 100 rows");
    const found = await Promise.all(
      p.items.map(async ({ roll, capstone }) => {
        const q = await getDocs(
          query(col("students"), where("roll", "==", D.id(roll)), where("capstone", "==", capstone || ""), lim(2)),
        );
        return q.empty ? null : { key: `${roll}|${capstone || ""}`, ...row(q.docs[0]), ambiguous: q.size > 1 };
      }),
    );
    return { existing: found.filter(Boolean).map(r => r.key), records: found.filter(Boolean) };
  }
  if (a === "getStudent") {
    const roll = D.id(p.id);
    if (p.capstone) {
      const q = await getDocs(
        query(col("students"), where("roll", "==", roll), where("capstone", "==", p.capstone), lim(1)),
      );
      if (!q.empty) return row(q.docs[0]);
    } else {
      const q = await getDocs(query(col("students"), where("roll", "==", roll), lim(10)));
      if (q.size === 1) return row(q.docs[0]);
      if (q.size > 1)
        fail("invalid-argument", `Roll ${roll} has ${q.size} capstone records. Select a Capstone in the filters first.`);
    }
    // Records created before the capstone upgrade have no roll field yet.
    const snap = await getDoc(ref(`students/${roll}`));
    if (snap.exists() && (!p.capstone || !snap.data().capstone || snap.data().capstone === p.capstone)) return row(snap);
    fail("not-found", "Student not found" + (p.capstone ? " in this capstone" : ""));
  }
  if (a === "studentHistory") {
    const q = await getDocs(query(col("students"), where("roll", "==", D.id(p.roll)), lim(20)));
    return { rows: q.docs.map(row) };
  }
  if (a === "stats") {
    const f = [];
    if (p.capstone) f.push(where("capstone", "==", p.capstone));
    if (p.batch) f.push(where("batch", "==", p.batch));
    for (const k of ["campus", "slot", "trainerUid"]) if (p[k]) f.push(where(k,"==",p[k]));
    const cnt = async (...c) => (await getCountFromServer(query(col("students"), ...f, ...c))).data().count;
    const out = {};
    // Every active trainer may evaluate any student, so counts cover all students.
    const [total, pending, pass, fail2, absent] = await Promise.all([
      cnt(),
      cnt(where("status", "==", "Pending")),
      cnt(where("result", "==", "Pass")),
      cnt(where("result", "==", "Fail")),
      cnt(where("status", "==", "Absent")),
    ]);
    Object.assign(out, { total, pending, pass, fail: fail2, absent, present: await cnt(where("status", "==", "Evaluated")) });
    if (u.role === "admin") {
      try {
        const cs = (await getDocs(col("catalog"))).docs.map(row).filter((c) => c.kind === "campus" && c.active);
        out.campuses = await Promise.all(
          cs.map(async (c) => {
            const k = where("campus", "==", c.id);
            const [t, pa, fa, ab] = await Promise.all([
              cnt(k),
              cnt(k, where("result", "==", "Pass")),
              cnt(k, where("result", "==", "Fail")),
              cnt(k, where("status", "==", "Absent")),
            ]);
            return { name: c.name, total: t, pass: pa, fail: fa, absent: ab, pending: Math.max(0, t - pa - fa - ab) };
          }),
        );
      } catch (e) {
        out.campusError = e.message; out.campuses = [];
      }
      try {
        const ts = (await getDocs(col("users"))).docs.map(row).filter((x) => x.role === "trainer" && x.active);
        const rows2 = await Promise.all(
          ts.map(async (t) => ({ name: t.name, checked: await cnt(where("evaluatedByUid", "==", t.id)) })),
        );
        out.trainers = rows2.sort((x, y) => y.checked - x.checked).slice(0, 12);
      } catch (e) {
        out.trainerError = e.message; out.trainers = [];
      }
    } else {
      out.checked = await cnt(where("evaluatedByUid", "==", uid));
    }
    try {
      // Scope before ranking; unknown historical totals are not eligible.
      const t = await getDocs(
        query(col("students"), ...f, where("status", "==", "Evaluated")),
      );
      out.top = t.docs
        .map(row)
        .filter((r) => typeof r.total === "number")
        .sort((x, y) => (y.total - x.total) || ((y.project || 0) - (x.project || 0)) || x.id.localeCompare(y.id))
        .slice(0, 3);
    } catch (e) {
      out.top = [];
      out.topError = e.code || e.message;
    }
    return out;
  }
  if (a === "getAvatar") {
    const sn = await getDoc(ref(`avatars/${uid}`));
    return { data: sn.exists() ? sn.data().data : null };
  }
  if (a === "saveAvatar") {
    if (p.data === null) {
      await deleteDoc(ref(`avatars/${uid}`));
      return { ok: true };
    }
    D.check(
      typeof p.data === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.data) && p.data.length < 80000,
      "Please choose a valid, smaller image",
    );
    await setDoc(ref(`avatars/${uid}`), { data: p.data, updatedAt: serverTimestamp() });
    return { ok: true };
  }
  if (a === "profile")
    return mutate(uid, async (tx) => {
      const patch = { name: D.text(p.name, "Name", 100) };
      tx.update(ref(`users/${uid}`), patch);
      audit(tx, uid, a, uid, null, patch);
      return { ok: true };
    });
  if (a === "mark" || a === "editMarks")
    return mutate(uid, async (tx, user2) => {
      if (a === "editMarks") admin(user2);
      const r = ref(`students/${D.id(p.id)}`);
      const [snap, ss] = await Promise.all([tx.get(r), tx.get(ref("settings/exam"))]);
      if (!snap.exists()) fail("not-found", "Student not found");
      const s = snap.data();
      // Any active trainer may evaluate any student; evaluatedBy records who did it.
      if (a === "mark" && user2.role !== "trainer")
        fail("permission-denied", "Only trainers can submit evaluations");
      if (a === "mark" && s.status !== "Pending")
        fail("already-exists", "Already evaluated. Refresh or request a correction.");
      if ((s.version || 0) !== p.version) fail("aborted", "Record changed. Reload before saving.");
      if ((ss.data()?.version || 0) !== p.settingsVersion)
        fail("aborted", "Grading settings changed. Refresh and review the marks again.");
      const reason = a === "editMarks" ? D.text(p.reason, "Correction reason", 1000) : "";
      const grading = D.marks(p, ss.exists() ? ss.data() : D.DEFAULTS);
      const patch = {
        ...grading,
        version: (s.version || 0) + 1,
        evaluatedBy: user2.name,
        evaluatedByUid: uid,
        evaluatedAt: serverTimestamp(),
      };
      tx.update(r, patch);
      tx.set(doc(col("evaluations")), {
        studentId: p.id,
        trainerUid: s.trainerUid,
        actorUid: uid,
        ...patch,
        reason,
      });
      audit(tx, uid, a, p.id, s, { ...patch, reason });
      return { ok: true, result: grading.result };
    });
  if (a === "saveStudent")
    return mutate(uid, async (tx, user2) => {
      admin(user2);
      const roll = D.id(p.roll ?? p.id);
      const capId = D.id(p.capstone);
      const docId = p.create ? recordId(roll, capId) : D.id(p.id);
      const r = ref(`students/${docId}`);
      const unassigned = !p.trainerUid;
      const [old, trainer, settingsSnap, ...catalog] = await Promise.all([
        tx.get(r),
        unassigned ? Promise.resolve(null) : tx.get(ref(`users/${D.id(p.trainerUid)}`)),
        tx.get(ref("settings/exam")),
        ...["campus", "slot", "batch", "capstone"].map((k) => tx.get(ref(`catalog/${D.id(p[k])}`))),
      ]);
      if (!unassigned)
        D.check(
          trainer.exists() && trainer.data().role === "trainer" && trainer.data().active === true,
          "Choose an active trainer",
        );
      ["campus", "slot", "batch", "capstone"].forEach((k, i) =>
        D.check(
          catalog[i].exists() && catalog[i].data().kind === k && catalog[i].data().active === true,
          `Choose an active ${k}`,
        ),
      );
      if (p.create) {
        const dup = await getDocs(
          query(col("students"), where("roll", "==", roll), where("capstone", "==", capId), lim(1)),
        );
        if (old.exists() || !dup.empty) fail("already-exists", `Duplicate: roll ${roll} already exists in this capstone`);
      }
      if (!p.create && (!old.exists() || (old.data().version || 0) !== p.version))
        fail("aborted", "Record changed. Refresh before editing.");
      if (!p.create) D.check((old.data().roll || old.id) === roll && old.data().capstone === capId, "Roll and capstone are immutable; use capstone migration or rollover");
      const info = {
        roll,
        name: D.text(p.name, "Student name", 100),
        trainerUid: unassigned ? "" : p.trainerUid,
        trainer: unassigned ? "" : trainer.data().name,
        campus: p.campus,
        slot: p.slot,
        batch: p.batch,
        capstone: capId,
        campusName: catalog[0].data().name,
        slotName: catalog[1].data().name,
        batchName: catalog[2].data().name,
        capstoneName: catalog[3].data().name,
        version: old.exists() ? (old.data().version || 0) + 1 : 0,
      };
      let data = old.exists() ? info : { ...info, ...pending, createdAt: serverTimestamp() };
      // Past capstone results uploaded from Excel (admin only, create only).
      if (p.create && p.history) {
        const h = p.history;
        const stamp = { evaluatedBy: "Imported (history)", evaluatedByUid: uid, evaluatedAt: serverTimestamp(), imported: true };
        if (h.kind === "marks" || h.kind === "absent") {
          const g = D.marks(
            { absent: h.kind === "absent", noProject: !!h.noProject, viva: h.viva, project: h.project, feedback: h.feedback || "" },
            settingsSnap.exists() ? settingsSnap.data() : D.DEFAULTS,
          );
          data = { ...data, ...g, ...stamp };
        } else if (h.kind === "result" && ["Pass", "Fail"].includes(h.result)) {
          data = {
            ...data,
            status: "Evaluated",
            result: h.result,
            viva: null,
            project: null,
            total: null,
            feedback: h.feedback || "",
            projectNotSubmitted: false,
            ...stamp,
          };
        }
      }
      tx.set(r, data, { merge: true });
      audit(tx, uid, a, docId, old.data(), data);
      return { ok: true };
    });
  if (a === "bulkUpdate") {
    admin(u);
    D.check(Array.isArray(p.ids) && p.ids.length > 0 && p.ids.length <= 2000, "Select 1–2000 students");
    const s = p.set || {};
    const patch = {};
    if (s.trainerUid !== undefined && s.trainerUid !== null && s.trainerUid !== "__keep") {
      if (s.trainerUid === "") Object.assign(patch, { trainerUid: "", trainer: "" });
      else {
        const t = await getDoc(ref(`users/${D.id(s.trainerUid)}`));
        D.check(t.exists() && t.data().role === "trainer" && t.data().active === true, "Choose an active trainer");
        Object.assign(patch, { trainerUid: s.trainerUid, trainer: t.data().name });
      }
    }
    for (const k of ["campus", "slot", "batch"]) {
      if (!s[k]) continue;
      const c = await getDoc(ref(`catalog/${D.id(s[k])}`));
      D.check(c.exists() && c.data().kind === k && c.data().active === true, `Choose an active ${k}`);
      Object.assign(patch, { [k]: s[k], [`${k}Name`]: c.data().name });
    }
    D.check(Object.keys(patch).length > 0, "Choose at least one field to change");
    const ids = [...new Set(p.ids.map(D.id))];
    const operationId = doc(col("auditLog")).id;
    const snapshots = await Promise.all(ids.map(id => getDoc(ref(`students/${id}`))));
    D.check(snapshots.every(s => s.exists()), "Some selected students no longer exist; refresh");
    const changes = snapshots.map(d=>({id:d.id,version:d.data().version || 0,before:Object.fromEntries(Object.keys(patch).map(k=>[k,d.data()[k] ?? null])),after:patch,capstone:d.data().capstone || ""}));
    if(p.preview) return {changes,count:changes.length};
    if(p.expected) D.check(changes.every(c=>p.expected[c.id]===c.version),"Preview is stale; review again");
    let done = 0;
    const succeeded = [], failed = [];
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      try {
        await runTransaction(db, async tx => {
          const current = await Promise.all(chunk.map(id => tx.get(ref(`students/${id}`))));
          current.forEach((d,j) => {
            const old = snapshots[i+j];
            D.check(d.exists() && (d.data().version || 0) === (old.data().version || 0), "Record changed; refresh and retry");
          });
          current.forEach(d => {
            const before = Object.fromEntries(Object.keys(patch).map(k => [k,d.data()[k] ?? null]));
            tx.update(d.ref,{...patch,version:(d.data().version || 0)+1});
            audit(tx,uid,"bulkEdit",d.id,{...before,version:d.data().version || 0},{...patch,operationId,version:(d.data().version || 0)+1});
          });
        });
        succeeded.push(...chunk); done += chunk.length;
      } catch(e) { failed.push(...ids.slice(i).map(id=>({id,error:e.message}))); break; }
      p.onProgress?.(done);
    }
    return {ok:!failed.length, updated:done, operationId,succeeded,failed,changes:changes.filter(c=>succeeded.includes(c.id))};
  }
  if (a === "rollbackBulk") {
    admin(u);
    const operationId=D.id(p.operationId);
    const logs=(await getDocs(query(col("auditLog"),where("after.operationId","==",operationId)))).docs.map(row).filter(r=>r.action==="bulkEdit");
    D.check(logs.length>0,"Bulk operation not found");
    const fields=["trainerUid","trainer","campus","campusName","slot","slotName","batch","batchName"];
    const plan=await Promise.all(logs.map(async l=>{const d=await getDoc(ref(`students/${D.id(l.target)}`));const current=d.data();return {id:l.target,log:l,eligible:!!current&&(current.version||0)===l.after.version&&fields.every(k=>!(k in l.after)||current[k]===l.after[k])};}));
    if(!p.commit)return {eligible:plan.filter(x=>x.eligible).length,skipped:plan.filter(x=>!x.eligible).map(x=>x.id)};
    let restored=0;const skipped=[];
    for(const x of plan){if(!x.eligible){skipped.push(x.id);continue;}try{await mutate(uid,async(tx,user2)=>{admin(user2);const r=ref(`students/${D.id(x.id)}`);const d=await tx.get(r);D.check(d.exists()&&(d.data().version||0)===x.log.after.version&&fields.every(k=>!(k in x.log.after)||d.data()[k]===x.log.after[k]),"Record changed");const patch=Object.fromEntries(fields.filter(k=>Object.hasOwn(x.log.before,k)).map(k=>[k,x.log.before[k]]));tx.update(r,{...patch,version:x.log.after.version+1});audit(tx,uid,"bulkEdit",x.id,x.log.after,{...patch,rollbackOf:operationId,version:x.log.after.version+1});});restored++;}catch(e){skipped.push(x.id);}}
    return {restored,skipped};
  }
  if (a === "assignImportedTrainer") {
    admin(u);
    return mutate(uid, async (tx,user2) => {
      admin(user2);
      const r = ref(`students/${D.id(p.id)}`);
      const [s,t] = await Promise.all([tx.get(r),tx.get(ref(`users/${D.id(p.trainerUid)}`))]);
      D.check(s.exists() && (s.data().version || 0) === p.version && s.data().capstone === p.capstone, "Record changed; re-import preview");
      D.check(t.exists() && t.data().active && t.data().role === "trainer", "Choose active trainer");
      const patch = {trainerUid:p.trainerUid,trainer:t.data().name,version:p.version+1};
      tx.update(r,patch); audit(tx,uid,"bulkEdit",r.id,{trainerUid:s.data().trainerUid || "",trainer:s.data().trainer || ""},patch);
      return {ok:true};
    });
  }
  if (a === "rolloverCapstone") {
    admin(u);
    const from = DEFAULT_CAPSTONES.findIndex(c => c.id === p.from);
    D.check(from >= 2 && from < 5,"Select Month 3, 4 or 5");
    const target = DEFAULT_CAPSTONES[from+1];
    const rows = (await getDocs(query(col("students"),where("capstone","==",p.from),...(p.batch ? [where("batch","==",p.batch)] : [])))).docs.map(row);
    const existing = new Set((await getDocs(query(col("students"),where("capstone","==",target.id)))).docs.map(d=>d.data().roll || d.id));
    const seen = new Set(), eligible = [];
    for (const r of rows) { const roll=r.roll || r.id; D.check(!seen.has(roll),"Duplicate source roll: "+roll); seen.add(roll); if(!existing.has(roll)) eligible.push(r); }
    if (!p.commit) return {target:target.id,create:eligible.length,skip:rows.length-eligible.length};
    let created=0; const errors=[];
    for(const r of eligible) { try { await apiInner("saveStudent",{...r,id:r.roll || r.id,roll:r.roll || r.id,capstone:target.id,create:true,history:null}); created++; } catch(e){errors.push({roll:r.roll || r.id,error:e.message});} }
    return {created,errors};
  }
  if (a === "setupCapstones") {
    admin(u);
    const target = D.id(p.assignTo || LEGACY_CAPSTONE);
    const tc = DEFAULT_CAPSTONES.find((c) => c.id === target);
    D.check(tc, "Unknown capstone");
    const inventory = (await getDocs(col("students"))).docs.map(row);
    const seen = new Set(), conflicts = [], tagged = {};
    for (const r of inventory) {
      const key = `${r.roll || r.id}|${r.capstone || target}`;
      if (seen.has(key)) conflicts.push(key); seen.add(key);
      if(r.capstone) tagged[r.capstone]=(tagged[r.capstone]||0)+1;
    }
    const plan = {moved:inventory.filter(r=>!r.capstone).length,tagged,conflicts,normalize:inventory.filter(r=>!r.roll || r.trainerUid==null).length};
    if(p.preview) return plan;
    D.check(!conflicts.length,"Duplicate roll/month conflicts: "+conflicts.join(", "));
    for (const c of DEFAULT_CAPSTONES) await setDoc(ref(`catalog/${c.id}`), {kind:"capstone",name:c.name,active:true},{merge:true});
    let moved=0, normalized=0;
    const targets=inventory.filter(r=>!r.capstone || !r.roll || r.trainerUid==null);
    for(let i=0;i<targets.length;i+=100) {
      const chunk=targets.slice(i,i+100);
      await runTransaction(db,async tx=>{
        const current=await Promise.all(chunk.map(r=>tx.get(ref(`students/${D.id(r.id)}`))));
        current.forEach((d,j)=>{const old=chunk[j];D.check(d.exists()&&(d.data().version||0)===(old.version||0)&&d.data().capstone===old.capstone,"Student data changed during migration. Stop and review; rerun after backup.");});
        current.forEach(d=>{const old=d.data();const patch={roll:old.roll||d.id,version:(old.version||0)+1};if(!old.capstone)Object.assign(patch,{capstone:tc.id,capstoneName:tc.name});if(old.trainerUid==null)patch.trainerUid="";tx.update(d.ref,patch);});
      });
      moved+=chunk.filter(r=>!r.capstone).length;normalized+=chunk.filter(r=>!r.roll||r.trainerUid==null).length;p.onProgress?.(moved);
    }
    const b = writeBatch(db);
    b.set(doc(col("auditLog")), {
      actorUid: uid,
      action: "capstoneSetup",
      target: tc.id,
      before: null,
      after: { moved, normalized },
      createdAt: serverTimestamp(),
    });
    await b.commit();
    return { ok: true, moved, normalized };
  }
  if (a === "deleteStudent" || a === "resetStudent")
    return mutate(uid, async (tx, user2) => {
      admin(user2);
      const r = ref(`students/${D.id(p.id)}`);
      const s = await tx.get(r);
      D.check(s.exists(), "Student missing");
      if ((s.data().version || 0) !== p.version) fail("aborted", "Record changed. Refresh");
      const reason = a === "resetStudent" && !p.reason ? "Reset by admin" : D.text(p.reason, "Reason", 1000);
      if (a === "deleteStudent") tx.delete(r);
      else tx.update(r, { ...pending, version: (s.data().version || 0) + 1 });
      audit(tx, uid, a, p.id, s.data(), { reason });
      return { ok: true };
    });
  if (a === "correction")
    return mutate(uid, async (tx, user2) => {
      const s = await tx.get(ref(`students/${D.id(p.studentId)}`));
      D.check(s.exists() && s.data().status !== "Pending", "An evaluation is required");
      if (user2.role !== "trainer" || (s.data().trainerUid !== uid && s.data().evaluatedByUid !== uid))
        fail("permission-denied", "Only the assigned or evaluating trainer can request a correction");
      const data = {
        studentId: p.studentId,
        trainerUid: uid,
        reason: D.text(p.reason, "Reason", 2000),
        status: "Open",
        createdAt: serverTimestamp(),
      };
      tx.set(doc(col("correctionRequests")), data);
      audit(tx, uid, a, p.studentId, null, data);
      return { ok: true };
    });
  if (a === "resolveCorrection")
    return mutate(uid, async (tx, user2) => {
      admin(user2);
      const r = ref(`correctionRequests/${D.id(p.id)}`);
      const s = await tx.get(r);
      D.check(s.exists() && s.data().status === "Open", "Request already closed");
      const patch = {
        status: "Closed",
        resolution: D.text(p.resolution, "Resolution", 2000),
        resolvedBy: uid,
        resolvedAt: serverTimestamp(),
      };
      tx.update(r, patch);
      audit(tx, uid, a, p.id, s.data(), patch);
      return { ok: true };
    });
  if (a === "settings")
    return mutate(uid, async (tx, user2) => {
      admin(user2);
      const r = ref("settings/exam");
      const s = await tx.get(r);
      const cur = s.data()?.version || 0;
      if (cur !== (p.version || 0)) fail("aborted", "Settings changed. Reload");
      const data = { ...D.settings(p), version: s.exists() ? cur + 1 : 0 };
      tx.set(r, data);
      audit(tx, uid, a, "exam", s.data(), data);
      return { ok: true };
    });
  if (a === "catalog" || a === "announcement")
    return mutate(uid, async (tx, user2) => {
      admin(user2);
      const name = a === "catalog" ? "catalog" : "announcements";
      const r = p.id ? ref(`${name}/${D.id(p.id)}`) : doc(col(name));
      const old = await tx.get(r);
      let data;
      if (a === "catalog") {
        D.check(["campus", "slot", "batch", "capstone"].includes(p.kind), "Invalid kind");
        data = { kind: p.kind, name: D.text(p.name, "Name", 100), active: p.active === true };
      } else
        data = {
          title: D.text(p.title, "Title", 150),
          body: D.text(p.body, "Message", 5000),
          authorUid: uid,
          updatedAt: serverTimestamp(),
        };
      if (p.remove) {
        D.check(old.exists(), "Record missing");
        tx.delete(r);
      } else tx.set(r, data);
      audit(tx, uid, a, r.id, old.data(), p.remove ? null : data);
      return { ok: true };
    });
  if (a === "createUser") {
    admin(u);
    D.check(["admin", "trainer"].includes(p.role), "Invalid role");
    const name = D.text(p.name, "Name", 100),
      email = D.text(p.email, "Email", 200),
      password = D.text(p.password, "Password", 128);
    D.check(password.length >= 10, "Use at least 10 password characters");
    // A second Firebase app creates the login so the admin stays signed in.
    const second = initializeApp(firebaseConfig, "secondary-" + Date.now());
    try {
      const sAuth = getAuth(second);
      if (import.meta.env.VITE_USE_EMULATORS === "true")
        connectAuthEmulator(sAuth, "http://127.0.0.1:9099", { disableWarnings: true });
      const created = await createUserWithEmailAndPassword(sAuth, email, password);
      try {
        await mutate(uid, async (tx, user2) => {
          admin(user2);
          const data = { name, email, role: p.role, active: true, createdAt: serverTimestamp() };
          tx.set(ref(`users/${created.user.uid}`), data);
          audit(tx, uid, a, created.user.uid, null, { name, email, role: p.role });
        });
      } catch (e) {
        await created.user.delete().catch(() => {});
        throw e;
      }
      await signOut(sAuth);
    } finally {
      await deleteApp(second);
    }
    return { ok: true };
  }
  if (a === "manageUser") {
    admin(u);
    const target = D.id(p.uid);
    D.check(target !== uid, "You cannot change your own access");
    D.check(["edit", "disable", "enable", "delete", "approve"].includes(p.operation), "Invalid operation");
    await mutate(uid, async (tx, user2) => {
      admin(user2);
      const r = ref(`users/${target}`);
      const [s, owner] = await Promise.all([
        tx.get(r),
        tx.get(ref("system/bootstrap")),
      ]);
      D.check(s.exists(), "User missing");
      D.check(
        owner.data()?.ownerUid !== target,
        "Bootstrap owner access is protected",
      );
      let patch = {};
      if (p.operation === "disable") patch = { active: false };
      if (p.operation === "enable") patch = { active: true };
      if (p.operation === "delete") patch = { active: false, role: "deleted", deletedAt: serverTimestamp() };
      if (["approve", "edit"].includes(p.operation)) {
        D.check(["trainer", "admin"].includes(p.role), "Invalid role");
        patch = {
          name: D.text(p.name, "Name", 100),
          role: p.role,
          ...(p.operation === "approve" ? { active: true } : {}),
        };
      }
      tx.update(r, patch);
      audit(tx, uid, a, target, s.data(), { ...patch, operation: p.operation });
    });
    return { ok: true };
  }
  if (a === "backupPage") {
    admin(u);
    D.check(
      ["students", "evaluations", "users", "settings", "catalog", "announcements", "correctionRequests", "auditLog", "system", "tests"].includes(p.collection) || /^tests\/[A-Za-z0-9_-]+\/(questions|keys|roster|attempts|sessions|attemptArchive)$/.test(p.collection),
      "Invalid export collection",
    );
    const c = [orderBy(documentId())];
    if (p.cursor) c.push(startAfter(p.cursor));
    c.push(lim(101));
    const s = await getDocs(query(col(p.collection), ...c));
    return { rows: s.docs.slice(0, 100).map(row), next: s.size > 100 ? s.docs[99].id : null };
  }
  fail("invalid-argument", "Unknown action");
}
