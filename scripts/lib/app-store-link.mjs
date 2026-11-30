// App Store links on the public website carry an App Store Connect campaign,
// so Analytics → Acquisition → Campaigns shows which pages send installs.
//   pt = Plursky's provider token. Jake pasted the generated campaign link
//        https://apps.apple.com/app/apple-store/id6768888507?pt=128699342&ct=Plursky&mt=8
//        in the terminal on 2026-11-30.
//   ct = the page type (and the festival id on festival pages). Artist pages
//        get web-artist in a follow-up PR (all 6,278 pages regenerate).
//        Apple's limit is 40 characters; a longer token throws instead of
//        being cut, because two cut tokens could merge two campaigns.
// The QR code (app-qr.svg, hash-pinned) keeps the plain URL: changing it means
// a new decoded file and a new approval.
export const APP_STORE_URL = 'https://apps.apple.com/us/app/plursky-live/id6768888507';
export const APP_STORE_PT = '128699342';
export const CT_RE = /^[a-z0-9-]{1,40}$/;

// The URL for an HTML attribute or an innerHTML string (& written as &amp;).
export function appStoreHref(ct) {
  if (!CT_RE.test(ct)) throw new Error(`App Store campaign token "${ct}" must be 1-40 of a-z 0-9 -`);
  return `${APP_STORE_URL}?pt=${APP_STORE_PT}&amp;ct=${ct}&amp;mt=8`;
}
export const festivalCt = (id) => `web-fest-${id}`;
