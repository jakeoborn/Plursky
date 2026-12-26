// supabase/functions/spotify-artist-image/index.ts
//
// An artist's Spotify photo for a listener who has not connected Spotify.
// The browser cannot hold Plursky's Spotify client secret, so this function
// takes an artist name, searches Spotify's catalog with the app's own
// client-credentials token, and returns the image URL of the artist whose
// name matches exactly (accents, case and punctuation folded). No fuzzy
// fallback: a near name is a different act, and initials beat a wrong face.
//
// The app shows the image from Spotify's CDN with a Spotify credit and keeps
// the URL 24 h, the same rule as images fetched with a listener's own token
// (SPOTIFY_IMAGE_TTL_MS in chrome.jsx). Nothing is stored here beyond a
// per-isolate memo of the same 24 h.
//
// Deploy:
//   supabase secrets set SPOTIFY_CLIENT_SECRET=...   (from the Spotify dashboard)
//   supabase functions deploy spotify-artist-image
// `verify_jwt = false` in supabase/config.toml, like proxy-setlist.

const CLIENT_ID = Deno.env.get("SPOTIFY_CLIENT_ID") || "2219c68606c54629a8799f467a996a81";
const DAY_MS = 24 * 60 * 60 * 1000;
const SOLE_PAGES = 3;

const EXACT_ORIGINS = new Set([
  "https://plursky.com",
  "https://www.plursky.com",
  "capacitor://localhost",
]);
const ORIGIN_PATTERNS = [/^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];
const allowed = (o: string | null) => !!o && (EXACT_ORIGINS.has(o) || ORIGIN_PATTERNS.some(re => re.test(o)));
const corsFor = (o: string | null) => ({
  "Access-Control-Allow-Origin": allowed(o) ? o! : "https://plursky.com",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
  "Vary": "Origin",
});

// Same folding as data/artist-key.js for the cases that matter to a match.
export function foldName(s: string): string {
  return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "");
}

// The secret is SPOTIFY_CLIENT_SECRET. A secret added by hand in the
// Supabase dashboard as "Client secret" (any case or spacing) works too, so
// a near-miss name does not leave every lineup on initials.
function spotifySecret(): string | undefined {
  const exact = Deno.env.get("SPOTIFY_CLIENT_SECRET");
  if (exact) return exact;
  const env = Deno.env.toObject();
  const k = Object.keys(env).find(n => ["spotifyclientsecret", "clientsecret"].includes(n.toLowerCase().replace(/[^a-z]/g, "")));
  return k ? env[k] : undefined;
}

let token: { value: string; until: number } | null = null;
async function appToken(secret: string): Promise<string> {
  if (token && Date.now() < token.until) return token.value;
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Authorization": "Basic " + btoa(`${CLIENT_ID}:${secret}`),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) throw new Error("token " + res.status);
  const j = await res.json();
  token = { value: j.access_token, until: Date.now() + (Number(j.expires_in) - 60) * 1000 };
  return token.value;
}

const memo = new Map<string, { at: number; body: Record<string, unknown> }>();

Deno.serve(async (req) => {
  const cors = corsFor(req.headers.get("Origin"));
  const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", ...extra } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);

  const secret = spotifySecret();
  if (!secret) return json({ error: "not_configured" }, 503);

  const params = new URL(req.url).searchParams;
  const name = (params.get("name") || "").trim().slice(0, 120);
  // `sole=1`: the caller also needs to know that nobody else has this name.
  const sole = params.get("sole") === "1";
  const nameKey = foldName(name), key = nameKey + (sole ? "|sole" : "");
  if (!nameKey) return json({ error: "missing_name" }, 400);

  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < DAY_MS) return json(hit.body, 200, { "Cache-Control": "public, max-age=86400" });

  try {
    const search = async (offset: number) => fetch("https://api.spotify.com/v1/search?" +
      new URLSearchParams({ q: name, type: "artist", limit: "10", offset: String(offset) }), { headers: { Authorization: "Bearer " + await appToken(secret) } });
    let res = await search(0);
    if (res.status === 401) { token = null; res = await search(0); }
    if (res.status === 429) return json({ error: "rate_limited" }, 429, { "Retry-After": res.headers.get("Retry-After") || "30" });
    if (!res.ok) return json({ error: "upstream_" + res.status }, 502);
    const first = (await res.json())?.artists;
    const items: any[] = first?.items || [];
    // Spotify ranks by relevance; the first exact-name artist with a photo.
    const exact = (list: any[]) => list.filter(a => a && foldName(a.name) === nameKey);
    const same = exact(items);
    const m = same.find(a => Array.isArray(a.images) && a.images.length);
    const img = m ? [...m.images].sort((a, b) => (a.width || 0) - (b.width || 0)).find(i => (i.width || 0) >= 300) || m.images[0] : null;
    // `only` says no other artist has this name, which the public artist pages
    // need: with a namesake about, the first one is a guess. Ten results do not
    // show that, so the next SOLE_PAGES pages are read too. A page that cannot be
    // read leaves the question open, so the answer is no, and is not remembered.
    let only = false, sure = true;
    if (sole && m && same.length === 1) {
      const offsets = Array.from({ length: SOLE_PAGES }, (_, i) => (i + 1) * 10).filter(o => o < Number(first?.total ?? Infinity));
      const more = await Promise.all(offsets.map(async o => {
        const r = await search(o).catch(() => null);
        return r?.ok ? ((await r.json().catch(() => null))?.artists?.items ?? null) : null;
      }));
      sure = more.every(Array.isArray);
      only = sure && !more.some(list => exact(list).some(a => a.id !== m.id));
    }
    const body = m && img
      ? { url: img.url, spotifyId: m.id, spotifyUrl: m.external_urls?.spotify || `https://open.spotify.com/artist/${m.id}`, ...(sole ? { only } : {}) }
      : { url: null };
    if (sure) memo.set(key, { at: Date.now(), body });
    return json(body, 200, { "Cache-Control": sure ? "public, max-age=86400" : "no-store" });
  } catch (err) {
    return json({ error: "upstream_failed", detail: String(err).slice(0, 120) }, 502);
  }
});
