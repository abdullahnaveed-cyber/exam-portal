const { chromium } = require("@playwright/test");
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
(async () => {
  const vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1"],
    {
      env: {
        ...process.env,
        VITE_FB_API_KEY: "fake-key",
        VITE_FB_AUTH_DOMAIN: "demo-exam-portal.firebaseapp.com",
        VITE_FB_PROJECT_ID: "demo-exam-portal",
        VITE_FB_APP_ID: "demo-app",
        VITE_USE_EMULATORS: "true",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let browser;
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Vite startup timeout")),
        20000,
      );
      vite.stdout.on("data", (d) => {
        if (d.toString().includes("Local:")) {
          clearTimeout(timer);
          resolve();
        }
      });
      vite.on("exit", (c) => reject(new Error("Vite exit " + c)));
    });
    browser = await chromium.launch({
      executablePath: "/usr/bin/chromium",
      headless: true,
      args: ["--no-sandbox"],
    });
    const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      }),
      page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    async function login(email) {
      await page.goto("http://127.0.0.1:5173");
      await page.getByLabel("Email address").fill(email);
      await page
        .getByLabel("Password", { exact: true })
        .fill("Test-password-123");
      await page.getByRole("button", { name: "Login", exact: true }).click();
      await page
        .getByRole("heading", { name: "Dashboard", exact: true })
        .waitFor();
    }
    await login("owner@example.test");
    await page.getByText("50 of 57 completed").count();
    await page.screenshot({
      path: "/tmp/exam-admin-desktop.png",
      fullPage: true,
    });
    for (const label of [
      "Students",
      "Add / Import",
      "Trainers & Admins",
      "Corrections",
      "Reports",
      "Campus / Slot / Batch",
      "Settings",
      "Audit Log",
      "Announcements",
      "Full Export",
      "My Profile",
    ]) {
      await page
        .locator("aside")
        .getByRole("button", { name: label, exact: true })
        .click();
      await page.locator("header h1").filter({ hasText: label }).waitFor();
    }
    await page.goto("http://127.0.0.1:5173/#students");
    await page.getByPlaceholder("Exact roll number").fill("LOAD-000");
    await page
      .getByRole("button", { name: "Find student", exact: true })
      .click();
    await page.getByRole("dialog").waitFor();
    await page.screenshot({ path: "/tmp/exam-marksheet.png", fullPage: true });
    await page.getByRole("button", { name: "Close dialog" }).click();
    await page
      .locator("aside")
      .getByRole("button", { name: "Logout", exact: true })
      .click();
    await login("trainer0@example.test");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: "/tmp/exam-trainer-mobile.png",
      fullPage: true,
    });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      "Mobile dashboard must not overflow",
    );
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.screenshot({
      path: "/tmp/exam-mobile-menu.png",
      fullPage: true,
    });
    await page
      .locator("aside")
      .getByRole("button", { name: "Marking", exact: true })
      .click();
    await page.getByPlaceholder("Exact roll number").fill("INVALID");
    await page
      .getByRole("button", { name: "Find student", exact: true })
      .click();
    await page.getByRole("dialog").waitFor();
    await page.getByLabel("Viva / 30").fill("25");
    await page.getByLabel("Project / 70").fill("50");
    await page.getByRole("button", { name: "Review & submit" }).click();
    await page.getByRole("heading", { name: "Confirm evaluation" }).waitFor();
    await page.getByRole("button", { name: "Confirm submission" }).click();
    await page.getByText("Evaluation submitted successfully.").waitFor();
    await page.getByRole("button", { name: "Open menu" }).click();
    await page
      .locator("aside")
      .getByRole("button", { name: "Logout", exact: true })
      .click();
    await page
      .getByRole("button", { name: "New trainer? Request access" })
      .click();
    await page.getByLabel("Email address").fill("new-signup@example.test");
    await page
      .getByLabel("Password", { exact: true })
      .fill("Test-password-123");
    await page
      .getByRole("button", { name: "Request access", exact: true })
      .click();
    await page.getByRole("heading", { name: "Account Not Active" }).waitFor();
    assert.equal(await page.locator("aside").count(), 0);
    await page.screenshot({ path: "/tmp/exam-inactive.png", fullPage: true });
    assert.deepEqual(errors, []);
    console.log(
      "UI checks passed: admin navigation, marksheet, mobile sidebar/overflow, trainer submit, pending signup without sidebar.",
    );
  } finally {
    if (browser) await browser.close();
    vite.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
