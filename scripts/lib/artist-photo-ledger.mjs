import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
// Runtime keys are artist keys (data/artist-key.js, the function the app's
// lookup calls), so "Tiësto" and "TIËSTO" are one row, and a set-tag billing
// finds its artist's photo. Ledger rows themselves are unchanged.
import '../../data/artist-key.js';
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
// Relationship PHRASES, not words a bio also uses: "with their original releases" and "managed
// to sell out" are not a role (the first live extractor run passed Telykast on the former).
const ROLE_WORD = {
  management: /\b(management|managers?|managed by|manages|we manage|under (our )?management)\b/i,
  label: /\b(labels?|imprint|signed (to|with)|released (on|by|via|through|under)|out (now )?(on|via))\b/i,
};
// Instinct, #785 review (Dec 21): the label must state the relationship AFFIRMATIVELY,
// as a relationship phrase or a role-specific roster heading. A negation ("we do not
// provide management"), an offer of services ("label services"), a booking or contact
// line is not a relationship: it is refused here and left for a person to review.
const NOT_AFFIRMATIVE = /n['’]t\b|\b(not|no|never|none|without|only|services?|offer(s|ed|ing)?|provid(e|es|ed|ing)|inquir(y|ies)|enquir(y|ies)|contact|submit|submissions?|demos?|book|booking|bookings|hire|available)\b/i;
const ROLE_PHRASE = {
  management: /\b(managed by|we manage|under (our )?management)\b/i,
  label: /\b(signed (to|with)|released (on|by|via|through|under)|out (now )?(on|via))\b/i,
};
// Words a role heading or relationship phrase is made of; anything else in the label
// names a subject (an act or a company) the claim is about.
const NEUTRAL_WORD = new Set(('a an the and of our we us is are all current official now out new on by via to with through under from ' +
  'signed release released releases manage managed manages management manager managers label labels imprint ' +
  'artist artists roster family client clients catalog catalogue discography').split(' '));
const ROSTER_NOUN = /\b(artists?|roster|family|clients?|releases?|catalog(ue)?|discography)\b/i;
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
  const own = ev.label.replace(new RegExp(rec.publisher.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' ');
  if (NOT_AFFIRMATIVE.test(own)) bad('the label must state the relationship affirmatively: a negation, an offer of services or a booking or contact line is left for review');
  if (!ROLE_WORD[rec.publisherRole].test(own)) bad('the label must say the role in its own words, not only in the company name');
  if (own.trim().split(/\s+/).length < 2) bad('an isolated heading is not a roster label');
  if (!ROLE_PHRASE[rec.publisherRole].test(own) && !ROSTER_NOUN.test(own)) bad('the label must be a relationship phrase or a role-specific roster heading');
  // The entry names THIS artist: one of its parts ("Night Drive — Test Artist") is the
  // artist under the app's own key (case, accents and set tags folded), never a longer
  // name that merely contains it ("Contest Artist Collective" is not "Test Artist").
  // The whole entry first, so a name with its own comma, slash or colon ("AC/DC",
  // "Tyler, The Creator") matches exactly; then its structured parts (Codex, #785).
  const key = artistKey(rec.artist);
  const parts = String(ev.entry).split(/\s+[—–-]\s+|\s*[|·•:\/,]\s*/).filter(p => p.trim());
  if (artistKey(ev.entry) !== key && !parts.some(p => artistKey(p) === key)) bad('the entry must name the artist: the full roster name or its key, not a longer name containing it');
  // The label's subject (Instinct, #785, Dec 21): a neutral heading ("Artists we manage")
  // speaks only through its exact roster entry, but a label that names an act binds the
  // claim to that act. Take out this artist's name, the publisher's full name and the
  // role and roster words: anything left names somebody else ("We manage Other Artist"
  // over a "Test Artist" entry), so it is not this artist's evidence and goes to review.
  const words = x => ` ${String(x).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$]+/g, ' ').trim()} `;
  let rest = words(ev.label).replace(words(rec.artist), ' ');
  // Only the publisher's FULL name stands for the publisher (Instinct, #785): a leading
  // word ("Red" of "Red Light Management") is not enough to identify it.
  rest = rest.split(words(rec.publisher)).join(' ');
  const other = rest.trim().split(/\s+/).filter(w => w && !NEUTRAL_WORD.has(w));
  if (other.length) bad(`the label names another subject ("${other.join(' ')}"): a claim about an act must be about this artist`);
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
