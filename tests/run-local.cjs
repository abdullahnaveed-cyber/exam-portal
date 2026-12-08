const { spawn, spawnSync } = require("node:child_process");
const adapter = spawn(process.execPath, ["tests/local-callable-server.cjs"], {
  stdio: ["ignore", "pipe", "pipe"],
});
adapter.stderr.on("data", (d) => process.stderr.write(d));
let ran = false;
adapter.stdout.on("data", (d) => {
  process.stdout.write(d);
  if (ran || !d.toString().includes("ready")) return;
  ran = true;
  try {
    for (const args of [
      ["--test", "tests/integration.test.cjs"],
      ["--test", "tests/rules.test.cjs"],
      ...(process.env.RUN_BROWSER_TESTS === "true" ? [["tests/ui.cjs"]] : []),
    ]) {
      const result = spawnSync(process.execPath, args, { stdio: "inherit" });
      if (result.status !== 0) {
        process.exitCode = result.status || 1;
        break;
      }
    }
  } finally {
    adapter.kill();
  }
});
setTimeout(() => {
  if (!ran) {
    adapter.kill();
    process.exitCode = 1;
  }
}, 15000).unref();
