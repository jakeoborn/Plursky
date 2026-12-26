#!/usr/bin/env node
// Everything outside the JavaScript that has already sunk an iPhone build or an
// install: version train, entitlements, safe-area setting, pod lock, permission
// texts, and pictures the code names that are not in the repo.
//
//   node scripts/check-platform.mjs
//
// Text checks only, so it runs anywhere in milliseconds and needs no Mac.
// checkPlatform(files) takes the files as strings so scripts/test-guardrails.mjs
// can prove each rule still fires on the original mistake.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// The highest version in the repo so far. Raise both with each release; never lower.
const FLOOR = { marketing: 16, build: 41 };
// A capability must be on in the provisioning profile before it is listed here,
// or the archive does not sign.
const ENTITLEMENTS = ["com.apple.developer.applesignin"];
// iOS ends the app the first time one of these is touched without its text.
const USAGE = [
  [/\bCLLocationManager\b/, "NSLocationWhenInUseUsageDescription"],
  [/\bPH(?:PhotoLibrary|Asset)\b/, "NSPhotoLibraryUsageDescription"],
  [/\bAVAudio(?:Session|Engine|Recorder)\b/, "NSMicrophoneUsageDescription"],
  [/\bMusicAuthorization\b|\bMPMediaLibrary\b/, "NSAppleMusicUsageDescription"],
  [/\bAVCaptureDevice\b|\bsource:\s*["']CAMERA["']|CameraSource\.Camera\b/, "NSCameraUsageDescription"],
  // The share sheet's own Save Image / Save Video runs as this app.
  [/\bcanShare\(\{\s*files|\bfiles:\s*\[/, "NSPhotoLibraryAddUsageDescription"],
  [/\bCNContactStore\b/, "NSContactsUsageDescription"],
  [/\bEKEventStore\b/, "NSCalendarsUsageDescription"],
  [/\bCMMotion|\bCMPedometer\b/, "NSMotionUsageDescription"],
  [/\bCBCentralManager\b/, "NSBluetoothAlwaysUsageDescription"],
  [/\bLAContext\b/, "NSFaceIDUsageDescription"],
];
const noComments = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1").replace(/<!--[\s\S]*?-->/g, "");
const all = (re, s) => [...s.matchAll(re)].map(m => m[1]);

/** @returns {string[]} what is wrong, empty when nothing is */
export function checkPlatform(f) {
  const bad = [];

  const marketing = [...new Set(all(/MARKETING_VERSION = ([^;]+);/g, f.pbxproj))], builds = [...new Set(all(/CURRENT_PROJECT_VERSION = ([^;]+);/g, f.pbxproj))];
  if (marketing.length !== 1 || builds.length !== 1) bad.push(`the Xcode project has mixed versions: ${marketing.join(", ")} / ${builds.join(", ")}`);
  for (const v of marketing) {
    if (!/^1\.\d+$/.test(v)) bad.push(`version ${v} is not on the 1.x train; Apple reads 1.0.7 as older than 1.6 and rejects it`);
    else if (Number(v.slice(2)) < FLOOR.marketing) bad.push(`version ${v} is lower than 1.${FLOOR.marketing}, which already exists`);
  }
  for (const b of builds) if (!(Number(b) >= FLOOR.build)) bad.push(`build number ${b} is lower than ${FLOOR.build}, which already exists`);
  for (const s of Object.keys(f.swift)) if (!f.pbxproj.includes(`${s} in Sources`)) bad.push(`${s} is not in the Xcode project, so it is not compiled`);

  for (const k of all(/<key>([^<]+)<\/key>/g, noComments(f.entitlements))) if (!ENTITLEMENTS.includes(k)) bad.push(`entitlement ${k} is not on the allowed list; turn it on in the provisioning profile first, then add it here`);

  const plist = noComments(f.plist), code = noComments(Object.values(f.swift).join("\n")) + noComments(f.jsx);
  for (const [re, key] of USAGE) if (re.test(code)) {
    const text = new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(plist)?.[1];
    if (!text?.trim()) bad.push(`the app uses ${re.exec(code)[0]} but Info.plist has no ${key}; iOS ends the app there`);
  }

  if (!/contentInset:\s*['"]never['"]/.test(noComments(f.capacitor))) bad.push("capacitor.config.ts contentInset must be 'never': the page handles safe areas itself, and anything else adds them twice");

  const lock = f.podfileLock;
  const sum = /PODFILE CHECKSUM: (\w+)/.exec(lock)?.[1];
  if (sum !== createHash("sha1").update(f.podfile).digest("hex")) bad.push("Podfile changed without Podfile.lock; run pod install");
  const locked = Object.fromEntries([...lock.matchAll(/^ {2}- ([\w/]+) \(([\d.]+)\)/gm)].map(m => [m[1], m[2]]));
  for (const [pod, rel] of [...f.podfile.matchAll(/pod '(\w+)', :path => '([^']+)'/g)].map(m => [m[1], m[2]])) {
    const spec = f.podspec(pod, rel);
    if (!locked[pod]) { bad.push(`${pod} is in the Podfile but not in Podfile.lock`); continue; }
    if (!spec) continue;
    // CocoaPods refreshes a local pod by itself, but not the store pods it pins.
    if (spec.version.split(".")[0] !== locked[pod].split(".")[0]) bad.push(`Podfile.lock has ${pod} ${locked[pod]}, package-lock.json has ${spec.version}; run pod install`);
    for (const [, dep, want] of spec.text.matchAll(/dependency\s+['"](\w+)['"],\s*['"]=?\s*([\d.]+)['"]/g))
      if (locked[dep] !== want) bad.push(`${pod} needs ${dep} ${want}, but Podfile.lock has ${locked[dep] || "none"}; run pod install`);
  }

  if (!/<link rel="manifest" href="\.\/manifest\.json">/.test(f.html)) bad.push("index.html does not link manifest.json, so the site cannot be installed");
  if (!/<link rel="apple-touch-icon"/.test(f.html)) bad.push("index.html has no apple-touch-icon");
  for (const icon of JSON.parse(f.manifest).icons) if (!f.exists(icon.src)) bad.push(`manifest.json names ${icon.src}, which does not exist`);

  // A picture named in code and missing from the repo is a blank map or card.
  for (const ref of new Set(all(/["'`](?:\.\/)?((?:[\w-]+\/)*[\w-]+\.(?:webp|jpe?g|png|svg|mp4|woff2))["'`]/g, noComments(f.jsx + f.data))))
    // plursky-*.png are the names given to pictures people save.
    if (ref.startsWith("plursky-")) continue;
    else if (!f.exists(ref)) bad.push(`code names ${ref}, which is not in the repo`);
    // build.mjs copies root pictures and the folders it names. The gallery is
    // loaded from plursky.com on purpose.
    else if (ref.includes("/") ? !f.build.includes(`'${ref.split("/")[0]}'`) && !ref.startsWith("festival-gallery/") : !/imgFiles = entries/.test(f.build) && !f.build.includes(`'${ref}'`))
      bad.push(`${ref} is not copied into the iPhone app; add it to scripts/build.mjs`);
  return bad;
}

export function readPlatform(root) {
  const read = p => readFileSync(path.join(root, p), "utf8");
  const app = "ios/App/App/";
  const jsx = readdirSync(root).filter(n => n.endsWith(".jsx"));
  return {
    pbxproj: read("ios/App/App.xcodeproj/project.pbxproj"),
    entitlements: read(app + "App.entitlements"),
    plist: read(app + "Info.plist"),
    swift: Object.fromEntries(readdirSync(path.join(root, app)).filter(n => n.endsWith(".swift")).map(n => [n, read(app + n)])),
    capacitor: read("capacitor.config.ts"),
    podfile: read("ios/App/Podfile"),
    podfileLock: read("ios/App/Podfile.lock"),
    podspec(pod, rel) {
      const dir = path.join(root, "ios/App", rel);
      if (!existsSync(path.join(dir, "package.json"))) return null;
      const specs = readdirSync(dir).filter(n => n.endsWith(".podspec")).map(n => readFileSync(path.join(dir, n), "utf8"));
      return { version: JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")).version, text: specs.join("\n") };
    },
    html: read("index.html"),
    manifest: read("manifest.json"),
    jsx: jsx.map(read).join("\n"),
    data: readdirSync(path.join(root, "data/festivals")).filter(n => n.endsWith(".js")).map(n => read("data/festivals/" + n)).join("\n"),
    build: read("scripts/build.mjs"),
    exists: p => existsSync(path.join(root, p)),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  const bad = checkPlatform(readPlatform(root));
  for (const b of bad) console.log(`✗ ${b}`);
  if (bad.length) { console.error(`\n✗ iPhone and install settings: ${bad.length} problem(s)`); process.exit(1); }
  console.log("✓ iPhone and install settings");
}
