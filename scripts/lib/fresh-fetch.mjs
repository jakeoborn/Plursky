// Organizer pages change under us: on 2026-12-15 thailand.edc.com flipped
// revised -> original -> revised set times within hours, and a cached fetch
// returned stale bytes. Every source read goes through freshFetch, so a CDN or
// proxy copy can never pass as the current page:
//   - Cache-Control/Pragma no-cache headers ask every cache to revalidate;
//   - a per-request query buster (_pf=<time+counter>) misses caches that ignore them.
// The buster is stripped back out of the URL the caller sees (r.url), so reports
// and sheets keep citing the clean official URL.

let n = 0;
export const BUSTER = "_pf";

export function bustUrl(url, token = `${Date.now().toString(36)}${(n++).toString(36)}`) {
  const u = new URL(url);
  u.searchParams.set(BUSTER, token);
  return u.toString();
}

export function cleanUrl(url) {
  const u = new URL(url);
  u.searchParams.delete(BUSTER);
  return u.toString();
}

export const FRESH_HEADERS = { "cache-control": "no-cache, no-store, max-age=0", pragma: "no-cache" };

export async function freshFetch(url, opts = {}) {
  const r = await fetch(bustUrl(url), { cache: "no-store", ...opts, headers: { ...FRESH_HEADERS, ...(opts.headers || {}) } });
  return { status: r.status, ok: r.ok, url: cleanUrl(r.url || url), text: () => r.text() };
}
