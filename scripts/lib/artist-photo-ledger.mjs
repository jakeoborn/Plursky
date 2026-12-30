import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
// Runtime keys are artist keys (data/artist-key.js, the function the app's
// lookup calls), so "Tiësto" and "TIËSTO" are one row, and a set-tag billing
// finds its artist's photo. Ledger rows themselves are unchanged.
import '../../data/artist-key.js';
import { webpSize } from './photo-quality.mjs';
const { artistKey } = globalThis.PlurskyArtistKey;
// CC-BY-SA-3.0-DE (the German port of 3.0) admitted 2026-10-12 by Jake's delegated f13 ruling
// (Chuckie, Electric Love 2013 portraits); the credit names the port.
const licenses = new Set(['CC0-1.0', 'Public-Domain', 'CC-BY-4.0', 'CC-BY-3.0', 'CC-BY-2.0', 'CC-BY-SA-4.0', 'CC-BY-SA-3.0', 'CC-BY-SA-3.0-DE', 'CC-BY-SA-2.0', 'Press-Grant']);
const cleanText = v => typeof v === 'string' && !!v.trim() && !/[<>\u0000-\u001f]/.test(v);
const https = v => { try { return new URL(v).protocol === 'https:'; } catch { return false; } };
// A press grant is either published on the granting party's press page (preferred: the page is
// the receipt) or given by email. This ledger ships publicly, so an email grant is documented by
// who granted it (organisation/role, never a person's address), when, the quoted permission and
// the SHA-256 of the archived message, which stays in private storage.
const noAddress = v => cleanText(v) && !/@/.test(v);
function validateGrant(rec, fail) {
  if (rec.license !== 'Press-Grant' || !cleanText(rec.grantText)) fail('explicit press grant required');
  const type = rec.grantType ?? 'press-page';
  if (type === 'press-page') {
    if (!https(rec.grantUrl)) fail('explicit press grant required');
    return;
  }
  if (type !== 'email') fail('grant type not permitted');
  if (rec.grantUrl !== undefined) fail('email grant with a press page should be recorded as press-page');
  if (!noAddress(rec.grantFrom) || !noAddress(rec.grantText)) fail('email grant needs an organisation/role and quoted text, without email addresses');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(rec.grantDate || '') && Date.parse(rec.grantDate + 'T00:00:00Z');
  if (!Number.isFinite(day) || day > Date.parse(rec.reviewedAt)) fail('email grant date required, on or before review');
  if (!/^[a-f0-9]{64}$/.test(rec.grantEvidenceSha256 || '')) fail('email grant needs the archived message hash');
}
// An official publication (Dec 20 2026 kickoff, item 2): a photo the artist,
// their label or their management published on their own page, recorded per
// photo: who published it and in what role, the page, the exact original
// asset, when it was read, and what it is shown as. NOT a promoter, a booking
// agency, a general publisher, a platform avatar, a repost or a bare image
// URL: the role is a closed list, platforms are refused by host, and the
// page must be a page, not the image itself. Display only: allowExport stays
// false (checked for every source below).
// Instinct's rulings, Dec 20: the publishing page is NOT a license grant, so an
// official row carries no license or licenseUrl at all; a label or management
// role needs the page's own words showing that relationship (roleEvidence,
// below:
// "a company that also books qualifies only where the source shows it manages
// that artist"); the credit names the photographer when the source does, and
// otherwise names the publisher as the SOURCE, never as the photographer.
const OFFICIAL_ROLES = new Set(['artist', 'label', 'management']);
const PLATFORM_HOST = /(^|\.)(instagram\.com|cdninstagram\.com|facebook\.com|fbcdn\.net|threads\.net|tiktok\.com|twitter\.com|x\.com|twimg\.com|soundcloud\.com|sndcdn\.com|spotify\.com|scdn\.co|link\.me|linktr\.ee|youtube\.com|youtu\.be|ytimg\.com|bandcamp\.com|bcbits\.com|mixcloud\.com|beatport\.com|music\.apple\.com|mzstatic\.com|reddit\.com|redd\.it|pinterest\.com|dropbox\.com|drive\.google\.com|googleusercontent\.com)$/i;
const GRANT_FIELDS = ['grantType', 'grantUrl', 'grantText', 'grantFrom', 'grantDate', 'grantEvidenceSha256'];
// Instinct, Dec 20 (2nd ruling): a FIRST-PARTY page proves a label or management
// role when it labels a roster as the company's managed artists / the label's
// own artists and places this artist in it, or (label) a release page names
// the artist and identifies the label on that release. Review records the
// three together: { url, label, entry }. A generic roster, an isolated
// heading ("Management"), the company's own name, or a booking listing is not
// enough. None of this proves reuse rights; it only proves who published.
// Instinct, #785 hold (Dec 21): the parser cannot yet tell who manages whom ("Managed by
// Test Artist" from Red Light Management reads as a management claim), so for this
// release a role is shown ONLY by a known neutral roster heading over an exact roster
// entry. Any other wording (a relationship phrase, a negation, a service offer, a bio
// line, the company's own name, a bare "Management") is refused and goes to review.
const ROSTER_HEADING = {
  management: new Set(['artists we manage', 'management roster', 'our management roster', 'management clients', 'our management clients', 'managed artists']),
  label: new Set(['label roster', 'our label roster', 'label artists', 'our label artists', 'artists on the label', 'label family', 'our label family']),
};
const fold = x => String(x).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// The page itself, never the image: a source page whose path is an image file, or the
// asset's own address with another query, is the asset (Instinct, #785 review).
const IMAGE_PATH = /\.(jpe?g|png|gif|webp|avif|heic|heif|svg|bmp|tiff?)$/i;
const sameResource = (a, b) => a.origin === b.origin && a.pathname.replace(/\/+$/, '') === b.pathname.replace(/\/+$/, '');
const host = u => new URL(u).hostname.replace(/^www\./, '');
function validateRoleEvidence(rec, fail) {
  const ev = rec.roleEvidence, bad = why => fail('role evidence: ' + why);
  if (!ev || typeof ev !== 'object') bad("a label or management role needs the page's own words showing it ({ url, label, entry })");
  if (!https(ev.url) || host(ev.url) !== host(rec.sourceUrl)) bad('the url must be a first-party page, on the publishing site');
  if (IMAGE_PATH.test(new URL(ev.url).pathname)) bad('the url must be a page, not an image file');
  if (!noAddress(ev.label) || !noAddress(ev.entry)) bad('label and entry are quoted text');
  if (!ROSTER_HEADING[rec.publisherRole].has(fold(ev.label))) bad('the label must be a known neutral roster heading ("Artists we manage", "Label roster"); any other wording goes to review until the parser can tell who manages whom');
  // The WHOLE roster entry is the artist, under the app's own key (case, accents and set
  // tags folded), never a part of it (Instinct, #785 hold): "AC/DC" is not evidence for
  // "AC", nor "Tyler, The Creator" for "Tyler", and an entry that combines names or adds a
  // title ("Night Drive — Test Artist") goes to review for a separately verified entry.
  if (artistKey(ev.entry) !== artistKey(rec.artist)) bad('the entry must be the whole roster entry for this artist: a combined name, a title or a longer name goes to review');
}
function validateOfficial(rec, fail) {
  if (rec.license !== undefined || rec.licenseUrl !== undefined) fail('an official publication carries no license: the page is not a grant');
  if (!OFFICIAL_ROLES.has(rec.publisherRole)) fail('official publisher must be the artist, their label or their management');
  if (!noAddress(rec.publisher) || rec.publisher.length > 32) fail('official publisher name required (32 characters, the credit line)');
  if (rec.photographer !== undefined && !noAddress(rec.photographer)) fail('photographer, when named, is a name');
  if (rec.author !== (rec.photographer ?? rec.publisher)) fail('credit: the named photographer, else the publisher (shown as the source)');
  if (!https(rec.assetUrl)) fail('official source needs the exact original asset URL');
  const page = new URL(rec.sourceUrl), img = new URL(rec.assetUrl);
  if (img.href === page.href) fail('a bare image URL is not a publishing page');
  if (sameResource(page, img) || IMAGE_PATH.test(page.pathname)) fail('a bare image URL is not a publishing page: the source must be the page that publishes it');
  if (PLATFORM_HOST.test(page.hostname) || PLATFORM_HOST.test(img.hostname)) fail('platform content is not an official publication');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(rec.retrievedAt || '') && Date.parse(rec.retrievedAt + 'T00:00:00Z');
  if (!Number.isFinite(day) || day > Date.parse(rec.reviewedAt)) fail('retrieval date required, on or before review');
  if (rec.displayUse !== 'artist-portrait') fail('display use must be artist-portrait');
  if (GRANT_FIELDS.some(k => rec[k] !== undefined)) fail('an official publication is not a press grant');
  // Last, so a platform page or a bare URL is refused for that reason first.
  if (rec.publisherRole !== 'artist') validateRoleEvidence(rec, fail);
  else if (rec.roleEvidence !== undefined) fail("role evidence: the artist's own site needs none");
}
export function validatePhoto(rec, root) {
  const fail = reason => { throw new Error(`Artist photo: ${reason}`); };
  if (!rec || !cleanText(rec.artist) || !cleanText(rec.author)) fail('artist/author required');
  // The credit prints on one line under the hero; 32 characters fits 320px with margin.
  if (rec.author.length > 32) fail('author credit longer than 32 characters');
  if (!['commons', 'press-kit', 'official'].includes(rec.source)) fail('source not permitted');
  if (!https(rec.sourceUrl) || (rec.source !== 'official' && (!licenses.has(rec.license) || !https(rec.licenseUrl)))) fail('license/source evidence required');
  if (!cleanText(rec.reviewedBy) || !/^\d{4}-\d{2}-\d{2}T/.test(rec.reviewedAt || '') || !Number.isFinite(Date.parse(rec.reviewedAt))) fail('review receipt required');
  if (rec.source === 'commons' && new URL(rec.sourceUrl).hostname !== 'commons.wikimedia.org') fail('Commons source mismatch');
  if (rec.source === 'commons' && rec.license === 'Press-Grant') fail('Commons license mismatch');
  if (rec.source === 'press-kit') validateGrant(rec, fail);
  if (rec.source === 'official') validateOfficial(rec, fail);
  else if (['publisher', 'publisherRole', 'roleEvidence', 'photographer', 'assetUrl', 'displayUse'].some(k => rec[k] !== undefined)) fail('only an official source carries official-publication fields');
  if (rec.source === 'press-kit' && /instagram\.com|spotify\.com/.test(new URL(rec.sourceUrl).hostname)) fail('platform content is not a press grant');
  // The measured face box: [x, y, w, h] as fractions of the image, then the image's aspect.
  if (rec.face !== undefined) {
    const f = rec.face;
    if (!Array.isArray(f) || f.length !== 5 || !f.every(Number.isFinite) || f[0] < 0 || f[1] < 0 || !(f[2] > 0) || !(f[3] > 0) || f[0] + f[2] > 1.001 || f[1] + f[3] > 1.001 || !(f[4] > 0.2 && f[4] < 5)) fail('face box must be [x, y, w, h, aspect] inside the image');
  }
  if (rec.allowExport !== false) fail('exports remain separately gated');
  if (!/^artist-photos\/[a-z0-9][a-z0-9_-]*\.(webp|png|jpg)$/.test(rec.asset || '')) fail('local asset required');
  const base = resolve(root, 'artist-photos') + sep, file = resolve(root, rec.asset);
  if (!file.startsWith(base)) fail('asset escaped directory');
  const bytes = readFileSync(file);
  if (bytes.length > 1500000) fail('asset exceeds 1.5MB');
  if (!/^[a-f0-9]{64}$/.test(rec.sha256 || '') || createHash('sha256').update(bytes).digest('hex') !== rec.sha256) fail('asset hash mismatch');
  return { ...rec, url: './' + rec.asset };
}
export function validateLedger(records, root) {
  if (!Array.isArray(records)) throw new Error('Artist photo ledger must be an array');
  const out = {}, names = new Set();
  for (const rec of records) {
    const row = validatePhoto(rec, root), key = artistKey(row.artist);
    if (names.has(key)) throw new Error('Duplicate artist photo: ' + key);
    names.add(key); out[key] = row;
  }
  return out;
}
// data/artist-photos/small.json: photos a person found too weak to show big. They
// stay as 160 px squares for the small circles in lists, and nowhere else.
export function smallPhotos(rows, ledger, root) {
  const out = {};
  for (const r of rows) {
    const key = artistKey(r.artist), fail = why => { throw new Error(`Small artist photo ${r.artist}: ${why}`); };
    if (ledger[key]) fail('has a good photo, so the small one must go');
    if (out[key]) fail('twice');
    if (!cleanText(r.author) || !licenses.has(r.license) || !https(r.licenseUrl) || !https(r.sourceUrl)) fail('license/source evidence required');
    if (r.asset !== `artist-photos/small/${key}.webp`) fail(`file must be artist-photos/small/${key}.webp`);
    const size = webpSize(readFileSync(resolve(root, r.asset)));
    if (size[0] !== 160 || size[1] !== 160) fail('must be 160 by 160, never a size that could be shown big');
    out[key] = r;
  }
  return out;
}
