# CLAUDE.md — Plursky hard rules

Read this first. These are the rules that cause real breakage if ignored.
Full ship flow: **[RELEASE.md](RELEASE.md)**. Open work: the **Master Live Board** (private sheet, `Plur Master Live Board` tab; see [TODO.md](TODO.md)).

Read AGENT_LOG.md at session start; append a dated entry before ending a session. Narrowly-scoped handoffs, decisions, and open loops only.

Never launch the general-purpose subagent. Use only narrowly scoped custom subagents with restricted tools; if none fits, do the work directly.

Prefer decisions that improve UX, DX, and AX together; when they conflict, UX wins, then DX, then AX - and never break anything.

## 1. iOS version train is `1.x`, NOT `1.0.x`
Apple compares versions numerically, so `1.0.7 < 1.6` and gets REJECTED
(err 90062/90478). App Store Connect says what is live; the version in the
Xcode project can lag behind it. The next build MUST have a numerically higher
marketing string and a unique, higher build number. Never write `1.0.x`.
(This mistake has bitten twice.)

## 2. A green `scripts/build.mjs` does NOT mean the app works
It compiles the `.jsx` files and copies the result to `dist/`. It never starts the
app. **Validate** before claiming done:
- `node scripts/compile.mjs`, then commit the updated `build/` files, AND
- `node scripts/verify.mjs` (parse gate, mount probe and every other gate; exit 0).
  For a quick check while working: `node scripts/test-mount-probe.mjs`.
- For UI changes, render to a screenshot and actually look.

## 3. Web and iOS are separate trains
Native bundles `dist/` locally (no `server.url`). Web/JS fixes reach
plursky.com on **push to main**, but reach iOS only on a rebuild
(`node scripts/build.mjs && npx cap sync ios`). Don't assume a web fix is on
iOS. See RELEASE.md.

## 4. The cache-bust version is stamped at deploy, never bumped by hand
The repo carries the placeholder `v0000000000` in `index.html`, `sw.js`,
`app.jsx` and `build/app.js`. The Pages deploy and `scripts/build.mjs` replace it
with a hash of the app shell, so leave it alone: no `vNNN` bumps
(`node scripts/bump.mjs --check` fails on a hand-written one). A NEW `.jsx` file needs its
compiled `build/<name>.js` added to **both** the `index.html` `<script>` tags **and** the
`sw.js` LOCAL precache list (each with `?v=`), and must load **before `build/spotify.js`**.

## 5. No bundler — everything is global across classic `<script>` tags
`scripts/compile.mjs` compiles each `.jsx` to `build/<name>.js`, and `index.html` loads those as classic scripts. Top-level `function`/`const`
declarations become **global**, so cross-file calls work by bare name
(e.g. `useMomentPhoto`, `markAttended`, `createAppleMusicPlaylist`). Load order only
matters for **eval-time** references (e.g. a top-level `Object.assign(window,…)`);
runtime calls resolve regardless of order. When splitting files, the consumer's
`window`-exports must not name a symbol that moved out, unless that file loads first.
⚠️ **Bare names resolve through WINDOW props** (empirically proven v228), so a
later `Object.assign(window, …)` OVERWRITES them: data.jsx's festival switch
replaces `ARTISTS`/`FESTIVAL_CONFIG`/`STAGES`/`AMENITIES`/`DAYS` with the
ACTIVE festival's values everywhere. Bare `ARTISTS` ≠ "the EDC base lineup" —
non-active-festival data MUST go through `_DATA_SETS` (this exact mistake made
v226's Festival Year resolve archived EDC ids against the ACL lineup).

## 6. Don't rebuild what exists
There's a full recap/share engine (`recap-engine.jsx`), Spotify/Apple API
(`spotify-api.jsx`), EXIF/auto-tag (`photo-tag.jsx`), meetup/crew (map.jsx +
supabase.jsx). Grep before building; integrate, don't duplicate.

## 7. Secrets vs public tokens
NEVER commit private keys (`.p8` MusicKit key, service-role keys). But the
**Spotify client ID** and the **MusicKit developer token** (`APPLE_DEV_TOKEN`)
are client-side-public by design and live in the code. Don't ask the user to
paste the `.p8` or a Spotify *secret* into chat.

## 8. Ship discipline
- Ship through a PR into `main`. Merging is the deploy, so merge only once validated.
- Builder contract (one PR per task, a receipt per PR, a ledger line per merge in
  `ops/build-ledger.jsonl`): AGENTS.md §4 "Builder contract".
- End commit messages with the attribution lines Claude Code supplies for the session.
- Verify visually / on intent before claiming a feature works (web vs device).

## Gotchas
- Supabase: app uses `pzoijbqsbbwyuyjinjtj`; the MCP may point at a different
  project — confirm before DB ops.
- `recognize-song` Edge Function (web Shazam fallback) is NOT deployed (404);
  iOS uses native ShazamKit instead.
