// Supabase cloud sync — account auth + lineup/notes backup
//
// Setup (5 min):
//  1. Create free project at https://supabase.com
//  2. Paste your Project URL and anon key below
//  3. Open Supabase → SQL Editor → run the block below once
//
/* ── SQL (run once in Supabase SQL Editor) ───────────────────────────
create table if not exists user_data (
  user_id     uuid references auth.users primary key,
  artist_ids  text[]   not null default '{}',
  notes       jsonb    not null default '{}',
  meta        jsonb    not null default '{}',
  updated_at  timestamptz default now()
);
alter table user_data enable row level security;
create policy "own rows only" on user_data for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- If you already ran the above, add the meta column:
-- alter table user_data add column if not exists meta jsonb not null default '{}';

-- To enable "Sign in with Spotify" (one-tap login):
--  1. Supabase Dashboard → Authentication → Providers → Spotify → Enable
--  2. Paste your Spotify Client ID + Secret (from developer.spotify.com)
--  3. Copy the Supabase callback URL shown there
--  4. In Spotify developer dashboard → your app → Redirect URIs → add that URL

-- Social proof counter — run once to enable "X fans going" on artist screens:
create or replace function get_artist_save_counts(ids text[])
returns table(artist_id text, save_count bigint)
language sql security definer stable
as $$
  select a.id as artist_id,
         count(u.user_id) as save_count
  from unnest(ids) as a(id)
  left join user_data u on a.id = any(u.artist_ids)
  group by a.id;
$$;

-- Index for the `a.id = any(u.artist_ids)` lookup above. Without this the RPC
-- seq-scans user_data on every artist screen — fine at 100 users, painful at
-- 10k. GIN over the text[] column makes the `= ANY` operator index-driven.
create index if not exists user_data_artist_ids_gin
  on user_data using gin (artist_ids);

-- v98: Crew chat. Group messages keyed by crew code. The 6-char code itself is
-- the secret — anyone holding it can read/write that room. Same trust model as
-- the existing broadcast channel `group-${code}`. Persistent (vs broadcast) so
-- members who join late or reconnect after offline still see the thread.
create table if not exists crew_messages (
  id          bigserial primary key,
  crew_code   text  not null,
  sender_pid  text  not null,
  sender_name text  not null,
  body        text  not null check (length(body) between 1 and 500),
  created_at  timestamptz not null default now()
);
create index if not exists crew_messages_code_ts_idx
  on crew_messages (crew_code, created_at desc);
alter table crew_messages enable row level security;
create policy "anon insert crew msgs" on crew_messages for insert
  with check (length(body) between 1 and 500 and length(crew_code) between 4 and 40);
-- Clients add rows but never read the table. A room's thread comes from
-- crew_thread(code), and new rows are broadcast on that room's own channel.
revoke select on crew_messages from anon, authenticated;
create or replace function public.crew_thread(p_code text, p_limit int default 50)
returns table (id bigint, sender_pid text, sender_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.sender_pid, m.sender_name, m.body, m.created_at
    from public.crew_messages m
   where m.crew_code = p_code
   order by m.created_at desc, m.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;
revoke all on function public.crew_thread(text, int) from public;
grant execute on function public.crew_thread(text, int) to anon, authenticated;
create or replace function public.crew_message_announce()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object('id', new.id, 'sender_pid', new.sender_pid, 'sender_name', new.sender_name,
                       'body', new.body, 'created_at', new.created_at),
    'msg', 'crew-msgs-' || new.crew_code, false);
  return null;
end; $$;
revoke all on function public.crew_message_announce() from public;
drop trigger if exists crew_message_announce on crew_messages;
create trigger crew_message_announce after insert on crew_messages
  for each row execute function public.crew_message_announce();

-- v132 ONE-TIME MIGRATION — if the original policy was created with the
-- old `length(crew_code) between 4 and 12` bound, run the following to
-- relax it so the 1:1 DM channel keys (`dm-${pidA}-${pidB}`, ~24 chars)
-- can also use this table. Idempotent — safe to run even on fresh installs.
--   drop policy if exists "anon insert crew msgs" on crew_messages;
--   create policy "anon insert crew msgs" on crew_messages for insert
--     with check (length(body) between 1 and 500
--                 and length(crew_code) between 4 and 40);

-- v131: UGC moderation — Apple App Store Guideline 1.2 (Safety / UGC) requires
-- a way for users to report objectionable messages and a developer commitment
-- to respond. Plursky commits to 24h response via hello@plursky.com (also
-- noted in the privacy policy + reviewer notes). The table stores a snapshot
-- of the reported message (body + sender + ts) so deletion or edits don't
-- destroy evidence. Reporter pid is captured so we can rate-limit / detect
-- abuse of the report system itself.
create table if not exists crew_message_reports (
  id              bigserial primary key,
  message_id      bigint   not null,
  crew_code       text     not null,
  sender_pid      text     not null,
  sender_name     text     not null,
  body_snapshot   text     not null,
  reporter_pid    text     not null,
  reporter_name   text,
  reason          text     not null check (reason in ('spam','harassment','sexual','violence','other')),
  reporter_note   text     check (reporter_note is null or length(reporter_note) <= 500),
  created_at      timestamptz not null default now()
);
create index if not exists crew_message_reports_ts_idx
  on crew_message_reports (created_at desc);
alter table crew_message_reports enable row level security;
create policy "anon insert reports" on crew_message_reports for insert
  with check (length(body_snapshot) <= 600 and reporter_pid <> sender_pid);
-- No SELECT policy → anon clients cannot read other users' reports. Reports
-- are accessed via the Supabase dashboard or a future admin view only.

-- Paywall funnel events (SPEC-183 E1). Counts only: what was offered, on which
-- surface, and what the person did. NO user id, NO device id, NO crew code,
-- NO free text. Rows cannot be tied to a person or to each other.
-- The client sends nothing until PAYWALL_EVENTS_ON is true (it ships false);
-- turning it on also needs the privacy policy and App Privacy label updated.
-- scripts/test-paywall-events.mjs checks the event list below against the
-- client's PAYWALL_EVENT_NAMES, so the two can't drift.
create table if not exists paywall_events (
  id          bigint generated always as identity primary key,
  event       text not null check (event in ('offer_shown','offer_accept','offer_decline','cancel_save')),
  surface     text not null check (surface ~ '^[a-z0-9_]{1,40}$'),
  product_id  text check (product_id is null or product_id ~ '^[a-z0-9_.]{1,80}$'),
  offer_id    text check (offer_id is null or offer_id ~ '^[a-z0-9_.]{1,40}$'),
  platform    text not null check (platform in ('ios','web')),
  app_version text check (app_version is null or app_version ~ '^v([0-9]{1,5}|[0-9a-f]{10})$'),
  created_at  timestamptz not null default now()
);
create index if not exists paywall_events_ts_idx on paywall_events (created_at desc);
alter table paywall_events enable row level security;
create policy "anon insert paywall events" on paywall_events
  for insert to anon, authenticated with check (true);
-- No SELECT, UPDATE or DELETE policy → clients can only append. Read the
-- counts in the Supabase dashboard (SQL editor).
─────────────────────────────────────────────────────────────────── */

const SUPABASE_URL  = "https://pzoijbqsbbwyuyjinjtj.supabase.co";
const SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB6b2lqYnFzYmJ3eXV5amluanRqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzczNTY4OTYsImV4cCI6MjA5MjkzMjg5Nn0.193dyHNHbc_zsm6l6UfQnpz4jXqRoPFBC4TWylyFPfA";

const _sb = (SUPABASE_URL && SUPABASE_ANON)
  // pkce: a sign-in finishes only in the browser that started it, so a link
  // carrying someone else's session cannot sign this one in.
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, { auth: { flowType: "pkce" } })
  : null;

// ── Paywall funnel events (SPEC-183 E1) ───────────────────────
// OFF. Nothing is sent until this is true. Turning it on is Jake's call, and
// it comes with a privacy-policy line and an App Privacy label update
// ("Product Interaction", not linked to the user), because privacy.html
// currently lists no interaction data. The table SQL is in the header above.
const PAYWALL_EVENTS_ON = false;
// Must equal the table's `event` check list (scripts/test-paywall-events.mjs).
const PAYWALL_EVENT_NAMES = ["offer_shown", "offer_accept", "offer_decline", "cancel_save"];

// "cloud backup" → "cloud_backup". Surfaces are our own feature labels; the
// table only accepts [a-z0-9_]{1,40}, so anything else is dropped, not stored.
function _paywallSlug(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
}

// Builds the row, or null when it must not be sent. Exposed for the gate.
// Carries no user id, device id or free text by construction: only these
// six keys can leave (event, surface, product_id, offer_id, platform,
// app_version).
function _paywallEventRow(event, { surface, productId, offerId } = {}) {
  if (!PAYWALL_EVENT_NAMES.includes(event)) return null;
  const s = _paywallSlug(surface);
  if (!s) return null;
  const id = v => (typeof v === "string" && /^[a-z0-9_.]{1,80}$/.test(v) ? v : null);
  const ver = typeof APP_VERSION === "string" && /^v(?:\d{1,5}|[0-9a-f]{10})$/.test(APP_VERSION) ? APP_VERSION : null;
  const offer = id(offerId);
  return {
    event, surface: s,
    product_id: id(productId),
    offer_id: offer && offer.length <= 40 ? offer : null,
    platform: window.Capacitor?.isNativePlatform?.() ? (window.Capacitor?.getPlatform?.() === "android" ? "android" : "ios") : "web",
    app_version: ver,
  };
}

// Fire and forget. Never throws, never blocks longer than `waitMs` (callers
// that reload right after, like a successful purchase, pass a short wait).
async function logPaywallEvent(event, fields, waitMs = 0) {
  if (!PAYWALL_EVENTS_ON || !_sb) return false;
  const row = _paywallEventRow(event, fields);
  if (!row) return false;
  const send = Promise.resolve().then(() => _sb.from("paywall_events").insert(row)).then(r => !r?.error, () => false);
  if (!waitMs) { send.catch(() => {}); return true; }
  return Promise.race([send, new Promise(res => setTimeout(() => res(false), waitMs))]);
}

// ── Auth ──────────────────────────────────────────────────────
// Sign in with Spotify via Supabase OAuth — requires Spotify enabled in
// Supabase Dashboard → Auth → Providers. See SQL comment above for setup.
async function sbSignInWithSpotify() {
  if (!_sb) return { error: "Supabase not configured" };
  const { error } = await _sb.auth.signInWithOAuth({
    provider: "spotify",
    options: {
      scopes: "user-top-read user-read-recently-played user-library-read user-read-private user-read-email user-follow-read playlist-read-private",
      redirectTo: window.location.origin,
    },
  });
  return { error: error?.message || null };
}

// Sign in with Apple.
//
// On iOS (Capacitor native build) we use @capacitor-community/apple-sign-in to
// surface Apple's native Face ID / Touch ID sheet, then exchange the resulting
// identity token with Supabase via signInWithIdToken. This is the form Apple
// App Review requires — Guideline 4.8 / 5.1.1(v) rejects apps that ship Sign
// in with Apple as a web-OAuth redirect (it pops Safari and is jarring).
//
// On the web (plursky.com) we fall back to Supabase's OAuth redirect, which is
// fine outside the App Store.
//
// Requires (one-time):
//   • Apple Developer → Identifiers → App ID `com.plursky.app` with the
//     "Sign in with Apple" capability enabled.
//   • Supabase Dashboard → Auth → Providers → Apple → add `com.plursky.app`
//     to "Authorized Client IDs" so Supabase accepts our identity tokens.
// SHA-256 hex digest — used to pre-hash the nonce before handing it to
// Apple's plugin. The token's nonce claim then equals SHA256(rawNonce);
// Supabase compares hash(rawNonce) against the claim, so we send the
// HASHED nonce to Apple and the RAW nonce to Supabase. (Ports the
// working DimHour pattern.)
async function _sha256Hex(s) {
  const enc = new TextEncoder().encode(s);
  const buf = await (window.crypto.subtle || window.crypto.webkitSubtle).digest("SHA-256", enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function sbSignInWithApple() {
  if (!_sb) return { error: "Supabase not configured" };

  const cap = window.Capacitor;
  const isNative = !!cap?.isNativePlatform?.();
  const native = cap?.Plugins?.SignInWithApple;
  if (window.Capacitor?.isNativePlatform?.() && window.Capacitor?.getPlatform?.() === "android") return _sbAndroidAppleSignIn();

  // On a native build, the native plugin MUST be available. Falling
  // through to the web-OAuth path here would silently fail inside the
  // Capacitor WebView (origin is capacitor://localhost, Apple can't
  // redirect back) — which was the App Review rejection in v1.0(3).
  if (isNative) {
    if (!native) {
      return { error: "Sign in with Apple is unavailable on this build." };
    }
    try {
      // Hash-then-raw nonce pattern (ported from DimHour). Apple's
      // identity-token nonce claim ends up = SHA256(rawNonce); Supabase
      // re-hashes the value we send to signInWithIdToken and compares.
      // So: HASHED to Apple, RAW to Supabase.
      const rawNonce = _randNonce();
      let hashedNonce;
      try { hashedNonce = await _sha256Hex(rawNonce); } catch { hashedNonce = rawNonce; }

      const res = await native.authorize({
        clientId:    "com.plursky.app",
        redirectURI: "https://plursky.com/",
        scopes:      "email name",
        state:       "",
        nonce:       hashedNonce,
      });
      const identityToken = res?.response?.identityToken;
      if (!identityToken) return { error: "Apple did not return an identity token." };

      // First attempt: nonce-verified. Supabase GoTrue has an open bug
      // (issue #2378) around hex vs base64url nonce encoding that can
      // produce "Nonces mismatch" on otherwise-valid native tokens. We
      // try the verified path first and transparently retry without the
      // nonce on mismatch — the token is still verified by Apple's RSA
      // signature + aud/iss/exp claims either way.
      const who = res.response;
      if (who.user && (who.givenName || who.familyName)) {
        _appleWho = { user: who.user, given: who.givenName, family: who.familyName, email: who.email };
        _withRoom(() => localStorage.setItem(_APPLE_KEY, JSON.stringify(_appleWho)));
      }
      let out = await _sb.auth.signInWithIdToken({
        provider: "apple",
        token:    identityToken,
        nonce:    rawNonce,
      });
      if (out?.error && /nonce|jwt/i.test(out.error.message || "")) {
        out = await _sb.auth.signInWithIdToken({
          provider: "apple",
          token:    identityToken,
        });
      }
      if (out?.error) {
        try { console.warn("[plursky:apple-signin] supabase rejected token:", out.error); } catch {}
        return { error: out.error.message };
      }

      return { error: null };
    } catch (e) {
      // User-cancellation should not surface as a scary error.
      const msg = e?.message || String(e);
      if (/cancel|1001/i.test(msg) && !/1000/.test(msg)) return { error: null, cancelled: true };
      try { console.warn("[plursky:apple-signin] plugin error:", e); } catch {}
      // Surface error code / type when available so App Review can quote
      // back what specifically failed on their device.
      return { error: msg, code: e?.code, type: e?.errorMessage || e?.name };
    }
  }

  // Web fallback (plursky.com PWA / desktop). Opens Apple's web sheet.
  const { error } = await _sb.auth.signInWithOAuth({
    provider: "apple",
    options: { redirectTo: window.location.origin },
  });
  return { error: error?.message || null };
}

// Android has no Apple sheet: Apple's web page opens over the app and comes
// back through plursky://auth, where the session is read from the address.
async function _sbAndroidAppleSignIn() {
  const P = window.Capacitor?.Plugins || {};
  if (!P.App?.addListener || !P.Browser?.open) return { error: "Sign in with Apple is unavailable on this build." };
  const { data, error } = await _sb.auth.signInWithOAuth({ provider: "apple", options: { redirectTo: "plursky://auth", skipBrowserRedirect: true } });
  if (error || !data?.url) return { error: error?.message || "Sign in failed" };
  const subs = []; let answer;
  const answered = new Promise((resolve) => { answer = resolve; });
  const end = (r) => answer(r);
  try {
    subs.push(await P.App.addListener("appUrlOpen", async ({ url }) => {
      if (!/^plursky:\/\/auth/i.test(url || "")) return;
      try { P.Browser.close?.()?.catch?.(() => {}); } catch {}
      const q = new URLSearchParams(String(url).replace(/^[^#?]*[#?]/, ""));
      if (q.get("error")) return end({ error: q.get("error_description") || q.get("error") });
      const r = q.get("code") ? await _sb.auth.exchangeCodeForSession(q.get("code"))
        : await _sb.auth.setSession({ access_token: q.get("access_token") || "", refresh_token: q.get("refresh_token") || "" });
      end({ error: r?.error?.message || null });
    }));
    // The page closed with no answer: a moment's grace for the address to arrive.
    subs.push(await P.Browser.addListener?.("browserFinished", () => setTimeout(() => end({ error: null, cancelled: true }), 1500)));
    await P.Browser.open({ url: data.url });
  } catch (e) { end({ error: e?.message || "Sign in failed" }); }
  const result = await answered;
  subs.forEach(s => { try { s?.remove?.(); } catch {} });
  return result;
}

function _randNonce() {
  const a = new Uint8Array(16);
  // Must call as a method of the Crypto instance — extracting the function
  // reference and calling it standalone throws TypeError in WebKit because
  // getRandomValues requires `this === crypto`. Bug existed pre-1.0 but only
  // surfaced when Sign in with Apple ran for real.
  const c = window.crypto || window.msCrypto;
  if (c?.getRandomValues) c.getRandomValues(a);
  return Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
}

// Hard-delete the signed-in user. Apple Guideline 5.1.1(v) requires every app
// that supports account creation to expose in-app deletion that fully removes
// the user — RLS-deleted rows + signed-out client aren't enough; the auth.users
// row must go too. Calls the delete-account Edge Function, which verifies the
// JWT and uses the service-role key server-side. See supabase/functions/.
async function sbDeleteAccount() {
  if (!_sb) return { error: "Supabase not configured" };
  const { data: { session } } = await _sb.auth.getSession();
  const accessToken = session?.access_token;
  if (!accessToken) return { error: "Not signed in." };
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
      method:  "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey:        SUPABASE_ANON,
        "content-type": "application/json",
      },
    });
    const body = await res.json().catch(() => ({}));
    // A try whose answer was lost may have worked: then the account is gone.
    if (!res.ok && !(res.status === 401 && (await _sb.auth.getUser(accessToken)).error?.code === "user_not_found")) return { error: body?.error || `delete failed (${res.status})` };
    // Straight away, with nothing to wait for: the account is gone, so its
    // session only needs dropping here. Everything of theirs on this phone goes,
    // for every festival, so none of it becomes the next account's. Memories
    // stay, and are not backed up to it.
    _dropSession();
    const owner = _readMarks(_OWNER_KEY), photo = _totemId();
    if (!owner || owner === session.user?.id) {
      _stopTracking(); _cancelAlerts(_alertIds());
      _moveThings(() => {
        for (const k of _storedKeys()) if (k === _OWNER_KEY || k === _APPLE_KEY || (_isPersonal(k) && !["plursky_moments_v1", "plursky_moment_removed_v1", "plursky_moments_unlinked_v1", "plursky_scan_seen_v1"].includes(k))) localStorage.removeItem(k);
        const ids = Object.values(_readMarks("plursky_moments_v1") || {}).flat().map(m => m && m.id).filter(Boolean);
        if (ids.length) try { localStorage.setItem("plursky_moments_unlinked_v1", JSON.stringify([...new Set([...(_readMarks("plursky_moments_unlinked_v1") || []), ...ids])])); } catch {}
      });
      _leaving = true;
      if (typeof indexedDB !== "undefined") await Promise.race([_totem(s => s.delete(photo)), new Promise(r => setTimeout(r, 2000))]).catch(() => {});
    }
    _cloudSeen = null;
    _restart(); // the crew connection and open screens still have the old name
    return { error: null };
  } catch (e) {
    return { error: e?.message || "network error" };
  }
}

async function sbSignOut() {
  if (!_sb) return { error: null };
  const { data } = await _sb.auth.getSession();
  const user = data?.session?.user;
  await _keepTracking();
  const { error } = await _sb.auth.signOut();
  if (error) return { error: "failed" }; // no connection: still signed in, nothing moved
  // What is saved from here on is the next person's, whoever that is. A session
  // that had run out names nobody, but the device knows whose data it holds.
  // With no room to record that, it is the person signed in.
  const owner = _readMarks(_OWNER_KEY) || user?.id;
  if (!owner || (user && user.id !== owner)) return { error: null };
  if (!_moveThings(() => _setAside(owner))) return { error: "full" };
  _stopTracking();
  localStorage.removeItem(_OWNER_KEY);
  _restart();
  return { error: null };
}
function _dropSession() {
  for (const k of _storedKeys()) if (/^sb-.+-auth-token$/.test(k)) localStorage.removeItem(k);
}
// Set tracking on iPhone holds where the person was until the page reads it.
// Signing out reads it first, so it goes away with their things; anyone else
// taking over must never get it.
async function _keepTracking() {
  if (typeof setTrackDrainNative === "function") await Promise.race([setTrackDrainNative(), new Promise(r => setTimeout(r, 2000))]).catch(() => {});
}
function _stopTracking() {
  try { if (typeof _setTrackNative === "function") _setTrackNative()?.disarm()?.catch?.(() => {}); } catch {}
}

async function sbGetUser() {
  if (!_sb) return null;
  const { data } = await _sb.auth.getUser();
  return data?.user || null;
}

// ── Public plan-share links (#74) ─────────────────────────────────────────
// A link is one row in public_shares, keyed by a 43-character random token.
// RLS lets only the signed-in owner insert, read, revoke or delete it; a
// recipient reads ONE live row through get_public_share(token) and nothing
// else. The payload is whatever the shared contract built — this adds nothing.
function _planShareToken() {
  const b = new Uint8Array(32); crypto.getRandomValues(b);
  let s = ""; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function sbPlanShareCreate(payload) {
  if (!_sb) return { error: "offline" };
  const user = await sbGetUser().catch(() => null);
  if (!user) return { error: "signin" };
  const token = _planShareToken();
  const { error } = await _sb.from("public_shares").insert({
    token, kind: payload.kind, festival_id: payload.festivalId, payload,
    display_name: payload.displayName || null, expires_at: payload.expiresAt,
  });
  return error ? { error: "failed" } : { token, expiresAt: payload.expiresAt };
}
async function sbPlanShareRevoke(token) {
  if (!_sb) return { error: "offline" };
  const { data, error } = await _sb.from("public_shares")
    .update({ revoked_at: new Date().toISOString() }).eq("token", token).select("token");
  return error || !data || !data.length ? { error: "failed" } : { ok: true };
}

// Subscribe to auth changes — cb receives (event, user, session).
// On Spotify OAuth sign-in: provider_token is automatically stored as the
// Spotify access token so the Music tab works without a separate connect.
function sbOnAuthChange(cb) {
  if (!_sb) return () => {};
  const { data } = _sb.auth.onAuthStateChange((event, session) => {
    // Before anything below writes this account's sign-in over the last one's.
    const user = session?.user, theirs = !user || _claimDevice(user.id) || _stillTheirs(user.id);
    if (!theirs && (_leaving || _readMarks(_OWNER_KEY))) return;
    cb(event, user || null, session);
    if (!theirs) return; // signed in, but no room to record whose data this is
    if (user) _finishAppleName(user);
    if (event === "SIGNED_IN" && session?.provider_token) {
      try {
        localStorage.setItem("spotify_token",   session.provider_token);
        localStorage.setItem("spotify_expires", String(Date.now() + 3600000));
        if (session.provider_refresh_token)
          localStorage.setItem("spotify_refresh_token", session.provider_refresh_token);
        // Fetch + cache Spotify profile
        fetch("https://api.spotify.com/v1/me", {
          headers: { Authorization: "Bearer " + session.provider_token },
        }).then(r => r.ok ? r.json() : null).then(p => {
          if (!p) return;
          localStorage.setItem("spotify_profile", JSON.stringify({
            // No display name → no name. The raw Spotify id is not a name and
            // must never reach the Me tab or a crew card.
            id: p.id, name: p.display_name || null,
            email: p.email || null, image: p.images?.[0]?.url || null,
            country: p.country || null, product: p.product || null,
          }));
        }).catch(() => {});
      } catch {}
    }
    // Apple only sends full_name on the very first sign-in — cache it immediately
    if (event === "SIGNED_IN") {
      try {
        const meta = session?.user?.user_metadata;
        const name = meta?.full_name || meta?.name;
        if (name) localStorage.setItem("plursky_apple_name", name);
        // Web Apple sign-in: same rule as the native path, fill only when unset.
        if (name && session?.user?.app_metadata?.provider === "apple") plurskyClaimProviderName(name);
      } catch {}
    }
  });
  return () => data.subscription.unsubscribe();
}

// ── Cloud sync ────────────────────────────────────────────────
// Device-local moment fields that must NOT be synced. `nativePath` is an iOS
// file:// path that means nothing on another device; `_fingerprint` is a
// dedupe hash recomputed at import. Measured at ~16% of the serialized blob,
// and dropping them costs the restore nothing.
// Capture location stays on the device (SPEC-178, and imported videos). Before
// this, `parsedGps` (raw lat/lng), its accuracy and the compass heading rode
// every backup to user_data.meta.moments. A restored phone gets its moments
// back without map pins, which is the lock working, not a loss to repair.
// `location` stays: it is an amenity label + metres, no coordinates.
const _MOMENT_LOCAL_FIELDS = ["nativePath", "_fingerprint", "_contentSha256", "parsedGps", "gpsAccM", "heading", "headingRef"];
function _slimMomentsForSync(all) {
  const out = {};
  for (const night of Object.keys(all || {})) {
    const arr = all[night];
    if (!Array.isArray(arr)) continue;
    out[night] = arr.map(m => {
      if (!m || typeof m !== "object") return m;
      const copy = { ...m };
      for (const f of _MOMENT_LOCAL_FIELDS) delete copy[f];
      return copy;
    });
  }
  return out;
}
// Ceiling on the moments blob. This is about request size, not about
// protecting Postgres — jsonb handles megabytes, and localStorage itself caps
// near 5MB, so the blob can never be unbounded. At a measured 742 bytes per
// moment the old 800,000 limit tripped at ~1,078 moments (a single season of
// heavy use); this holds ~3,200 slimmed ones.
const _MOMENTS_SYNC_BUDGET = 2000000;

// Returns { error }: null when the cloud row was written, a short code when it
// was not. A caller that tells the person "saved" must read it.
async function sbPush(artistIds, tries = 0) {
  if (!_sb) return { error: "offline" };
  // App registers before it pushes. Without it nothing can be merged first.
  if (!_cloudSetState) return { error: "unread" };
  const user = await sbGetUser();
  if (!user) return { error: "signin" };
  if (!_claimDevice(user.id)) return { error: _leaving ? "switched" : "full" };
  _finishAppleName(user);
  const row = { user_id: user.id };
  // Every column here is upserted whole, so anything not rebuilt on this pass is
  // deleted server-side. Read the row first and treat it as the floor: a local
  // read that throws leaves the cloud copy stale instead of wiping it.
  // A read that FAILED is not an empty row: stop, and leave the cloud copy be.
  const read = await _readCloudRow(user.id);
  if (read.error) return { error: "unread" };
  if (!_stillTheirs(user.id)) return { error: "switched" };
  const server = read.row || {};
  // Later than the row it replaces, whatever this device's clock says: the date
  // is also the row's version (_writeCloudRow).
  row.updated_at = new Date(Math.max(Date.now(), (Date.parse(server.updated_at) || 0) + 1)).toISOString();
  // The row is written whole. If this device has not merged it as it stands now
  // (first time, or another device wrote since), merge, and let the push that
  // follows the merge send the result.
  if (_mergeCloudRow(user, read.row)) return _cloudPush;
  const serverMeta = (server.meta && typeof server.meta === "object") ? server.meta : {};
  row.meta = { ...serverMeta };
  delete row.meta.momentsSyncWarning;
  // Even now the write only adds: whatever the row holds and this device lacks
  // stays, unless its removal is on record. So a stale list from a second tab,
  // or a write that lost a race, cannot delete anything.
  const marks = _savedMarks(server);
  row.notes = _mergeNotes(_readMarks("artist_notes_v1"), server, marks); // read with its marks, after the wait
  // artist_ids holds one festival, the open one. Every festival's saves on this
  // device go in saved_by_festival; the ones only the cloud knows stay.
  const lists = _readLocalSaved(), open = _openFestivalId();
  if (open && Array.isArray(artistIds)) lists[open] = artistIds;
  row.meta.saved_by_festival = {};
  for (const fid of new Set([...Object.keys(_savedByFestival(serverMeta)), ...Object.keys(lists)])) {
    row.meta.saved_by_festival[fid] = _mergeFestival(lists[fid], server, fid, marks);
  }
  row.artist_ids = row.meta.saved_by_festival[open] || (Array.isArray(server.artist_ids) ? server.artist_ids : []);
  row.meta.dm_secret = _isDmSecret(serverMeta.dm_secret) && serverMeta.dm_secret !== _dmDead() ? serverMeta.dm_secret : _dmSecret();
  _dmAdopt(row.meta.dm_secret);
  row.meta.removed_at = marks.removed;
  row.meta.saved_at = marks.saved;
  // Saves from before that map existed, or from an older app: one list that does
  // not say which festival it is for. Kept, and offered to each (_mergeFestival).
  const unsorted = [...new Set([...(serverMeta.unsorted_saved || []), ..._freshList(server)])];
  if (unsorted.length) row.meta.unsorted_saved = unsorted;
  row.meta.sorted_at = row.updated_at;
  try {
    const raw = localStorage.getItem("spotify_profile");
    if (raw) row.meta.spotify = JSON.parse(raw);
  } catch {}
  // Back up Memories METADATA (tags, confirmed songs, times, stages — the
  // irreplaceable hand-tagged data) so a wiped/switched phone can restore it.
  // Photo/video blobs live in IndexedDB and are NOT backed up here (too
  // large; needs Supabase Storage — see roadmap).
  // Moment tombstones: the server's and this device's, so a device that never
  // saw a deletion cannot erase the record of it, and the pushed library
  // leaves out every deleted moment, including one this device still holds.
  let momentRemoved = {};
  try {
    momentRemoved = _mergeMomentTombstones(serverMeta.moment_removed, _readMomentTombstones());
    if (Object.keys(momentRemoved).length) row.meta.moment_removed = momentRemoved;
  } catch {}
  try {
    const momentsRaw = localStorage.getItem("plursky_moments_v1");
    if (momentsRaw) {
      const here = _accountMoments(_dropRemovedMoments(JSON.parse(momentsRaw), momentRemoved).moments);
      const slim = _slimMomentsForSync(_mergeCloudMoments(here, serverMeta.moments, momentRemoved).local);
      const size = JSON.stringify(slim).length;
      if (size <= _MOMENTS_SYNC_BUDGET) {
        row.meta.moments = slim;
      } else {
        // Over budget: keep whatever the server already has (inherited above)
        // and RECORD that we did. The old code dropped the key silently, and
        // because the upsert replaces `meta` wholesale that deleted the cloud
        // backup of the one thing in this row that cannot be re-derived.
        row.meta.momentsSyncWarning = { size, budget: _MOMENTS_SYNC_BUDGET, at: new Date().toISOString() };
      }
    }
  } catch {}
  const wrote = await _writeCloudRow(row, read.row);
  // Another device wrote first: read again, merge what it wrote, and send both.
  if (wrote === "raced") return tries < 4 ? sbPush(artistIds, tries + 1) : { error: "failed" };
  if (wrote !== "ok") return { error: "failed" };
  _cloudSeen = { user: user.id, at: Date.parse(row.updated_at) };
  return { error: null };
}

// ── Whose data this device holds ──────────────────────────────
// One account's at a time. The first account to sign in takes what was saved
// here signed out. Signing out, or a different account signing in, sets that
// account's things aside under its id; they come back when it signs in. The
// page then starts again, so no screen still shows (or saves) the last person's.
const _OWNER_KEY = "plursky_cloud_user_v1";
// The last ~ keeps it from matching "*_saved_v1".
function _asideKey(userId, key) { return `plursky_aside_v1~${userId}~${key}~`; }
let _pageUser = (() => { try { return JSON.parse(localStorage.getItem(_OWNER_KEY)) || null; } catch { return null; } })(); // whose data this page read; null: nobody's
// Everything a person made, chose to connect, agreed to or received. Not the
// store purchase, which belongs to the phone's Apple account.
function _isPersonal(key) {
  if (key.startsWith("plursky_plus_")) return false;
  return ["mine", "secret", "others", "device"].includes(_storageKeyClass(key))
    || ["plursky_outbox_v1", "spotify_artist_data_v1", "spotify_matched_v1", "spotify_matched_ids_v1", "plursky_moments_unlinked_v1",
      "plursky_set_tracking_v1", "plursky_set_tracking_v2", "plursky_set_tracking_locked_v1", "plursky_scan_seen_v1", "am_native_connected_v1"].includes(key);
}
function _storedKeys() { const out = []; for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); return out; }
// True when this page may read and write for that account. When it may not, the
// page is already restarting, or the phone had no room and nothing changed.
function _claimDevice(userId) {
  return !_leaving && _moveThings(() => _claim(userId));
}
function _claim(userId) {
  const owner = _readMarks(_OWNER_KEY) || null;
  // Another tab changed accounts after this page read its data.
  if (owner !== _pageUser) { _restart(); return false; }
  if (owner && owner !== userId) {
    if (!_setAside(owner)) { _noRoom(); return false; }
    _stopTracking();
  }
  if (owner !== userId && !_withRoom(() => _putKey(_OWNER_KEY, JSON.stringify(userId)))) {
    window.plurskyToast?.("Not backed up: this device's storage is full");
    if (owner) { localStorage.removeItem(_OWNER_KEY); _restart(); } // the last person's things are already away
    return false;
  }
  // Every time, not only on a switch: an earlier one may have been cut short.
  if (_bringBack(userId) || (owner && owner !== userId)) { _restart(_dropTwicePhotos()); return false; }
  if (_pageUser !== userId) { _pageUser = userId; _claimTotem(); }
  return true;
}
// After a wait: another tab may have changed accounts meanwhile.
function _stillTheirs(userId) { return _readMarks(_OWNER_KEY) === userId; }
try {
  const check = () => { if ((_readMarks(_OWNER_KEY) || null) !== _pageUser) _restart(); };
  window.addEventListener("storage", e => { if (e.key === _OWNER_KEY) check(); });
  window.addEventListener("pageshow", e => { if (e.persisted) check(); });
} catch {}
// Set while the page is on its way out, and while this file itself moves things.
let _leaving = false, _moving = false;
function _restart(first) { // `first`: a clean-up to finish, for at most 2 seconds
  _leaving = true;
  const go = () => window.location.reload();
  if (first) Promise.race([first, new Promise(r => setTimeout(r, 2000))]).then(go, go); else go();
}
// A page can go on writing after its account has changed: until it unloads, in
// a second tab, or brought back by the back button. Every screen writes what it
// loaded, so this one gate stops them all from putting it in the next account.
function _staleWrite(key) {
  if (_moving || !_isPersonal(key)) return false;
  if (_leaving) return true;
  if ((_readMarks(_OWNER_KEY) || null) === _pageUser) return false;
  _restart();
  return true;
}
function _guardStorage(proto) {
  for (const name of ["setItem", "removeItem"]) {
    const real = proto[name];
    proto[name] = function (key, value) {
      let stale = false; try { stale = this === localStorage && _staleWrite(String(key)); } catch {}
      if (!stale) return real.call(this, key, value);
    };
  }
}
function _moveThings(fn) {
  _moving = true;
  try { return fn(); } finally { _moving = false; }
}
// Apple gives the person's name once, on the first approval. It is kept until
// that Apple account is signed in here, however many tries or restarts it takes.
const _APPLE_KEY = "plursky_apple_pending_v1";
let _namingApple = false, _appleWho = null; // _appleWho: when storage has no room
function _finishAppleName(user) {
  const who = _appleWho || _readMarks(_APPLE_KEY);
  if (!who?.user || _namingApple || !_stillTheirs(user?.id)) return;
  if (![...(user.identities || []).map(i => i?.identity_data?.sub || i?.id), user.user_metadata?.sub].includes(who.user)) return;
  const full = [who.given, who.family].filter(Boolean).join(" ");
  if (full) try { localStorage.setItem("plursky_apple_name", full); } catch {}
  plurskyClaimProviderName(who.given); // only when no name was typed
  _namingApple = true;
  setTimeout(() => { // not from inside the sign-in callback, which holds a lock
    _sb.auth.updateUser({ data: { full_name: full || undefined, email: who.email || undefined } })
      .then(r => { if (!r?.error) { _appleWho = null; localStorage.removeItem(_APPLE_KEY); } }).catch(() => {}).then(() => { _namingApple = false; });
  }, 0);
}
// Someone else's data cannot be put away, so nobody new may sign in on top of it.
let _noRoomSaid = false;
function _noRoom() {
  if (_noRoomSaid) return;
  _noRoomSaid = true;
  setTimeout(() => { // not from inside the sign-in callback, which holds a lock
    _sb.auth.signOut({ scope: "local" }).catch(() => ({ error: true })).then(r => {
      if (r?.error) _dropSession();
      _noRoomSaid = false;
      window.plurskyToast?.("Not signed in: this device's storage is full, and it still holds another account's data");
    });
  }, 0);
}
function _setAside(owner) {
  const alerts = _alertIds(), done = [];
  for (const k of _storedKeys()) {
    if (k.startsWith("plursky_aside_v1~") || !_isPersonal(k)) continue;
    const to = _asideKey(owner, k), had = _readKey(_asideKey(owner, k));
    if (_moveKey(to, k, had === null ? null : _mergeStored(k, had, _readKey(k), false))) done.push([k, to, had]);
    else {
      for (const [from, was, old] of done.reverse()) { _moveKey(from, was, null); if (old !== null) try { _putKey(was, old); } catch {} }
      return false;
    }
  }
  _cancelAlerts(alerts);
  return true;
}
// What this account left here, joined with anything saved since. True when
// something came back.
function _bringBack(userId) {
  const prefix = _asideKey(userId, "").slice(0, -1);
  let any = false;
  for (const k of _storedKeys().filter(k => k.startsWith(prefix))) {
    const own = k.slice(prefix.length, -1), here = _readKey(own);
    if (_moveKey(own, k, here === null ? null : _mergeStored(own, _readKey(k), here, true))) any = true;
    else _twicePhotos.length = 0; // nothing was joined, so nothing is spare
  }
  return any;
}
let _twicePhotos = [];
function _dropTwicePhotos() {
  const ids = _twicePhotos.splice(0);
  return ids.length ? _totem(s => { for (const id of ids) { s.delete(id); } }).catch(() => {}) : null;
}
// Two stored values of one key. Lists and records are joined, the newer value
// of an entry winning; a single value (a name, an id) is one or the other.
function _mergeStored(key, old, now, keepOld) {
  if (key.startsWith("spotify_")) return keepOld ? old : now; // one Spotify account's, never half of each
  let a, b; try { a = JSON.parse(old); b = JSON.parse(now); } catch { return keepOld ? old : now; }
  const rec = (v) => v && typeof v === "object" && !Array.isArray(v);
  const list = (x, y) => { const seen = new Set(); return [...x, ...y].filter(v => { const s = JSON.stringify(v); return !seen.has(s) && seen.add(s); }); };
  if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify(list(a, b));
  if (!rec(a) || !rec(b)) return keepOld ? old : now;
  if (key === "plursky_moments_v1") {
    // A photo scanned again while signed out is the same photo under a new id.
    // It stays once, under the id the backup knows, with what was added since.
    const print = (m) => m?._contentSha256 || m?._fingerprint, had = new Map(Object.values(a).flat().filter(print).map(m => [print(m), m]));
    for (const n of Object.keys(b)) if (Array.isArray(b[n])) b[n] = b[n].filter(m => {
      const kept = had.get(print(m));
      if (!kept) return true;
      // A tag made by hand beats any earlier one; the app's own guess only fills a gap.
      const byHand = m.tagSource && m.autoTagged === false, own = ["id", "photoId", "posterId", "createdAt", "backedUp", "backedUpBytes"];
      for (const [k, v] of Object.entries(m)) if (!own.includes(k) && (byHand && /^(artistId|stageId|night|festivalId|autoTagged|needsRetag|tag[A-Z].*)$/.test(k) || (v && !kept[k]))) kept[k] = v;
      if (keepOld && m.photoId && m.photoId !== kept.photoId) _twicePhotos.push(m.photoId);
      return false;
    });
    return JSON.stringify(_mergeCloudMoments(b, a).local);
  }
  if (key === "plursky_dm_pins_v1") return JSON.stringify(keepOld ? { ...b, ...a } : { ...a, ...b }); // an id met signed out never replaces one already known
  if (["plursky_removed_at_v1", "plursky_saved_at_v1", "plursky_moment_removed_v1"].includes(key)) return JSON.stringify(_mergeMomentTombstones(a, b));
  // At every depth: attendance is festival, then night, then the list.
  const join = (x, y) => {
    if (Array.isArray(x) && Array.isArray(y)) return list(x, y);
    if (!rec(x) || !rec(y)) return y === undefined ? x : y;
    const out = { ...x, ...y };
    for (const k of Object.keys(x)) out[k] = join(x[k], y[k]);
    return out;
  };
  return JSON.stringify(join(a, b));
}
// iOS keeps a set alert whoever is signed in, so the last person's go now.
function _alertIds() {
  try { return (_readMarks("reminders_v1") || []).map(p => p && p.notifId).filter(n => typeof n === "number"); } catch { return []; }
}
function _cancelAlerts(ids) {
  try {
    if (ids.length) _capLocalNotifications()?.cancel({ notifications: ids.map(id => ({ id })) })?.catch?.(() => {});
  } catch {}
}
// `value` replaces what is moved. The old key goes first, so a nearly full
// phone can still do it. False when there was no room, and nothing changed.
function _moveKey(to, from, value) {
  const v = _takeKey(from);
  if (_withRoom(() => localStorage.setItem(to, value === null ? v : value))) return true;
  try { _putKey(from, v); } catch {}
  return false;
}
function _takeKey(key) {
  const v = localStorage.getItem(key); localStorage.removeItem(key);
  return v;
}
function _readKey(key) {
  return localStorage.getItem(key);
}
function _putKey(key, v) {
  localStorage.setItem(key, v);
}
// Runs a write; when storage is full, once more without what the app can fetch
// again (artist pictures, weather). Not the offline maps' own list.
function _withRoom(write) {
  try { write(); return true; } catch {}
  for (const k of _storedKeys()) if (_storageKeyClass(k) === "cache" && !/^(plursky_packs|spotify_)/.test(k)) localStorage.removeItem(k);
  try { write(); return true; } catch { return false; }
}
// Moments left on the phone by a deleted account are not backed up to another.
function _accountMoments(all) {
  const skip = new Set(_readMarks("plursky_moments_unlinked_v1") || []);
  if (!skip.size || !all || typeof all !== "object") return all;
  return Object.fromEntries(Object.entries(all).map(([n, arr]) => [n, Array.isArray(arr) ? arr.filter(m => !skip.has(m?.id)) : arr]));
}

// ── Reading the cloud row, and the first merge ──
async function _readCloudRow(userId) {
  try {
    const { data, error } = await _sb.from("user_data")
      .select("user_id, artist_ids, notes, meta, updated_at").eq("user_id", userId).maybeSingle();
    return error ? { error: "failed" } : { row: data || null };
  } catch { return { error: "failed" }; }
}
// The crew photo, one per account; "crew_totem" is the one picked signed out,
// which goes to whoever signs in next, unless they have their own.
function _totemId() { return _pageUser ? "crew_totem~" + _pageUser : "crew_totem"; }
function _totem(run) {
  return new Promise((done, fail) => {
    const open = indexedDB.open("plursky_memories", 1);
    open.onupgradeneeded = () => { if (!open.result.objectStoreNames.contains("photos")) open.result.createObjectStore("photos", { keyPath: "id" }); };
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("photos", "readwrite"), out = run(tx.objectStore("photos"));
      tx.oncomplete = () => { open.result.close(); done(out?.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); fail(tx.error); };
    };
  });
}
function _claimTotem() {
  const id = _totemId();
  if (typeof indexedDB === "undefined" || id === "crew_totem") return Promise.resolve();
  return _totem(s => { const r = s.get("crew_totem"), mine = s.get(id);
    mine.onsuccess = () => { if (r.result) { if (!mine.result) s.put({ ...r.result, id }); s.delete("crew_totem"); } }; }).catch(() => {});
}
function _unlinkedCount() {
  const ids = new Set(_readMarks("plursky_moments_unlinked_v1") || []);
  return ids.size ? Object.values(_readMarks("plursky_moments_v1") || {}).flat().filter(m => ids.has(m?.id)).length : 0;
}
// The person says they are theirs. Their photos went with the old account, so
// they count as not backed up yet.
function sbKeepUnlinked() {
  const ids = new Set(_readMarks("plursky_moments_unlinked_v1") || []), all = _readMarks("plursky_moments_v1") || {};
  for (const n of Object.keys(all)) if (Array.isArray(all[n])) all[n] = all[n].map(m => { if (!ids.has(m?.id)) return m; const { backedUp, backedUpBytes, ...rest } = m; return rest; });
  try { localStorage.setItem("plursky_moments_v1", JSON.stringify(all)); localStorage.removeItem("plursky_moments_unlinked_v1"); } catch { return; }
  window.dispatchEvent(new Event("plursky-moments-change"));
}

// Writes the row only if it is still the one that was read, so two devices
// saving at once cannot overwrite each other. "ok", "raced" or "failed".
async function _writeCloudRow(row, was) {
  const t = _sb.from("user_data");
  try {
    if (!was) {
      const { error } = await t.insert(row);
      return !error ? "ok" : error.code === "23505" ? "raced" : "failed"; // 23505: the row is there now
    }
    const same = t.update(row).eq("user_id", row.user_id);
    const { data, error } = await (was.updated_at ? same.eq("updated_at", was.updated_at) : same.is("updated_at", null)).select("user_id");
    return error ? "failed" : data?.length ? "ok" : "raced";
  } catch { return "failed"; }
}
function _openFestivalId() {
  return (typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && FESTIVAL_CONFIG.id) || null;
}
function _savedByFestival(meta) {
  const m = meta && meta.saved_by_festival;
  return m && typeof m === "object" && !Array.isArray(m) ? m : {};
}
// { [festivalId]: [artistId] } for every festival saved on this device.
function _readLocalSaved() {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const m = /^(.+)_saved_v1$/.exec(localStorage.key(i) || "");
    if (!m) continue;
    try { const v = JSON.parse(localStorage.getItem(`${m[1]}_saved_v1`)); if (Array.isArray(v)) out[m[1]] = v; } catch {}
  }
  return out;
}

// Which version of whose cloud row this device last merged or wrote. A row with
// any other date holds something this device has not seen.
let _cloudSeen = null;
let _cloudSetState = null;
let _cloudPush = null; // the push that follows the latest merge
function sbUseCloudState(setState) { _cloudSetState = setState; }
// Read the account's row and merge it, without waiting for a change to push.
async function sbMergeCloud(user) {
  if (!_sb || !user || !_claimDevice(user.id)) return;
  const { row, error } = await _readCloudRow(user.id);
  if (!error && _stillTheirs(user.id)) _mergeCloudRow(user, row);
}
// True when the row had something to merge. An account with no row yet counts
// too: what this device already holds goes up, once.
function _mergeCloudRow(user, row) {
  const at = (row && Date.parse(row.updated_at)) || 0; // never NaN: that equals nothing, and the push would wait forever
  if (!_cloudSetState || (_cloudSeen?.user === user.id && _cloudSeen.at === at)) return false;
  _cloudSeen = { user: user.id, at };
  if (row) _applyCloudRow(row, _cloudSetState);
  // App stores the merged list first; sbPushMoments reads it from there.
  _cloudPush = new Promise(r => setTimeout(r, 1500)).then(sbPushMoments).catch(() => ({ error: "failed" }));
  return true;
}

// ── Merging ───────────────────────────────────────────────────
// A thing missing from one side is never read as removed: the other side may
// not have heard of it. Only a mark on record removes. Each save and un-save
// (sbNoteSavedChange) and each note edit is stamped with its time, per artist
// id or "note:<id>", and the later stamp wins.
// _mergeMomentTombstones is that union: the later time per id, newest kept.
function _readMarks(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
function _localMarks() {
  const removed = _mergeMomentTombstones(_readMarks("plursky_removed_at_v1"));
  let saved = _readMarks("plursky_saved_at_v1");
  if (!saved) {
    // First run with save stamps. When these were saved is unknown, so they
    // count as saved now: no removal on record here or in the cloud can take a
    // save away from someone who still has it. At worst one comes back.
    saved = {};
    const now = new Date().toISOString();
    for (const id of Object.values(_readLocalSaved()).flat()) saved[id] = removed[id] > now ? removed[id] : now;
    try { localStorage.setItem("plursky_saved_at_v1", JSON.stringify(saved)); } catch {}
  }
  return { removed: _mergeMomentTombstones(removed, _unstored.removed), saved: _mergeMomentTombstones(saved, _unstored.saved) };
}
const _unstored = { removed: {}, saved: {} }; // marks a full phone could not store
function _mark(kind, id) {
  const marks = _localMarks();
  // Always after the last mark, so a clock that was ahead cannot outrank it.
  const last = Math.max(Date.parse(marks.saved[id]) || 0, Date.parse(marks.removed[id]) || 0);
  marks[kind][id] = _unstored[kind][id] = new Date(Math.max(Date.now(), last + 1)).toISOString();
  try {
    if (kind === "saved") localStorage.setItem("plursky_saved_at_v1", JSON.stringify(marks.saved));
    else localStorage.setItem("plursky_removed_at_v1", JSON.stringify(marks.removed));
    _unstored[kind] = {};
  } catch {}
}
function sbMarkSaved(id)   { _mark("saved", id); }
function sbMarkRemoved(id) { _mark("removed", id); }
// App reports every change of the open festival's list here, whichever screen
// made it. Lists a merge produced are not the person's own changes.
const _notTheirChange = new WeakSet();
function sbNoteSavedChange(before, after) {
  if (before === after || _notTheirChange.has(after)) return;
  for (const id of after) if (!before.includes(id)) sbMarkSaved(id);
  for (const id of before) if (!after.includes(id)) sbMarkRemoved(id);
}
function sbQuietSaved(list) { _notTheirChange.add(list); return list; }

// Both sides' marks.
function _savedMarks(cloud) {
  const meta = cloud.meta || {};
  const local = _localMarks();
  const removed = _mergeMomentTombstones(meta.removed_at, local.removed), saved = _mergeMomentTombstones(meta.saved_at, local.saved);
  // An older app leaves no save stamps: its list counts as saved when it wrote.
  for (const id of _freshList(cloud)) if (removed[id] && removed[id] <= _rowTime(cloud) && !(saved[id] >= removed[id])) saved[id] = _rowTime(cloud);
  return { removed, saved, localSaved: local.saved, cloudSaved: meta.saved_at || {} };
}
function _rowTime(cloud) { return cloud?.updated_at ? new Date(cloud.updated_at).toISOString() : ""; }
// A row last written by a version that sorts saves by festival carries its own
// date in sorted_at. Any other row's artist_ids came from an older app.
function _fromOlderApp(cloud) {
  const at = cloud.meta?.sorted_at;
  return !(at && Date.parse(at) === Date.parse(cloud.updated_at));
}
function _freshList(cloud) { return _fromOlderApp(cloud) ? cloud.artist_ids || [] : []; }
// The union of this device's list, the cloud's sorted list and an older app's
// fresh one, minus what was removed after it was last saved. An id the active
// lineup no longer carries is NOT a removal (savedInLineup hides it).
function mergeCloudSaved(localSaved, cloud, removedAt, savedAt = {}, sorted = []) {
  const fresh = new Set(cloud?.artist_ids || []);
  return [...new Set([...(localSaved || []), ...sorted, ...fresh])].filter(id => {
    const gone = removedAt?.[id];
    return !gone || savedAt[id] >= gone || (fresh.has(id) && gone <= _rowTime(cloud));
  });
}
// One festival's saves from both sides. An unsorted list does not say which
// festival it is for: the open one takes the ids its lineup has.
function _mergeFestival(here, cloud, fid, marks) {
  const own = _savedByFestival(cloud.meta)[fid];
  const ours = (ids) => (fid !== _openFestivalId() ? [] : typeof savedInLineup === "function" ? savedInLineup(ids) : ids);
  return mergeCloudSaved(here, { updated_at: cloud.updated_at, artist_ids: ours(_freshList(cloud)) }, marks.removed, marks.saved,
    [...(Array.isArray(own) ? own : []), ...ours(cloud.meta?.unsorted_saved || [])]);
}
// The later edit wins; with no stamp on either side, the cloud's text does. An
// older app stamps nothing, so its text may be newer or stale: keep both.
function _mergeNotes(local, cloud, marks) {
  const here = local || {}, there = cloud.notes || {}, out = {};
  for (const id of new Set([...Object.keys(there), ...Object.keys(here)])) {
    const k = "note:" + id, mine = marks.localSaved[k] || "", theirs = marks.cloudSaved[k] || "";
    if (marks.removed[k] && !(marks.saved[k] >= marks.removed[k])) continue;
    const a = here[id], b = there[id];
    if (a === undefined || b === undefined) out[id] = a ?? b;
    else if (mine && _fromOlderApp(cloud)) out[id] = a.includes(b) ? a : b.includes(a) ? b : `${a}\n${b}`;
    else out[id] = mine > theirs || (mine && mine === theirs && a > b) ? a : b;
  }
  return out;
}

// Merge a cloud row into this device: saves, notes and moments are added, and
// what was removed elsewhere goes.
function _applyCloudRow(cloud, setState) {
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch { return {}; } };
  _dmAdopt(cloud.meta?.dm_secret);
  const marks = _savedMarks(cloud);
  const notes = _mergeNotes(read("artist_notes_v1"), cloud, marks);
  const open = _openFestivalId();
  setState(st => ({ ...st, saved: sbQuietSaved(_mergeFestival(st.saved, cloud, open, marks)) }));
  // The other festivals' saves go straight to storage; App reads a festival's
  // list from there when it opens.
  const lists = _readLocalSaved();
  for (const fid of Object.keys(_savedByFestival(cloud.meta))) {
    if (fid !== open) try { localStorage.setItem(`${fid}_saved_v1`, JSON.stringify(_mergeFestival(lists[fid], cloud, fid, marks))); } catch {}
  }
  try {
    localStorage.setItem("plursky_removed_at_v1", JSON.stringify(marks.removed));
    localStorage.setItem("plursky_saved_at_v1", JSON.stringify(marks.saved));
    localStorage.setItem("artist_notes_v1", JSON.stringify(notes));
  } catch {}
  // Restore Memories metadata from the cloud — add any moment not
  // present locally so a wiped/new device gets the archive back. Local
  // wins (never clobber on-device edits). Blobs aren't restored here.
  try {
    // Deletions first: take the cloud's tombstones, and drop any
    // moment another device deleted before restoring what is missing.
    const removed = _mergeMomentTombstones(cloud.meta?.moment_removed, _readMomentTombstones());
    if (Object.keys(removed).length) { try { localStorage.setItem(MOMENT_REMOVED_KEY, JSON.stringify(removed)); } catch {} }
    const pruned = _dropRemovedMoments(JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}"), removed);
    const cloudMoments = cloud.meta?.moments;
    const { local, added } = (cloudMoments && typeof cloudMoments === "object")
      ? _mergeCloudMoments(pruned.moments, cloudMoments, removed)
      : { local: pruned.moments, added: 0 };
    if (added || pruned.dropped) {
      localStorage.setItem("plursky_moments_v1", JSON.stringify(local));
      // Build 39 scan diagnostic: this restore bypasses _writeMoments.
      try { if (typeof _scanDiagLog === "function") _scanDiagLog("cloud-restore", local); } catch {}
      try { window.dispatchEvent(new Event("plursky-moments-change")); } catch {}
    }
  } catch {}
}

// Moment writes have to sync too. sbPush needs the saved list + notes, which
// only App held — so tagging a moment never pushed anything. The auto-push in
// app.jsx is additionally gated on `state.saved.length`, so a user who imports
// photos but saves no artists synced NOTHING. This reads both from
// localStorage so any moment write can trigger its own push.
async function sbPushMoments() {
  if (!_sb) return { error: "offline" };
  // null, NOT [] — see the merge comment in sbPush. A missing key or a parse
  // failure must not be reported as "the user saved nothing".
  let saved = null;
  try {
    const fid = window.FESTIVAL_CONFIG && window.FESTIVAL_CONFIG.id;
    const raw = fid ? localStorage.getItem(`${fid}_saved_v1`) : null;
    if (raw) { const p = JSON.parse(raw); if (Array.isArray(p)) saved = p; }
  } catch {}
  return sbPush(saved);
}

// Moment deletions sync as tombstones: { [momentId]: ISO time }. Without them
// a moment deleted on one phone came back: the sign-in restore adds every
// cloud moment the device lacks, and any other device still holding it pushed
// it back up with its next moment write (board M27). Moment ids are random per
// import (m_<time>_<rand>), so an id is never reused and a tombstone never has
// to be cleared: re-importing the same photo makes a new id.
const MOMENT_REMOVED_KEY = "plursky_moment_removed_v1";
// Newest tombstones kept when the map grows past this. At ~40 bytes each the
// cap is ~200 KB, far under the moments budget.
const _MOMENT_TOMBSTONE_CAP = 5000;
function _readMomentTombstones() {
  try {
    const m = JSON.parse(localStorage.getItem(MOMENT_REMOVED_KEY) || "{}");
    return m && typeof m === "object" && !Array.isArray(m) ? m : {};
  } catch { return {}; }
}
// Union of tombstone maps, the later time per id, capped to the newest.
function _mergeMomentTombstones(...maps) {
  const out = {};
  for (const m of maps) {
    if (!m || typeof m !== "object" || Array.isArray(m)) continue;
    for (const [id, ts] of Object.entries(m)) {
      if (typeof ts !== "string") continue;
      if (!out[id] || ts > out[id]) out[id] = ts;
    }
  }
  const ids = Object.keys(out);
  if (ids.length <= _MOMENT_TOMBSTONE_CAP) return out;
  ids.sort((a, b) => (out[b] > out[a] ? 1 : out[b] < out[a] ? -1 : 0));
  const kept = {};
  for (const id of ids.slice(0, _MOMENT_TOMBSTONE_CAP)) kept[id] = out[id];
  return kept;
}
function sbMarkMomentsRemoved(ids) {
  const list = (Array.isArray(ids) ? ids : [...(ids || [])]).filter(id => typeof id === "string" && id);
  if (!list.length) return;
  try {
    const now = new Date().toISOString();
    const add = {};
    for (const id of list) add[id] = now;
    localStorage.setItem(MOMENT_REMOVED_KEY, JSON.stringify(_mergeMomentTombstones(_readMomentTombstones(), add)));
  } catch {}
}
// The moment store minus every tombstoned id. Returns the same object when
// nothing is dropped, so a caller can skip a write.
function _dropRemovedMoments(all, removed) {
  if (!all || typeof all !== "object" || !removed || !Object.keys(removed).length) return { moments: all, dropped: 0 };
  let dropped = 0;
  const out = {};
  for (const night of Object.keys(all)) {
    const arr = all[night];
    if (!Array.isArray(arr)) { out[night] = arr; continue; }
    out[night] = arr.filter(m => {
      const gone = !!(m && m.id && removed[m.id]);
      if (gone) dropped++;
      return !gone;
    });
  }
  return { moments: dropped ? out : all, dropped };
}

async function sbPull() {
  if (!_sb) return null;
  const user = await sbGetUser();
  if (!user) return null;
  return (await _readCloudRow(user.id)).row || null;
}

// Returns { [artistId]: count } for each id in artistIds.
// Requires the get_artist_save_counts SQL function (see SQL block above).
async function sbGetArtistSaveCounts(artistIds) {
  if (!_sb || !artistIds?.length) return {};
  const CACHE_TTL = 3600000;
  const now = Date.now();
  const result = {};
  const toFetch = [];
  for (const id of artistIds) {
    try {
      const c = JSON.parse(localStorage.getItem(`sb_sc_${id}`) || "null");
      if (c && now - c.ts < CACHE_TTL) { result[id] = c.count; continue; }
    } catch {}
    toFetch.push(id);
  }
  if (!toFetch.length) return result;
  try {
    const { data, error } = await _sb.rpc("get_artist_save_counts", { ids: toFetch });
    if (!error && data) {
      for (const row of data) {
        const count = Number(row.save_count);
        result[row.artist_id] = count;
        try { localStorage.setItem(`sb_sc_${row.artist_id}`, JSON.stringify({ count, ts: now })); } catch {}
      }
    }
  } catch {}
  return result;
}

// ── Account card (shown inside MeScreen) ─────────────────────
// Account data export: everything Plursky keeps on this phone that the person
// made or chose, as one JSON file. It works signed out too, because almost all
// of it is local. Photo and video files stay in IndexedDB and are not inlined;
// the moments in the file keep their photo ids.
//
// Every localStorage key the app writes is sorted below by what it is, and
// only "mine" (what the person saved, logged or wrote) and "setting" (a choice
// they made) leave in the file. The other classes never do:
//   secret   sign-in tokens, PKCE verifiers, crew join codes, hash salts
//   others   other people's messages, statuses and ids
//   cache    downloaded or derived data the app can fetch again
//   internal app bookkeeping: migrations, seen-flags, crash and debug notes
//   device   set tracking's location evidence, which stays on this phone
// A key that matches no rule is not exported (the Supabase sign-in session,
// `sb-<ref>-auth-token`, is written by the client library and matches none).
// scripts/test-account-export.mjs reads every key from the source and fails on
// one that is missing here, so a new key has to be sorted before it ships.
// `*` matches any run of characters (a festival id, a friend's id).
const _STORAGE_KEY_CLASSES = {
  mine: [
    "*_saved_v1", "edc_saved", "*_attend_v1", "*_alerts_kept_v1", "*_weekend_v1", "*_pack_v1", "pack_custom_v1",
    "plursky_attended_v1", "plursky_attended_v2", "plursky_attended_source_v1", "plursky_removed_at_v1", "plursky_saved_at_v1", "plursky_moment_removed_v1",
    "plursky_conflicts_kept_both_v1", "artist_notes_v1", "plursky_moments_v1", "plursky_import_log_v1",
    "plursky_festival_archive_v1", "plursky_recap_archive", "plursky_saved_festivals_v1", "plursky_saved_stages_v1",
    "plursky_map_mypins", "plursky_meetups_v1", "plursky_plan_links_v1", "reminders_v1", "plursky_schedule_watch_v1",
    "plursky_survey_v1", "wellness", "status_me",
    "plursky_pid", "plursky_display_name", "plursky_apple_name", "user_name", "spotify_profile", "spotify_top_artists_v1",
    "plursky_plus_active", "plursky_plus_events", "plursky_plus_renewal_v1",
    "plursky_share_count", "plursky_recap_visits_v1",
  ],
  setting: [
    "battery_saver_mode", "notify_enabled", "plursky_reminder_lead_min", "plursky_custom_accent",
    "plursky_lineup_view", "plursky_maplens_mode", "plursky_real_map_style", "plursky_use_realmap",
    "plursky_memories_view_v1", "plursky_switcher_view_v1", "plursky_festival_view_v1", "plursky_schedule_overlay_v1",
    "plursky_set_tracking_v1", "plursky_set_tracking_v2", "plursky_set_tracking_locked_v1",
    "plursky_autobackup", "plursky_lb_muted_v1", "active_festival_id",
    "active_festival_explicit", "plursky_last_festival_id", "plursky_flag_your_weekend", "plursky_survey_enabled",
  ],
  secret: [
    "spotify_token", "spotify_refresh_token", "spotify_expires", "spotify_pkce_verifier", "spotify_auth_scopes",
    "am_user_token", "plursky_group_code", "plursky_crew_joined_v1", "plursky_crew_left_v1", "plursky_find_me_v1", "plursky_crew_invite_v1", "plursky_scan_diag_salt_v1", "plursky_share_state", "plursky_dm_secret_v1", "plursky_dm_old_v1", "plursky_dm_dead_v1",
  ],
  others: ["msg_*", "msg_read_*", "status_*", "plursky_blocked_pids_v1", "plursky_dm_pins_v1"],
  // Set tracking's evidence stores (GPS runs, taps, corrections, kept receipts, stage anchors
  // with lat/lng) never leave the phone; only chrome.jsx reads them. Globs, so
  // this file never names their keys. The verdicts they produce are exported
  // through plursky_attended_v2.
  device: ["plursky_set_intervals_*", "plursky_set_taps_*", "plursky_set_manual_*", "plursky_set_summary_*", "plursky_stage_calib_*"],
  cache: [
    "artist_images_v*", "preview_urls_v1", "spotify_artist_data_v1", "spotify_matched_v1", "spotify_matched_ids_v1",
    "setlist_*_v*", "yt_*_v2", "mc_*_v*", "lfm_*_v2", "tm_*_v1", "forecast_*", "forecast_hourly_*", "weather_cache", "sb_sc_*", "plursky_packs_v1", "plursky_packs_checked_at",
  ],
  internal: [
    "onboarded", "cloud_nudge_seen", "ft_guide_seen", "install_dismissed", "notif_nudge_dismissed", "setup_banner_dismissed",
    "plursky-debug", "plursky-debug-live", "plursky-device-id", "plursky_last_crash", "plursky_get_app_dismissed_at",
    "plursky_landing_migrated_v1", "plursky_live_checkin_seen_v1", "plursky_live_checkin_trial_v1",
    "plursky_rating_prompted_at", "plursky_rating_prompted_reason", "plursky_recap_seen_v1", "plursky_scan_diag_v1",
    "plursky_scan_seen_v1", "plursky_scope_migration_v80", "plursky_schedule_review_pending", "plursky_rescue_sandbox_v1",
    "am_native_connected_v1", "plursky_rescue_v1", "plursky_outbox_v1", "plursky_cloud_user_v1", "plursky_aside_v1*", "plursky_moments_unlinked_v1", "plursky_apple_pending_v1",
  ],
};
const _EXPORTED_CLASSES = ["mine", "setting"];
const _storageKeyRules = Object.entries(_STORAGE_KEY_CLASSES).flatMap(([cls, globs]) => globs.map(g => ({
  cls, glob: g, exact: !g.includes("*"),
  re: new RegExp("^" + g.split("*").map(p => p.replace(/[.+?^${}()|[\]\\-]/g, "\\$&")).join(".+") + "$"),
})));
// The class of one stored key. An exact name wins over a pattern, and among
// patterns a never-exported class wins, so "status_me" is mine while every
// other "status_*" (a friend's status) is not.
function _storageKeyClass(k) {
  const exact = _storageKeyRules.find(r => r.exact && r.glob === k);
  if (exact) return exact.cls;
  const hits = _storageKeyRules.filter(r => !r.exact && r.re.test(k));
  return (hits.find(r => !_EXPORTED_CLASSES.includes(r.cls)) || hits[0])?.cls || null;
}
try { _guardStorage(Storage.prototype); } catch {}
// A data: or blob: URL is a picture's bytes or a pointer to them on this
// device; neither belongs in the file (photos stay local), so it is replaced.
// A field named like a credential (a crew join code, a token) is dropped
// wherever it sits, so a value the key's class lets through still cannot
// carry one.
const _EXPORT_DROP_FIELD = /token|secret|verifier|salt|password|api[_-]?key|session|authorization|cookie|(^|_)code$/i;
function _exportScrub(v) {
  if (typeof v === "string") return /^(data|blob):/i.test(v) ? "[stays on this device]" : v;
  if (Array.isArray(v)) return v.map(_exportScrub);
  if (v && typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) if (!_EXPORT_DROP_FIELD.test(k)) o[k] = _exportScrub(x); return o; }
  return v;
}
// The file's contents, from what is stored right now. `cloudUser` is the
// signed-in account, when there is one: only its id and email go in.
function _accountExportPayload(cloudUser) {
  const data = {}, settings = {};
  let keys = [];
  try { for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i)); } catch {}
  for (const k of keys.filter(Boolean).sort()) {
    const cls = _storageKeyClass(k);
    if (!_EXPORTED_CLASSES.includes(cls)) continue;
    let raw = null; try { raw = localStorage.getItem(k); } catch {}
    if (raw == null) continue;
    let v = raw; try { v = JSON.parse(raw); } catch {}
    // Moments leave the phone the way a cloud backup does (_slimMomentsForSync):
    // without the photo's capture location, compass heading or device file path.
    if (k === "plursky_moments_v1" && v && typeof v === "object" && !Array.isArray(v)) v = { ...v, ..._slimMomentsForSync(v) };
    (cls === "setting" ? settings : data)[k] = _exportScrub(v);
  }
  return {
    format: "plursky-export",
    formatVersion: 2,
    exportedAt: new Date().toISOString(),
    appVersion: typeof APP_VERSION === "string" ? APP_VERSION : null,
    account: cloudUser ? { id: cloudUser.id || null, email: cloudUser.email || null } : null,
    data,
    settings,
    notIncluded: "Photo and video files, and where and in which direction each was taken, stay on this phone (moments keep their photo ids). Sign-in tokens, crew codes, other people's messages and ids, and downloaded data the app can fetch again are never exported.",
  };
}
async function sbExportUserData() {
  let cloudUser = null;
  try { if (window.sbGetUser) cloudUser = await window.sbGetUser(); } catch {}
  const payload = _accountExportPayload(cloudUser);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const filename = `plursky-export-${payload.exportedAt.slice(0, 10)}.json`;
  const title = "Plursky data export";

  // v163: native iOS via @capacitor/share — more reliable inside WKWebView
  // than navigator.share, which silently fails on some iOS versions when
  // sharing a File from a blob URL.
  const capShare = window.Capacitor?.Plugins?.Share;
  if (capShare?.share && window.Capacitor?.isNativePlatform?.()) {
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      await capShare.share({ title, files: [dataUrl] });
      return;
    } catch (e) {
      if (/cancel|abort/i.test(e?.message || "")) return; // closed: no second sheet, no download
      console.warn("[plursky-share]", e?.message);
    }
  }

  // Web path
  if (navigator.share && typeof navigator.canShare === "function") {
    const file = new File([blob], filename, { type: "application/json" });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title }); return; }
      catch (e) { if (e?.name === "AbortError") return; }
    }
  }
  // Final fallback: blob-URL download
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function AccountCard({ state, setState }) {
  const configured = !!(SUPABASE_URL && SUPABASE_ANON);
  const [sbUser, setSbUser] = React.useState(null);
  // Apple Sign-In needs its own busy/error state so the button gives
  // visible feedback the moment it's tapped — silent failure here was
  // the v1.0(3) App Review rejection (Guideline 2.1a).
  const [appleBusy, setAppleBusy] = React.useState(false);
  const [appleErr,  setAppleErr]  = React.useState("");
  const [syncing, setSyncing] = React.useState(false);
  const [syncMsg, setSyncMsg] = React.useState("");
  // Delete-account flow has three visual states: idle, confirming, working.
  // Surfacing 'confirming' inline (rather than window.confirm) keeps the
  // destructive step inside Plursky's visual frame on iOS App Review captures.
  const [deletePhase, setDeletePhase] = React.useState("idle");
  const [exporting, setExporting] = React.useState(false);
  const [deleteErr,   setDeleteErr]   = React.useState("");
  // Collapsed by default — most users sign in once and don't need the controls
  // visible thereafter. Header summary tells them whether they're synced.
  const [expanded, setExpanded] = React.useState(false);

  // Resolve current user on mount
  React.useEffect(() => {
    if (!configured) return;
    sbGetUser().then(setSbUser);
    return sbOnAuthChange((event, user, session) => {
      setSbUser(user);
      // If this was a Spotify OAuth sign-in, mark Spotify as connected in app state
      if (event === "SIGNED_IN" && session?.provider_token) {
        setState(st => ({ ...st, spotifyConnected: true }));
      }
      // Signing in here (Apple in the app) never reloads, so App's boot merge
      // has already passed. Not awaited inside the auth callback.
      if (event === "SIGNED_IN" && user) setTimeout(() => sbMergeCloud(user).catch(() => {}), 0);
    });
  }, [configured]);

  const handleApple = async () => {
    if (appleBusy) return;
    setAppleBusy(true);
    setAppleErr("");
    try {
      const r = await sbSignInWithApple();
      if (r?.cancelled) return;
      if (r?.error) {
        // Include error code / type when available so App Review can quote
        // it back to us if this still fails on their device. Also log to
        // console so Safari Web Inspector picks it up during live debug.
        const detail = (r?.code || r?.type) ? ` [${r.code || r.type}]` : "";
        const msg = `${r.error}${detail}`;
        try { console.error("[plursky:apple-signin]", r); } catch {}
        setAppleErr(msg);
      }
    } catch (e) {
      try { console.error("[plursky:apple-signin]", e); } catch {}
      setAppleErr(e?.message || "Sign in failed");
    } finally {
      setAppleBusy(false);
    }
  };

  const handleSignOut = async () => {
    const { error } = await sbSignOut();
    if (error === "full") window.plurskyToast?.("Signed out. This device's storage is full, so your saves and Memories are still on it");
    else if (error) { window.plurskyToast?.("Not signed out. Check your connection and try again."); return; }
    setSbUser(null);
  };

  const handleDelete = async () => {
    setDeletePhase("working");
    setDeleteErr("");
    const { error } = await sbDeleteAccount();
    if (error) { setDeletePhase("confirming"); setDeleteErr(error); return; }
    setSbUser(null);
    setDeletePhase("idle");
    // Clear the in-memory app state's saved list too — the cloud row is gone
    // and we just wiped the local mirror via sbDeleteAccount's cleanup.
    setState(st => ({ ...st, saved: sbQuietSaved([]) }));
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncMsg("");
    const { error } = await sbPush(state.saved);
    setSyncing(false);
    setSyncMsg(error === "full" ? "Not saved. This device's storage is full." : error ? "Not saved. Check your connection and try again." : "Saved to cloud ✓");
    setTimeout(() => setSyncMsg(""), error ? 6000 : 2500);
  };

  // Compact summary line shown when collapsed. Surfaces whether sync is
  // active so users can spot a problem without expanding the card.
  const summary = !configured
    ? "NOT CONFIGURED"
    : sbUser
      ? <span style={{ color: "var(--acc-ink)" }}>● SYNCED · {(sbUser.email || sbUser.user_metadata?.full_name || "signed in").toString().slice(0, 22)}</span>
      : "TAP TO SIGN IN";

  return (
    <div style={{
      marginTop: 20,
      background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
      borderRadius: 16, padding: 16,
    }}>
      <button onClick={() => setExpanded(e => !e)} aria-expanded={expanded} style={{
        display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 44,
        marginBottom: expanded ? 14 : 0,
        background: "transparent", border: "none", padding: 0, cursor: "pointer",
        textAlign: "left", color: "var(--ink)",
      }}>
        <div style={{
          width: 34, height: 34, borderRadius: "var(--rad-sm)",
          background: "var(--ink)",
          display: "flex", alignItems: "center", justifyContent: "center",
          flexShrink: 0,
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--paper)" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="12" cy="8" r="4"/>
            <path d="M4 20 c0-4 3.6-7 8-7 s8 3 8 7"/>
          </svg>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="duo-headline">Cloud account</div>
          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--ink-2)", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {expanded ? "SYNC LINEUP + NOTES ACROSS DEVICES" : summary}
          </div>
        </div>
        <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transform: expanded ? "rotate(90deg)" : "none", transition: "transform .15s" }}><path d="M9 18 L15 12 L9 6"/></svg>
      </button>

      {!expanded ? null : <>

      {!configured && (
        <div style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.5 }}>
          Add your Supabase URL and anon key to <span className="mono" style={{ fontSize: 11 }}>supabase.jsx</span> to enable cloud sync.
        </div>
      )}

      {configured && sbUser && (() => {
        const sp = typeof getSpotifyProfileSync === "function" ? getSpotifyProfileSync() : null;
        const appleName = (() => { try { return localStorage.getItem("plursky_apple_name"); } catch { return null; } })();
        const isApple = sbUser.app_metadata?.provider === "apple";
        const avatar = sp?.image || null;
        const displayName = sp?.name || appleName || sbUser.user_metadata?.full_name || sbUser.email || "?";
        const initial = displayName[0].toUpperCase();
        return (
          <>
            <div style={{
              display: "flex", alignItems: "center", gap: 10,
              padding: "10px 12px", background: "var(--paper-2)",
              borderRadius: "var(--rad-sm)", marginBottom: 12,
            }}>
              <div style={{
                width: 32, height: 32, borderRadius: 32, flexShrink: 0, overflow: "hidden",
                background: "linear-gradient(135deg, var(--ember), var(--horizon))",
                display: "flex", alignItems: "center", justifyContent: "center",
                color: "var(--on-signal)", fontFamily: "Instrument Serif, serif", fontSize: 15,
              }}>
                {avatar
                  ? <img src={avatar} alt={displayName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : initial}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, color: "var(--ink)", fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {displayName}
                </div>
                <div className="mono" style={{ fontSize: 8, letterSpacing: 1.1, color: "var(--acc-ink)", marginTop: 2 }}>● SIGNED IN{sp ? " · SPOTIFY LINKED" : isApple ? " · APPLE" : ""}</div>
                {plurskyNameStaysYours(displayName) && (
                  <div data-name-stays style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 4 }}>
                    Signed in — name stays yours: {plurskyLocalName()}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button onClick={handleSync} disabled={syncing} style={{
                flex: 1,
                background: syncMsg.startsWith("Not") ? "var(--s3)" : syncMsg ? "var(--acc)" : "var(--ink)",
                color: syncMsg.startsWith("Not") ? "var(--ink)" : syncMsg ? "var(--on-acc)" : "var(--paper)", border: "none",
                minHeight: 44, borderRadius: "var(--rad-sm)", padding: "10px 14px", cursor: "pointer",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 600,
                transition: "background 0.3s",
              }}>
                {syncing ? "SYNCING…" : syncMsg || `↑ PUSH ${savedInLineup(state.saved).length} SETS TO CLOUD`}
              </button>
              <button onClick={handleSignOut} style={{
                background: "transparent", border: "1px solid var(--line-2)",
                borderRadius: "var(--rad-sm)", minHeight: 44, padding: "10px 14px", cursor: "pointer",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, color: "var(--ink-2)",
              }}>SIGN OUT</button>
            </div>
            <div style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.45, marginTop: 8 }}>
              Signing out puts your saves and Memories on this device away until you sign in again.
            </div>
            {_unlinkedCount() > 0 && (
              <div style={{ fontSize: 12, color: "var(--ink)", lineHeight: 1.45, marginTop: 10 }}>
                {_unlinkedCount() === 1 ? "1 Memory" : `${_unlinkedCount()} Memories`} on this device came from a deleted account, so this account does not back {_unlinkedCount() === 1 ? "it" : "them"} up.
                <button onClick={async () => { sbKeepUnlinked(); setSyncMsg(""); await sbPushMoments(); setSyncMsg("Added ✓"); setTimeout(() => setSyncMsg(""), 2500); }} style={{
                  display: "block", marginTop: 6, minHeight: 44, padding: "0 14px", borderRadius: "var(--rad-sm)", cursor: "pointer",
                  background: "transparent", border: "1px solid var(--line-2)", color: "var(--ink)", fontSize: 12,
                }}>Add to this account</button>
              </div>
            )}

            {/* Delete account — required by Apple App Store Guideline 5.1.1(v)
                for any app that supports account creation. Two-step inline
                confirm so a stray tap can't nuke the user's data. */}
            <div style={{ marginTop: 10, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
              {deletePhase === "idle" && (
                <button onClick={() => { setDeletePhase("confirming"); setDeleteErr(""); }} className="hit" style={{
                  background: "transparent", border: "none", padding: "4px 0", cursor: "pointer",
                  fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2,
                  color: "var(--ink-2)", textDecoration: "underline",
                }}>DELETE ACCOUNT</button>
              )}
              {deletePhase !== "idle" && (
                <div style={{
                  padding: "10px 12px", background: "rgba(var(--signal-rgb),0.08)",
                  border: "1px solid rgba(var(--signal-rgb),0.35)", borderRadius: "var(--rad-sm)",
                }}>
                  <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--ember-ink)", marginBottom: 4 }}>
                    DELETE ACCOUNT?
                  </div>
                  <div style={{ fontSize: 12, color: "var(--ink)", lineHeight: 1.45, marginBottom: 10 }}>
                    Permanently removes your saved sets, sets you watched, notes, pins, past festivals and sign-in. Photos and videos in Memories stay on this device only. This can't be undone.
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      onClick={handleDelete}
                      disabled={deletePhase === "working"}
                      style={{
                        flex: 1, background: "var(--ember)", color: "var(--on-ember)",
                        border: "none", borderRadius: "var(--rad-sm)", minHeight: 44, padding: "9px 12px",
                        cursor: deletePhase === "working" ? "default" : "pointer",
                        fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 700,
                      }}>
                      {deletePhase === "working" ? "DELETING…" : "YES, DELETE EVERYTHING"}
                    </button>
                    <button
                      onClick={() => { setDeletePhase("idle"); setDeleteErr(""); }}
                      disabled={deletePhase === "working"}
                      style={{
                        background: "transparent", border: "1px solid var(--line-2)",
                        borderRadius: "var(--rad-sm)", minHeight: 44, padding: "9px 14px",
                        cursor: deletePhase === "working" ? "default" : "pointer",
                        fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, color: "var(--ink-2)",
                      }}>CANCEL</button>
                  </div>
                  {deleteErr && (
                    <div style={{ fontSize: 11, color: "var(--alert)", marginTop: 6 }}>{deleteErr}</div>
                  )}
                </div>
              )}
            </div>
          </>
        );
      })()}

      {configured && !sbUser && (
        <>
          {/* Sign in with Apple — sole sign-in method. */}
          <button onClick={handleApple} disabled={appleBusy} style={{
            width: "100%", marginBottom: appleErr ? 6 : 0,
            background: appleBusy ? "var(--paper-3)" : "var(--paper)",
            color: "var(--ink)",
            border: "none", borderRadius: "var(--rad-sm)", minHeight: 44, padding: "11px 14px",
            cursor: appleBusy ? "default" : "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            fontFamily: "Geist, sans-serif", fontSize: 14, fontWeight: 500,
          }}>
            {appleBusy ? (
              <span style={{
                width: 14, height: 14, borderRadius: "var(--rad-md)",
                border: "2px solid rgba(var(--ink-rgb),0.35)",
                borderTopColor: "var(--ink)",
                animation: "spin 0.8s linear infinite",
                display: "inline-block",
              }}/>
            ) : (
              <svg width="16" height="16" viewBox="0 0 814 1000" fill="var(--ink)">
                <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76 0-103.7 40.8-165.9 40.8s-105-57.8-155.5-127.4C46 790.7 0 663.1 0 541.8c0-207.5 133.4-317.1 264.5-317.1 70.4 0 128.9 45.5 173 45.5 42.9 0 109.9-48.1 190.5-48.1C500.1 222.2 620.9 240.3 788.1 340.9zM530.4 220.5c-20.1-29.7-47.1-66.8-97.3-66.8-12.1 0-24.2 2.3-35.7 5.1-7.1 1.8-14.1 3.9-21.3 3.9-1.9 0-3.8-.1-5.7-.3 11.4-57.7 56.4-143.4 122.3-180.5 27.9-15.7 59-26.2 91.9-26.2 2.9 0 5.8.1 8.7.3-1 56.1-23.8 117.3-63 164.5z"/>
              </svg>
            )}
            {appleBusy ? "Signing in…" : "Sign in with Apple"}
          </button>
          {appleErr && (
            <div style={{
              background: "rgba(var(--alert-rgb),0.10)",
              border: "1px solid rgba(var(--alert-rgb),0.45)",
              borderRadius: "var(--rad-sm)", padding: "10px 12px", marginTop: 10,
              fontSize: 12, color: "var(--alert)", lineHeight: 1.45,
            }}>
              <div style={{ marginBottom: 6, fontWeight: 600 }}>
                Couldn't sign in with Apple
              </div>
              <div style={{ marginBottom: 8, opacity: 0.85, fontSize: 11, wordBreak: "break-word" }}>
                {appleErr}
              </div>
              <button onClick={handleApple} className="mono hit" style={{
                background: "var(--ink)", color: "var(--paper)",
                border: "none", borderRadius: 999,
                padding: "5px 11px", cursor: "pointer",
                fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
              }}>TRY AGAIN</button>
            </div>
          )}
        </>
      )}
      {/* Export: everything this phone keeps that the person made or chose
          (sbExportUserData). Signed in or not, since nearly all of it is local. */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
        <button data-account-export="1" className="hit" disabled={exporting} onClick={async () => {
          setExporting(true);
          try { await sbExportUserData(); } catch {} finally { setExporting(false); }
        }} style={{
          background: "transparent", border: "none", padding: "4px 0", cursor: exporting ? "default" : "pointer",
          fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2,
          color: "var(--ink-2)", textDecoration: "underline",
        }}>{exporting ? "PREPARING…" : "↓ EXPORT MY DATA"}</button>
        <div style={{ fontSize: 11, color: "var(--ink-3)", lineHeight: 1.45, marginTop: 2 }}>
          A file with your saved and attended sets, moments, notes and settings. Photos stay on this phone.
        </div>
      </div>
      </>}
    </div>
  );
}

// ── Realtime presence (friend locations) ─────────────────────
// No DB table needed — presence is ephemeral, managed by Supabase
// Realtime. Channel is scoped per CREW so a stranger running Plursky
// can't see your location: only people who joined your crew code do.
// With no crew code there is no channel: the old festival-wide fallback sent
// my stage to every Plursky user at the festival.

// Crew identity hues, the one place a friend's colour comes from: their map
// pin, chat avatar and (for you) the colour dot on Me. Six hues far apart on
// the wheel and bright on the dark canvas. The dark theme folded every accent
// token into purple, so this stays a literal set, not tokens. No red: that
// reads as the alert colour.
const PRESENCE_COLORS = [
  "#FFD60A","#30D158","#64D2FF",
  "#B79CFF","#FF6FB5","#FF9F0A",
];

// Reuse the existing crew/group code (CrewCard already manages it under
// plursky_group_code) so the presence channel is scoped to your crew —
// only members see each other's stage, not the whole festival.
// Scoped to the festival too: the same crew code at two festivals is two
// channels, so a friend at Vegas kinetic never lands on Orlando's kinetic.
function _crewFid() {
  return (typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && FESTIVAL_CONFIG.id) || null;
}
function _presChannelName() {
  const code = sbCrewSendCode(), fid = _crewFid();
  return code && fid ? `crew-${code}:${fid}` : null;
}

function _presColor(id) {
  if (!id) return PRESENCE_COLORS[0];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PRESENCE_COLORS[h % PRESENCE_COLORS.length];
}

function _myPresId() {
  let id;
  try { id = localStorage.getItem("plursky_pid"); } catch {}
  if (!id) {
    id = "p_" + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem("plursky_pid", id); } catch {}
  }
  return id;
}

let _presCh   = null;
let _presChName = null;
let _presCbs  = new Set();
let _presSnap = {};
let _presMyId = null;
let _myLoc    = null; // my last-broadcast location payload, for heartbeat + echo
let _myRally    = null; // rally point I'm calling (sender), re-broadcast like _myLoc
let _activeRally = null; // latest rally I've RECEIVED from a crew member
let _rallyCbs   = new Set();

// IMPLEMENTATION NOTE (2026-05-28): switched from Supabase Realtime
// *Presence* to *Broadcast*. A 5-client backend test showed presence
// track() returning "ok" but never syncing (zero sync events, even for
// self) on this project, while broadcast delivered reliably (5/5). So
// crew location now rides the same broadcast mechanism the group-lineup
// share already uses successfully. Public API is unchanged — callers
// (map pins, crew radar, etc.) still read _presSnap via sbGetPresSnap
// / sbOnPresenceChange. Each member periodically re-broadcasts (fire-and-
// forget has no history), late joiners send a "request" that prompts
// everyone to re-announce, and stale entries (>90s) are pruned.

const _PRES_STALE_MS = 90000;

function _presPrune() {
  const now = Date.now();
  let changed = false;
  for (const [id, e] of Object.entries(_presSnap)) {
    if (id !== _presMyId && now - (e.ts || 0) > _PRES_STALE_MS) { delete _presSnap[id]; changed = true; }
  }
  return changed;
}

function _presNotify() {
  _presPrune();
  const s = { ..._presSnap };
  _presCbs.forEach(fn => { try { fn(s); } catch {} });
}

// What a crew "loc" carries: who, which stage, and when. Stage-level only
// (15-feature program #2): no lat/lng goes out, and none is kept from a
// crewmate on an older version that still sends it.
function _crewLocPayload(l) {
  return { pid: l.pid, name: l.name, fid: l.fid || null, stageId: l.stageId || null, color: l.color, dm: /^d_[0-9a-f]{32}$/.test(l.dm || "") ? l.dm : undefined, ts: l.ts || Date.now() };
}
function _broadcastMyLoc() {
  if (!_presCh || !_myLoc || !_presenceGuard()) return;
  try { _presCh.send({ type: "broadcast", event: "loc", payload: _crewLocPayload({ ..._myLoc, ts: Date.now() }) }); } catch {}
}

function sbPresenceJoin({ name, stageId }) {
  const chName = _presChannelName();
  if (!_sb || !chName) return;
  _presMyId = _myPresId();
  const color = _presColor(_presMyId);
  if (_presCh) {
    // Moving to another crew or festival: the last one drops this pin now.
    if (_presChName !== chName) { try { _presCh.send({ type: "broadcast", event: "loc-bye", payload: { pid: _presMyId } }); } catch {} }
    _sb.removeChannel(_presCh); _presCh = null;
  }
  _presChName = chName;

  _myLoc = { pid: _presMyId, name, fid: _crewFid(), stageId, color, dm: _dmShown, ts: Date.now() };
  sbDMReady();
  _syncStageHeadcount();
  _armShareExpiry();

  _presCh = _sb.channel(chName, { config: { broadcast: { self: false } } });
  _presCh
    // Someone shared their location → merge into the snapshot
    .on("broadcast", { event: "loc" }, ({ payload }) => {
      if (!payload?.pid || payload.pid === _presMyId || payload.fid !== _crewFid()) return;
      _dmSeen(payload.pid, payload.dm);
      _presSnap[payload.pid] = _crewLocPayload(payload);
      _presNotify();
    })
    // A late joiner asked everyone to re-announce → re-broadcast mine
    // (location AND any rally I'm calling, since fire-and-forget has no history)
    .on("broadcast", { event: "loc-req" }, () => { _broadcastMyLoc(); _broadcastMyRally(); })
    // Someone explicitly left → drop them immediately
    .on("broadcast", { event: "loc-bye" }, ({ payload }) => {
      if (payload?.pid && _presSnap[payload.pid]) { delete _presSnap[payload.pid]; _presNotify(); }
    })
    // A crew member called a rally point → surface it to converge on
    .on("broadcast", { event: "rally" }, ({ payload }) => {
      if (!payload?.rallyId || payload.fromPid === _presMyId) return;
      const r = _rallyPayload(payload);
      if (!r || r.fid !== _crewFid()) return;
      _activeRally = r;
      _rallyNotify();
    })
    // Rally caller cleared it → drop it everywhere
    .on("broadcast", { event: "rally-clear" }, ({ payload }) => {
      if (_activeRally && _activeRally.fromPid === payload?.fromPid) { _activeRally = null; _rallyNotify(); }
    })
    .subscribe(async status => {
      if (status === "SUBSCRIBED") {
        // Put myself in the snapshot, announce, and ask others to announce
        _presSnap[_presMyId] = { ..._myLoc, ts: Date.now() };
        _broadcastMyLoc();
        try { _presCh.send({ type: "broadcast", event: "loc-req", payload: { pid: _presMyId } }); } catch {}
        _presNotify();
        _startPresenceHeartbeat();
      }
    });
}

// Accepts either a plain stageId (legacy, kept so old call sites still work)
// or a partial { stageId? } update merged onto the current state (stage only).
async function sbPresenceUpdate(arg) {
  if (!_presCh || !_myLoc) return;
  // An explicit stageId: null withdraws my stage; only a missing key keeps it.
  const patch = typeof arg === "string" ? { stageId: arg }
    : (arg && Object.prototype.hasOwnProperty.call(arg, "stageId")) ? { stageId: arg.stageId || null }
    : { stageId: _myLoc.stageId };
  _myLoc = { ..._myLoc, ...patch, ts: Date.now() };
  _syncStageHeadcount();
  _presSnap[_presMyId] = { ..._myLoc };
  _broadcastMyLoc();
  _presNotify();
}

let _heartbeatId = null, _heartbeatGen = 0;
// 20s heartbeat: fire-and-forget broadcast has no history, so periodic
// re-announce keeps everyone fresh and beats the 90s stale cutoff. On battery
// saver or a weak signal it stretches to 60s, still inside that cutoff; each
// beat re-reads the policy, so it eases off and recovers without a restart.
const PRES_HEARTBEAT_MS = 20000, PRES_HEARTBEAT_SAVER_MS = 60000;
function _presHeartbeatMs() {
  return (typeof plurskyNetSaver === "function" && plurskyNetSaver()) ? PRES_HEARTBEAT_SAVER_MS : PRES_HEARTBEAT_MS;
}
function _startPresenceHeartbeat() {
  _stopPresenceHeartbeat();
  const gen = _heartbeatGen;
  const beat = () => {
    _heartbeatId = null;
    _broadcastMyLoc(); _broadcastMyRally(); _presNotify();
    // A beat that ended the share (past expiresAt the guard leaves, which stops
    // the heartbeat) or that a Stop overtook schedules nothing more.
    if (gen === _heartbeatGen) _heartbeatId = setTimeout(beat, _presHeartbeatMs());
  };
  _heartbeatId = setTimeout(beat, _presHeartbeatMs());
}
function _stopPresenceHeartbeat() {
  _heartbeatGen++;
  if (_heartbeatId) { clearTimeout(_heartbeatId); _heartbeatId = null; }
}

// Re-join on the channel matching the current crew code. Called after a
// crew code change so a sharing user moves to the new crew's channel.
function sbPresenceRefresh() {
  if (!_myLoc) return false;
  sbPresenceJoin({ name: _myLoc.name, stageId: _myLoc.stageId });
  return true;
}

// The share's expiry lives here, not only in MapScreen: its timer is cleared
// when Map unmounts, and the heartbeat, loc-req and rally kept broadcasting
// past expiresAt from any other tab. Past expiresAt (or once the share is
// stopped) this persists active:false, leaves the headcount and stops.
let _shareExpiryId = null;
function _shareEnd() {
  try {
    const s = JSON.parse(localStorage.getItem("plursky_share_state") || "null");
    if (s && s.active) localStorage.setItem("plursky_share_state", JSON.stringify({ ...s, active: false }));
  } catch {}
  sbPresenceLeave();
}
function _presenceGuard() {
  if (_crewShareActive()) return true;
  _shareEnd();
  return false;
}
function _armShareExpiry() {
  if (_shareExpiryId) { clearTimeout(_shareExpiryId); _shareExpiryId = null; }
  let exp = null;
  try { exp = (JSON.parse(localStorage.getItem("plursky_share_state") || "null") || {}).expiresAt || null; } catch {}
  if (!exp) return;
  _shareExpiryId = setTimeout(() => { _shareExpiryId = null; _presenceGuard(); }, Math.min(Math.max(0, exp - Date.now()) + 50, 2147483000));
}
function sbPresenceLeave() {
  _stopPresenceHeartbeat();
  if (_shareExpiryId) { clearTimeout(_shareExpiryId); _shareExpiryId = null; }
  if (_presCh && _sb) {
    sbClearRally();
    try { _presCh.send({ type: "broadcast", event: "loc-bye", payload: { pid: _presMyId } }); } catch {}
    _sb.removeChannel(_presCh); _presCh = null;
  }
  _presSnap = {};
  _myLoc = null;
  leaveStagePresence();
  _myRally = null;
  _activeRally = null;
  _presMyId = null;
  _presNotify();
}

function sbOnPresenceChange(cb) {
  _presCbs.add(cb);
  return () => _presCbs.delete(cb);
}

// ── Rally point (shared meet-up) ─────────────────────────────
// One crew member calls a rally; everyone else receives { label, stageId,
// fromName } and can converge on that stage. No x/y and no lat/lng: a rally
// names a stage, never a spot (stage-only crew sharing). Rides the same crew broadcast
// channel as location, so it's scoped to your crew. Re-broadcast on the
// heartbeat + on loc-req (fire-and-forget has no history), and cleared
// explicitly or when the caller leaves.
function _broadcastMyRally() {
  if (!_presCh || !_myRally || !_presenceGuard()) return;
  const p = _rallyPayload({ ..._myRally, ts: Date.now() });
  if (!p) return;
  try { _presCh.send({ type: "broadcast", event: "rally", payload: p }); } catch {}
}
// The only fields a rally carries, on send and on receive. A rally with no
// stage is dropped.
function _rallyPayload(r) {
  if (!r || !r.rallyId || !r.stageId) return null;
  return {
    rallyId: String(r.rallyId), fid: r.fid || null, label: String(r.label || "").slice(0, 60),
    stageId: String(r.stageId), fromPid: r.fromPid || null,
    fromName: r.fromName || "Someone", ts: r.ts || Date.now(),
  };
}
function _rallyNotify() { const r = _activeRally; _rallyCbs.forEach(fn => { try { fn(r); } catch {} }); }

// Call a rally. Requires being joined to the crew channel (i.e. sharing).
function sbBroadcastRally({ label, stageId }) {
  if (!_presCh || !stageId) return false;
  _myRally = {
    rallyId: (_presMyId || "me") + "_" + Date.now(),
    fid: _crewFid(), label, stageId,
    fromPid: _presMyId, fromName: (_myLoc && _myLoc.name) || "Someone",
  };
  _broadcastMyRally();
  return true;
}
// Cancel the rally I called (tells crew to drop it).
function sbClearRally() {
  if (!_myRally) return;
  _myRally = null;
  if (_presCh) { try { _presCh.send({ type: "broadcast", event: "rally-clear", payload: { fromPid: _presMyId } }); } catch {} }
}
function sbOnRally(cb) { _rallyCbs.add(cb); return () => _rallyCbs.delete(cb); }

// Always returns a stable device id. Falls back to the persisted localStorage
// pid (`plursky_pid`) before presence has been joined, so callers like
// CrewCard / CrewChat that depend on this id never see null on a fresh tab.
function sbGetMyPresId() { return _presMyId || _myPresId(); }
function sbGetPresSnap()  { return { ..._presSnap }; }

// ── Local name: what Plursky calls you, signed in or not ─────
// One answer for every door: crew presence, the picks a crew sees, crew
// recaps and the Me tab all read plurskyLocalName(). It is the name typed on
// this phone (plursky_display_name, or user_name from the older Personalize
// sheet). No account and no server are involved in setting it.
// A sign-in fills it only while it is empty, so a typed name is never
// replaced by an account's name (plurskyClaimProviderName).
// Skipping the quick-name ask stores an EMPTY plursky_display_name: the key
// then exists, so the ask is not shown again, but it still reads as "no name"
// everywhere (every reader uses ||), and a later sign-in still fills it.
function plurskyLocalName() {
  try { return localStorage.getItem("plursky_display_name") || localStorage.getItem("user_name") || ""; }
  catch { return ""; }
}
function plurskySetLocalName(value) {
  const name = String(value || "").trim();
  if (!name) return "";
  try { localStorage.setItem("plursky_display_name", name); } catch {}
  // Screens already mounted (Me, the crew cards) hold the name in state.
  try { window.dispatchEvent(new CustomEvent("plursky:display-name", { detail: name })); } catch {}
  return name;
}
function plurskyQuickNameDue() {
  try { return !plurskyLocalName() && localStorage.getItem("plursky_display_name") === null; }
  catch { return false; }
}
function plurskySkipQuickName() {
  try { if (localStorage.getItem("plursky_display_name") === null) localStorage.setItem("plursky_display_name", ""); } catch {}
}
// A provider's name (Apple sends it once, on the first authorize) becomes the
// local name only when there is none. Returns the name in force afterwards.
function plurskyClaimProviderName(fullName) {
  const current = plurskyLocalName();
  if (current) return current;
  const first = String(fullName || "").trim().split(/\s+/)[0] || "";
  return first ? plurskySetLocalName(first) : "";
}
// The Me tab's account row says so when the account's name and the local
// name differ, so a signed-in user knows which one their crew sees.
function plurskyNameStaysYours(accountName) {
  const local = plurskyLocalName();
  const acct = String(accountName || "").trim();
  if (!local || !acct) return false;
  const first = acct.split(/\s+/)[0].toLowerCase();
  return local.trim().toLowerCase() !== first && local.trim().toLowerCase() !== acct.toLowerCase();
}

// ── FriendsCard ───────────────────────────────────────────────
// Replaces the hardcoded friends array in MeScreen.
// Demo mode (no Supabase) shows mock data. Live mode uses presence.
function FriendsCard({ state, setState }) {
  const configured = !!(SUPABASE_URL && SUPABASE_ANON);

  const [sharing,   setSharing]   = React.useState(false);
  const [myName,    setMyName]    = React.useState(plurskyLocalName);
  const [stageId,   setStageId]   = React.useState(() => STAGES?.[0]?.id || "");
  const [editName,  setEditName]  = React.useState(false);
  const [nameInput, setNameInput] = React.useState("");
  const [snap,      setSnap]      = React.useState(() => sbGetPresSnap());

  React.useEffect(() => sbOnPresenceChange(setSnap), []);
  // The quick-name ask (or Personalize) can set the name while this card is
  // mounted on Me; follow it so Go live broadcasts that name.
  React.useEffect(() => {
    const onName = e => { if (e.detail) setMyName(e.detail); };
    window.addEventListener("plursky:display-name", onName);
    return () => window.removeEventListener("plursky:display-name", onName);
  }, []);

  React.useEffect(() => {
    if (!myName && state.spotifyConnected) {
      ensureSpotifyProfile().then(p => {
        const first = p?.name?.split(/\s+/)[0] || "";
        if (first && !localStorage.getItem("plursky_display_name")) setMyName(first);
      });
    }
  }, [state.spotifyConnected]);

  const myId    = sbGetMyPresId();
  const friends = Object.entries(snap)
    .filter(([id]) => id !== myId)
    .map(([id, e]) => ({ id, ...e }));

  const saveName = (val) => {
    const v = val.trim().slice(0, 20);
    if (!v) return;
    setMyName(v);
    plurskySetLocalName(v);
    setEditName(false);
    setNameInput("");
  };

  const handleToggle = () => {
    if (!sharing) {
      if (!myName) { setEditName(true); return; }
      sbPresenceJoin({ name: myName, stageId });
      setSharing(true);
    } else {
      sbPresenceLeave();
      setSharing(false);
    }
  };

  const handleStage = (id) => {
    setStageId(id);
    if (sharing) sbPresenceUpdate(id);
  };

  if (!configured) {
    const demo = [
      { id: "r", name: "Remi", color: "#e85d2e", stageId: "bionic",  ts: Date.now() - 60000 },
      { id: "j", name: "Juno", color: "#7b3d9a", stageId: "quantum", ts: Date.now() - 120000 },
      { id: "k", name: "Kai",  color: "#f59a36", stageId: "stereo",  ts: Date.now() - 240000 },
      { id: "s", name: "Sage", color: "#6f8fb8", stageId: "circuit", ts: Date.now() - 30000 },
    ];
    return (
      <>
        <_FriendsHeader count={4} live={false} />
        <_FriendRows friends={demo} state={state} setState={setState} />
      </>
    );
  }

  return (
    <>
      <_FriendsHeader count={friends.length} live={sharing} />

      {/* My sharing tile */}
      <div style={{
        padding: "14px 16px", borderRadius: "var(--rad-md)", marginBottom: 8,
        background: sharing ? "var(--ink)" : "var(--paper)",
        border: `1px solid ${sharing ? "transparent" : "var(--line)"}`,
        color: sharing ? "var(--paper)" : "var(--ink)",
        transition: "background .2s",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 38, flexShrink: 0,
            background: sharing ? _presColor(_presMyId || "x") : "var(--paper-2)",
            border: sharing ? "none" : "1px solid var(--line-2)",
            // The crew colours are all bright, so the initial is dark in both modes.
            color: sharing ? "rgb(var(--shade-rgb))" : "var(--ink-2)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 16, fontWeight: 650, position: "relative",
          }}>
            {myName ? myName[0].toUpperCase() : "?"}
            {sharing && (
              <div style={{
                position: "absolute", bottom: -1, right: -1,
                width: 11, height: 11, borderRadius: 11,
                background: "var(--live)", border: "2px solid var(--ink)",
              }} />
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="duo-headline">
              {myName || "You"}
            </div>
            <div className={sharing ? "duo-body-s" : "duo-body-s duo-ink2"} style={{ marginTop: 2, fontWeight: 400 }}>
              {sharing
                ? (STAGES?.find(s => s.id === stageId)?.name || stageId) + " · live"
                : (myName ? "You · tap Go live to share" : "Add a name, then go live to share")}
            </div>
          </div>
          <button onClick={handleToggle} className="duo-btn" style={{
            background: sharing ? "var(--s3)" : "var(--acc)",
            color: sharing ? "var(--ink)" : "var(--on-acc)",
            minHeight: 40, padding: "0 14px", fontSize: 14, flexShrink: 0,
          }}>
            {sharing ? "Stop" : myName ? "Go live" : "Set name"}
          </button>
        </div>

        {!sharing && editName && (
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <input
              type="text"
              value={nameInput}
              onChange={e => setNameInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && saveName(nameInput)}
              placeholder="First name…"
              autoFocus
              maxLength={20}
              style={{
                flex: 1,
                background: "var(--s3)", border: "none",
                borderRadius: "var(--rad-sm)", padding: "0 12px", minHeight: 44,
                fontFamily: "var(--f-ui)", fontSize: 16,
                color: "var(--ink)", outline: "none",
              }}
            />
            <button onClick={() => saveName(nameInput)} className="duo-btn" style={{
              background: nameInput.trim() ? "var(--acc)" : "var(--s3)",
              color: nameInput.trim() ? "var(--on-acc)" : "var(--ink-2)",
              minHeight: 44, padding: "0 16px",
              cursor: nameInput.trim() ? "pointer" : "default",
            }}>OK</button>
          </div>
        )}

        {sharing && (
          <div style={{ marginTop: 10 }}>
            <div className="duo-label" style={{ marginBottom: 6 }}>Current stage</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
              {STAGES?.map(s => (
                <button key={s.id} onClick={() => handleStage(s.id)} aria-pressed={stageId === s.id} style={{
                  background: stageId === s.id ? "var(--acc)" : "var(--s3)",
                  color: stageId === s.id ? "var(--on-acc)" : "var(--ink-2)",
                  border: "none",
                  borderRadius: 999, padding: "0 12px", minHeight: 36, cursor: "pointer",
                  fontFamily: "var(--f-ui)", fontSize: 13, fontWeight: 600,
                  transition: "all .12s",
                }}>{s.name}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      {friends.length > 0
        ? <_FriendRows friends={friends} state={state} setState={setState} />
        : (
          <div style={{
            padding: "13px 14px", borderRadius: "var(--rad-md)",
            background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
          }}>
            <div className="duo-headline" style={{ fontSize: 15 }}>
              No friends online yet
            </div>
            <div className="duo-body-s duo-ink2" style={{ marginTop: 2, fontWeight: 400 }}>
              Share Plursky with your crew — anyone who taps Go live shows up here instantly.
            </div>
          </div>
        )
      }
    </>
  );
}

function _FriendsHeader({ count, live }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
      <div className="duo-headline">Friends at {window.FESTIVAL_CONFIG?.brand || "the festival"}</div>
      {live && count > 0 && <DuoLive>{count} live</DuoLive>}
    </div>
  );
}

function _FriendRows({ friends, state, setState }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {friends.map(f => {
        const stage   = STAGES?.find(s => s.id === f.stageId);
        const minsAgo = f.ts ? Math.floor((Date.now() - f.ts) / 60000) : null;
        const age     = minsAgo == null ? "Live"
          : minsAgo < 1 ? "Just now"
          : `${minsAgo}m ago`;
        return (
          <div key={f.id} style={{
            display: "flex", alignItems: "center", gap: 12, padding: "12px 14px",
            background: "var(--paper)", border: "1px solid var(--line)",
            borderRadius: 12,
          }}>
            <div style={{
              width: 38, height: 38, borderRadius: 38,
              background: f.color || "var(--paper-3)",
              color: "var(--ink)", display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "Instrument Serif, serif", fontSize: 18, position: "relative",
              flexShrink: 0,
            }}>
              {(f.name || "?")[0].toUpperCase()}
              <div style={{
                position: "absolute", bottom: -1, right: -1,
                width: 11, height: 11, borderRadius: 11,
                background: "var(--success)", border: "2px solid var(--paper)",
              }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="serif" style={{ fontSize: 17, lineHeight: 1 }}>{f.name || "Friend"}</div>
              <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--muted)", marginTop: 3, textTransform: "uppercase" }}>
                {stage?.name || f.stageId || "Unknown"} · {age}
              </div>
            </div>
            <button onClick={() => setState({ ...state, tab: "map" })} className="hit" style={{
              background: "transparent", border: "1px solid var(--line-2)",
              borderRadius: 999, padding: "6px 10px", cursor: "pointer",
              fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2,
              color: "var(--ink)",
            }}>LOCATE</button>
          </div>
        );
      })}
    </div>
  );
}

// ── Group / Crew mode ────────────────────────────────────────
// Supabase broadcast channel keyed by 6-char crew code.
// Each member broadcasts their saved set IDs so everyone sees
// "X crew" badges on the lineup without any DB tables.

const _groupChannels = new Map(); // code → { ch, members: Map<pid,{name,artistIds,ts}> }

function sbGetOrCreateGroupCode() {
  try {
    let code = localStorage.getItem("plursky_group_code");
    if (!code) {
      code = Math.random().toString(36).slice(2, 8).toUpperCase();
      localStorage.setItem("plursky_group_code", code);
    }
    return code;
  } catch { return "PLURSK"; }
}

function sbGroupJoin(code, { pid, name, artistIds }, onChange) {
  if (!_sb) return () => {};
  sbGroupLeave(code);
  const members = new Map();
  const entry = { ch: null, members, myState: { pid, name, artistIds }, hb: null };
  const ch = _sb.channel(`group-${code}`);
  entry.ch = ch;
  // Nothing is sent once this crew is left. supabase-js posts a broadcast over
  // plain HTTP when its channel is closed, so a timer that outlived LEAVE kept
  // telling the crew this person's name and picks.
  const sendState = () => {
    if (_groupChannels.get(code) !== entry) return;
    try { ch.send({ type: "broadcast", event: "lineup", payload: entry.myState }); } catch {}
  };
  ch.on("broadcast", { event: "lineup" }, ({ payload }) => {
    // Ignore our own echoes and malformed payloads.
    if (!payload || !payload.pid || payload.pid === entry.myState.pid) return;
    const isNew = !members.has(payload.pid);
    members.set(payload.pid, { name: payload.name, artistIds: payload.artistIds || [], ts: Date.now() });
    onChange?.(new Map(members));
    // Echo our state to a member we hadn't seen before. Supabase broadcast is
    // fire-and-forget — historical messages aren't replayed to new joiners — so
    // without this echo, a friend who joins after the host never learns that
    // the host is in the channel. Echo twice with a small delay because the
    // new joiner's subscribe + receive pipeline isn't always ready in time for
    // the immediate echo (audit-confirmed race on 2026-05-24: A would see B
    // but B never saw A's initial echo). The 1.5s repeat papers over that.
    if (isNew) {
      sendState();
      setTimeout(sendState, 1500);
    }
  }).on("broadcast", { event: "left" }, ({ payload }) => {
    if (payload?.pid && members.delete(payload.pid)) onChange?.(new Map(members));
  }).subscribe(status => {
    if (status !== "SUBSCRIBED" || _groupChannels.get(code) !== entry) return;
    // Initial broadcast salvo: send immediately, then again at 800ms and 2.5s.
    // Handles the case where we're the LATE joiner — the host's echo is in
    // flight and might arrive before our subscribe is fully wired, but ours
    // gets to them on at least one of the three sends. Cheap belt-and-
    // suspenders for a real two-phone scenario where networks aren't perfect.
    sendState();
    setTimeout(sendState, 800);
    setTimeout(sendState, 2500);
    // Periodic heartbeat keeps presence fresh — backgrounded tabs that get
    // WebSocket-throttled can resurrect their membership on next heartbeat,
    // and any member who drops + rejoins quickly gets picked up by everyone
    // else. 25s is shorter than Supabase's default WS ping (30s) so we
    // refresh strictly inside the connection's keep-alive window.
    if (entry.hb) clearInterval(entry.hb);   // a dropped line subscribes again
    entry.hb = setInterval(sendState, 25000);
  });
  _groupChannels.set(code, entry);
  return () => sbGroupLeave(code);
}

function sbGroupLeave(code) {
  const entry = _groupChannels.get(code);
  if (!entry) return;
  if (entry.hb) clearInterval(entry.hb);
  _groupChannels.delete(code);
  try { entry.ch.send({ type: "broadcast", event: "left", payload: { pid: entry.myState.pid } }); } catch {}
  try { _sb.removeChannel(entry.ch); } catch {}
}

// The crew this phone is in, from Join until Leave: across tabs, reloads and
// the app being closed. The crew card used to own it, so opening the Lineup
// left the crew without a word.
const _CREW_JOINED_KEY = "plursky_crew_joined_v1";
// The crew last left. Its code stays on the card for coming back, and nothing
// is sent to it until then.
const _CREW_LEFT_KEY = "plursky_crew_left_v1";
// The crew this phone may send to: a stage, a find-me, a meetup. "" for none.
function sbCrewSendCode() {
  try {
    const code = localStorage.getItem("plursky_group_code") || "";
    return code && code !== localStorage.getItem(_CREW_LEFT_KEY) ? code : "";
  } catch { return ""; }
}
const _crewSubs = new Set();
let _crewMembers = new Map();
function sbCrewJoined() { try { return (_sb && localStorage.getItem(_CREW_JOINED_KEY)) || null; } catch { return null; } }
function sbCrewMembers() { return _crewMembers; }
function sbOnCrewChange(cb) { _crewSubs.add(cb); return () => { _crewSubs.delete(cb); }; }
function _setCrewMembers(m) { _crewMembers = m; for (const cb of _crewSubs) { try { cb(m); } catch {} } }
function sbCrewJoin(code, me) {
  const was = sbCrewJoined();
  if (was && was !== code) { _withdrawBeacons(was); sbGroupLeave(was); }
  try { localStorage.setItem(_CREW_JOINED_KEY, code); localStorage.removeItem(_CREW_LEFT_KEY); } catch {}
  _setCrewMembers(new Map());
  sbGroupJoin(code, me, _setCrewMembers);
}
function sbCrewLeave() {
  const code = sbCrewJoined();
  try { localStorage.removeItem(_CREW_JOINED_KEY); } catch {}
  if (code) {
    _withdrawBeacons(code);
    sbGroupLeave(code);
    try { localStorage.setItem(_CREW_LEFT_KEY, code); } catch {}
  }
  // The stage share belongs to the crew: it stops here, not at its own end time.
  _shareEnd();
  _setCrewMembers(new Map());
}
// Mounted once, by App: picks the crew up again after a reload and sends the
// crew each change to what is saved, whichever tab is open.
function useCrewMembership(saved) {
  const picks = savedInLineup(saved), key = picks.join(",");
  React.useEffect(() => {
    const code = sbCrewJoined();
    if (!code) return;
    const me = { pid: sbGetMyPresId(), name: plurskyLocalName() || "Me", artistIds: picks };
    if (_groupChannels.has(code)) sbGroupUpdate(code, me);
    else sbGroupJoin(code, me, _setCrewMembers);
  }, [key]);
}

function sbGroupUpdate(code, payload) {
  const entry = _groupChannels.get(code);
  if (!entry) return;
  // Keep myState fresh so echoes carry the latest saved sets, not the stale
  // ones from when sbGroupJoin was first called.
  entry.myState = payload;
  try { entry.ch.send({ type: "broadcast", event: "lineup", payload }); } catch {}
}

// The crew as it stands, for a screen that shows it.
function useCrewMembers() {
  const [members, setMembers] = React.useState(sbCrewMembers);
  React.useEffect(() => { setMembers(sbCrewMembers()); return sbOnCrewChange(setMembers); }, []);
  return members;
}
// "Ana saved this", "Ana and Max saved this", "Ana, Max and 2 more saved this":
// who in the crew holds this set, or "" for nobody.
function crewSavedLine(members, artistId) {
  const mine = sbGetMyPresId(), who = [];
  for (const [pid, m] of members || []) if (pid !== mine && Array.isArray(m.artistIds) && m.artistIds.includes(artistId)) who.push(String(m.name || "Friend").trim().slice(0, 20) || "Friend");
  if (!who.length) return "";
  const names = who.length > 2 ? `${who[0]}, ${who[1]} and ${who.length - 2} more` : who.join(" and ");
  return `${names} saved this`;
}

// ── Crew chat (v98) ──────────────────────────────────────────────
// Postgres-backed group thread keyed by crew_code. Persistent so late joiners
// and reconnects see history (broadcast channel is fire-and-forget). Same
// trust model: anyone with the code can read/write. The thread is read through
// crew_thread(code), never from the table. See SQL block at top of file.

async function sbCrewFetchMessages(code, limit = 50, orNull) { // orNull: tell a failure from an empty room
  if (!_sb || !code) return orNull ? null : [];
  const { data, error } = await _sb.rpc("crew_thread", { p_code: code, p_limit: limit });
  if (error) return orNull ? null : [];
  return (data || []).slice().reverse(); // ascending for render
}

// ─── Offline outbox ─────────────────────────────────────────────
// Persistent queue for outgoing writes that survives dead-zone moments
// at the festival. Scoped to crew_messages — DM broadcasts and presence
// pings are ephemeral by design, so they stay best-effort. Drains on:
//   • app load (if navigator.onLine)
//   • window 'online' event
//   • 30-second safety-net interval (catches phones that miss the event)
const OUTBOX_KEY = "plursky_outbox_v1";

function sbOutboxList() {
  try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]"); } catch { return []; }
}
// Answers whether the phone really kept it: a message is only "waiting" if so.
function sbOutboxAdd(entry) {
  const e = { id: _outId(), ts: Date.now(), attempts: 0, ...entry };
  _outKept.push(e);
  if (_outStore()) return true;
  _outKept = _outKept.filter(x => x !== e);
  return false;
}
// Sends storage had no room for stay in memory while they are tried, and move
// into it, in order, as soon as there is room.
let _outKept = [];
function _outStore() {
  const list = [...sbOutboxList(), ..._outKept.map(e => e.key ? { ...e, key: _dmKeyOf(e.key) } : e)];
  if (!_withRoom(() => localStorage.setItem(OUTBOX_KEY, JSON.stringify(list))) || sbOutboxList().length < list.length) return false;
  _outKept = [];
  return true;
}
const _outId = () => Date.now() + "_" + Math.random().toString(36).slice(2, 8);
function sbOutboxRemove(id) {
  _outKept = _outKept.filter(e => e.id !== id);
  const list = sbOutboxList().filter(e => e.id !== id);
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(list)); } catch {}
}
function sbOutboxBumpAttempts(id) {
  const list = sbOutboxList();
  const e = list.find(x => x.id === id);
  if (e) { e.attempts = (e.attempts || 0) + 1; }
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(list)); } catch {}
}

// Text cut to a length can end in half an emoji, which the server cannot read.
function _wholeText(t) { return (t || "").replace(/[\ud800-\udbff]$/, "").trim(); }
// What the server keeps of a message.
function _msgText(t) { return _wholeText((t || "").trim().slice(0, 500)); }

// Raw insert that does NOT re-queue on failure. Used by the drainer to
// avoid an infinite re-queue loop.
async function _sbCrewInsertRaw(code, pid, name, body) {
  if (!_sb) return { error: "no_supabase" };
  try {
    const { error } = await _sb.from("crew_messages").insert({
      crew_code: code, sender_pid: pid, sender_name: _wholeText(name) || "Friend", body: _wholeText(body),
    });
    // The server said no (bad value, no permission, a request it cannot read).
    // Sending it again cannot help, unlike a lost connection, with no such code.
    return { error: error?.message || null, refused: /^(22|23|42|PGRST102)/.test(error?.code || "") };
  } catch (e) {
    return { error: e?.message || "network" };
  }
}

let _outboxDraining = false;
async function sbOutboxDrain() {
  if (_outboxDraining) return;
  if (_dmOld().length) sbDMReady(); // a move that had no signal
  _outboxDraining = true;
  try {
    // In turn, but a slow one is left to finish by itself while the next begins.
    for (const talk of new Set(_outAll().map(_outTalk))) await Promise.race([_outLine(talk), new Promise(r => setTimeout(r, _OUT_PATIENCE_MS))]);
  } finally {
    _outboxDraining = false;
  }
}
// Each conversation has one line. Its messages go out one at a time in the
// order written, and one that cannot go yet holds up only its own line.
const _OUT_PATIENCE_MS = 8000;
const _outLines = new Map();
const _outAsked = new Map(); // sends whose screen waits for the answer
const _outTalk = (e) => e.type === "dm" ? sbDMRoomCode(e.pid, e.presId) : e.code;
const _outAll = () => [...sbOutboxList(), ..._outKept].filter(e => e.type === "crew_msg" || e.type === "dm");
function _outLine(talk) {
  if (!_outLines.has(talk)) _outLines.set(talk, _outRun(talk));
  return _outLines.get(talk);
}
async function _outRun(talk) {
  await null; // the line is known by now
  try {
    const tried = new Set(); // read again each time: one written meanwhile goes too
    // Once the page is leaving, the list may already be the next person's.
    for (let e; !_leaving && (e = _outAll().find(x => _outTalk(x) === talk && !tried.has(x.id)));) {
      tried.add(e.id);
      if (!await _outSend(e)) return;
    }
  } finally {
    _outLines.delete(talk);
  }
}
// Sends one, and answers whether the next in its line may go. One sent again
// because its answer was lost has the same id, and dm_send keeps the first.
async function _outSend(e) {
  const dm = e.type === "dm" ? e : _dmWaiting(e), key = dm && (dm.key || _dmSecret());
  let sent = dm ? await _dmSendAs(key, { p_other: dm.to, p_name: _wholeText(e.name), p_body: _wholeText(e.body), p_send_id: e.id }) : await _sbCrewInsertRaw(e.code, e.pid, e.name, e.body);
  if (sent.missing) {
    if (_dmPinOf(dm.presId)?.used) { sbOutboxBumpAttempts(e.id); return false; } // stays private; it waits
    sent = await _sbCrewInsertRaw(sbDMRoomCode(e.pid, dm.presId), e.pid, e.name, e.body);
  }
  const { error, refused, dead, data } = sent, asked = _outAsked.has(e.id);
  if (dead && !asked && _dmKeyOf(key) === _dmSecret()) {
    _dmRefused(_dmSecret()); // this phone starts again; with no room to do that yet, it waits
    return false;
  }
  if (error && !refused) { sbOutboxBumpAttempts(e.id); return false; } // likely still offline
  sbOutboxRemove(e.id); // a refused one too, or it would hold up every message behind it
  if (!error) window.plurskyNoteNetQueued?.(false);
  if (asked) _outAsked.set(e.id, { error: error || null, queued: false, ...(data != null && { id: "d" + data }) });
  else if (error) {
    window.plurskyToast?.(`Not sent: "${e.body.slice(0, 40)}"`);
    if (e.chat) window.plurskyNotSent?.(e.chat, e.id); // it waited, so its chat still says so
  }
  return !dead;
}

let _outboxInitialized = false;
function sbOutboxInit() {
  if (typeof window === "undefined" || _outboxInitialized) return;
  _outboxInitialized = true;
  // Initial drain shortly after boot once Supabase has had a tick to init.
  setTimeout(() => { if (navigator.onLine) sbOutboxDrain(); }, 800);
  window.addEventListener("online", () => sbOutboxDrain());
  // Safety-net poll — covers cases where the browser misses the 'online'
  // event (iOS Safari has been observed to do this when waking from sleep).
  setInterval(() => { if (navigator.onLine) sbOutboxDrain(); }, 30000);
}

async function sbCrewSendMessage(code, pid, name, body) {
  if (!code) return { error: "no_code", queued: false };
  const trimmed = _msgText(body);
  if (!trimmed) return { error: "empty", queued: false };
  // Earlier ones to this crew that wait go first. While they cannot, or with no
  // Supabase yet, this one waits behind them.
  const behind = () => sbOutboxList().some(e => _outTalk(e) === code);
  if (_sb && behind()) await Promise.race([_outLine(code), new Promise(r => setTimeout(r, _OUT_PATIENCE_MS))]);
  if (!_sb || behind()) {
    if (_sb) window.plurskyNoteNetQueued?.(true);
    if (!sbOutboxAdd({ type: "crew_msg", code, pid, name, body: trimmed })) return { error: "no_room", queued: false };
    return { error: null, queued: true };
  }
  const { error, refused } = await _sbCrewInsertRaw(code, pid, name, trimmed);
  if (refused) return { error, queued: false };
  if (error) {
    // Network blip / offline / Supabase outage — persist for retry. Tell
    // the caller this was queued (not a true permanent failure) so the
    // optimistic stub shows "⏱ QUEUED" instead of "FAILED · TAP TO RETRY"
    // (which would create a duplicate when the drainer eventually succeeds).
    window.plurskyNoteNetQueued?.(true);
    if (!sbOutboxAdd({ type: "crew_msg", code, pid, name, body: trimmed })) return { error: "no_room", queued: false };
    return { error: null, queued: true };
  }
  window.plurskyNoteNetQueued?.(false);
  return { error: null, queued: false };
}

// Hear new messages in one room. Calls onMessage(row) for each
// new message (including those originated by self — caller can de-dupe by id).
function sbCrewSubscribeMessages(code, onMessage) {
  if (!_sb || !code) return () => {};
  const ch = _sb.channel(`crew-msgs-${code}`)
    .on("broadcast", { event: "msg" }, ({ payload }) => {
      if (!payload || payload.id == null) return;
      try { onMessage?.(payload); } catch {}
    })
    .subscribe();
  return () => { try { _sb.removeChannel(ch); } catch {} };
}

// ── Direct messages ───────────────────────────────────────────
// Each person holds a secret and shares only its fingerprint, the DM id their
// crew sees. Reading or sending takes the secret (dm_open, dm_send), and the
// server names the thread's live channel.
// Signed in, the secret is kept in the person's own cloud row (sbPush), so a
// new phone has the same threads. A friend on an older version has no DM id,
// and a server without the functions says so: both use the older room.
const _DM_KEY = "plursky_dm_secret_v1";
const _DM_OLD_KEY = "plursky_dm_old_v1";
const _DM_PINS_KEY = "plursky_dm_pins_v1";
const _DM_DEAD_KEY = "plursky_dm_dead_v1";
const _isDmSecret = (v) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const _isDmId = (v) => typeof v === "string" && /^d_[0-9a-f]{32}$/.test(v);
let _dmMine = { secret: null, id: null };
let _dmShown = null; // the id the crew may be told (sbDMReady)
// A new secret storage had no room for. It would be gone after a reload, so its
// id is not announced and the older room is used until it is stored.
let _dmFull = null;
function _dmKeep(secret) {
  _dmFull = _withRoom(() => localStorage.setItem(_DM_KEY, secret)) ? null : secret;
}
function _dmSecret() {
  let s = _dmFull;
  if (s) {
    _dmKeep(s);
    if (!_dmFull) setTimeout(() => { sbDMReady(); for (const t of _dmThreads) t.again(); }, 0); // stored at last
    return s;
  }
  try { s = localStorage.getItem(_DM_KEY); } catch {}
  if (_isDmSecret(s)) return s;
  s = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
  _dmKeep(s);
  return s;
}
// The account's copy wins, so two phones end up with one. The replaced one's
// threads are moved over on the server (_dmMoveOld), unless accounts share this
// phone: then it may be another person's, and this one starts again under a new
// crew id, since friends keep the old one to the old secret. With no room to remember the replaced
// one, nothing changes yet; the next sync tries again.
function _dmAdopt(secret) {
  if (!_isDmSecret(secret) || secret === _dmDead() || secret === _dmSecret()) return;
  const shared = _storedKeys().some(k => k.startsWith("plursky_aside_v1")), was = _dmSecret();
  if (!shared && !(_dmRekey(was, secret) && _dmReplaced(was))) return;
  if (!_withRoom(() => localStorage.setItem(_DM_KEY, secret))) return;
  _dmFull = null;
  if (shared) { try { localStorage.removeItem("plursky_pid"); } catch {} return _restart(); }
  _dmMine = { secret: null, id: null };
  sbDMReady();
}
// A waiting message keeps its writer's secret, so it is never sent as the next
// person on this phone. When that same person's secret is replaced, what waits
// is rewritten before anything else changes, and _dmNext leads one that is on
// its way at that moment to the new secret, however often it changes.
const _dmNext = new Map();
function _dmRekey(from, to) {
  const list = sbOutboxList();
  if (list.some(e => e.key === from) && !_withRoom(() => localStorage.setItem(OUTBOX_KEY, JSON.stringify(list.map(e => e.key === from ? { ...e, key: to } : e))))) return false;
  _dmNext.set(from, to); _dmNext.delete(to); // the last one leads nowhere
  return true;
}
function _dmKeyOf(key) {
  while (key !== _dmSecret() && _dmNext.has(key)) key = _dmNext.get(key);
  return key;
}
// Sends as the writer of `key`. A secret replaced while the message was on its
// way is refused by the server, and the same message goes again at once under
// the new one, so nothing written after it can get there first.
async function _dmSendAs(key, args) {
  for (;;) {
    const k = _dmKeyOf(key), r = await _dmCall("dm_send", args, k);
    if (!r.dead || _dmKeyOf(key) === k) return r;
  }
}
// One an earlier version left for the older room, when its friend now has a
// private thread and the same person is still here.
function _dmWaiting(e) {
  let pid = null; try { pid = localStorage.getItem("plursky_pid"); } catch {}
  if (!/^dm-/.test(e.code) || e.pid !== pid || _dmFull) return null;
  const all = { ..._dmPins(), ..._dmPinsNow }, presId = Object.keys(all).find(k => sbDMRoomCode(e.pid, k) === e.code);
  return presId ? { to: all[presId].id, presId } : null;
}
// The server refuses a secret that was moved to another. If this phone still
// uses one, it starts again with a new secret and crew id, and never takes the
// refused one back from the account.
function _dmDead() { try { return localStorage.getItem(_DM_DEAD_KEY); } catch { return null; } }
function _dmRefused(secret) {
  if (secret !== _dmSecret() || !_withRoom(() => localStorage.setItem(_DM_DEAD_KEY, secret))) return false;
  try { localStorage.removeItem(_DM_KEY); localStorage.removeItem("plursky_pid"); } catch {}
  _restart();
  return true;
}
function _dmOld() { try { return (JSON.parse(localStorage.getItem(_DM_OLD_KEY)) || []).filter(_isDmSecret); } catch { return []; } }
function _dmReplaced(secret) {
  return _withRoom(() => localStorage.setItem(_DM_OLD_KEY, JSON.stringify([...new Set([..._dmOld(), secret])])));
}
let _dmMoving = null;
// Resolves to how many were moved, or null while some still wait.
function _dmMoveOld() {
  return _dmMoving || (_dmMoving = (async () => {
    let moved = 0;
    for (let old; (old = _dmOld()[0]);) { // read each time: another can be replaced meanwhile
      if (old !== _dmSecret()) { const r = await _dmCall("dm_move", { p_old: old }); if (r.error) return null; moved++; }
      const left = _dmOld().filter(s => s !== old);
      try { left.length ? localStorage.setItem(_DM_OLD_KEY, JSON.stringify(left)) : localStorage.removeItem(_DM_OLD_KEY); } catch {}
      if (_dmOld()[0] === old) return null; // no room, or the page is leaving
    }
    return moved;
  })().finally(() => { _dmMoving = null; }));
}
async function sbDMId() {
  const secret = _dmSecret();
  if (_dmMine.secret !== secret) { const h = await _sha256Hex(secret); _dmMine = { secret, id: "d_" + h.slice(0, 32) }; }
  return _dmMine.id;
}
// The crew learns it with the next location ping, once old threads are moved:
// their phones ask the server whether the change is real.
async function sbDMReady() {
  try {
    const moved = await _dmMoveOld(), id = await sbDMId();
    if (moved === null || _dmFull) return;
    _dmShown = id;
    if (_myLoc && _myLoc.dm !== id) { _myLoc = { ..._myLoc, dm: id }; _broadcastMyLoc(); }
    if (moved) for (const t of _dmThreads) t.again();
  } catch {}
}
// The first DM id seen for
// a person is kept ({ id, used, back }), and after that only the server's word that
// the same person moved changes it. used: a private thread was opened with them,
// so nothing to them goes to the older room again. back: they wrote in it, so
// nothing from them comes from the older room again.
function _dmPins() { try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(_DM_PINS_KEY)) || {}).filter(([, p]) => _isDmId(p?.id))); } catch { return {}; } }
const _dmPinsNow = {}; // the same, when storage has no room
const _dmAsked = new Map();
const _dmThreads = new Set();
function _dmPinOf(presId) { return _dmPinsNow[presId] || _dmPins()[presId] || null; }
function _dmPin(presId, id, { used, back } = {}) {
  const pin = { id, ...(used ? { used: 1 } : {}), ...(back ? { back: 1 } : {}) }, all = _dmPins();
  _dmPinsNow[presId] = pin; delete all[presId]; all[presId] = pin; // newest last
  // Only people never written with make room, so a long list never pushes a friend out.
  const spare = Object.keys(all).filter(k => !all[k].used); for (const k of spare.slice(0, Math.max(0, spare.length - 200))) delete all[k];
  _withRoom(() => localStorage.setItem(_DM_PINS_KEY, JSON.stringify(all)));
}
function _dmReopen(presId) { for (const t of _dmThreads) if (t.presId === presId) t.again(); }
function _dmSeen(presId, id) {
  const pin = _dmPinOf(presId);
  if (!_isDmId(id) || id === pin?.id) return;
  if (!pin) { _dmPin(presId, id); return _dmReopen(presId); }
  if (Date.now() - (_dmAsked.get(presId) || 0) < 60000) return;
  _dmAsked.set(presId, Date.now());
  _dmCall("dm_open", { p_other: pin.id, p_limit: 1 }).then(r => {
    const now = r.data?.other;
    if (_isDmId(now) && now !== pin.id) { _dmPin(presId, now, pin); _dmReopen(presId); }
  }).catch(() => {});
}
// What the crew announces counts only for someone with no kept id.
function _dmTo(friend) {
  if (_dmFull) return null;
  const pin = _dmPinOf(friend.presId);
  return pin ? pin.id : _isDmId(friend.dm) ? friend.dm : null;
}
async function _dmCall(fn, args, secret = _dmSecret()) {
  if (!_sb) return { error: "offline" };
  try {
    const { data, error } = await _sb.rpc(fn, { p_secret: secret, ...args });
    const dead = error?.code === "28000";
    if (dead) setTimeout(() => _dmRefused(secret), 0); // after the caller has marked its message: nothing is stored once the page restarts
    const missing = /^(PGRST202|42883)$/.test(error?.code || "");
    return { data, error: error?.message || null, missing, dead, refused: !missing && /^(22|23|28|42|PGRST102)/.test(error?.code || "") };
  } catch (e) { return { error: e?.message || "network" }; }
}
// The older room, named after both crew ids.
function sbDMRoomCode(idA, idB) {
  return `dm-${[idA, idB].sort().join("-")}`;
}
// Opens the thread with one friend ({ presId, dm }). onRows gets server rows to
// add, and "d" for the private thread or "" for the older room: on opening,
// again each time the live channel comes up, and after either person's id
// changes; it answers false when it could not store them. onMessage gets each
// new one. With no signal it keeps trying. Returns a stop function.
function sbDMThread(myPid, friend, onRows, onMessage) {
  let turn = 0, stop = null, stopOlder = null, timer = null, timerOlder = null;
  const quiet = () => { clearTimeout(timer); clearTimeout(timerOlder); stop?.(); stopOlder?.(); stop = stopOlder = null; };
  const begin = () => {
    quiet();
    const mine = ++turn, on = () => mine === turn;
    const code = sbDMRoomCode(myPid, friend.presId), to = _dmTo(friend);
    const later = (f) => { clearTimeout(timer); timer = setTimeout(f, _DM_RETRY_MS); };
    // The older room is read until the
    // friend has written in the private thread, which shows their phone uses it,
    // and once more then, for what they said before. Its live channel, like the
    // private one, only says to ask the server.
    const done = () => !!to && !!_dmPinOf(friend.presId)?.back;
    // One read at a time. Anything that asks during a read gets another after it,
    // so the last one started after the last thing heard.
    let wrote = false, reading = false, again = false;
    const heard = new Set();
    const older = async (id) => {
      if (id != null) heard.add(id);
      if (reading) { again = true; return; }
      clearTimeout(timerOlder);
      if (!on() || done()) return;
      reading = true;
      for (;;) {
        again = false;
        const last = wrote, rows = await sbCrewFetchMessages(code, 100, true).catch(() => null);
        if (!on()) return;
        if (!rows) { timerOlder = setTimeout(older, _DM_RETRY_MS); break; }
        for (const m of rows) if (heard.delete(m.id)) onMessage(m);
        const stored = onRows(rows, "") !== false;
        if (again) continue;
        if (stored && last) { _dmPin(friend.presId, to, { used: 1, back: 1 }); stopOlder?.(); stopOlder = null; }
        break;
      }
      reading = false;
    };
    if (!done()) stopOlder = sbCrewSubscribeMessages(code, m => older(m.id)); // before the first read, so nothing falls between
    if (!to) return older();
    // Rows come under DM ids; the screen knows people by crew id. "d" keeps
    // their numbers apart from the older room's.
    const load = async (id) => {
      const r = await _dmCall("dm_open", { p_other: to, p_limit: 100 });
      if (!on() || r.error) return r;
      const me = r.data.me, rows = (r.data.messages || []).map(m => ({ ...m, id: "d" + m.id, sender_pid: m.sender_pid === me ? myPid : friend.presId }));
      const row = id && rows.find(m => m.id === id);
      if (row) onMessage(row);
      onRows(rows, "d");
      wrote = rows.some(m => m.sender_pid !== myPid); older();
      return r;
    };
    const reload = async (id) => { const r = await load(id); if (on() && r.error && !r.refused) later(reload); };
    const open = async () => {
      const r = await load();
      if (!on()) return;
      const pin = _dmPinOf(friend.presId);
      if (r.missing && !pin?.used) return older();
      if (r.error) { if (!r.refused) later(open); return; }
      if (!pin?.used) _dmPin(friend.presId, to, { ...pin, used: 1 });
      const ch = _sb.channel(r.data.channel)
        // What arrives here only
        // says to ask the server, and the server's copy is shown.
        .on("broadcast", { event: "msg" }, ({ payload }) => { if (on()) reload("d" + payload?.id); })
        .on("broadcast", { event: "moved" }, () => { if (on()) begin(); })
        .subscribe(status => { if (status === "SUBSCRIBED" && on()) reload(); });
      stop = () => { try { _sb.removeChannel(ch); } catch {} };
    };
    open();
  };
  const t = { presId: friend.presId, again: begin };
  _dmThreads.add(t); begin();
  return () => { _dmThreads.delete(t); turn++; quiet(); };
}
const _DM_RETRY_MS = 5000;
// Kept on the phone first, then sent in its turn. Nothing is lost if the app
// closes on the way, and it stays its writer's, whoever signs in meanwhile.
async function sbDMSend(myPid, friend, myName, body, id = _outId()) {
  const text = _msgText(body), talk = sbDMRoomCode(myPid, friend.presId), to = _dmTo(friend);
  if (!text) return { error: "empty", queued: false };
  const e = { id, ts: Date.now(), attempts: 0, pid: myPid, name: myName, body: text, chat: friend.id,
    ...(to ? { type: "dm", key: _dmSecret(), to, presId: friend.presId } : { type: "crew_msg", code: talk }) };
  _outAsked.set(e.id, null);
  if (!sbOutboxAdd(e)) _outKept.push(e);
  await _outLine(talk);
  const answer = _outAsked.get(e.id);
  _outAsked.delete(e.id);
  if (answer) return answer;
  window.plurskyNoteNetQueued?.(true);
  if (!_outKept.includes(e) || _outStore()) return { error: null, queued: true };
  sbOutboxRemove(e.id);
  return { error: "no_room", queued: false };
}

// ─── Live Share links ───────────────────────────────────────────
// Komoot-modeled: each Share With Crew session can mint a public URL
// that opens a minimal viewer page (share.html?t=TOKEN) showing the
// user's last-known GPS + last-seen timestamp, with a hard expiry.
// Token *is* the secret — anyone with it can read; tokens are 16 hex
// chars (~64 bits of entropy) which is plenty for an unguessable
// 4-hour share. Survives sharer going offline since rows persist.
//
// SQL — run once in Supabase SQL Editor:
//   create table if not exists live_shares (
//     token       text primary key,
//     pid         text not null,
//     name        text not null,
//     color       text,
//     lat         double precision,
//     lng         double precision,
//     accuracy    real,
//     stage_id    text,
//     updated_at  timestamptz not null default now(),
//     expires_at  timestamptz not null
//   );
//   create index if not exists live_shares_expires_idx on live_shares (expires_at);
//   alter table live_shares enable row level security;
//   create policy "anon read"   on live_shares for select using (true);
//   create policy "anon insert" on live_shares for insert with check (true);
//   create policy "anon update" on live_shares for update using (true);
//   create policy "anon delete" on live_shares for delete using (true);
//   -- Optional pg_cron sweep (run hourly):
//   -- select cron.schedule('purge-expired-shares', '17 * * * *',
//   --   $$ delete from live_shares where expires_at < now() - interval '1 hour'; $$);

function sbGenerateShareToken() {
  try {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  } catch {
    return Math.random().toString(36).slice(2, 12) +
           Math.random().toString(36).slice(2, 8);
  }
}

// No caller since #2 (stage-only crew share): the live_shares table these
// write to was never created in prod, so every write failed silently, and a
// public link is out of scope. share.html now only says such a link has ended.
async function sbLiveShareStart({ token, pid, name, color, expiresAt, gps, stageId }) {
  if (!_sb || !token) return { error: "no_supabase_or_token" };
  const row = {
    token,
    pid,
    name: (name || "Friend").slice(0, 40),
    color: color || null,
    lat: gps?.lat ?? null,
    lng: gps?.lng ?? null,
    accuracy: gps?.accuracy ?? null,
    stage_id: stageId || null,
    expires_at: new Date(expiresAt).toISOString(),
    updated_at: new Date().toISOString(),
  };
  const { error } = await _sb.from("live_shares").upsert(row, { onConflict: "token" });
  return { error: error?.message || null };
}

async function sbLiveShareUpdate(token, partial) {
  if (!_sb || !token) return { error: "no_supabase_or_token" };
  const update = { updated_at: new Date().toISOString() };
  if (partial?.gps) {
    update.lat = partial.gps.lat;
    update.lng = partial.gps.lng;
    update.accuracy = partial.gps.accuracy;
  } else if (partial && "gps" in partial) {
    // GPS went off: clear the last fix, or the row's fresh updated_at would
    // vouch for an old position (#312). share.html shows no pin for null.
    update.lat = null;
    update.lng = null;
    update.accuracy = null;
  }
  if (partial && "stageId" in partial) update.stage_id = partial.stageId || null;
  if (Object.keys(update).length === 1) return { error: null }; // only updated_at
  const { error } = await _sb.from("live_shares").update(update).eq("token", token);
  return { error: error?.message || null };
}

async function sbLiveShareStop(token) {
  if (!_sb || !token) return;
  try { await _sb.from("live_shares").delete().eq("token", token); } catch {}
}

async function sbLiveShareFetch(token) {
  if (!_sb || !token) return null;
  const { data, error } = await _sb.from("live_shares")
    .select("*").eq("token", token).maybeSingle();
  if (error) return null;
  return data;
}

// ─── UGC moderation (v131) ────────────────────────────────────
// Apple App Store Guideline 1.2 requires a way to (a) report objectionable
// messages and (b) block abusive users. Reports persist a snapshot of the
// reported message (body + sender) so deletion/edit can't destroy evidence.
// Blocks are per-device — stored in localStorage and applied client-side so
// the blocked sender's messages disappear from this user's CrewChat without
// any server round-trip (and without notifying the blocked party).

const BLOCKED_PIDS_KEY = "plursky_blocked_pids_v1";

function sbGetBlockedPids() {
  try {
    const arr = JSON.parse(localStorage.getItem(BLOCKED_PIDS_KEY) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}
function sbIsBlocked(pid) {
  return !!pid && sbGetBlockedPids().includes(pid);
}
function sbBlockPid(pid) {
  if (!pid) return;
  const cur = sbGetBlockedPids();
  if (cur.includes(pid)) return;
  cur.push(pid);
  try { localStorage.setItem(BLOCKED_PIDS_KEY, JSON.stringify(cur)); } catch {}
  try { window.dispatchEvent(new CustomEvent("plursky-blocklist-change")); } catch {}
}
function sbUnblockPid(pid) {
  const next = sbGetBlockedPids().filter(p => p !== pid);
  try { localStorage.setItem(BLOCKED_PIDS_KEY, JSON.stringify(next)); } catch {}
  try { window.dispatchEvent(new CustomEvent("plursky-blocklist-change")); } catch {}
}

async function sbCrewReportMessage({ message, code, reporterPid, reporterName, reason, note }) {
  if (!_sb) return { error: "no_supabase" };
  if (!message || !message.id) return { error: "no_message" };
  if (!reporterPid || reporterPid === message.sender_pid) return { error: "self_report" };
  const allowedReasons = new Set(["spam", "harassment", "sexual", "violence", "other"]);
  const safeReason = allowedReasons.has(reason) ? reason : "other";
  const body = (message.body || "").slice(0, 600);
  try {
    const { error } = await _sb.from("crew_message_reports").insert({
      message_id:    message.id,
      crew_code:     code,
      sender_pid:    message.sender_pid,
      sender_name:   message.sender_name || "Friend",
      body_snapshot: body,
      reporter_pid:  reporterPid,
      reporter_name: (reporterName || "").slice(0, 80) || null,
      reason:        safeReason,
      reporter_note: (note || "").trim().slice(0, 500) || null,
    });
    return { error: error?.message || null };
  } catch (e) {
    return { error: e?.message || "network" };
  }
}

// ─── Poll / vote message protocol ─────────────────────────────
// Polls and votes piggyback on crew_messages so we don't need a new
// table — keeps the surface small for App Store review. Format:
//
//   poll:  [POLL abc12345] <question> || <opt1> || <opt2> || …
//   vote:  [VOTE abc12345] <option label>
//
// Each user's *latest* vote wins (changing your mind is normal at
// 3 AM). Vote messages are filtered out of the regular thread render
// since they'd be repetitive noise.
const POLL_RE = /^\[POLL ([a-z0-9]{6,12})\]\s+(.+?)\s+\|\|\s+(.+)$/;
const VOTE_RE = /^\[VOTE ([a-z0-9]{6,12})\]\s+(.+)$/;

function _parsePoll(body) {
  const m = POLL_RE.exec(body || "");
  if (!m) return null;
  const opts = m[3].split("||").map(s => s.trim()).filter(Boolean);
  if (opts.length < 2) return null;
  return { id: m[1], question: m[2].trim(), options: opts };
}
function _parseVote(body) {
  const m = VOTE_RE.exec(body || "");
  if (!m) return null;
  return { pollId: m[1], option: m[2].trim() };
}
function _newPollId() {
  return Math.random().toString(36).slice(2, 10);
}
function _formatPollBody(id, question, options) {
  return `[POLL ${id}] ${question} || ${options.join(" || ")}`;
}
function _formatVoteBody(pollId, option) {
  return `[VOTE ${pollId}] ${option}`;
}

// A meetup sent to the crew thread (15-feature program #3), on the poll
// pattern: [MEETUP <festivalId> <stageId|-> <atMs>] <name> || <notes>.
// Stage level only, never coordinates, and only on the user's tap ("Send to
// crew" on a meetup). Name and notes lose "||" and line breaks so the body
// always parses back to what was sent.
const MEETUP_RE = /^\[MEETUP ([a-z0-9][a-z0-9-]{1,63}) ([A-Za-z0-9_-]{1,40}) (\d{12,14})\] (.+?)(?: \|\| (.+))?$/;
function _meetupText(s, max) { return String(s || "").replace(/\|\|/g, "|").replace(/\s+/g, " ").trim().slice(0, max); }
// A meetup's stage must be one of its festival's stages. A non-active
// festival's stages come from _DATA_SETS (bare STAGES is the active one).
// true / false, or null when this build doesn't know the festival.
function _meetupStageKnown(festivalId, stageId) {
  if (!stageId) return true;
  const ds = (typeof window !== "undefined" && window._DATA_SETS) ? window._DATA_SETS[festivalId] : null;
  if (!ds) return null;
  return (ds.stages || []).some(s => s.id === stageId);
}
// Only a meetup saved for this festival goes out under its id: a row from
// another festival (or a legacy row with no festival) is never relabelled.
function _formatMeetupBody(m, festivalId) {
  const name = _meetupText(m && m.name, 60), notes = _meetupText(m && m.notes, 200);
  const at = Math.round(Number(m && m.atTs));
  if (!festivalId || !name || !Number.isFinite(at)) return null;
  if (m.festivalId !== festivalId || _meetupStageKnown(festivalId, m.stageId) !== true) return null;
  const body = `[MEETUP ${festivalId} ${(m && m.stageId) || "-"} ${at}] ${name}${notes ? ` || ${notes}` : ""}`;
  return _parseMeetup(body) ? body : null;
}
function _parseMeetup(body) {
  const m = MEETUP_RE.exec(body || "");
  if (!m) return null;
  // A stage the named festival doesn't have is not a meetup. A festival this
  // build doesn't know still parses: its card names it and offers no Add.
  if (m[2] !== "-" && _meetupStageKnown(m[1], m[2]) === false) return null;
  return { festivalId: m[1], stageId: m[2] === "-" ? null : m[2], atTs: +m[3], name: m[4].trim(), notes: (m[5] || "").trim() };
}
// The same meetup, wherever it came from: one place, one time, one name.
function meetupKey(m) { return `${(m && m.festivalId) || "-"}|${(m && m.stageId) || "-"}|${Math.round(Number(m && m.atTs))}|${_meetupText(m && m.name, 60).toLowerCase()}`; }

// A find-me beacon: one tap in "Where are you?" tells the crew which stage
// I'm at. Stage id and the tap time only, never coordinates and never free
// text, and it reads as live for 15 minutes from the tap.
const BEACON_TTL_MS = 15 * 60 * 1000;
const BEACON_RE = /^\[BEACON ([a-z0-9][a-z0-9-]{1,63}) ([A-Za-z0-9_-]{1,40}) (\d{12,14})\]$/;
function _formatBeaconBody(stageId, festivalId, ts) {
  const at = Math.round(Number(ts));
  if (!festivalId || !stageId || !Number.isFinite(at)) return null;
  const body = `[BEACON ${festivalId} ${stageId} ${at}]`;
  return _parseBeacon(body) ? body : null;
}
// As with meetups: a stage the named festival doesn't have is not a beacon
// (a festival this build doesn't know still parses, and is only named).
function _parseBeacon(body) {
  const m = BEACON_RE.exec(body || "");
  if (!m || _meetupStageKnown(m[1], m[2]) === false) return null;
  return { festivalId: m[1], stageId: m[2], ts: +m[3] };
}
// Live for 15 minutes from the tap. A tap time ahead of the clock (a skewed
// phone) counts from when this device first saw the beacon, held once per
// message, so a beacon can never read live for longer (#375 review: anchoring
// to each tick's "now" kept a future beacon live forever). The server's insert
// time caps it too, so a reload (which forgets first sight) can't re-arm one.
// The find-mes this phone sent, so Leave can end them: [{ code, body }].
const _BEACONS_KEY = "plursky_find_me_v1";
function _myBeacons() {
  try { return JSON.parse(localStorage.getItem(_BEACONS_KEY) || "[]").filter(b => { const p = b && _parseBeacon(b.body); return p && Date.now() < p.ts + BEACON_TTL_MS; }); } catch { return []; }
}
function sbBeaconNote(code, body, sent = true) {
  const rest = _myBeacons().filter(b => b.code !== code || b.body !== body);
  try { localStorage.setItem(_BEACONS_KEY, JSON.stringify(sent ? [...rest, { code, body }] : rest)); } catch {}
}
// Ends a beacon for everyone who reads the thread, late readers too: the same
// beacon again, dated one lifetime earlier. Every version reads that as ended.
function _beaconEndBody(b) { return _formatBeaconBody(b.stageId, b.festivalId, b.ts - BEACON_TTL_MS); }
function _withdrawBeacons(code) {
  const mine = _myBeacons().filter(b => b.code === code);
  // Only live ones: an ending still waiting for signal has to go out.
  const waiting = _outAll().filter(e => { const p = e.type === "crew_msg" && e.code === code && _parseBeacon(e.body); return p && Date.now() < p.ts + BEACON_TTL_MS; });
  const going = _outLines.has(code); // one of them may be on its way right now
  for (const e of waiting) sbOutboxRemove(e.id);
  for (const b of mine) {
    sbBeaconNote(code, b.body, false);
    if (waiting.some(e => e.body === b.body) && !going) continue; // it never went out
    const end = _beaconEndBody(_parseBeacon(b.body));
    if (end) sbCrewSendMessage(code, sbGetMyPresId(), plurskyLocalName() || "Me", end);
  }
}
// Which beacons in a thread were ended by their sender, and when: a map from
// message id to that time. The ending row itself is in `rows`, never shown.
function beaconsEnded(msgs) {
  const key = (m, b) => `${m.sender_pid}|${b.festivalId}|${b.stageId}|${b.ts}`;
  const all = msgs.map(m => ({ m, b: _parseBeacon(m.body) })).filter(x => x.b), live = new Map(all.map(x => [key(x.m, x.b), x.m]));
  const at = new Map(), rows = new Set();
  for (const { m, b } of all) {
    const was = live.get(key(m, { ...b, ts: b.ts + BEACON_TTL_MS }));
    if (was) { at.set(was.id, Date.parse(m.created_at) || Date.now()); rows.add(m.id); }
  }
  return { at, rows };
}
const _beaconSeen = new Map();
function _beaconFirstSeen(key, now) {
  if (!_beaconSeen.has(key)) _beaconSeen.set(key, now);
  return _beaconSeen.get(key);
}
function beaconLiveUntil(b, now, seenAt = now, receivedAt) {
  return Math.min(b.ts, seenAt, Number.isFinite(receivedAt) ? receivedAt : Infinity) + BEACON_TTL_MS;
}

function BeaconCard({ beacon, msgId, receivedAt, endedAt, from, sentAt, onReply }) {
  const [now, setNow] = React.useState(() => Date.now());
  const [seenAt] = React.useState(() => _beaconFirstSeen(`${msgId}|${beacon.festivalId}|${beacon.stageId}|${beacon.ts}`, Date.now()));
  const until = Math.min(beaconLiveUntil(beacon, now, seenAt, receivedAt), endedAt ?? Infinity);
  const live = endedAt == null && now < until;
  React.useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [live]);
  const [reply, setReply] = React.useState(null);
  const here = beacon.festivalId === FESTIVAL_CONFIG.id;
  const stage = here ? STAGES.find(s => s.id === beacon.stageId) : null;
  const other = here ? null : ((FESTIVALS_REGISTRY.find(f => f.config.id === beacon.festivalId) || {}).config || null);
  // A festival this build doesn't know is named by its raw id, as meetups are (#374).
  const where = stage ? stage.name : here ? null : ((other && (other.shortName || other.name)) || beacon.festivalId);
  let ended = "";
  try { ended = new Date(until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); } catch {}
  const mins = Math.max(1, Math.ceil((until - now) / 60000));
  const send = async () => {
    setReply("sending");
    const r = await onReply(`On my way to ${stage.name}`);
    setReply(r && r.queued ? "queued" : r && r.error ? "failed" : "sent");
  };
  return (
    <div data-crew-beacon={live ? "live" : "ended"} style={{
      background: "var(--paper-2)", borderRadius: 14, padding: "12px 14px", margin: "4px 0",
      border: "1px solid var(--line)", borderLeft: stage && live ? `3px solid ${stage.color}` : "1px solid var(--line)",
      opacity: live ? 1 : 0.7,
    }}>
      <div className="mono" style={{ fontSize: 8.5, letterSpacing: 1.2, color: "var(--muted)", fontWeight: 700, marginBottom: 6 }}>
        FIND ME · {String(from).toUpperCase()} · {sentAt}
      </div>
      <div className="serif" style={{ fontSize: 16, lineHeight: 1.25, overflowWrap: "anywhere" }}>
        {where ? `${from} ${from === "You" ? "are" : "is"} at ${where}` : `${from} sent a find-me`}
      </div>
      <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)", marginTop: 2 }}>
        {live ? `Live for ${mins} more min` : `Ended ${ended}`}
      </div>
      {onReply && live && stage && (
        <button type="button" data-crew-beacon-reply disabled={!!reply && reply !== "failed"} onClick={send} style={{
          marginTop: 10, minHeight: 44, padding: "0 14px", borderRadius: 10,
          background: reply && reply !== "failed" ? "transparent" : "var(--ink)",
          color: reply && reply !== "failed" ? "var(--text-2)" : "var(--paper)",
          border: reply && reply !== "failed" ? "1px solid var(--line-2)" : "none",
          fontSize: 15, fontWeight: 600, cursor: reply && reply !== "failed" ? "default" : "pointer",
        }}>{reply === "sending" ? "Sending…" : reply === "sent" ? "Sent: on my way" : reply === "queued" ? "Queued: sends when online" : reply === "failed" ? "Didn't send. Retry" : "On my way"}</button>
      )}
    </div>
  );
}

// A crew meetup in the thread: where and when, and one tap to put it in my
// own meetups (the list the Map's MEETUPS sheet shows). A meetup for another
// festival names that festival and is not added: its stage ids belong there.
function MeetupCard({ meet, from, sentAt }) {
  const [mine, setMine] = React.useState(() => readMeetups().some(x => meetupKey(x) === meetupKey(meet)));
  const here = meet.festivalId === FESTIVAL_CONFIG.id;
  const stage = here && meet.stageId ? STAGES.find(s => s.id === meet.stageId) : null;
  const other = here ? null : ((FESTIVALS_REGISTRY.find(f => f.config.id === meet.festivalId) || {}).config || null);
  // A festival this build doesn't know is still named, by its raw id, so an elsewhere meetup never reads as local.
  const forName = here ? null : ((other && (other.shortName || other.name)) || meet.festivalId);
  const past = meet.atTs < Date.now() - 30 * 60 * 1000;
  let when = "";
  try { when = new Date(meet.atTs).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }); } catch {}
  const add = () => {
    if (!readMeetups().some(x => meetupKey(x) === meetupKey(meet))) addMeetup({ festivalId: meet.festivalId, name: meet.name, stageId: meet.stageId, atTs: meet.atTs, notes: meet.notes });
    window.plurskyHaptic?.("LIGHT");
    setMine(true);
  };
  return (
    <div data-crew-meetup style={{
      background: "var(--paper-2)", borderRadius: 14, padding: "12px 14px", margin: "4px 0",
      border: "1px solid var(--line)", borderLeft: stage ? `3px solid ${stage.color}` : "1px solid var(--line)",
    }}>
      <div className="mono" style={{ fontSize: 8.5, letterSpacing: 1.2, color: "var(--muted)", fontWeight: 700, marginBottom: 6 }}>
        MEETUP · {String(from).toUpperCase()} · {sentAt}
      </div>
      <div className="serif" style={{ fontSize: 16, lineHeight: 1.25, overflowWrap: "anywhere" }}>{meet.name}</div>
      <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)", marginTop: 2 }}>
        {[stage && stage.name, when, forName && `for ${forName}`].filter(Boolean).join(" · ")}
      </div>
      {meet.notes && <div style={{ fontSize: 13, lineHeight: "18px", marginTop: 4, overflowWrap: "anywhere" }}>{meet.notes}</div>}
      {here && !past && (
        <button type="button" data-crew-meetup-add aria-pressed={mine} disabled={mine} onClick={add} style={{
          marginTop: 10, minHeight: 44, padding: "0 14px", borderRadius: 10,
          background: mine ? "transparent" : "var(--ink)", color: mine ? "var(--text-2)" : "var(--paper)",
          border: mine ? "1px solid var(--line-2)" : "none", fontSize: 15, fontWeight: 600, cursor: mine ? "default" : "pointer",
        }}>{mine ? "In your meetups" : "Add to my meetups"}</button>
      )}
    </div>
  );
}

// Inline action sheet shown when the user taps "Report message" on a bubble.
// 5 reason chips (matches the check-constraint on crew_message_reports.reason)
// + a 500-char optional note. Submit inserts the row; the parent shows a
// "REPORTED · 24H" confirmation banner on success.
function ReportSheet({ message, code, reporterPid, reporterName, onClose, onSubmitted }) {
  const [reason, setReason] = React.useState("harassment");
  const [note,   setNote]   = React.useState("");
  const [busy,   setBusy]   = React.useState(false);
  const [err,    setErr]    = React.useState(null);

  const REASONS = [
    { id: "spam",       label: "Spam" },
    { id: "harassment", label: "Harassment" },
    { id: "sexual",     label: "Sexual content" },
    { id: "violence",   label: "Violence or threats" },
    { id: "other",      label: "Something else" },
  ];

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    const { error } = await sbCrewReportMessage({
      message, code, reporterPid, reporterName, reason, note,
    });
    setBusy(false);
    if (error) { setErr("Not sent. Check your connection and try again."); return; }
    onSubmitted?.();
  };

  return (
    <div style={{
      background: "var(--paper-2)", border: "1px solid var(--line-2)",
      borderRadius: 12, padding: "12px 14px", marginBottom: 8,
      display: "flex", flexDirection: "column", gap: 10,
    }}>
      <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", fontWeight: 700 }}>
        REPORT MESSAGE
      </div>
      <div style={{
        padding: "8px 10px", borderRadius: 8,
        background: "var(--paper)", border: "1px solid var(--line)",
        fontSize: 12, color: "var(--ink)", lineHeight: 1.4,
        maxHeight: 80, overflowY: "auto",
      }}>
        <div className="mono" style={{ fontSize: 8.5, letterSpacing: 1, color: "var(--muted)", marginBottom: 4 }}>
          FROM {(message.sender_name || "Friend").toUpperCase()}
        </div>
        <div style={{ wordBreak: "break-word" }}>{message.body}</div>
      </div>
      <div className="mono" style={{ fontSize: 8.5, letterSpacing: 1.1, color: "var(--muted)", fontWeight: 700 }}>
        WHY ARE YOU REPORTING?
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
        {REASONS.map(r => {
          const on = reason === r.id;
          return (
            <button key={r.id} onClick={() => setReason(r.id)} style={{
              minHeight: 40, padding: "7px 12px", borderRadius: 999,
              background: on ? "var(--ink)" : "var(--paper)",
              color:      on ? "var(--paper)" : "var(--ink)",
              border:     on ? "none" : "1px solid var(--line-2)",
              cursor: "pointer",
              fontFamily: "Geist Mono, monospace", fontSize: 9.5, letterSpacing: 1, fontWeight: 700,
            }}>{r.label}</button>
          );
        })}
      </div>
      <textarea
        value={note}
        onChange={e => setNote(e.target.value.slice(0, 500))}
        placeholder="Add context (optional)"
        rows={2}
        style={{
          padding: "8px 10px", borderRadius: 8,
          background: "var(--paper)", border: "1px solid var(--line-2)",
          fontFamily: "Geist", fontSize: 16, color: "var(--ink)", outline: "none",
          resize: "vertical", minHeight: 44,
        }}
      />
      {err && (
        <div role="alert" style={{ fontSize: 13, color: "var(--ember-ink)", padding: "4px 8px", textAlign: "center" }}>{err}</div>
      )}
      <div style={{ display: "flex", gap: 6 }}>
        <button onClick={onClose} disabled={busy} style={{
          flex: 1, minHeight: 44, padding: "9px 10px", borderRadius: 999,
          background: "var(--paper)", color: "var(--ink)",
          border: "1px solid var(--line-2)", cursor: "pointer",
          fontFamily: "Geist Mono, monospace", fontSize: 9.5, letterSpacing: 1.2, fontWeight: 700,
        }}>CANCEL</button>
        <button onClick={submit} disabled={busy} style={{
          flex: 1, minHeight: 44, padding: "9px 10px", borderRadius: 999,
          background: busy ? "var(--paper)" : "var(--ember)",
          color: busy ? "var(--muted)" : "var(--ink)",
          border: "none", cursor: busy ? "default" : "pointer",
          fontFamily: "Geist Mono, monospace", fontSize: 9.5, letterSpacing: 1.2, fontWeight: 700,
        }}>{busy ? "SENDING…" : "SUBMIT REPORT"}</button>
      </div>
    </div>
  );
}

// Renders a small "X BLOCKED" pill that expands into a list with Unblock
// buttons. Apple App Store Guidelines require users to be able to *un*block,
// not just block.
function BlockedManager({ blockedPids, recentMsgs, onUnblock }) {
  const [open, setOpen] = React.useState(false);
  // Pid → most recent name we saw for them, so we show "Block JANE" not
  // "Block pid_abc123…" even after the messages have been filtered out.
  const nameForPid = React.useMemo(() => {
    const map = {};
    (recentMsgs || []).forEach(m => {
      if (m.sender_pid && m.sender_name) map[m.sender_pid] = m.sender_name;
    });
    return map;
  }, [recentMsgs]);

  return (
    <div style={{ marginBottom: 8 }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} style={{
        width: "100%", minHeight: 44, padding: "7px 11px", borderRadius: 8,
        background: "var(--paper-2)", border: "1px solid var(--line)",
        color: "var(--muted)", cursor: "pointer", textAlign: "left",
        fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
        display: "flex", justifyContent: "space-between", alignItems: "center",
      }}>
        <span>🚫 {blockedPids.length} BLOCKED</span>
        <span style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" }}>▾</span>
      </button>
      {open && (
        <div style={{
          marginTop: 4, padding: 4, borderRadius: 8,
          background: "var(--paper)", border: "1px solid var(--line)",
          display: "flex", flexDirection: "column", gap: 2,
        }}>
          {blockedPids.map(pid => {
            const label = nameForPid[pid] || `${pid.slice(0, 8)}…`;
            return (
              <div key={pid} style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "5px 8px",
              }}>
                <span style={{ flex: 1, fontSize: 12, color: "var(--ink)" }}>{label}</span>
                <button onClick={() => onUnblock(pid)} style={{
                  minHeight: 44, padding: "4px 14px", borderRadius: 999,
                  background: "transparent", color: "var(--ink)",
                  border: "1px solid var(--line-2)", cursor: "pointer",
                  fontFamily: "Geist Mono, monospace", fontSize: 8.5, letterSpacing: 1, fontWeight: 700,
                }}>UNBLOCK</button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CrewChat({ code, myPid, myName }) {
  const [msgs,   setMsgs]   = React.useState([]);
  const [input,  setInput]  = React.useState("");
  const [busy,   setBusy]   = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  // UGC moderation state (v131): which message has its action menu open,
  // the per-device blocklist, and a transient confirmation banner shown
  // after a report is submitted.
  const [menuMsgId,   setMenuMsgId]   = React.useState(null);
  const [reportMsg,   setReportMsg]   = React.useState(null);  // message being reported (opens reason sheet)
  const [reportSent,  setReportSent]  = React.useState(false);
  const [blockedPids, setBlockedPids] = React.useState(() => sbGetBlockedPids());
  // The in-thread Plursky+ card opens the paywall sheet (#115: no dead ends).
  const [plusOpen, setPlusOpen] = React.useState(false);
  // Connection + outbox banner state. The connection comes from
  // `navigator.onLine` (and the online/offline events). The queue size
  // comes from the outbox so the user can see "3 messages waiting" even
  // when they didn't queue them in this session (e.g., app foregrounded
  // after losing service mid-festival).
  const [online,    setOnline]    = React.useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [queueSize, setQueueSize] = React.useState(() => sbOutboxList().filter(e => e.type === "crew_msg" && e.code === code).length);
  const threadRef = React.useRef(null);
  const inputRef  = React.useRef(null);

  // Listen for connection changes + recompute the queue size whenever the
  // outbox changes. Re-runs of the drainer trigger an "online" event check
  // here; we poll once per second while queued so the banner counter ticks
  // down as messages drain. Cheap (localStorage read).
  React.useEffect(() => {
    const onOnline  = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online",  onOnline);
    window.addEventListener("offline", onOffline);
    const tick = setInterval(() => {
      try {
        const n = sbOutboxList().filter(e => e.type === "crew_msg" && e.code === code).length;
        setQueueSize(prev => prev !== n ? n : prev);
      } catch {}
    }, 1000);
    return () => {
      window.removeEventListener("online",  onOnline);
      window.removeEventListener("offline", onOffline);
      clearInterval(tick);
    };
  }, [code]);

  React.useEffect(() => {
    const refresh = () => setBlockedPids(sbGetBlockedPids());
    window.addEventListener("plursky-blocklist-change", refresh);
    return () => window.removeEventListener("plursky-blocklist-change", refresh);
  }, []);

  const blockedSet = React.useMemo(() => new Set(blockedPids), [blockedPids]);

  // Reset thread state whenever the room changes (e.g. user joins a different
  // crew) so old messages don't bleed across rooms while the new fetch runs.
  React.useEffect(() => {
    setMsgs([]);
    setLoaded(false);
    let cancelled = false;
    sbCrewFetchMessages(code).then(rows => {
      if (cancelled) return;
      // Preserve any optimistic stubs the user typed before the fetch resolved.
      // Drop a stub if the fetched set already contains its real version.
      setMsgs(prev => {
        const realKeys = new Set(rows.map(r => `${r.sender_pid}::${r.body}`));
        const aliveStubs = prev.filter(m => m.id < 0 && !realKeys.has(`${m.sender_pid}::${m.body}`));
        return [...rows, ...aliveStubs];
      });
      setLoaded(true);
    });
    const unsub = sbCrewSubscribeMessages(code, (row) => {
      setMsgs(prev => {
        if (prev.some(m => m.id === row.id)) return prev;
        // If this is our own echo, replace the matching optimistic stub in place
        // so the user never sees their message twice.
        if (row.sender_pid === myPid) {
          const idx = prev.findIndex(m => m.id < 0 && m.sender_pid === myPid && m.body === row.body);
          if (idx >= 0) {
            const next = prev.slice();
            next.splice(idx, 1, row);
            return next;
          }
        }
        return [...prev, row];
      });
    });
    return () => { cancelled = true; unsub(); };
  }, [code, myPid]);

  // Pin scroll to bottom on new message.
  React.useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);

  // Hide messages from blocked senders entirely. Done in one place so polls,
  // votes, and the bubble list all stay consistent (a blocked user's poll
  // shouldn't appear, nor should their vote count in the tally).
  const visibleMsgs = React.useMemo(
    () => msgs.filter(m => !blockedSet.has(m.sender_pid)),
    [msgs, blockedSet]
  );
  const endedBeacons = React.useMemo(() => beaconsEnded(visibleMsgs), [visibleMsgs]);

  // Polls + vote tallies derived from visibleMsgs. Each user's *latest* VOTE
  // wins, ordered by created_at. Polls and votes are filtered out of
  // the regular message list at render time so the thread stays tidy.
  const pollState = React.useMemo(() => {
    const polls = {};
    visibleMsgs.forEach(m => {
      const p = _parsePoll(m.body);
      if (p) polls[p.id] = {
        ...p, author_pid: m.sender_pid, author_name: m.sender_name, ts: m.created_at,
        votes: polls[p.id]?.votes || {},
      };
    });
    visibleMsgs.forEach(m => {
      const v = _parseVote(m.body);
      if (!v) return;
      if (!polls[v.pollId]) return; // orphan vote (poll not yet seen)
      polls[v.pollId].votes[m.sender_pid] = { option: v.option, ts: m.created_at, name: m.sender_name };
    });
    return polls;
  }, [visibleMsgs]);

  // Inline poll-creator state. Default question matches the most common
  // festival use case; user can edit before sending.
  const [pollOpen, setPollOpen] = React.useState(false);
  const [pollQ,    setPollQ]    = React.useState("Which stage next?");
  const [pollStageIds, setPollStageIds] = React.useState([]);

  const stagesById = React.useMemo(() => {
    const map = {};
    (window.STAGES || []).forEach(s => { map[s.id] = s; });
    return map;
  }, []);

  const togglePollStage = (id) => {
    setPollStageIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const sendPoll = async () => {
    const q = pollQ.trim().slice(0, 120);
    const opts = pollStageIds.map(id => stagesById[id]?.name).filter(Boolean);
    if (!q || opts.length < 2) return;
    const id = _newPollId();
    const body = _formatPollBody(id, q, opts);
    setPollOpen(false);
    setPollStageIds([]);
    await sendBody(body, null);
  };

  const castVote = async (pollId, option) => {
    if (busy) return;
    await sendBody(_formatVoteBody(pollId, option), null);
  };

  const sendBody = async (body, replaceStubId) => {
    setBusy(true);
    try { window.plurskyHaptic?.("LIGHT"); } catch {}
    const optimistic = {
      id: -Date.now() - Math.floor(Math.random() * 1000),
      sender_pid: myPid,
      sender_name: myName,
      body,
      created_at: new Date().toISOString(),
      _pending: true,
    };
    if (replaceStubId != null) {
      setMsgs(prev => prev.map(m => m.id === replaceStubId ? optimistic : m));
    } else {
      setMsgs(prev => [...prev, optimistic]);
    }
    const { error, queued } = await sbCrewSendMessage(code, myPid, myName, body);
    if (queued) {
      // Outbox holds it; the drainer will send + realtime echo will replace
      // the stub. Render distinctly so the user knows it's safe (not lost)
      // and to suppress tap-to-retry (which would duplicate).
      setMsgs(prev => prev.map(m => m.id === optimistic.id ? { ...m, _queued: true, _pending: false } : m));
    } else if (error) {
      setMsgs(prev => prev.map(m => m.id === optimistic.id ? { ...m, _failed: true, _pending: false } : m));
    } else {
      // Realtime echo normally replaces the stub within ~500ms. Safety net:
      // if echo never arrives (e.g. realtime publication missing the table),
      // clear the dim/pending look after 4s so the visual doesn't get stuck.
      // The next mount's fetch will reconcile to the real row.
      setTimeout(() => {
        setMsgs(prev => prev.map(m => m.id === optimistic.id ? { ...m, _pending: false } : m));
      }, 4000);
    }
    setBusy(false);
  };

  const send = async () => {
    const body = input.trim();
    if (!body || busy) return;
    setInput("");
    await sendBody(body, null);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const retry = (stub) => {
    if (busy) return;
    sendBody(stub.body, stub.id);
  };

  const fmtTime = (iso) => {
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    } catch { return ""; }
  };

  // Report / block for anything another crewmate sent: plain bubbles,
  // polls and meetup cards all carry free text, so all three get the menu.
  const msgMenuButton = (m, menuOpen) => (
    <button
      onClick={() => setMenuMsgId(menuOpen ? null : m.id)}
      aria-label="Message options"
      title="Report or block"
      className="hit"
      style={{
        background: "transparent", border: "none", padding: "2px 6px",
        borderRadius: 8, color: "var(--muted)", cursor: "pointer",
        fontFamily: "inherit", fontSize: 16, letterSpacing: 1,
        minWidth: 28, minHeight: 24, lineHeight: 1,
      }}
    >⋯</button>
  );
  const msgMenu = (m) => (
      <div style={{
        marginTop: 6, padding: 6, borderRadius: 12,
        background: "var(--paper)", border: "1px solid var(--line)",
        boxShadow: "0 4px 14px rgba(var(--shade-rgb),0.05)",
        display: "flex", flexDirection: "column", gap: 2,
        minWidth: 200, maxWidth: "85%",
      }}>
        <button onClick={() => { setReportMsg(m); setMenuMsgId(null); }} style={{
          minHeight: 44, padding: "9px 12px", borderRadius: 8,
          background: "transparent", border: "none", cursor: "pointer",
          color: "var(--ink)", textAlign: "left",
          fontFamily: "inherit", fontSize: 13,
          display: "flex", alignItems: "center", gap: 8,
        }}>
          <span aria-hidden style={{ fontSize: 13 }}>🚩</span>
          <span>Report message</span>
        </button>
        <button onClick={() => {
          sbBlockPid(m.sender_pid);
          setMenuMsgId(null);
          window.plurskyToast?.(`${m.sender_name || "Friend"} is blocked. You can undo it under Blocked.`);
        }} style={{
          minHeight: 44, padding: "9px 12px", borderRadius: 8,
          background: "transparent", border: "none", cursor: "pointer",
          color: "var(--ember-ink)", textAlign: "left",
          fontFamily: "inherit", fontSize: 13,
          display: "flex", alignItems: "center", gap: 8,
        }}>
          <span aria-hidden style={{ fontSize: 13 }}>🚫</span>
          <span>Block {(m.sender_name || "Friend")}</span>
        </button>
        <button onClick={() => setMenuMsgId(null)} style={{
          minHeight: 44, padding: "9px 12px", borderRadius: 8,
          background: "transparent", border: "none", cursor: "pointer",
          color: "var(--muted)", textAlign: "left",
          fontFamily: "Geist Mono, monospace", fontSize: 9.5, letterSpacing: 1.2, fontWeight: 700,
        }}>CANCEL</button>
      </div>
  );
  return (
    <div style={{ marginTop: 10 }}>
      <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", marginBottom: 6, padding: "0 2px" }}>
        CREW CHAT
      </div>
      {/* Offline / queue banner. Two states:
            • online + queue > 0 → "sending N…" (drainer working through)
            • offline           → "offline — N queued, will send when online"
          Hidden when online + queue empty (the common case). */}
      {(!online || queueSize > 0) && (
        <div className="mono" style={{
          marginBottom: 6, padding: "7px 10px", borderRadius: 10,
          background: !online ? "rgba(var(--signal-rgb),0.10)" : "var(--paper-2)",
          border: !online ? "1px solid rgba(var(--signal-rgb),0.35)" : "1px solid var(--line)",
          color: !online ? "var(--ember-ink)" : "var(--muted)",
          fontSize: 9, letterSpacing: 1.1, fontWeight: 700,
          display: "flex", alignItems: "center", gap: 6,
        }}>
          <span>{!online ? "⏱ OFFLINE" : "↑ SENDING"}</span>
          <span style={{ color: "var(--muted)", fontWeight: 600 }}>·</span>
          <span>{queueSize} {queueSize === 1 ? "MESSAGE" : "MESSAGES"} {!online ? "QUEUED" : "DRAINING"}</span>
        </div>
      )}
      <div ref={threadRef} style={{
        maxHeight: 280, overflowY: "auto",
        background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 12,
        padding: "10px 12px", marginBottom: 8,
        display: "flex", flexDirection: "column", gap: 6,
      }}>
        {!loaded ? (
          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--muted)", textAlign: "center", padding: "16px 0" }}>
            LOADING…
          </div>
        ) : visibleMsgs.length === 0 ? (
          <div style={{ textAlign: "center", padding: "18px 0" }}>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", marginBottom: 4 }}>QUIET</div>
            <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.4 }}>
              {msgs.length === 0 ? "Be the first to drop a message." : "All messages are from blocked users."}
            </div>
          </div>
        ) : visibleMsgs.map((m, _msgIdx) => {
          // P6: subtle promo card every 15 messages for free users. A button
          // that opens the paywall (#115 audit, 2026-12-09). It used to be a
          // static div naming Crew Showdown and Festival DNA as Plus perks,
          // but both export free with a watermark, and it hard-coded the US
          // price, which is wrong on every other storefront. The sheet shows
          // the store's own price; this names only what Plus really adds.
          const _promoCard = (!window._isPlusSub?.() && typeof PlusSheet === "function" && _msgIdx > 0 && _msgIdx % 15 === 0) ? (
            <button key={`promo-${_msgIdx}`} data-crew-plus-promo onClick={() => setPlusOpen(true)} style={{
              display: "block", width: "100%", minHeight: 44, padding: "10px 14px", borderRadius: 12, marginBottom: 6,
              textAlign: "center", cursor: "pointer", fontFamily: "inherit",
              background: "rgba(var(--signal-rgb),0.08)",
              border: "1px solid rgba(var(--signal-rgb),0.12)",
            }}>
              <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--signal-ink)", fontWeight: 700 }}>✨ PLURSKY+ · NO WATERMARKS · 1080P · CLOUD BACKUP</div>
              <div className="mono" style={{ fontSize: 8, color: "var(--muted)", marginTop: 3 }}>SEE PLANS ›</div>
            </button>
          ) : null;
          // Hide raw VOTE messages — their data is reflected in the poll
          // tally card. Poll messages render as a special card.
          if (_parseVote(m.body)) return null;
          const parsedPoll = _parsePoll(m.body);
          const mine = m.sender_pid === myPid;
          const menuOpen = menuMsgId === m.id;
          const beacon = _parseBeacon(m.body);
          if (beacon) {
            if (endedBeacons.rows.has(m.id)) return null;
            return (<React.Fragment key={m.id}>
              {_promoCard}
              <BeaconCard beacon={beacon} msgId={m.id} receivedAt={Date.parse(m.created_at)} endedAt={endedBeacons.at.get(m.id)} from={mine ? "You" : (m.sender_name || "Friend")} sentAt={fmtTime(m.created_at)}
                onReply={mine ? null : (body) => sbCrewSendMessage(code, myPid, myName, body)} />
              {!mine && (
                <div data-crew-card-moderation="beacon" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", marginTop: -2 }}>
                  {msgMenuButton(m, menuOpen)}
                  {menuOpen && msgMenu(m)}
                </div>
              )}
            </React.Fragment>);
          }
          const meet = _parseMeetup(m.body);
          if (meet) {
            return (<React.Fragment key={m.id}>
              {_promoCard}
              <MeetupCard meet={meet} from={mine ? "You" : (m.sender_name || "Friend")} sentAt={fmtTime(m.created_at)} />
              {!mine && (
                <div data-crew-card-moderation="meetup" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", marginTop: -2 }}>
                  {msgMenuButton(m, menuOpen)}
                  {menuOpen && msgMenu(m)}
                </div>
              )}
            </React.Fragment>);
          }
          if (parsedPoll) {
            const live = pollState[parsedPoll.id];
            const tally = {};
            let totalVotes = 0;
            parsedPoll.options.forEach(opt => { tally[opt] = 0; });
            const myVote = live?.votes?.[myPid]?.option;
            if (live) {
              Object.values(live.votes).forEach(v => {
                if (tally[v.option] != null) { tally[v.option] += 1; totalVotes += 1; }
              });
            }
            return (<React.Fragment key={m.id}>
              {_promoCard}
              <div style={{
                background: "var(--paper-2)", borderRadius: 14,
                padding: "12px 14px", margin: "4px 0",
                border: "1px solid var(--line)",
              }}>
                <div className="mono" style={{
                  fontSize: 8.5, letterSpacing: 1.2, color: "var(--muted)",
                  fontWeight: 700, marginBottom: 6,
                }}>
                  POLL · {(m.sender_name || "Friend").toUpperCase()}
                </div>
                <div className="serif" style={{ fontSize: 16, marginBottom: 10 }}>
                  {parsedPoll.question}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {parsedPoll.options.map(opt => {
                    const count = tally[opt] || 0;
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                    const onMine = myVote === opt;
                    return (
                      <button key={opt} aria-pressed={onMine} onClick={() => castVote(parsedPoll.id, opt)} style={{
                        position: "relative", overflow: "hidden",
                        minHeight: 44, padding: "8px 12px", borderRadius: 10,
                        background: "var(--paper)",
                        border: onMine ? "1px solid var(--ember)" : "1px solid var(--line-2)",
                        cursor: "pointer", textAlign: "left",
                        display: "flex", alignItems: "center", gap: 8,
                        color: "var(--ink)",
                      }}>
                        {/* Fill bar background (count proportion) */}
                        <div style={{
                          position: "absolute", left: 0, top: 0, bottom: 0,
                          width: `${pct}%`,
                          background: onMine ? "rgba(var(--signal-rgb),0.16)" : "rgba(var(--signal-rgb),0.12)",
                          transition: "width 0.3s",
                        }}/>
                        <span style={{
                          position: "relative", width: 14, height: 14, borderRadius: 14,
                          border: onMine ? "4px solid var(--ember)" : "1.5px solid var(--line-2)",
                          background: onMine ? "var(--paper)" : "transparent",
                          flexShrink: 0,
                        }}/>
                        <span style={{ position: "relative", flex: 1, fontFamily: "Geist", fontSize: 13, fontWeight: 500 }}>
                          {opt}
                        </span>
                        <span className="mono" style={{
                          position: "relative",
                          fontSize: 9, letterSpacing: 1.1, fontWeight: 700,
                          color: count > 0 ? "var(--ink)" : "var(--muted)",
                        }}>
                          {count > 0 ? `${count} · ${pct}%` : "—"}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mono" style={{
                  fontSize: 8, letterSpacing: 0.8, color: "var(--muted)",
                  marginTop: 8, textAlign: "right",
                }}>
                  {totalVotes} {totalVotes === 1 ? "VOTE" : "VOTES"} · {fmtTime(m.created_at)}
                </div>
              </div>
              {!mine && (
                <div data-crew-card-moderation="poll" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", marginTop: -2 }}>
                  {msgMenuButton(m, menuOpen)}
                  {menuOpen && msgMenu(m)}
                </div>
              )}
            </React.Fragment>);
          }
          return (<React.Fragment key={m.id}>
            {_promoCard}
            <div style={{
              display: "flex", flexDirection: "column",
              alignItems: mine ? "flex-end" : "flex-start",
            }}>
              {!mine && (
                <div className="mono" style={{ fontSize: 8.5, letterSpacing: 1, color: "var(--muted)", marginBottom: 2, padding: "0 4px" }}>
                  {(m.sender_name || "Friend").toUpperCase()}
                </div>
              )}
              <div
                onClick={m._failed ? () => retry(m) : undefined}
                style={{
                  maxWidth: "80%", padding: "7px 11px", borderRadius: 12,
                  background: mine ? "var(--ink)" : "var(--paper-2)",
                  color:      mine ? "var(--paper)" : "var(--ink)",
                  fontSize: 13, lineHeight: 1.4,
                  opacity: m._pending ? 0.55 : (m._queued ? 0.75 : 1),
                  // Dashed border on queued; solid ember on truly failed.
                  border: m._failed ? "1px solid var(--ember)" : (m._queued ? "1px dashed var(--line-2)" : "none"),
                  cursor: m._failed ? "pointer" : "default",
                  wordBreak: "break-word",
                }}>{m.body}</div>
              <div className="mono" style={{
                fontSize: 8, letterSpacing: 0.8,
                color: m._failed ? "var(--ember-ink)" : "var(--muted)",
                marginTop: 2, padding: "0 4px",
                display: "flex", alignItems: "center", gap: 6,
              }}>
                <span>
                  {m._failed ? "FAILED · TAP TO RETRY"
                    : m._queued ? "⏱ QUEUED · WILL SEND WHEN ONLINE"
                    : fmtTime(m.created_at)}
                </span>
                {!mine && !m._pending && !m._failed && !m._queued && msgMenuButton(m, menuOpen)}
              </div>
              {menuOpen && !mine && msgMenu(m)}
            </div>
          </React.Fragment>);
        })}
      </div>
      {reportMsg && (
        <ReportSheet
          message={reportMsg}
          code={code}
          reporterPid={myPid}
          reporterName={myName}
          onClose={() => setReportMsg(null)}
          onSubmitted={() => { setReportMsg(null); setReportSent(true); setTimeout(() => setReportSent(false), 2400); }}
        />
      )}
      {reportSent && (
        <div style={{
          padding: "8px 12px", marginBottom: 8, borderRadius: 10,
          background: "rgba(var(--signal-rgb),0.12)", color: "var(--success)",
          fontFamily: "Geist Mono, monospace", fontSize: 9.5, letterSpacing: 1.2,
          textAlign: "center", fontWeight: 700,
        }}>
          ✓ REPORTED · WE REVIEW WITHIN 24H
        </div>
      )}
      {blockedPids.length > 0 && (
        <BlockedManager
          blockedPids={blockedPids}
          recentMsgs={msgs}
          onUnblock={(pid) => sbUnblockPid(pid)}
        />
      )}
      {pollOpen && (
        <div style={{
          background: "var(--paper-2)", border: "1px solid var(--line-2)",
          borderRadius: 12, padding: "10px 12px", marginBottom: 8,
          display: "flex", flexDirection: "column", gap: 8,
        }}>
          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", fontWeight: 700 }}>
            NEW POLL
          </div>
          <input value={pollQ} onChange={e => setPollQ(e.target.value)} maxLength={120}
            style={{
              padding: "8px 10px", borderRadius: 8,
              background: "var(--paper)", border: "1px solid var(--line-2)",
              fontFamily: "Geist", fontSize: 16, color: "var(--ink)", outline: "none",
            }}/>
          <div className="mono" style={{ fontSize: 8.5, letterSpacing: 1.1, color: "var(--muted)", fontWeight: 700 }}>
            PICK 2–6 STAGES
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
            {(window.STAGES || []).map(s => {
              const on = pollStageIds.includes(s.id);
              return (
                <button key={s.id} aria-pressed={on} aria-label={s.name} onClick={() => togglePollStage(s.id)} style={{
                  minHeight: 44, padding: "6px 4px", borderRadius: 8,
                  background: on ? s.color : "var(--paper)",
                  color: on ? _inkOnHex(s.color) : "var(--ink)",
                  border: on ? "none" : "1px solid var(--line-2)",
                  fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 0.8,
                  fontWeight: on ? 700 : 500, cursor: "pointer",
                }}>{s.short}</button>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button onClick={() => { setPollOpen(false); setPollStageIds([]); }} style={{
              flex: 1, minHeight: 44, padding: "8px 10px", borderRadius: 999,
              background: "var(--paper)", color: "var(--ink)",
              border: "1px solid var(--line-2)", cursor: "pointer",
              fontFamily: "Geist Mono, monospace", fontSize: 9.5, letterSpacing: 1.2, fontWeight: 700,
            }}>CANCEL</button>
            <button
              disabled={!pollQ.trim() || pollStageIds.length < 2 || pollStageIds.length > 6 || busy}
              onClick={sendPoll} style={{
              flex: 1, minHeight: 44, padding: "8px 10px", borderRadius: 999,
              background: pollQ.trim() && pollStageIds.length >= 2 && pollStageIds.length <= 6 ? "var(--ember)" : "var(--paper)",
              color: pollQ.trim() && pollStageIds.length >= 2 && pollStageIds.length <= 6 ? "var(--ink)" : "var(--muted)",
              border: pollQ.trim() && pollStageIds.length >= 2 && pollStageIds.length <= 6 ? "none" : "1px solid var(--line-2)",
              cursor: pollQ.trim() && pollStageIds.length >= 2 && pollStageIds.length <= 6 ? "pointer" : "default",
              fontFamily: "Geist Mono, monospace", fontSize: 9.5, letterSpacing: 1.2, fontWeight: 700,
            }}>SEND POLL</button>
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 6 }}>
        <button onClick={() => setPollOpen(o => !o)} title="Create a poll" aria-label="Create a poll" aria-expanded={pollOpen} style={{
          minWidth: 44, minHeight: 44, padding: "9px 11px", borderRadius: 10,
          background: pollOpen ? "var(--ink)" : "var(--paper-2)",
          color: pollOpen ? "var(--paper)" : "var(--ink)",
          border: pollOpen ? "none" : "1px solid var(--line-2)",
          cursor: "pointer",
          fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.1, fontWeight: 700,
        }}>📊</button>
        <input
          ref={inputRef}
          type="text" value={input} maxLength={500}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") send(); }}
          placeholder="Message your crew…"
          style={{
            flex: 1, padding: "9px 12px",
            background: "var(--paper-2)", border: "1px solid var(--line-2)",
            borderRadius: 10, fontFamily: "inherit", fontSize: 16, minWidth: 0,
            color: "var(--ink)", outline: "none",
          }}
        />
        <button onClick={send} disabled={!input.trim() || busy} style={{
          minHeight: 44, padding: "9px 14px",
          background: input.trim() && !busy ? "var(--ember)" : "var(--paper-2)",
          color:      input.trim() && !busy ? "var(--ink)"        : "var(--muted)",
          border: "none", borderRadius: 10,
          cursor: input.trim() && !busy ? "pointer" : "default",
          fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.1, fontWeight: 700,
        }}>SEND</button>
      </div>
      {plusOpen && <PlusSheet feature="everything in Plursky+" onClose={() => setPlusOpen(false)} />}
    </div>
  );
}

// The map's "Invite friends to your crew": opens Me on this card.
let _crewCardAsked = false;
function openCrewCard(setState) {
  _crewCardAsked = true;
  setState(s => ({ ...s, tab: "me", artist: null }));
}

function CrewCard({ state }) {
  const configured = !!(SUPABASE_URL && SUPABASE_ANON);
  const [code,      setCode]      = React.useState(() => sbGetOrCreateGroupCode());
  const [joined,    setJoined]    = React.useState(() => !!sbCrewJoined());
  const members = useCrewMembers();
  const [codeInput, setCodeInput] = React.useState("");
  const [joining,   setJoining]   = React.useState(false);
  const [copied,    setCopied]    = React.useState(false);
  const [making,    setMaking]    = React.useState(null); // which crew image is being drawn: "png" | "gif"
  // Collapsed by default until the user opts in — Crew Mode is one of three
  // social sections on the Me tab and most users don't use it. Auto-expand
  // when joined so members stay visible without an extra tap.
  const [expanded, setExpanded] = React.useState(() => !!sbCrewJoined() || _crewCardAsked);
  const [expandedPid, setExpandedPid] = React.useState(null); // crew member whose lineup is open
  const [totemUrl, setTotemUrl] = React.useState(null);
  const totemInputRef = React.useRef(null);

  const myPid  = sbGetMyPresId();
  const myName = plurskyLocalName() || "Me";

  const joinCrew = async (c) => {
    const newCode = (c || code).toUpperCase().trim().slice(0, 6);
    if (newCode.length < 4) return;
    // Joining shares your picks under your name: the first join is one of the
    // places the quick-name ask appears (skippable; it never asks twice).
    if (plurskyQuickNameDue() && window.plurskyAskQuickName) await window.plurskyAskQuickName();
    const joinName = plurskyLocalName() || "Me";
    setCode(newCode);
    try { localStorage.setItem("plursky_group_code", newCode); } catch {}
    sbCrewJoin(newCode, { pid: myPid, name: joinName, artistIds: savedInLineup(state.saved) });
    setJoined(true);
    setJoining(false);
    setCodeInput("");
    setExpanded(true);
    // Migrate any active presence broadcast to the crew's channel so map
    // pins are scoped to crew members only.
    sbPresenceRefresh();
  };

  const cardRef = React.useRef(null);
  React.useEffect(() => {
    if (!_crewCardAsked) return;
    _crewCardAsked = false;
    cardRef.current?.scrollIntoView?.({ block: "center" });
  }, []);

  // A `?crew=CODE` link leaves its code here (app.jsx). Joining shows this
  // person's name and picks to that crew, so the link asks and they decide.
  const [invite, setInvite] = React.useState(() => {
    try { return (configured && localStorage.getItem("plursky_crew_invite_v1")) || null; } catch { return null; }
  });
  const inviteRef = React.useRef(null);
  React.useEffect(() => { if (invite) inviteRef.current?.scrollIntoView?.({ block: "center" }); }, []);
  const answerInvite = (yes) => {
    try { localStorage.removeItem("plursky_crew_invite_v1"); } catch {}
    setInvite(null);
    if (yes) joinCrew(invite);
  };

  React.useEffect(() => {
    (async () => {
      try {
        await _claimTotem();
        const kept = await _totem(s => s.get(_totemId()));
        if (kept?.blob) setTotemUrl(URL.createObjectURL(kept.blob));
      } catch {}
    })();
  }, []);

  const pickTotem = async (file) => {
    if (!file) return;
    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext("2d");
    const img = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = URL.createObjectURL(file); });
    if (!img) return;
    const scale = Math.max(256 / img.width, 256 / img.height);
    const dw = img.width * scale, dh = img.height * scale;
    ctx.drawImage(img, (256 - dw) / 2, (256 - dh) / 2, dw, dh);
    const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.85));
    try {
      await _totem(s => s.put({ id: _totemId(), blob, createdAt: Date.now() }));
    } catch {}
    setTotemUrl(URL.createObjectURL(blob));
  };

  const others = [...members.entries()].filter(([pid]) => pid !== myPid);

  if (!configured) return null;

  return (
    <div ref={cardRef} style={{ marginTop: 17 }}>
      <button onClick={() => setExpanded(e => !e)} aria-expanded={expanded} style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        width: "100%", minHeight: 44, marginBottom: expanded ? 4 : 0,
        background: "transparent", border: "none", padding: 0, cursor: "pointer",
        textAlign: "left", color: "var(--ink)",
      }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <div className="duo-headline">Crew Mode</div>
          {!expanded && !joined && (
            <span className="duo-body-s duo-ink2" style={{ fontWeight: 400 }}>Tap to start or join</span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          {joined && <span className="mono" style={{ fontSize: 10, letterSpacing: 1.2, color: "var(--acc-ink)" }}>● {others.length + 1} IN CREW</span>}
          <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transform: expanded ? "rotate(90deg)" : "none", transition: "transform .15s" }}><path d="M9 18 L15 12 L9 6"/></svg>
        </div>
      </button>

      {invite && (
        <div ref={inviteRef} role="group" aria-label="Crew invitation" style={{ marginTop: 10, marginBottom: 10, padding: "15px 14px", borderRadius: "var(--rad-md)", background: "var(--paper)", border: "1px solid var(--line-2)" }}>
          <div className="serif" style={{ fontSize: 18, color: "var(--ink)" }}>Join crew {invite.slice(0, 6)}?</div>
          <div style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.43, margin: "4px 0 12px" }}>
            Everyone in it will see your name and saved sets, and your spot on the map when you share it. Join only if you know who sent the link.
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => answerInvite(true)} style={{
              flex: 1, minHeight: 44, background: "var(--ink)", color: "var(--paper)", border: "none", borderRadius: "var(--rad-sm)", cursor: "pointer",
              fontFamily: "Geist Mono, monospace", fontSize: 11, letterSpacing: 1.2, fontWeight: 700,
            }}>JOIN CREW</button>
            <button onClick={() => answerInvite(false)} style={{
              flex: 1, minHeight: 44, background: "transparent", color: "var(--ink-2)", border: "1px solid var(--line-2)", borderRadius: "var(--rad-sm)", cursor: "pointer",
              fontFamily: "Geist Mono, monospace", fontSize: 11, letterSpacing: 1.2,
            }}>NOT NOW</button>
          </div>
        </div>
      )}

      {!expanded ? null : !joined ? (
        <div style={{ padding: "15px 14px", borderRadius: "var(--rad-md)", background: "var(--paper)", border: "1px solid var(--line)" }}>
          <div style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.43, marginBottom: 14 }}>
            Share a crew code with friends. When they join, you'll see which sets overlap, and the lineup shows who saved each one.
          </div>
          <button onClick={() => joinCrew(code)} style={{
            width: "100%", minHeight: 44, padding: "11px", background: "var(--ink)", color: "var(--paper)",
            border: "none", borderRadius: "var(--rad-sm)", cursor: "pointer",
            fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.4, fontWeight: 700,
            marginBottom: 8,
          }}>
            START CREW · <span style={{ letterSpacing: 4 }}>{code}</span>
          </button>
          {joining ? (
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="text" value={codeInput}
                onChange={e => setCodeInput(e.target.value.toUpperCase().slice(0, 6))}
                onKeyDown={e => e.key === "Enter" && joinCrew(codeInput)}
                placeholder="Enter crew code…" autoFocus maxLength={6}
                style={{
                  flex: 1, padding: "9px 12px",
                  background: "var(--s3)", border: "none",
                  borderRadius: "var(--rad-sm)", fontFamily: "Geist Mono, monospace", fontSize: 16, minWidth: 0,
                  color: "var(--ink)", outline: "none", letterSpacing: 3,
                }}
              />
              <button onClick={() => joinCrew(codeInput)} disabled={codeInput.trim().length < 4} style={{
                minHeight: 44, padding: "9px 14px",
                background: codeInput.length >= 4 ? "var(--ember)" : "var(--paper-2)",
                color: codeInput.length >= 4 ? "var(--ink)" : "var(--ink-2)",
                border: "none", borderRadius: "var(--rad-sm)", cursor: "pointer",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.1, fontWeight: 700,
              }}>JOIN</button>
            </div>
          ) : (
            <button onClick={() => setJoining(true)} style={{
              width: "100%", minHeight: 44, padding: "9px", background: "transparent",
              border: "1px solid var(--line-2)", borderRadius: "var(--rad-sm)", cursor: "pointer",
              color: "var(--ink-2)", fontFamily: "Geist Mono, monospace",
              fontSize: 9.5, letterSpacing: 1.2,
            }}>JOIN A FRIEND'S CREW</button>
          )}
        </div>
      ) : (
        <div>
          <div style={{
            padding: "14px 16px", borderRadius: "var(--rad-md)", marginBottom: 8,
            background: "var(--ink)", color: "var(--paper)",
            display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px 12px",
          }}>
            {/* Inverted card: what is drawn on it takes the paper colour. */}
            <button onClick={() => totemInputRef.current?.click()} aria-label={totemUrl ? "Change crew totem photo" : "Set crew totem photo"} className={totemUrl ? "totem-alive" : ""} style={{
              width: 44, height: 44, borderRadius: 44, flexShrink: 0,
              border: totemUrl ? "2px solid var(--paper)" : "2px dashed var(--paper)",
              background: totemUrl ? `url(${totemUrl}) center/cover` : "rgba(var(--ink-rgb),0.08)",
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              color: "var(--paper)", fontSize: 16, padding: 0,
              animation: totemUrl ? "totem-pulse 3s ease-in-out infinite" : "none",
            }}>{totemUrl ? "" : "📷"}</button>
            <input ref={totemInputRef} type="file" accept="image/*" style={{ display: "none" }}
              onChange={e => { pickTotem(e.target.files?.[0]); e.target.value = ""; }} />
            <div style={{ flex: "1 1 8em", minWidth: 0 }}>
              <div className="mono" style={{ fontSize: 11, letterSpacing: 1.2, marginBottom: 3 }}>CREW CODE</div>
              <div className="mono" style={{ fontSize: 24, letterSpacing: 4, fontWeight: 700, lineHeight: 1 }}>{code}</div>
            </div>
            <button onClick={async () => {
              const url = `${window.location.origin}${window.location.pathname}?crew=${code}`;
              const text = `Join my Plursky crew · code ${code}`;
              if (navigator.share) {
                try { await navigator.share({ title: "Plursky crew", text, url }); setCopied(true); setTimeout(() => setCopied(false), 1500); return; }
                catch (e) { if (e?.name === "AbortError") return; }
              }
              try { await navigator.clipboard.writeText(url); }
              catch { window.plurskyToast?.(`Couldn't copy the link. Your crew code is ${code}.`, { error: true }); return; }
              window.plurskyToast?.("Crew link copied");
              setCopied(true); setTimeout(() => setCopied(false), 1500);
            }} style={{
              background: "var(--paper)", minHeight: 44, minWidth: 64, whiteSpace: "nowrap", flexShrink: 0,
              border: "none", borderRadius: 10, padding: "7px 12px", cursor: "pointer",
              color: "var(--ink)", fontWeight: 700,
              fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2,
              transition: "all .15s",
            }}>{copied ? "✓" : "SHARE"}</button>
            <button onClick={() => { sbCrewLeave(); setJoined(false); }} style={{
              background: "transparent", border: "none", minHeight: 44, flexShrink: 0,
              padding: "7px 4px", cursor: "pointer", color: "var(--paper)", textDecoration: "underline",
              fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2,
            }}>LEAVE</button>
          </div>
          {others.length === 0 ? (
            <div style={{ padding: "13px 14px", borderRadius: "var(--rad-md)", background: "var(--paper)", border: "1px solid var(--line)" }}>
              <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--ink-2)" }}>WAITING FOR CREW</div>
              <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 3, lineHeight: 1.45 }}>
                Share code <strong>{code}</strong> — friends' saved sets appear when they join.
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              {others.map(([pid, m]) => {
                const ids = savedInLineup(m.artistIds);
                const inCommon = ids.filter(id => state.saved.includes(id)).length;
                const isOpen = expandedPid === pid;
                const ARTISTS = window.ARTISTS || [];
                const STAGES = window.STAGES || [];
                // Their picks, sorted by day then start time, with stage color
                const picks = ids
                  .map(id => ARTISTS.find(a => a.id === id))
                  .filter(Boolean)
                  // Timed sets keep their order; untimed ones go after them via the
                  // shared rule (an empty start used to sort FIRST in the day).
                  .sort((a, b) => (a.day || 0) - (b.day || 0)
                    || (window.setTimingMin?.(a) && window.setTimingMin?.(b) ? (a.start || "").localeCompare(b.start || "") : window.compareSetsByTime(a, b, STAGES)));
                return (
                  <div key={pid} style={{
                    background: "var(--s2)", boxShadow: "var(--e1)", border: "none", borderRadius: "var(--rad-md)", overflow: "hidden",
                  }}>
                    <button onClick={() => setExpandedPid(isOpen ? null : pid)} style={{
                      width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "11px 14px",
                      background: "transparent", border: "none", cursor: "pointer", textAlign: "left",
                    }}>
                      <div style={{
                        width: 36, height: 36, borderRadius: 36, background: _presColor(pid),
                        color: "var(--ink)", display: "flex", alignItems: "center", justifyContent: "center",
                        fontFamily: "Instrument Serif, serif", fontSize: 17, flexShrink: 0,
                      }}>{(m.name || "?")[0].toUpperCase()}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="serif" style={{ fontSize: 16, color: "var(--ink)" }}>{m.name || "Friend"}</div>
                        <div className="mono" style={{ fontSize: 9, letterSpacing: 1.1, color: "var(--ink-2)", marginTop: 2 }}>
                          {ids.length} SETS{inCommon > 0 ? ` · ${inCommon} IN COMMON` : ""}
                        </div>
                      </div>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                        style={{ flexShrink: 0, transition: "transform 0.25s var(--ease-spring)", transform: isOpen ? "rotate(90deg)" : "rotate(0deg)" }}>
                        <path d="M9 18 L15 12 L9 6"/>
                      </svg>
                    </button>
                    {isOpen && (
                      <div style={{ padding: "0 14px 12px", borderTop: "1px solid var(--line)" }}>
                        {picks.length === 0 ? (
                          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--ink-2)", padding: "12px 0" }}>
                            NO SETS SAVED YET
                          </div>
                        ) : picks.map(a => {
                          const st = STAGES.find(s => s.id === a.stage);
                          const shared = state.saved.includes(a.id);
                          return (
                            <div key={a.id} style={{
                              display: "flex", alignItems: "center", gap: 8, padding: "7px 0",
                              borderBottom: "1px solid var(--line)",
                            }}>
                              <span style={{ width: 6, height: 6, borderRadius: 6, background: st?.color || "var(--ink-2)", flexShrink: 0 }}/>
                              <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</span>
                              {shared && (
                                <span className="mono" style={{ fontSize: 7.5, letterSpacing: 1, fontWeight: 800, color: "var(--horizon)", background: "rgba(var(--signal-rgb),0.12)", padding: "1px 5px", borderRadius: 999 }}>BOTH</span>
                              )}
                              <span className="mono" style={{ fontSize: 8, letterSpacing: 0.8, color: "var(--ink-2)", flexShrink: 0 }}>
                                {(st?.short || "").toUpperCase()} · {window.setTimeLabel ? window.setTimeLabel(a) : window.fmt12 ? window.fmt12(a.start) : a.start}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {others.length > 0 && (() => {
            const _crewShare = async (fmt) => {
              const crewNames = [myName || "Me"];
              const avs = [{ initial: (myName || "M")[0].toUpperCase(), color: _presColor(myPid) }];
              const crewArtistIds = new Set(savedInLineup(state.saved));
              const overlapIds = new Set();
              for (const [pid, m] of others) {
                crewNames.push(m.name || "Friend");
                avs.push({ initial: (m.name || "F")[0].toUpperCase(), color: _presColor(pid) });
                for (const id of savedInLineup(m.artistIds)) {
                  crewArtistIds.add(id);
                  if ((state.saved || []).includes(id)) overlapIds.add(id);
                }
              }
              setMaking(fmt || "png");
              try { await window._shareCrewCollage?.({ crewNames, avatars: avs, crewArtistIds: [...crewArtistIds], overlapIds: [...overlapIds], format: fmt, totemUrl }); }
              catch { window.plurskyToast?.("Couldn't make it. Try again.", { error: true }); }
              finally { setMaking(null); }
            };
            return (
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button onClick={() => _crewShare()} disabled={!!making} style={{
                  flex: 1, minHeight: 44, padding: "11px", opacity: making ? 0.6 : 1,
                  background: "var(--signal)", color: "var(--on-signal)",
                  border: "none", borderRadius: "var(--rad-sm)", cursor: "pointer",
                  fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.4, fontWeight: 700,
                }}>{making === "png" ? "MAKING IT…" : "📸 SHARE OUR WEEKEND"}</button>
                <button onClick={() => _crewShare("gif")} disabled={!!making} style={{
                  minHeight: 44, padding: "11px 14px", opacity: making ? 0.6 : 1,
                  background: "var(--signal)", color: "var(--on-signal)",
                  border: "none", borderRadius: "var(--rad-sm)", cursor: "pointer",
                  fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.4, fontWeight: 700,
                }}>{making === "gif" ? "MAKING IT…" : "🎬 GIF"}</button>
              </div>
            );
          })()}
          {others.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
              {others.map(([pid, m]) => (
                <button key={pid} onClick={() => window._shareCrewComparison?.(myName, state, m.name || "Friend", m.artistIds || [])} className="mono" style={{
                  minHeight: 44, padding: "8px 11px", background: "rgba(var(--signal-rgb),0.08)", color: "var(--ink)",
                  border: "1px solid rgba(var(--signal-rgb),0.15)", borderRadius: "var(--rad-sm)", cursor: "pointer",
                  fontSize: 9, letterSpacing: 1.2, fontWeight: 700, textAlign: "left",
                }}>⚔️ SHOWDOWN VS {(m.name || "FRIEND").toUpperCase()}</button>
              ))}
            </div>
          )}
          <CrewChat code={code} myPid={myPid} myName={myName} />
        </div>
      )}
    </div>
  );
}

// ── Live Presence — track users at stages during festival ─────────
// Unlike the crew-scoped friend presence above, this is a festival-wide
// anonymous headcount per stage. Any Plursky user at the festival gets
// counted; the UI shows "47 HERE NOW" on the stage detail screen.
// No DB table needed — pure Supabase Realtime presence channels.
let _stagePresChannel = null;
let _currentPresenceStage = null;

// Opt-in (15-feature program #2): the headcount only counts me while I'm
// sharing my stage with my crew. It used to join anyone the live-mode GPS
// placed near a stage, without asking.
function _crewShareActive() {
  try {
    const s = JSON.parse(localStorage.getItem("plursky_share_state") || "null");
    return !!(s && s.active && (!s.expiresAt || s.expiresAt > Date.now()));
  } catch { return false; }
}
// The headcount follows the stage I declared to my crew, never a GPS fix:
// sbPresenceJoin/Update call this, and sbPresenceLeave (Stop) leaves.
function _syncStageHeadcount() {
  const sid = _myLoc && _myLoc.stageId;
  if (sid) joinStagePresence(sid); else leaveStagePresence();
}
// One channel per festival and crew: my crew's headcount, not everyone's.
function _stagePresChannelName(stageId) {
  const crew = _presChannelName();
  return crew ? `stage:${crew}:${stageId}` : null;
}
function joinStagePresence(stageId) {
  // Re-checked on every call: a share that stopped or expired never joins.
  if (!_sb || !stageId || !_crewShareActive()) { leaveStagePresence(); return; }
  const chName = _stagePresChannelName(stageId);
  if (!chName) { leaveStagePresence(); return; }
  if (_currentPresenceStage === chName) return;

  // Leave previous stage channel
  if (_stagePresChannel) {
    _stagePresChannel.unsubscribe();
    _stagePresChannel = null;
  }

  _currentPresenceStage = chName;
  const deviceId = localStorage.getItem("plursky-device-id") || (() => {
    const id = `anon_${Math.random().toString(36).slice(2, 8)}`;
    try { localStorage.setItem("plursky-device-id", id); } catch {}
    return id;
  })();

  _stagePresChannel = _sb.channel(chName, {
    config: { presence: { key: deviceId } },
  });

  _stagePresChannel.on("presence", { event: "sync" }, () => {
    const state = _stagePresChannel.presenceState();
    const count = Object.keys(state).length;
    window.dispatchEvent(new CustomEvent("plursky-presence", { detail: { stageId, count } }));
  });

  _stagePresChannel.subscribe(async (status) => {
    if (status === "SUBSCRIBED") {
      await _stagePresChannel.track({ stage: stageId, joined: Date.now() });
    }
  });
}

function leaveStagePresence() {
  if (_stagePresChannel) {
    _stagePresChannel.unsubscribe();
    _stagePresChannel = null;
  }
  _currentPresenceStage = null;
}

// ── Moment media backup (Supabase Storage; private bucket 'moment-media') ──
// Mirrors IndexedDB photo/video blobs to Storage under {auth_uid}/{photoId} so
// Memories survive device loss / reinstall. Metadata already syncs via
// user_data; this is the heavy blob layer (Plus-gated + manual + wifi-only in
// the UI). Bucket + per-user RLS are provisioned in the Supabase dashboard.
const _MEDIA_BUCKET = "moment-media";
const _cloudMissing = new Set(); // photoIds confirmed absent in cloud — skip refetch storms

async function sbUploadMomentMedia(photoId, blob) {
  if (!_sb || !photoId || !blob) return false;
  try {
    const user = await sbGetUser();
    if (!user) return false;
    const { error } = await _sb.storage.from(_MEDIA_BUCKET)
      .upload(`${user.id}/${photoId}`, blob, { upsert: true, contentType: blob.type || "application/octet-stream" });
    if (error) { console.warn("[backup] upload failed:", photoId, error.message); return false; }
    _cloudMissing.delete(photoId);
    return true;
  } catch (e) { console.warn("[backup] upload error:", e?.message); return false; }
}

// "The backup does not have it" and "we could not ask the backup" are
// different answers, and only the first one is permanent. The old code
// collapsed both into `return null`, and then CACHED that null in
// _cloudMissing for the life of the tab — so one 500, one dropped request or
// one expired token rendered that photo as "Missing" forever, on a device
// whose backup still held it. A rejection propagates instead: the media hook
// reads a throw as OFFLINE, which is retryable and auto-retries on "online".
function _cloudSaysAbsent(error) {
  if (!error) return false;
  const code = error.status ?? error.statusCode ?? error.originalError?.status;
  if (code != null && String(code) === "404") return true;
  // supabase-js surfaces storage 404s as a message before it surfaces a code.
  return /not[_\s-]?found|no such (?:file|object|key)/i.test(
    `${error.message || ""} ${error.error || ""}`);
}

async function sbDownloadMomentMedia(photoId) {
  if (!_sb || !photoId || _cloudMissing.has(photoId)) return null;
  const user = await sbGetUser();   // a throw here is "could not ask", not "gone"
  if (!user) return null;           // signed out: there is no backup to ask
  const { data, error } = await _sb.storage.from(_MEDIA_BUCKET).download(`${user.id}/${photoId}`);
  if (error) {
    if (!_cloudSaysAbsent(error)) throw error;   // transient — do NOT remember it
    _cloudMissing.add(photoId);
    return null;
  }
  if (!data) { _cloudMissing.add(photoId); return null; }
  return data; // Blob
}

Object.assign(window, {
  sbUploadMomentMedia, sbDownloadMomentMedia,
  AccountCard, sbSignInWithSpotify, sbSignInWithApple, sbDeleteAccount, sbSignOut, sbGetUser, sbPush, sbPull, sbUseCloudState, sbMergeCloud, sbOnAuthChange,
  sbNoteSavedChange, sbMarkSaved, sbMarkRemoved, sbPushMoments, sbMarkMomentsRemoved, _accountMoments, _stillTheirs, sbPageLeaving: () => _leaving,
  sbGetArtistSaveCounts,
  sbPresenceJoin, sbPresenceUpdate, sbPresenceLeave, sbPresenceRefresh, sbOnPresenceChange,
  sbGetMyPresId, sbGetPresSnap,
  sbBroadcastRally, sbClearRally, sbOnRally,
  FriendsCard, CrewCard,
  sbGetOrCreateGroupCode, sbGroupJoin, sbGroupLeave, sbGroupUpdate, crewSavedLine, useCrewMembers, sbCrewJoined, sbCrewJoin, sbCrewLeave, sbCrewSendCode, sbBeaconNote, useCrewMembership,
  sbCrewFetchMessages, sbCrewSendMessage, sbCrewSubscribeMessages,
  sbCrewReportMessage, sbGetBlockedPids, sbIsBlocked, sbBlockPid, sbUnblockPid,
  sbDMRoomCode, sbDMThread, sbDMSend, sbDMId, sbDMReady,
  sbOutboxList, sbOutboxDrain, sbOutboxInit,
  sbGenerateShareToken, sbLiveShareStart, sbLiveShareUpdate, sbLiveShareStop, sbLiveShareFetch,
  joinStagePresence, leaveStagePresence,
});

// Cloud → device restore of Memories metadata (lifted out of the sync
// callback in build 39 so the multi-scan regression can run the real merge).
// ADD-ONLY: a moment id the device already has is never replaced, so a stale
// cloud copy cannot undo a scan's tags, a manual pick or an Unknown. Moments
// the cloud has and the device does not (a wiped or new phone) come back.
// `removed` (tombstones) keeps a moment deleted on any device from coming back.
function _mergeCloudMoments(localIn, cloudMoments, removed) {
  const gone = removed && typeof removed === "object" ? removed : {};
  const local = { ...(localIn && typeof localIn === "object" ? localIn : {}) };
  let added = 0;
  // Ids across EVERY night: a moment the device re-filed to another night
  // (retag, a later scan) must not come back from the cloud's older copy as
  // a duplicate in its old night. The per-night check before build 39 let it.
  const haveIds = new Set();
  for (const arr of Object.values(local)) if (Array.isArray(arr)) for (const m of arr) if (m && m.id) haveIds.add(m.id);
  for (const night of Object.keys(cloudMoments || {})) {
    const localArr = Array.isArray(local[night]) ? local[night] : [];
    const restored = (Array.isArray(cloudMoments[night]) ? cloudMoments[night] : []).filter(m => m && m.id && !haveIds.has(m.id) && !gone[m.id]);
    for (const m of restored) haveIds.add(m.id);
    if (restored.length) { local[night] = [...localArr, ...restored]; added += restored.length; }
  }
  return { local, added };
}
