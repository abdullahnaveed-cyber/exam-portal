const adminRequire = require("node:module").createRequire(
  require("node:path").resolve(__dirname, "../functions/package.json"),
);
const fs = require("node:fs");
const { initializeApp, applicationDefault } =
  adminRequire("firebase-admin/app");
const { getAuth } = adminRequire("firebase-admin/auth");
const { getFirestore, FieldPath } = adminRequire("firebase-admin/firestore");
const [projectId, output] = process.argv.slice(2);
if (!projectId || !output)
  throw new Error("Usage: node scripts/backup.cjs PROJECT_ID OUTPUT.json");
initializeApp({ projectId, credential: applicationDefault() });
(async () => {
  const result = {
    schemaVersion: 3,
    projectId,
    startedAt: new Date().toISOString(),
    collections: {},
    authUsers: [],
  };
  const db = getFirestore();
  // Collection keys are full paths, including nested test documents.
  async function visit(c) {
    let last=null; result.collections[c.path]=[];
    do {
      let q=c.orderBy(FieldPath.documentId()).limit(500);
      if(last)q=q.startAfter(last);
      const page=await q.get();
      for(const d of page.docs) {
        result.collections[c.path].push({...d.data(),id:d.id});
        for(const child of await d.ref.listCollections()) await visit(child);
      }
      last=page.size===500?page.docs.at(-1).id:null;
    }while(last);
  }
  for(const c of await db.listCollections()) await visit(c);
  let token;
  do {
    const page = await getAuth().listUsers(1000, token);
    result.authUsers.push(
      ...page.users.map((u) => ({
        uid: u.uid,
        email: u.email,
        displayName: u.displayName,
        disabled: u.disabled,
        emailVerified: u.emailVerified,
        providerData: u.providerData,
        customClaims: u.customClaims,
      })),
    );
    token = page.pageToken;
  } while (token);
  result.finishedAt = new Date().toISOString();
  fs.writeFileSync(output, JSON.stringify(result, null, 2), {
    mode: 0o600,
    flag: "wx",
  });
  console.log("Saved " + output + " (live export; no passwords).");
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
