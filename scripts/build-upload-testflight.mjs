#!/usr/bin/env node
// One command: fresh main → native build → full verify gate (fails closed) →
// archive → cloud-signed export → upload to App Store Connect → confirm the
// build landed in ASC processing.
//
//   node scripts/build-upload-testflight.mjs              # ship origin/main
//   node scripts/build-upload-testflight.mjs --dry-run    # build + archive only; no ASC call, no upload
//   node scripts/build-upload-testflight.mjs --marketing 1.14
//   node scripts/build-upload-testflight.mjs --app-store  # a build an App Store version can take for review
//
// Options:
//   --ref <git-ref>      what to build (default origin/main, fetched first)
//   --marketing <x.y>    force the marketing version (must beat every closed ASC train)
//   --wait <min>         how long to wait for processing to reach VALID (default 60)
//   --wait-valid         accepted for old callers; waiting for VALID is always on
//   --keep               keep the temp worktree afterwards
//   --dry-run            skip ASC and upload; version = project's, build = project's + 1
//   --app-store          export WITHOUT testFlightInternalTestingOnly, so the build can be
//                        attached to an App Store version. The beta-group guard still runs:
//                        any external group or public link stops the upload in both modes.
//
// Credentials never live in this repo. The script reads, in order:
//   ASC_KEY_ID / ASC_ISSUER_ID / ASC_KEY_PATH from the environment, then
//   ~/.appstoreconnect/plursky.env (KEY=VALUE lines, same names).
// The .p8 is looked up at ASC_KEY_PATH, ~/.appstoreconnect/private_keys/AuthKey_<id>.p8,
// then ~/private_keys/AuthKey_<id>.p8. The key must carry cloud signing — Apple signs
// server-side through -allowProvisioningUpdates, so no distribution cert is needed locally.
// Key IDs and the issuer are never printed.
//
// Versioning: ASC is the source of truth, not the pbxproj. The build number is
// max(project, every build ASC has ever seen) + 1. If the project's marketing version
// is a train ASC has already closed (approved or released), it moves to the next
// minor on the 1.x train (CLAUDE.md §1 — never 1.0.x). The bump is applied only
// inside the throwaway worktree; the summary prints it so the repo can follow.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { awaitValidBuild, exportOptionsProblems, preUploadGuard } from "./testflight-guard.mjs";

const APP_ID = "6768888507";
const ASC_API = "https://api.appstoreconnect.apple.com";
const TEAM_ID = "X54Q9P743S";
const SCHEME = "App";
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

// ── args ────────────────────────────────────────────────────────────────────
// Strict: a typo like --dryrun, or an option missing its value, must stop the
// run before any work. Silently ignoring it could upload what the caller meant
// to dry-run, or build a ref they didn't name.
const FLAGS = new Set(["--dry-run", "--wait-valid", "--keep", "--app-store"]);
const OPTS = new Set(["--ref", "--marketing", "--wait"]);
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  const bad = (m) => { console.error(`✗ ${m} (see the header of ${path.basename(process.argv[1])})`); process.exit(1); };
  if (FLAGS.has(a)) args[a] = true;
  else if (OPTS.has(a)) {
    const v = process.argv[i + 1];
    if (v === undefined || v.startsWith("--")) bad(`${a} needs a value`);
    args[a] = v; i++;
  } else bad(`unknown argument ${a}`);
}
const DRY = !!args["--dry-run"];
const REF = args["--ref"] || "origin/main";
const FORCE_MKT = args["--marketing"] || null;
const WAIT_MIN = Number(args["--wait"] || "60");
const KEEP = !!args["--keep"];
const APP_STORE = !!args["--app-store"];
// Finite and bounded: `Infinity` or `1e309` would make the poll deadline infinite.
if (!(Number.isFinite(WAIT_MIN) && WAIT_MIN > 0 && WAIT_MIN <= 1440)) {
  console.error(`✗ --wait ${args["--wait"]} must be a number of minutes between 0 and 1440`);
  process.exit(1);
}
// CLAUDE.md §1: the train is 1.x, compared numerically; never 1.0.x or a new major.
const TRAIN = /^1\.[1-9]\d*$/;
if (FORCE_MKT && !TRAIN.test(FORCE_MKT)) {
  console.error(`✗ --marketing ${FORCE_MKT} is not on the 1.x train (expected 1.<minor>, e.g. 1.14)`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const LOG_DIR = path.join(os.homedir(), "Library/Logs/plursky-testflight", stamp);
fs.mkdirSync(LOG_DIR, { recursive: true });

const say = (m) => console.log(`[tf] ${m}`);
function die(m, log) {
  console.error(`\n✗ ${m}`);
  if (log && fs.existsSync(log)) {
    const lines = fs.readFileSync(log, "utf8").split("\n");
    const errs = lines.filter((l) => /error:|✗|failed|FAILED|Error Domain/i.test(l)).slice(-15);
    console.error((errs.length ? errs : lines.slice(-25)).join("\n"));
    console.error(`  full log: ${log}`);
  }
  process.exit(1);
}

// Runs a command with output to a log file; the exit code decides, never a pipe.
function run(name, cmd, args, cwd) {
  const log = path.join(LOG_DIR, `${name}.log`);
  say(`${name}…`);
  const fd = fs.openSync(log, "w");
  const r = spawnSync(cmd, args, { cwd, stdio: ["ignore", fd, fd] });
  fs.closeSync(fd);
  if (r.status !== 0) die(`${name} failed (exit ${r.status ?? r.signal})`, log);
  return log;
}
const out = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: "utf8" }).trim();

// ── credentials ─────────────────────────────────────────────────────────────
function loadCreds() {
  const file = path.join(os.homedir(), ".appstoreconnect/plursky.env");
  const fromFile = {};
  if (fs.existsSync(file)) {
    // dotenv rules: split on the first "=", a quoted value is taken verbatim up
    // to its closing quote, and an unquoted value ends at a " #" comment.
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=(.*)$/);
      if (!m) continue;
      let v = m[2].trim();
      const q = v[0], end = (q === '"' || q === "'") ? v.indexOf(q, 1) : -1;
      v = end > 0 ? v.slice(1, end) : v.replace(/\s+#.*$/, "");
      if (v) fromFile[m[1]] = v;
    }
  }
  const get = (k) => process.env[k] || fromFile[k] || null;
  const keyId = get("ASC_KEY_ID");
  const issuer = get("ASC_ISSUER_ID");
  if (!keyId || !issuer) return null;
  const home = os.homedir();
  const keyPath = [
    get("ASC_KEY_PATH"),
    `${home}/.appstoreconnect/private_keys/AuthKey_${keyId}.p8`,
    `${home}/private_keys/AuthKey_${keyId}.p8`,
  ].filter(Boolean).map((p) => p.replace(/^~/, home)).find((p) => fs.existsSync(p));
  if (!keyPath) die(`no .p8 found for ASC_KEY_ID (looked in ~/.appstoreconnect/private_keys and ~/private_keys)`);
  return { keyId, issuer, keyPath };
}

// A dry run makes no ASC call and no upload, so it never needs (or checks) the key.
const creds = DRY ? null : loadCreds();
if (!creds && !DRY) {
  die(
    "App Store Connect credentials missing. Create ~/.appstoreconnect/plursky.env with:\n" +
    "    ASC_KEY_ID=<key id>\n    ASC_ISSUER_ID=<issuer id>\n" +
    "  and put AuthKey_<key id>.p8 in ~/.appstoreconnect/private_keys/ (or ~/private_keys/).\n" +
    "  The key needs App Manager (or Admin) with cloud signing. Nothing here goes in the repo."
  );
}
const authFlags = creds
  ? ["-allowProvisioningUpdates", "-authenticationKeyPath", creds.keyPath,
     "-authenticationKeyID", creds.keyId, "-authenticationKeyIssuerID", creds.issuer]
  : ["-allowProvisioningUpdates"];

// ── ASC API ─────────────────────────────────────────────────────────────────
function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const input = `${b64({ alg: "ES256", kid: creds.keyId, typ: "JWT" })}.${b64({
    iss: creds.issuer, iat: now, exp: now + 15 * 60, aud: "appstoreconnect-v1",
  })}`;
  const sig = crypto.sign("SHA256", Buffer.from(input), {
    key: fs.readFileSync(creds.keyPath, "utf8"), dsaEncoding: "ieee-p1363",
  }).toString("base64url");
  return `${input}.${sig}`;
}
// Retry-After is seconds or an HTTP date. Clamped to 1–60 s so a bad header can
// neither spin nor stall the run.
function retryAfterMs(header) {
  if (!header) return null;
  const secs = Number(header);
  const ms = Number.isFinite(secs) ? secs * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(ms) ? Math.min(Math.max(ms, 1000), 60_000) : null;
}
async function asc(pathAndQuery) {
  // Apple's API closes idle HTTP/2 sessions (GOAWAY) mid-poll, and answers 429
  // or a 5xx under load. All three are transient and retried with backoff
  // (a 429's Retry-After wins); any other HTTP error answer is final.
  const where = pathAndQuery.split("?")[0];
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(`${ASC_API}${pathAndQuery}`, {
        headers: { Authorization: `Bearer ${jwt()}` },
      });
    } catch (e) {
      if (attempt >= 5) die(`ASC unreachable after ${attempt} tries: ${e.cause?.message || e.message}`);
      say(`ASC network error (${e.cause?.code || e.message}), retrying…`);
      await new Promise((r) => setTimeout(r, attempt * 3000));
      continue;
    }
    if (res.ok) return res.json();
    const body = (await res.text()).slice(0, 300);
    if ((res.status !== 429 && res.status < 500) || attempt >= 5) {
      die(`ASC ${res.status} on ${where}${attempt > 1 ? ` after ${attempt} tries` : ""}: ${body}`);
    }
    const wait = retryAfterMs(res.headers.get("retry-after")) ?? attempt * 3000;
    say(`ASC ${res.status} on ${where}, retrying in ${Math.round(wait / 1000)}s…`);
    await new Promise((r) => setTimeout(r, wait));
  }
}
async function ascAll(pathAndQuery) {
  const rows = [];
  let next = pathAndQuery;
  while (next) {
    const j = await asc(next);
    rows.push(...j.data);
    // links.next is absolute today; resolving it against the API root keeps a
    // relative one working too, and asc() only ever talks to ASC_API.
    const u = j.links?.next ? new URL(j.links.next, ASC_API) : null;
    next = u ? u.pathname + u.search : null;
  }
  return rows;
}

// Versions compare numerically per component: 1.7 < 1.12 (the 1.0.x trap, CLAUDE.md §1).
const cmpVer = (a, b) => {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
};
// A train stops taking builds once its version is approved or released.
const CLOSED = new Set([
  "READY_FOR_SALE", "READY_FOR_DISTRIBUTION", "PENDING_DEVELOPER_RELEASE", "PENDING_APPLE_RELEASE",
  "PROCESSING_FOR_APP_STORE", "PROCESSING_FOR_DISTRIBUTION", "ACCEPTED", "REPLACED_WITH_NEW_VERSION",
  "REMOVED_FROM_SALE", "DEVELOPER_REMOVED_FROM_SALE",
]);

// ── 1. fresh checkout ───────────────────────────────────────────────────────
if (REF.startsWith("origin/")) run("git-fetch", "git", ["fetch", "origin", REF.slice(7)], REPO);
let sha;
try { sha = out("git", ["rev-parse", "--short", "--verify", `${REF}^{commit}`], REPO); }
catch { die(`--ref ${REF} does not resolve to a commit`); }
const WT = path.join(os.tmpdir(), `plursky-tf-${stamp}`);
run("git-worktree", "git", ["worktree", "add", "--detach", WT, REF], REPO);
const cleanup = () => {
  if (KEEP) return say(`worktree kept: ${WT}`);
  spawnSync("git", ["worktree", "remove", "--force", WT], { cwd: REPO });
};
process.on("exit", cleanup);
say(`building ${REF} @ ${sha} in ${WT}`);


// ── 2. web bundle → native project ──────────────────────────────────────────
run("npm-ci", "npm", ["ci"], WT);
run("web-build", "node", ["scripts/build.mjs"], WT);
// build.mjs stamps the content-hash version into dist/; that is the version shipped.
const webVer = (fs.readFileSync(path.join(WT, "dist", "index.html"), "utf8").match(/const APP_VERSION = '(v[0-9a-f]+)'/) || [])[1] || "?";
run("cap-sync", "npx", ["cap", "sync", "ios"], WT);
// The full gate on the exact tree being shipped, after the bundle is built and
// before anything is archived. A red gate stops the run; there is no bypass.
run("verify", "node", ["scripts/verify.mjs"], WT);

// ── 3. version + build number ───────────────────────────────────────────────
const PBX = path.join(WT, "ios/App/App.xcodeproj/project.pbxproj");
let pbx = fs.readFileSync(PBX, "utf8");
const uniq = (re) => [...new Set([...pbx.matchAll(re)].map((m) => m[1]))];
const mkts = uniq(/MARKETING_VERSION = ([\d.]+);/g);
const blds = uniq(/CURRENT_PROJECT_VERSION = (\d+);/g);
if (mkts.length !== 1 || blds.length !== 1) die(`project has mixed versions: ${mkts} / ${blds}`);
let marketing = FORCE_MKT || mkts[0];
let build = Number(blds[0]) + 1;

if (creds && !DRY) {
  const versions = await ascAll(
    `/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&fields[appStoreVersions]=versionString,appStoreState,appVersionState&limit=200`
  );
  const closed = versions
    .filter((v) => CLOSED.has(v.attributes.appStoreState) || CLOSED.has(v.attributes.appVersionState))
    .map((v) => v.attributes.versionString)
    .sort(cmpVer);
  const topClosed = closed.at(-1);
  if (topClosed && cmpVer(marketing, topClosed) <= 0) {
    if (FORCE_MKT) die(`--marketing ${FORCE_MKT} is not above the closed train ${topClosed}`);
    const [maj, min] = topClosed.split(".").map(Number);
    say(`train ${marketing} is closed (highest approved/released: ${topClosed}) → ${maj}.${min + 1}`);
    marketing = `${maj}.${min + 1}`;
  }
  const builds = await ascAll(`/v1/builds?filter[app]=${APP_ID}&fields[builds]=version&limit=200`);
  const topBuild = Math.max(0, ...builds.map((b) => Number(b.attributes.version)).filter(Number.isFinite));
  build = Math.max(build, topBuild + 1);
  say(`ASC: ${versions.length} versions, ${builds.length} builds (highest build ${topBuild})`);
} else {
  say("dry run: no ASC lookup — version/build are provisional");
}
// Whatever the source (--marketing, the ref's pbxproj, or the ASC bump), the
// version that ships must be on the 1.x train.
if (!TRAIN.test(marketing)) die(`marketing version ${marketing} is not on the 1.x train (expected 1.<minor>)`);

pbx = pbx
  .replace(/MARKETING_VERSION = [\d.]+;/g, `MARKETING_VERSION = ${marketing};`)
  .replace(/CURRENT_PROJECT_VERSION = \d+;/g, `CURRENT_PROJECT_VERSION = ${build};`);
fs.writeFileSync(PBX, pbx);
say(`version ${marketing} (${build}) · web ${webVer}`);

// ── 4. archive ──────────────────────────────────────────────────────────────
// A real run archives where Xcode Organizer lists it; a dry run's provisional
// version/build stays out of Organizer, next to its logs.
const day = new Date().toISOString().slice(0, 10);
const ARCHIVE = DRY
  ? path.join(LOG_DIR, "dry-run.xcarchive")
  : path.join(os.homedir(), "Library/Developer/Xcode/Archives", day,
      `Plursky ${marketing} (${build}) ${stamp}.xcarchive`);
run("archive", "xcodebuild", [
  "-workspace", "ios/App/App.xcworkspace", "-scheme", SCHEME, "-configuration", "Release",
  "-destination", "generic/platform=iOS", "-archivePath", ARCHIVE, ...authFlags, "archive",
], WT);
const plist = path.join(ARCHIVE, "Info.plist");
const got = (k) => out("/usr/libexec/PlistBuddy", ["-c", `Print :ApplicationProperties:${k}`, plist]);
const [aMkt, aBld] = [got("CFBundleShortVersionString"), got("CFBundleVersion")];
if (aMkt !== marketing || aBld !== String(build)) die(`archive says ${aMkt} (${aBld}), expected ${marketing} (${build})`);
say(`archived ${aMkt} (${aBld}) → ${ARCHIVE}`);

if (DRY) {
  say("dry run: stopping before export/upload");
  process.exit(0);
}

// ── 5. internal-only guard, then cloud-signed export to App Store Connect ───
// Read-only ASC check BEFORE anything uploads: an external beta group or a
// public link means a build could reach people outside the team, so the run
// stops (testflight-guard.mjs). No bypass flag.
// The same guard runs in both modes: --app-store changes only the export
// plist, never whether the beta groups are checked.
const pre = await preUploadGuard({
  teamId: TEAM_ID, appStore: APP_STORE,
  readAppGroups: () => ascAll(`/v1/apps/${APP_ID}/betaGroups?fields[betaGroups]=name,isInternalGroup,publicLinkEnabled&limit=200`),
});
if (pre.problems.length) die(`internal-only guard: ${pre.problems.join("; ")} — not uploading`);
say(`internal-only guard: ${pre.groups.length} beta group(s), all internal, no public link`);

const exportOpts = path.join(LOG_DIR, "ExportOptions.plist");
fs.writeFileSync(exportOpts, pre.xml);
// Re-check the plist as written to disk, the file xcodebuild reads.
const optProblems = exportOptionsProblems(fs.readFileSync(exportOpts, "utf8"), { appStore: APP_STORE });
if (optProblems.length) die(`export guard: ${optProblems.join("; ")}`);
say(APP_STORE ? "export: App Store build (testFlightInternalTestingOnly false)" : "export: internal TestFlight only");
const upLog = run("upload", "xcodebuild", [
  "-exportArchive", "-archivePath", ARCHIVE, "-exportOptionsPlist", exportOpts,
  "-exportPath", path.join(LOG_DIR, "export"), ...authFlags,
], WT);
const upText = fs.readFileSync(upLog, "utf8");
if (!/Upload succeeded|EXPORT SUCCEEDED/.test(upText)) die("xcodebuild exited 0 but did not report a successful upload", upLog);
say("upload accepted by xcodebuild");

// ── 6. confirm in App Store Connect ─────────────────────────────────────────
// Mandatory: wait for VALID before reading the build's groups (testflight-guard.mjs).
const { state, groups: buildGroups, problems } = await awaitValidBuild({
  poll: async () => {
    const j = await asc(`/v1/builds?filter[app]=${APP_ID}&filter[version]=${build}` +
      `&filter[preReleaseVersion.version]=${marketing}&fields[builds]=version,processingState,uploadedDate`);
    return { state: j.data[0]?.attributes?.processingState || null, buildId: j.data[0]?.id || null };
  },
  // Apple refuses GET /v1/builds/{id}/betaGroups (403, "does not allow GET_RELATED":
  // build 40 uploaded, then this read killed the run, 2026-11-20). Filter the
  // betaGroups collection by the build instead.
  readGroups: (id) => ascAll(`/v1/betaGroups?filter[builds]=${id}&fields[betaGroups]=name,isInternalGroup,publicLinkEnabled&limit=200`),
  sleep: () => new Promise((r) => setTimeout(r, 30_000)),
  now: () => Date.now(),
  deadline: Date.now() + WAIT_MIN * 60_000,
  onWait: (s) => say(s ? `ASC: ${s}, waiting for VALID…` : "ASC: not visible yet, waiting…"),
});
if (problems.length) die(`internal-only guard: ${marketing} (${build}) — ${problems.join("; ")} (waited up to ${WAIT_MIN} min)`);
say(`internal-only guard: ${marketing} (${build}) is in ${buildGroups.length} group(s), none external`);

console.log(`\n✓ Plursky ${marketing} (${build}) is in App Store Connect — ${state}`);
console.log(`  source ${REF} @ ${sha} · web ${webVer}`);
console.log(`  archive ${ARCHIVE}`);
console.log(`  logs    ${LOG_DIR}`);
if (marketing !== mkts[0] || build !== Number(blds[0])) {
  console.log(`  repo project.pbxproj still says ${mkts[0]} (${blds[0]}); ASC now has ${marketing} (${build}).`);
}
