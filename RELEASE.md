# Plursky — Release Runbook

Plursky ships on **two independent trains**: the web app (plursky.com) and
the iOS app (App Store, via Capacitor). Web/JS fixes reach the web on push,
but only reach iOS on a native rebuild — the app bundles `dist/` locally
(no `server.url`).

---

## 1. Sync iOS with your latest web/JS changes

After editing any `.jsx` (or map images, etc.):

```bash
cd /Users/jaobo/Plursky
node scripts/build.mjs        # bundle web → dist/  (copies *.jsx + images + sw + index)
npx cap sync ios              # dist/ → ios/App/App/public  +  plugins + pod install
```

`cap sync` = **copy** (web → native) + **update** (plugins + `pod install`).

Variants:
```bash
npx cap copy ios              # web-only, faster (skips pod install) — no plugin changes
npx cap open ios              # open App.xcworkspace in Xcode
```

Notes:
- Native Swift files (e.g. `ios/App/App/ShazamPlugin.swift`) do **not** need
  `cap sync` — they're in the Xcode project and compile on archive.
- Verify the public bundle took the latest: `grep -o "APP_VERSION = .v[0-9a-f]*" ios/App/App/public/index.html` should match `node scripts/bump.mjs`

---

## 2. Cache-bust version (stamped, never bumped)

The repo carries the placeholder `v0000000000` in `index.html`, `sw.js`,
`app.jsx` and `build/app.js`. Do not change it. The version is a hash of the
app shell (index.html, sw.js and every file they load or precache), stamped in:

- **plursky.com:** by `.github/workflows/pages.yml` on every push to `main`.
- **iOS:** by `node scripts/build.mjs` into `dist/`.

So the version moves exactly when a file the app runs changes, and two branches
can never conflict over it.

```bash
node scripts/bump.mjs          # print the version this tree deploys as
node scripts/bump.mjs --check  # placeholder in place, no hand-written vNNN (CI runs this)
```

New JS files must also be added to **both** `index.html` `<script>` tags and
the `sw.js` LOCAL precache list (each with `?v=`).

---

## 3. Ship the web (plursky.com)

```bash
node scripts/build.mjs        # keep dist/ green
git add -A && git commit -m "…" && git push origin main   # push to main → plursky.com
```

---

## 4. Ship iOS (App Store)

```bash
# a) bump version — MARKETING_VERSION = marketing string, CURRENT_PROJECT_VERSION = build #
#    build # MUST be unique/higher than the last uploaded build.
#    edit ios/App/App.xcodeproj/project.pbxproj (both Debug + Release configs)
grep -m2 -E "MARKETING_VERSION|CURRENT_PROJECT_VERSION" ios/App/App.xcodeproj/project.pbxproj

# b) sync the latest web in
node scripts/build.mjs && npx cap sync ios

# c) archive + submit
npx cap open ios              # → Any iOS Device → Product ▸ Archive → Distribute ▸ App Store Connect ▸ Upload
```

**Headless, one command (TestFlight upload):**

```bash
node scripts/build-upload-testflight.mjs            # fresh origin/main → archive → upload → waits for ASC
node scripts/build-upload-testflight.mjs --dry-run  # everything up to the archive; no ASC, no upload
```

It builds in a throwaway worktree, so the local checkout doesn't matter. It
takes the version and build from App Store Connect, not from the pbxproj:
build = highest ever uploaded + 1, and a closed train moves to the next 1.x
minor. It exits 0 only once the build is visible in ASC processing. It needs
`~/.appstoreconnect/plursky.env` (`ASC_KEY_ID`, `ASC_ISSUER_ID`) and the
matching `.p8` in `~/.appstoreconnect/private_keys/` or `~/private_keys/`. The
key must have cloud signing, which is granted only when the key is created.
None of this goes in the repo. Uploading to TestFlight is not submitting for
review; submission stays a Jake step.

Pre-submit on device: HEIC auto-tag · video poster not black · ACL map ·
Apple Music build playlist · Shazam a video · PHPicker (no photo-perm prompt).

---

## Source of truth
- **App Store Connect** is the source of truth for the iOS version, NOT the
  pbxproj (which historically drifted to 1.5/1.6). Current ASC: `1.6`
  LIVE → `1.7 (18)` prepped for submit.
- **Apple keys/services**: App ID `com.plursky.app` + Media ID
  `media.com.plursky.app` both have MusicKit + ShazamKit enabled.
  MusicKit dev token expires ~6mo → `scripts/sign-musickit-token.mjs`.
