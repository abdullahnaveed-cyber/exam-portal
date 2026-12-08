// Emulator-only adapter for environments that disallow Functions emulator Unix sockets.
// Production always uses Firebase's onCall wrapper. This adapter is never deployed.
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
process.env.GCLOUD_PROJECT = "demo-exam-portal";
const { portal } = require("../functions/index.cjs");
const adminRequire = require("node:module").createRequire(
  require("node:path").resolve(__dirname, "../functions/package.json"),
);
const { getAuth } = adminRequire("firebase-admin/auth");
const server = require("node:http").createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "authorization,content-type,firebase-instance-id-token,x-firebase-appcheck",
  );
  res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }
  res.setHeader("Content-Type", "application/json");
  try {
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 1e6) throw new Error("Too large");
    }
    const token = await getAuth().verifyIdToken(
      (req.headers.authorization || "").replace(/^Bearer /, ""),
    );
    const result = await portal.run({
      data: JSON.parse(body).data,
      auth: { uid: token.uid, token },
      rawRequest: req,
    });
    res.end(JSON.stringify({ result }));
  } catch (e) {
    res.statusCode = 400;
    res.end(
      JSON.stringify({
        error: {
          status: String(e.code || "").startsWith("auth/")
            ? "UNAUTHENTICATED"
            : String(e.code || "internal")
                .replaceAll("-", "_")
                .toUpperCase(),
          message: e.message,
        },
      }),
    );
  }
});
server.listen(5001, "127.0.0.1", () =>
  console.log("Local callable adapter ready"),
);
