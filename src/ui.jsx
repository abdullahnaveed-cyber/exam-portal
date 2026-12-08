import { Component, useEffect, useState } from "react";
import { api } from "./firebase";
export const message = (e) => {
  const code = String(e?.code || "");
  if (code === "permission-denied")
    return (
      "You do not have permission to do that. Your account may be inactive, or the requested change is outside your role. [" +
      code +
      "]" +
      (e?.action ? " (action: " + e.action + ")" : "") +
      (e?.message ? " — " + e.message : "")
    );
  if (code === "unauthenticated")
    return "Your session has expired. Log in and try again. [" + code + "]";
  if (code === "not-found") return e?.message || "The record no longer exists.";
  if (code === "already-exists") return e?.message || "That record already exists.";
  if (code === "aborted")
    return e?.message || "The record changed while you were editing. Reload and retry.";
  if (code === "failed-precondition")
    return (
      "Firestore needs a composite index for this query. Deploy firestore.indexes.json (firebase deploy --only firestore:indexes) or open the index link in the browser console. " +
      (e?.message || "")
    );
  if (code === "resource-exhausted")
    return "Firestore quota reached. Wait a moment and retry. [" + code + "]";
  if (code === "functions/internal" || code === "functions/not-found")
    return (
      "The optional Cloud Function backend is not reachable. This Spark build does not require it; check that VITE_FB_PROJECT_ID is correct. [" +
      code +
      "]"
    );
  if (code === "internal" || code === "firestore/internal")
    return (
      "Firestore could not complete this request. Check the Firebase project/database and the browser Network/Console error details. [" +
      code +
      "]"
    );
  if (code.includes("unavailable") || code.includes("network"))
    return (
      "Connection failed. Check your internet and retry. " + (e?.message || "")
    );
  if (code.includes("deadline"))
    return "Request timed out. Refresh the record before retrying a save.";
  return e?.message || "Something went wrong. Please retry.";
};
export function ErrorBox({ error, retry }) {
  return error ? (
    <div className="toast err" role="alert">
      {error}{" "}
      {retry && (
        <button className="btn sm sec" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  ) : null;
}
export function Badge({ row }) {
  return (
    <span
      className={`badge ${row.result === "Pass" ? "ok" : row.status === "Pending" ? "warn" : "bad"}`}
    >
      {row.result || row.status}
    </span>
  );
}
export function Field({ label, ...props }) {
  return (
    <label className="f">
      {label}
      <input {...props} />
    </label>
  );
}
export function Select({ label, children, ...props }) {
  return (
    <label className="f">
      {label}
      <select {...props}>{children}</select>
    </label>
  );
}
export function Modal({ title, children, onClose }) {
  useEffect(() => {
    const f = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [onClose]);
  return (
    <div className="modal-backdrop">
      <section
        className="modal card"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="row between">
          <h2>{title}</h2>
          <button
            className="btn sec"
            onClick={onClose}
            aria-label="Close dialog"
          >
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function usePage(collection, filters = {}) {
  const key = JSON.stringify(filters);
  const [state, set] = useState({
    rows: [],
    loading: true,
    error: "",
    next: null,
  });
  const [cursor, setCursor] = useState(null);
  const [history, setHistory] = useState([]);
  const [revision, bump] = useState(0);
  useEffect(() => {
    setCursor(null);
    setHistory([]);
  }, [collection, key]);
  useEffect(() => {
    let alive = true;
    set({rows:[],next:null,loading:true,error:""});
    api("list", { collection, ...JSON.parse(key), cursor })
      .then((r) => alive && set({ ...r, loading: false, error: "" }))
      .catch(
        (e) =>
          alive &&
          set({ rows: [], loading: false, error: message(e), next: null }),
      );
    return () => {
      alive = false;
    };
  }, [collection, key, cursor, revision]);
  return {
    ...state,
    reload: () => bump((n) => n + 1),
    nextPage: () => {
      setHistory((h) => [...h, cursor]);
      setCursor(state.next);
    },
    previous: () => {
      setCursor(history.at(-1) || null);
      setHistory((h) => h.slice(0, -1));
    },
    canPrevious: history.length > 0,
  };
}
export function Pager({ page }) {
  return (
    <div className="row between">
      <small>Up to 50 records per page</small>
      <div className="row">
        <button
          className="btn sec"
          disabled={!page.canPrevious || page.loading}
          onClick={page.previous}
        >
          Previous
        </button>
        <button
          className="btn sec"
          disabled={!page.next || page.loading}
          onClick={page.nextPage}
        >
          Next
        </button>
        <button
          className="btn sec"
          disabled={page.loading}
          onClick={page.reload}
        >
          Refresh
        </button>
      </div>
    </div>
  );
}
export function PageState({ page }) {
  return (
    <>
      {page.loading && <p role="status">Loading records…</p>}
      <ErrorBox error={page.error} retry={page.reload} />
      {!page.loading && !page.error && !page.rows.length && (
        <p className="empty">No records found.</p>
      )}
    </>
  );
}
export function download(name, data, type = "application/json") {
  const url = URL.createObjectURL(
    new Blob(
      [typeof data === "string" ? data : JSON.stringify(data, null, 2)],
      { type },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function allPages(
  collection,
  action = "list",
  filters = {},
  progress = () => {},
) {
  let rows = [],
    cursor = null;
  do {
    const r = await api(action, { collection, cursor, limit: 100, ...filters });
    rows.push(...r.rows);
    cursor = r.next;
    progress(rows.length);
  } while (cursor);
  return rows;
}
export function date(v) {
  const seconds = v?.seconds ?? v?._seconds;
  return seconds ? new Date(seconds * 1000).toLocaleString() : "";
}
export class Boundary extends Component {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="card center">
        <h1>Something went wrong</h1>
        <p>Please reload. Unsaved changes may be lost.</p>
        <button className="btn" onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
