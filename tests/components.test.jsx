import React from "react";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
const mock = vi.hoisted(() => ({
  profile: {
    uid: "t1",
    role: "trainer",
    active: true,
    name: "Trainer",
    email: "t@example.test",
  },
  exists: true,
  api: vi.fn(),
  logout: vi.fn(),
}));
vi.mock("../src/firebase", () => ({
  configured: true,
  auth: { currentUser: { uid: "t1" } },
  db: {},
  api: mock.api,
  persistenceReady: Promise.resolve(),
}));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (_a, cb) => {
    queueMicrotask(() => cb({ uid: "t1" }));
    return () => {};
  },
  signOut: mock.logout,
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  EmailAuthProvider: { credential: vi.fn() },
  reauthenticateWithCredential: vi.fn(),
  updatePassword: vi.fn(),
}));
vi.mock("firebase/firestore", () => ({
  doc: (_db, col) => ({ col }),
  getDocFromServer: async () => ({ exists: () => mock.exists }),
  onSnapshot: (ref, cb) => {
    queueMicrotask(() =>
      cb({
        exists: () => true,
        data: () =>
          ref.col === "users"
            ? mock.profile
            : {
                vivaMax: 30,
                projectMax: 70,
                passTotal: 40,
                vivaMin: 12,
                sessionMinutes: 5,
                version: 0,
              },
      }),
    );
    return () => {};
  },
}));
import App from "../src/App";
import Portal from "../src/pages/Portal";
const student = {
  id: "S1",
  name: "Student One",
  trainerUid: "t1",
  trainer: "Trainer",
  campus: "Campus",
  slot: "Morning",
  batch: "B1",
  status: "Pending",
  version: 0,
};
const settings = {
  vivaMax: 30,
  projectMax: 70,
  passTotal: 40,
  vivaMin: 12,
  sessionMinutes: 5,
  version: 0,
};
beforeEach(() => {
  location.hash = "";
  mock.profile = {
    uid: "t1",
    role: "trainer",
    active: true,
    name: "Trainer",
    email: "t@example.test",
  };
  mock.exists = true;
  mock.logout.mockReset();
  mock.api.mockReset();
  mock.api.mockImplementation(async (action) => {
    if (action === "stats")
      return { total: 1, pending: 1, pass: 0, fail: 0, absent: 0 };
    if (action === "list") return { rows: [student], next: null };
    if (action === "getStudent") return student;
    return { ok: true };
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
describe("account and navigation", () => {
  it("pending account shows only message and logout, no sidebar", async () => {
    mock.profile = { ...mock.profile, role: "pending", active: false };
    render(<App />);
    await screen.findByRole("heading", { name: "Account Not Active" });
    expect(document.querySelector("aside")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Logout" }));
    expect(mock.logout).toHaveBeenCalled();
  });
  it("active trainer can open and close mobile navigation; unknown route has recovery", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: "Dashboard", exact: true });
    const button = screen.getByRole("button", { name: "Open menu" });
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(
      screen.getByRole("button", { name: "All Students" }),
    );
    await screen.findByRole("heading", {
      name: "All Students",
      exact: true,
    });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    location.hash = "does-not-exist";
    fireEvent(window, new Event("hashchange"));
    await screen.findByRole("heading", { name: "404 — Page not found" });
  });
  it("idle session signs out after configured time", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: "Dashboard", exact: true });
    vi.useFakeTimers(); // remount to install interval on fake clock
    cleanup();
    render(<App />);
    await vi.runAllTicks();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(301000);
    expect(mock.logout).toHaveBeenCalled();
  });
});
describe("marking workflow", () => {
  async function open() {
    render(
      <Portal
        tab="mark"
        profile={mock.profile}
        settings={settings}
        navigate={vi.fn()}
      />,
    );
    await screen.findByText("Student One");
    fireEvent.click(screen.getByRole("button", { name: "Mark", exact: true }));
    fireEvent.change(screen.getByLabelText("Viva / 30"), {
      target: { value: "20" },
    });
    fireEvent.change(screen.getByLabelText("Project / 70"), {
      target: { value: "50" },
    });
  }
  it("requires confirmation before server submission", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Review & submit" }));
    expect(mock.api.mock.calls.filter(([a]) => a === "mark")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Confirm submission" }));
    await screen.findByText("Evaluation submitted successfully.");
    expect(mock.api).toHaveBeenCalledWith(
      "mark",
      expect.objectContaining({
        id: "S1",
        viva: 20,
        project: 50,
        version: 0,
        settingsVersion: 0,
      }),
    );
  });
  it("keeps the dialog and inputs when server reports a conflict", async () => {
    await open();
    const implementation = mock.api.getMockImplementation();
    mock.api.mockImplementation((action, payload) =>
      action === "mark"
        ? Promise.reject(new Error("Record changed. Reload before saving."))
        : implementation(action, payload),
    );
    fireEvent.click(screen.getByRole("button", { name: "Review & submit" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm submission" }));
    await screen.findAllByText("Record changed. Reload before saving.");
    expect(
      screen.getByRole("heading", { name: "Confirm evaluation" }),
    ).toBeTruthy();
    expect(screen.getByLabelText("Viva / 30").value).toBe("20");
  });
  it("shows a retry action for data loading failures", async () => {
    mock.api.mockRejectedValueOnce(new Error("Network unavailable"));
    render(
      <Portal
        tab="students"
        profile={mock.profile}
        settings={settings}
        navigate={vi.fn()}
      />,
    );
    await screen.findByText("Network unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Student One");
  });
});

it("existing profile login does not depend on ensureProfile backend availability", async () => {
  const implementation = mock.api.getMockImplementation();
  mock.api.mockImplementation((action, payload) =>
    action === "ensureProfile"
      ? Promise.reject(
          Object.assign(new Error("internal [0]"), {
            code: "functions/internal",
          }),
        )
      : implementation(action, payload),
  );
  render(<App />);
  await screen.findByRole("heading", { name: "Dashboard", exact: true });
  expect(
    mock.api.mock.calls.some(([action]) => action === "ensureProfile"),
  ).toBe(false);
});
it("missing profile still requires secure server creation and identifies backend failure", async () => {
  mock.exists = false;
  mock.api.mockRejectedValue(
    Object.assign(new Error("internal [0]"), { code: "functions/internal" }),
  );
  render(<App />);
  await screen.findByRole("heading", { name: "Unable to load your account" });
  expect(screen.getByRole("alert").textContent).toContain(
    "Create pending account",
  );
  expect(screen.getByRole("alert").textContent).toContain("Firestore");
  expect(document.querySelector("aside")).toBeNull();
});
