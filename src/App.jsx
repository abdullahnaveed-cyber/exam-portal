import { lazy, Suspense, useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import { doc, onSnapshot, getDocFromServer } from "firebase/firestore";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  UserCog,
  FilePenLine,
  FileBarChart,
  Layers,
  Settings as SettingsIcon,
  ScrollText,
  Megaphone,
  Download,
  CircleUser,
  ClipboardCheck,
  BadgeCheck,
  Menu,
  X,
  Sun,
  Moon,
  LogOut,
} from "./icons";
import { auth, db, api, configured, persistenceReady } from "./firebase";
import { DEFAULTS as SETTINGS_DEFAULTS } from "./domain";
import { ErrorBox, Field, message, Boundary } from "./ui";
import Portal from "./pages/Portal";
import { parseRoute } from "./capstone";
const TakeTest = lazy(() => import("./pages/TakeTest"));
export const DEFAULTS = { ...SETTINGS_DEFAULTS, version: 0 };
function Login() {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [signup, setSignup] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [info, setInfo] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await persistenceReady;
      if (signup)
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      else await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function reset() {
    if (!email) return setError("Enter your email first.");
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo("If an account exists, check your email for a reset link.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth">
      <div className="frame">
        <div className="split">
          <div className="left">
            <div className="brand-big">
              Exam<b>Portal</b>
            </div>
            <h2 className="welcome">
              Every evaluation.
              <br />
              One clear record.
            </h2>
            <p>Secure access for trainers and administrators.</p>
          </div>
          <form className="right" onSubmit={submit}>
            <h2>{signup ? "Request an account" : "Welcome back"}</h2>
            <p className="sub">
              {signup
                ? "An administrator must approve your account."
                : "Sign in to continue your evaluations."}
            </p>
            <Field
              label="Email address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Field
              label="Password"
              type="password"
              required
              minLength={signup ? 10 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <ErrorBox error={error} />
            {info && <p className="okmsg">{info}</p>}
            <button className="btn big" disabled={busy}>
              {busy ? "Please wait…" : signup ? "Request access" : "Login"}
            </button>
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={reset}
            >
              Forgot password?
            </button>
            <button
              type="button"
              className="link"
              onClick={() => {
                setSignup(!signup);
                setError("");
              }}
            >
              {signup
                ? "Already have an account? Login"
                : "New trainer? Request access"}
            </button>
            <p className="pow">
              Powered by <b>Graphon Technology</b>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
const NAV_ICON = {
  dashboard: LayoutDashboard,
  students: Users,
  add: UserPlus,
  users: UserCog,
  corrections: FilePenLine,
  reports: FileBarChart,
  catalog: Layers,
  settings: SettingsIcon,
  audit: ScrollText,
  announcements: Megaphone,
  backup: Download,
  profile: CircleUser,
  mark: ClipboardCheck,
  evaluations: BadgeCheck,
  tests: FilePenLine,
};
const adminNav = [
  ["dashboard", "Dashboard"],
  ["students", "Students"],
  ["add", "Add / Import"],
  ["users", "Trainers & Admins"],
  ["corrections", "Corrections"],
  ["reports", "Reports"],
  ["tests", "MCQ Tests"],
  ["catalog", "Campus / Slot / Batch / Capstone"],
  ["settings", "Settings"],
  ["audit", "Audit Log"],
  ["announcements", "Announcements"],
  ["backup", "Full Export"],
  ["profile", "My Profile"],
];
const trainerNav = [
  ["dashboard", "Dashboard"],
  ["students", "All Students"],
  ["mark", "Marking"],
  ["evaluations", "Evaluations"],
  ["corrections", "Correction Requests"],
  ["announcements", "Notices"],
  ["profile", "My Profile"],
];
function Session({ minutes, onTimeout }) {
  useEffect(() => {
    let last = Date.now();
    const active = () => {
      last = Date.now();
    };
    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach((e) =>
      window.addEventListener(e, active, { passive: true }),
    );
    const timer = setInterval(() => {
      if (Date.now() - last > minutes * 60000) onTimeout();
    }, 1000);
    return () => {
      clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, active));
    };
  }, [minutes, onTimeout]);
  return null;
}
const logout = () => signOut(auth);
function Application() {
  const [profile, setProfile] = useState(undefined),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [settings, setSettings] = useState(DEFAULTS),
    [route, setRoute] = useState(parseRoute()),
    [mobile, setMobile] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [avatar, setAvatar] = useState(null),
    [online, setOnline] = useState(navigator.onLine),
    [dark, setDark] = useState(localStorage.getItem("theme") === "dark");
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const change = () => setRoute(parseRoute());
    window.addEventListener("hashchange", change);
    const connectivity = () => setOnline(navigator.onLine);
    window.addEventListener("online", connectivity);
    window.addEventListener("offline", connectivity);
    return () => {
      window.removeEventListener("hashchange", change);
      window.removeEventListener("online", connectivity);
      window.removeEventListener("offline", connectivity);
    };
  }, []);
  useEffect(() => {
    let stopProfile = () => {},
      generation = 0;
    const off = onAuthStateChanged(auth, async (user) => {
      const current = ++generation;
      stopProfile();
      setProfile(undefined);
      setError("");
      if (!user) {
        setProfile(null);
        return;
      }
      let stage = "Read account profile";
      try {
        const existing = await getDocFromServer(doc(db, "users", user.uid));
        if (generation !== current) return;
        if (!existing.exists()) {
          stage = "Create pending account (Firestore / ensureProfile)";
          await api("ensureProfile");
        }
        if (generation !== current) return;
        stopProfile = onSnapshot(
          doc(db, "users", user.uid),
          (s) => {
            setError("");
            setProfile({ uid: user.uid, ...s.data() });
          },
          (e) => setError("Profile subscription: " + message(e)),
        );
      } catch (e) {
        if (generation === current) setError(stage + ": " + message(e));
      }
    });
    return () => {
      generation++;
      off();
      stopProfile();
    };
  }, [retry]);
  useEffect(() => {
    if (!profile?.active) return;
    return onSnapshot(
      doc(db, "settings", "exam"),
      (s) => setSettings(s.exists() ? { ...DEFAULTS, ...s.data() } : DEFAULTS),
      (e) => setError("Read exam settings: " + message(e)),
    );
  }, [profile?.active]);
  useEffect(() => {
    if (!profile?.active) return;
    let live = true;
    api("getAvatar")
      .then((r) => live && setAvatar(r?.data || null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [profile?.active]);
  useEffect(() => {
    const esc = (e) => e.key === "Escape" && setMobile(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, []);
  useEffect(() => {
    document.body.style.overflow = mobile ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobile]);
  const isSmall = () =>
    typeof window.matchMedia !== "function" ||
    window.matchMedia("(max-width: 800px)").matches;
  const toggleMenu = () => (isSmall() ? setMobile((m) => !m) : setCollapsed((c) => !c));
  const { tab, params } = route;
  const navigate = (k) => {
    location.hash = k;
    setMobile(false);
  };
  if (error)
    return (
      <div className="center card">
        <h1>Unable to load your account</h1>
        <ErrorBox
          error={error}
          retry={() => {
            setError("");
            setRetry((n) => n + 1);
          }}
        />
        <button className="btn sec" onClick={logout}>
          Logout
        </button>
      </div>
    );
  if (profile === undefined)
    return (
      <div className="center card" role="status">
        <h2>Connecting to Exam Portal…</h2>
        <p>If this takes too long, check your connection.</p>
        <button className="btn sec" onClick={() => setRetry((n) => n + 1)}>
          Retry
        </button>
      </div>
    );
  if (!profile) return <Login />;
  if (profile.active !== true || !["trainer", "admin"].includes(profile.role))
    return (
      <div className="center card inactive">
        <h1>Account Not Active</h1>
        <p>
          Your account is awaiting approval or has been disabled. Please contact
          your administrator.
        </p>
        {profile.role === "pending" && (
          <p>
            <small>
              New accounts must be approved by an administrator
              (Trainers &amp; Admins → Approve).
            </small>
          </p>
        )}
        <p>
          <small>
            Signed in as {profile.email || "unknown"} · role:{" "}
            {String(profile.role ?? "missing")} · active:{" "}
            {String(profile.active ?? "missing")}
          </small>
        </p>
        <button className="btn" onClick={logout}>
          Logout
        </button>
      </div>
    );
  const nav = profile.role === "admin" ? adminNav : trainerNav,
    title = nav.find((n) => n[0] === tab)?.[1];
  return (
    <div className={`shell ${collapsed ? "collapsed" : ""}`}>
      <Session minutes={settings.sessionMinutes} onTimeout={logout} />
      {mobile && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={`side ${mobile ? "open" : ""}`}>
        <div className="logo">
          <i>E</i>Exam Portal
          <button
            className="side-close"
            aria-label="Close menu"
            onClick={() => setMobile(false)}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <small className="nav-label">
          {profile.role === "admin" ? "ADMINISTRATION" : "TRAINER WORKSPACE"}
        </small>
        {nav.map(([key, label]) => (
          <button
            key={key}
            className={`nav ${tab === key ? "on" : ""}`}
            onClick={() => navigate(key)}
          >
            {(() => {
              const Icon = NAV_ICON[key];
              return Icon ? <Icon size={18} aria-hidden="true" /> : null;
            })()}
            <span>{label}</span>
          </button>
        ))}
        <div className="grow" />
        <button className="nav" onClick={logout}>
          <LogOut size={18} aria-hidden="true" />
          <span>Logout</span>
        </button>
      </aside>
      <div className="content">
        <header className="top">
          <button
            className="btn sec hamburger"
            aria-label="Open menu"
            aria-expanded={isSmall() ? mobile : !collapsed}
            onClick={toggleMenu}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <h1>{title || "Page not found"}</h1>
          <div className="row">
            <button className="btn sec sm" onClick={() => setDark(!dark)}>
              {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}{" "}
              {dark ? "Light" : "Dark"} mode
            </button>
            <div className="user">
              <span>
                {profile.name}
                <br />
                <small>{profile.role}</small>
              </span>
              <div className="av">
                {avatar ? <img src={avatar} alt="" /> : profile.name?.[0] || "U"}
              </div>
            </div>
          </div>
        </header>
        <main>
          {!online && (
            <ErrorBox error="You are offline. Reconnect before saving; unsaved marks remain on this screen." />
          )}
          {title ? (
            <Portal
              key={tab + JSON.stringify(params)}
              tab={tab}
              params={params}
              navigate={navigate}
              profile={profile}
              settings={settings}
              avatar={avatar}
              setAvatar={setAvatar}
            />
          ) : (
            <div className="card">
              <h2>404 — Page not found</h2>
              <button className="btn" onClick={() => navigate("dashboard")}>
                Back to dashboard
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
function useRoute() {
  const [r, setR] = useState(parseRoute());
  useEffect(() => {
    const f = () => setR(parseRoute());
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return r;
}
export default function App() {
  const route = useRoute();
  return (
    <Boundary>
      {configured && route.tab === "take" ? (
        <Suspense fallback={<div className="card center" role="status">Loading test…</div>}>
          <TakeTest testId={route.params.t} />
        </Suspense>
      ) : configured ? (
        <Application />
      ) : (
        <div className="card center">
          <h1>Configuration required</h1>
          <p>
            Set the four VITE_FB environment variables from .env.example and
            rebuild. See DEPLOYMENT.md.
          </p>
        </div>
      )}
    </Boundary>
  );
}
