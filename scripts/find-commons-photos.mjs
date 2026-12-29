#!/usr/bin/env node
// Commons photo pipeline: finds an openly licensed portrait for every artist
// in the catalog and adds it to the reviewed photo ledger, at scale.
//
// WHERE A PHOTO MAY COME FROM. Only Wikimedia Commons, through the artist's
// own Wikidata item (its "image" statement, P18), under a license the ledger
// already admits (scripts/lib/artist-photo-ledger.mjs). Nothing is scraped
// from search results, socials, Spotify or press pages: Spotify art stays the
// 24 h, connected-user path in chrome.jsx and never enters the ledger.
//
// HOW A PHOTO IS TIED TO THE RIGHT PERSON. A wrong face is worse than
// initials, so a match has to clear every rule, or the artist keeps initials:
//   1. the Wikidata item's English label has the SAME artist key as the
//      billing (data/artist-key.js), not a fuzzy match. An alias counts only
//      for a key of 4+ characters ("Q" is an alias of Quincy Jones, "SJ" of
//      Super Junior; neither is that act);
//   2. the item is a musical act: a human (P31 Q5) with a music occupation
//      (DJ, musician, singer, rapper, producer...), or a musical group. A
//      music-database id alone is not enough: an emperor, an architect and
//      an orchestra hall all carry MusicBrainz ids (the Nov 2026 catalog
//      run's spot check), and a fictional character can be a "singer";
//   3. exactly ONE search result clears 1 and 2. Two is ambiguous: skipped;
//   4. it has an image, the Commons file's license maps onto the ledger's
//      allow-list, and its author credit fits the 32-character credit line;
//   5. the Commons file page carries no permission, deletion or dispute flag
//      (commonsFlag below): an open deletion request, "no permission since",
//      a copyright-violation or no-source/no-license tag, or a crop extracted
//      from a file Commons has deleted. The license field can read clean while
//      the page says the file is going away (#419, Nov 2026: Gallant, R3hab,
//      Fujii Kaze, KATSEYE; Evan Giia was dropped by ruling, not by a flag). --recheck drops any ledger row whose
//      file has picked up a flag since, hand-reviewed rows included;
//   6. the file is a picture of the act, not a logo or an icon, by Commons' own
//      record of it (notPortrait below): a Logos/Icons/Wordmarks category, a
//      file name that says logo/icon, or a description that IS one ("Logo for
//      …", "… Logo", "App icon from …"). Dec 2026: the Nov 11 run had imported
//      logos as the portraits of Adventure Club, Binary Finary and DJ Mandy
//      (a TopRadio app icon); a Vision face scan of all 1,196 rows found them;
//   7. the picture is good: the original is big enough for an artist page and
//      nobody has turned the file down (scripts/lib/photo-quality.mjs).
// Each row records the Wikidata item it came from, so any match can be
// re-checked by hand, and the run report lists every skip and its reason.
//
// The sandbox that writes most of this repo's code cannot reach Wikimedia,
// so this runs in GitHub Actions (.github/workflows/commons-photos.yml).
//
// Usage:
//   node scripts/find-commons-photos.mjs --all            every registry artist
//   node scripts/find-commons-photos.mjs --festival <id>  one festival module
//   --limit N       first N artists only      --dry-run   report, write nothing
//   --recheck       re-hold every pipeline row to the current match rules
//   --catalog       every artist with a page and no photo, matched in bulk: one
//                   Wikidata Query Service pass finds the candidate items, then
//                   the same rules apply. Also records each matched act's own
//                   Spotify artist id (Wikidata P1902, CC0) in
//                   data/artist-photos/spotify-ids.json for the web pages.
//   --names <file>  find again the artists listed in a run report's rows
//   --width N       thumbnail width (960)     --report <path.json>
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import '../data/artist-key.js';
import { validatePhoto } from './lib/artist-photo-ledger.mjs';
import { WIDTH, isRejected, bigEnough, toWebp } from './lib/photo-quality.mjs';

const { artistKey } = globalThis.PlurskyArtistKey;
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const LEDGER = join(ROOT, 'data/artist-photos/ledger.json');
// Generic, per Wikimedia's User-Agent policy (a name and what it does).
// COMMONS_UA names the operator instead, which raises the limit from 10 to 200 requests a minute (then pass --gap 350).
const UA = process.env.COMMONS_UA || 'ArtistPhotoLedgerBot/1.0 (openly licensed artist portraits; low rate)';

// Music databases: an item with one of these is a musical act.
// P434 MusicBrainz artist, P1953 Discogs artist, P1902 Spotify artist,
// P2850 Apple Music artist, P3192 Last.fm.
export const MUSIC_IDS = ['P434', 'P1953', 'P1902', 'P2850', 'P3192', 'P1728', 'P2722', 'P3040', 'P3283', 'P2373'];
// Or the item says what it is: a music occupation (DJ, musician, record
// producer, singer, composer, singer-songwriter, rapper) or a musical group.
// (+ songwriter, vocalist)
export const MUSIC_OCC = ['Q130857', 'Q639669', 'Q183945', 'Q177220', 'Q36834', 'Q488205', 'Q2252262', 'Q855091', 'Q753110', 'Q2643890'];
// musical group, musical ensemble, rock band, musical duo, girl group, boy band
export const MUSIC_GROUP = ['Q215380', 'Q2088357', 'Q5741069', 'Q9212979', 'Q641066', 'Q216337'];
// Or the item's own English description says it is a musical act ("British DJ
// and record producer", "American indie pop band"). Wikidata types many acts
// as a "musical project", a pseudonym or a human with no occupation, so the
// description catches what the type lists miss. Anything that describes a
// work, a place, an organisation or a fictional character never counts.
export const MUSIC_DESC = /\b(dj|disc jockey|musician|singer|rapper|record producer|music producer|songwriter|composer|vocalist|drummer|guitarist|bassist|pianist|keyboardist|band|musical (duo|trio|group|act|project|ensemble)|(girl|boy|pop|rock|idol|vocal|hip[- ]hop|electronic|music) (group|duo|trio)|duo|trio)\b/i;
export const NOT_ACT_DESC = /\b(fictional|character|album|song|single|ep by|film|series|episode|venue|hall|festival|record label|label|building|club|street|town|city|village|river|company|brand|software|video game|genre|instrument|family name|given name|surname|comedy)\b/i;
// Items a person found to be the wrong face. Never used, whatever the rules
// say (data/artist-photos/hold.json).
const HOLD_FILE = join(ROOT, 'data/artist-photos/hold.json');
export const loadHold = () => { try { return new Set(JSON.parse(readFileSync(HOLD_FILE, 'utf8')).wikidata || []); } catch { return new Set(); } };
// Billings whose name belongs to a better-known act: no face is picked for them.
export const loadHoldKeys = () => { try { return new Set(JSON.parse(readFileSync(HOLD_FILE, 'utf8')).keys || []); } catch { return new Set(); } };
const HUMAN = 'Q5';

// Commons LicenseShortName → ledger license id. Anything else is skipped.
const LICENSE_MAP = new Map([
  ['CC0', 'CC0-1.0'], ['CC0 1.0', 'CC0-1.0'],
  ['CC BY 2.0', 'CC-BY-2.0'], ['CC BY 3.0', 'CC-BY-3.0'], ['CC BY 4.0', 'CC-BY-4.0'],
  ['CC BY-SA 2.0', 'CC-BY-SA-2.0'], ['CC BY-SA 3.0', 'CC-BY-SA-3.0'], ['CC BY-SA 4.0', 'CC-BY-SA-4.0'],
  ['CC BY-SA 3.0 DE', 'CC-BY-SA-3.0-DE'],
  ['Public domain', 'Public-Domain'],
]);
const LICENSE_URL = {
  'CC0-1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'CC-BY-2.0': 'https://creativecommons.org/licenses/by/2.0/',
  'CC-BY-3.0': 'https://creativecommons.org/licenses/by/3.0/',
  'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC-BY-SA-2.0': 'https://creativecommons.org/licenses/by-sa/2.0/',
  'CC-BY-SA-3.0': 'https://creativecommons.org/licenses/by-sa/3.0/',
  'CC-BY-SA-4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
  'CC-BY-SA-3.0-DE': 'https://creativecommons.org/licenses/by-sa/3.0/de/',
  'Public-Domain': 'https://creativecommons.org/publicdomain/mark/1.0/',
};
export function mapLicense(shortName) {
  const k = String(shortName || '').replace(/\s+/g, ' ').trim().replace(/\bde$/i, 'DE');
  const id = LICENSE_MAP.get(k);
  return id ? { license: id, licenseUrl: LICENSE_URL[id] } : null;
}

// Rule 5. A Commons file page's own flags, read from its templates and
// categories (the API's prop=templates|categories). Templates are what an
// editor places; the categories they add are the fallback. Returns
// { reason, detail } for a flagged page, null for a clean one. Matched against
// the live pages of the five #419 files (Nov 2026), not guessed.
const FLAG_TEMPLATES = [
  [/^Template:(Delete|Deletion template tag|Speedy ?delete|SD|Speedydelete)$/i, 'commons-deletion-request'],
  [/^Template:(No permission since|Permission pending|OTRS pending|Wait for permission)$/i, 'commons-missing-permission'],
  [/^Template:(Copyvio|Copyright violation|Dw no source since|Derivative work)$/i, 'commons-copyright-dispute'],
  [/^Template:(Disputed|Dispute|Disputed license|License dispute)$/i, 'commons-copyright-dispute'],
  [/^Template:(No source since|No license since|No license|No source)$/i, 'commons-no-source-or-license'],
  [/^Template:Extracted from deleted$/i, 'commons-source-deleted'],
];
const FLAG_CATEGORIES = [
  [/^Category:Deletion requests\b|^Category:Candidates for speedy deletion|^Category:Other speedy deletions/i, 'commons-deletion-request'],
  [/^Category:(All )?Media missing permission|^Category:Items with OTRS permission pending|^Category:Items with VRT permission pending/i, 'commons-missing-permission'],
  [/^Category:(Copyright violations|Possible copyright violations|Disputed|Media with disputed)/i, 'commons-copyright-dispute'],
  [/^Category:(All )?Media without a (source|license)|^Category:Images without (source|license)/i, 'commons-no-source-or-license'],
  // NOT "Files with broken file links": that category only says the page links
  // a missing file, which can be a deleted copy made FROM it (Gesaffelstein's
  // crop) or a stray link (Evan Giia's "TestPhoto2.jpg"). A deleted SOURCE is
  // the "Extracted from deleted" template above.
];
// Rule 6, from the three live pages above (Dec 2026), not guessed. Every test
// is ANCHORED to a label, never a word anywhere in a sentence: "performing
// below the logo of the festival", "beside a logo for the venue" (Instinct's
// #784 review), a venue or band called Icon, and a file named "… in front of
// the logo at EDC 2019" are photos and stay.
// A word heuristic never converges (Instinct, third #784 review: "there is
// always another way to write a caption"), so its matches are HEURISTIC: they
// refuse a NEW import (a missed photo is cheap) but --recheck only REPORTS them
// for review and never removes an existing row or file on one. Commons' own
// Logos category is Commons' classification, not a heuristic. See recheckAction.
const LABEL = '(logo|logotype|wordmark|app icon|favicon)';
// A file name that IS a label: starts "Logo …" or ends "… Logo" (a trailing
// date or number allowed: "Binary Finary Logo 2013-11-13 09-10").
const LEADING_LABEL = new RegExp(`^\\s*(the\\s+)?(official\\s+)?${LABEL}\\b`, 'i');
const TERMINAL_LABEL = new RegExp(`^(.*?)\\b${LABEL}([\\s_-]*[\\d.:-]+)*\\s*\\.?\\s*$`, 'i');
// A terminal "… logo" is a label only when what precedes it is a NAME, not a
// sentence: "Binary Finary Logo 2013-11-13" yes; "DJ behind the festival logo",
// "Skrillex under the festival logo 2019", "Artist beside the venue logo." no
// (Instinct's second #784 review). Any article, preposition or performance
// verb before the label makes it a sentence about a photo.
const SENTENCE_WORD = /\b(the|a|an|this|their|his|her|its|behind|under|beneath|below|above|beside|besides|next|near|in|into|inside|front|on|onto|at|over|with|by|before|after|during|from|of|for|to|around|against|across|performing|performs|posing|poses|playing|plays|live|onstage|stage|crowd|dj'?ing|spinning)\b/i;
function terminalLabel(s, maxWords) {
  const m = TERMINAL_LABEL.exec(s);
  if (!m) return false;
  const prefix = m[1].trim();
  if (SENTENCE_WORD.test(prefix)) return false;
  return !maxWords || s.trim().split(/\s+/).length <= maxWords;
}
// A leading "Logo …" is a label only when the rest names whose logo it is:
// "Logo For Montreal Dubstep Duo Adventure Club", "App icon from TopRadio",
// "Official logo of Some Act". "The logo above the stage as Skrillex plays"
// is a sentence about a photo.
const LEADING_OWNER = /^\s*(?:for|of|from)\b/i;
function leadingLabel(s) {
  const m = LEADING_LABEL.exec(s);
  if (!m) return false;
  let rest = s.slice(m[0].length).trim();
  if (!rest) return true;
  if (LEADING_OWNER.test(rest)) rest = rest.replace(LEADING_OWNER, '').trim();
  return !SENTENCE_WORD.test(rest);
}
const NOT_PORTRAIT_TITLE = { test: s => leadingLabel(s) || terminalLabel(s) };
// A category that is ABOUT logos: "Logos of Montreal", "Logos of musical groups
// from Canada", "App icons", "Icons of …"; not "Icon (band)", not "Iconic venues".
const NOT_PORTRAIT_CATEGORY = /^Category:(SVG |PNG )?(Logos|Logotypes|Wordmarks|App icons)\b|^Category:Icons of\b/i;
// A description that IS a label: leading ("Logo For Montreal Dubstep Duo
// Adventure Club", "App icon from TopRadio"), or a short label ending in one
// ("Binary Finary Logo"). "Icon" alone is a compliment, so only "app icon".
const NOT_PORTRAIT_DESC = { test: leadingLabel };
export function notPortrait(page) {
  if (!page) return null;
  const file = (page.title || '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ');
  // Commons' own Logos category FIRST: it is a fact, and a mixed signal (a
  // logo-like file name too) must drop, not hide behind the heuristic
  // (Instinct's fourth #784 review and Codex P2 on 9f98f106f).
  for (const c of page.categories || []) if (NOT_PORTRAIT_CATEGORY.test(c.title)) return { reason: 'commons-not-a-portrait', detail: c.title };
  if (NOT_PORTRAIT_TITLE.test(file)) return { reason: 'commons-not-a-portrait', detail: page.title, heuristic: true };
  const d = page.description || '';
  if (d && (NOT_PORTRAIT_DESC.test(d) || terminalLabel(d, 5))) return { reason: 'commons-not-a-portrait', detail: d.slice(0, 80), heuristic: true };
  return null;
}
// Nobody on Commons has checked the uploader's licence claim yet. Most hold (Dec
// 2026: 20 of 23, read off each source video), so it stops a new pick but only
// asks for a look at a photo already in use: open the source, read its licence.
const UNREVIEWED = /^Category:(License review needed|YouTube review needed|Flickr (images|review) needed)$/i;
export function commonsFlag(page) {
  if (!page) return null;
  if (page.missing !== undefined) return { reason: 'commons-file-missing', detail: page.title || '' };
  for (const t of page.templates || []) for (const [re, reason] of FLAG_TEMPLATES) if (re.test(t.title)) return { reason, detail: t.title };
  for (const c of page.categories || []) for (const [re, reason] of FLAG_CATEGORIES) if (re.test(c.title)) return { reason, detail: c.title };
  const odd = notPortrait(page), unreviewed = (page.categories || []).find(c => UNREVIEWED.test(c.title));
  return odd || (unreviewed ? { reason: 'commons-licence-unreviewed', detail: unreviewed.title, heuristic: true } : null);
}
// What --recheck may do with an existing row's flag. Commons' own status (a
// deletion request, a missing file or permission, its own Logos category) is a
// fact and drops the row; a file-name or caption match is a heuristic, a lead
// for a person, never a removal (Instinct's ruling on #784).
export function recheckAction(flag) {
  if (!flag) return 'keep';
  return flag.heuristic ? 'review' : 'drop';
}
// The recheck's Commons pass, pure so the gate can drive it: every Commons row
// whose page was fetched lands in dropped (removed) or review (reported only).
export function partitionCommonsRows(commonsRows, pageFor, dropped = [], review = []) {
  for (const r of commonsRows) {
    const page = pageFor(r);
    if (!page) continue;   // not fetched: leave it, report nothing
    const flag = commonsFlag(page), action = recheckAction(flag);
    if (action === 'keep' || dropped.some(d => d.asset === r.asset)) continue;
    const row = { artist: r.artist, wikidata: r.wikidata || null, reason: flag.reason, flag: flag.detail, asset: r.asset, reviewedBy: r.reviewedBy || null };
    (action === 'drop' ? dropped : review).push(row);   // review rows are reported, never written or unlinked
  }
  return { dropped, review };
}
// Why a recheck drops a pipeline row by its Wikidata item, or null. The name and
// occupation rules stand in for a person looking, so a photo chosen by eye is
// held only to the hold list (and, below, to Commons' own status).
export function ruleDrop(r, e, hold) {
  if (hold.has(r.wikidata)) return 'held';
  if (/^Commons pipeline: chosen by eye/.test(r.reviewedBy || '')) return null;
  return !namesBilling(r.artist, e) ? 'no-item' : !isMusicAct(e) ? 'no-music-item' : null;
}
// The ledger a recheck writes, and the files it unlinks: ONLY dropped rows.
// A pipeline row dropped by rules 1-2 goes; a hand-reviewed row goes only on
// Commons' own status. Nothing in review is ever removed.
export function recheckRemovals(ledger, dropped) {
  const gone = new Set(dropped.map(d => d.asset));
  const flaggedAssets = new Set(dropped.filter(d => /^commons-/.test(d.reason)).map(d => d.asset));
  const keep = r => !gone.has(r.asset) || (!/^Commons pipeline/.test(r.reviewedBy || '') && !flaggedAssets.has(r.asset));
  return { ledger: ledger.filter(keep), unlink: ledger.filter(r => !keep(r)).map(r => r.asset) };
}
// Templates and categories for up to 50 file titles per request, following
// the API's continuation (one busy page can spill the 500-row limit).
export async function flagPages(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    let cont = {};
    for (let n = 0; n < 20; n++) {
      const j = await api(COMMONS, { action: 'query', titles: titles.slice(i, i + 50).join('|'), prop: 'templates|categories|imageinfo', iiprop: 'extmetadata', iiextmetadatafilter: 'ImageDescription', iiextmetadatalanguage: 'en', tllimit: 'max', cllimit: 'max', ...cont });
      const norm = new Map((j.query?.normalized || []).map(x => [x.to, x.from]));
      for (const p of Object.values(j.query?.pages || {})) {
        const key = (norm.get(p.title) || p.title).replace(/^File:/, '').replace(/_/g, ' ');
        const have = out.get(key) || { title: p.title, templates: [], categories: [] };
        if (p.missing !== undefined) have.missing = '';
        have.templates.push(...(p.templates || [])); have.categories.push(...(p.categories || []));
        const d = p.imageinfo?.[0]?.extmetadata?.ImageDescription?.value;
        if (typeof d === 'string' && !have.description) have.description = d.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        out.set(key, have);
      }
      if (!j.continue) break;
      const { continue: _c, ...rest } = j.continue; cont = { ...rest, continue: j.continue.continue };
    }
  }
  return out;
}
const fileTitleOf = sourceUrl => { const m = /\/wiki\/File:(.+)$/.exec(sourceUrl || ''); return m ? decodeURIComponent(m[1]).replace(/_/g, ' ') : null; };

// Commons "Artist" is HTML ("<a href=...>Jane Doe</a>"). Text only, one line,
// and it must fit the 32-character credit line or the photo is skipped:
// a credit is never invented or cut mid-name.
export function cleanAuthor(html) {
  const text = String(html || '')
    .replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ').replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text || /^unknown/i.test(text)) return null;
  if (text.length <= 32) return text;
  // "Jane Doe (talk)" or "Jane Doe, Flickr" — the name before the aside.
  const head = text.split(/\s[(\[]|,\s|\sfrom\s/)[0].trim();
  return head && head.length <= 32 ? head : null;
}

const claimIds = (ent, p) => ((ent.claims || {})[p] || [])
  .filter(c => c.rank !== 'deprecated' && c.mainsnak && c.mainsnak.snaktype === 'value')
  .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'))
  .map(c => c.mainsnak.datavalue.value);
// Wikidata keeps a name spelled the same in every language once, under "mul", with no English
// label at all (Dua Lipa, Dec 2026). Reading English alone called every such act unnamed.
const label = ent => ent.labels?.en?.value || ent.labels?.mul?.value || '';
const aliases = ent => Object.values(ent.aliases || {}).flat().map(a => a.value);
const describe = ent => (ent.descriptions && ent.descriptions.en && ent.descriptions.en.value) || '';

// Rule 1 for one item.
export function namesBilling(billing, ent) {
  const key = artistKey(billing);
  if (artistKey(label(ent)) === key) return true;
  // "O.A.R. (band)": a label's own disambiguation does not change the name.
  if (artistKey(label(ent).replace(/\s*\([^)]*\)\s*$/, '')) === key) return true;
  // An alias of three letters or more (P!nk, Djo, FKJ). One or two letters
  // ("Q", "SJ") name too many things to stand for anyone.
  return key.replace(/-/g, '').length >= 3 && aliases(ent).some(n => artistKey(n) === key);
}
// Rule 2 for one item.
export function isMusicAct(ent) {
  const qids = p => claimIds(ent, p).map(v => v && v.id).filter(Boolean);
  const kinds = qids('P31');
  if (kinds.some(q => MUSIC_GROUP.includes(q))) return true;
  if (kinds.includes(HUMAN) && qids('P106').some(q => MUSIC_OCC.includes(q))) return true;
  const d = describe(ent);
  return MUSIC_DESC.test(d) && !NOT_ACT_DESC.test(d);
}

// The match rule (1-3 above), pure so the gate can test it.
export function pickEntity(billing, entities, hold = new Set()) {
  const named = entities.filter(e => e && !e.missing && !hold.has(e.id) && namesBilling(billing, e));
  if (!named.length) return { entity: null, reason: 'no-item' };
  const ok = named.filter(isMusicAct);
  if (ok.length !== 1) return { entity: null, reason: ok.length ? 'ambiguous' : 'no-music-item' };
  const image = claimIds(ok[0], 'P18')[0];
  return image ? { entity: ok[0], image } : { entity: null, reason: 'no-image', qid: ok[0].id };
}

// Rule 2b. The item must have been around when the act was billed. A namesake
// who died, a band that split or one that formed after the billing is someone
// else. firstYear is the act's earliest billing on Plursky; no date, no opinion.
const yearOf = (ent, p) => { const m = /^\+?(\d{4})-/.exec(claimIds(ent, p)[0]?.time || ''); return m ? +m[1] : null; };
export function wrongEra(ent, firstYear) {
  if (!firstYear) return null;
  const died = yearOf(ent, 'P570'), split = yearOf(ent, 'P576'), born = yearOf(ent, 'P569'), formed = yearOf(ent, 'P571');
  if (died && died < firstYear) return 'died ' + died;
  if (split && split < firstYear) return 'split ' + split;
  if (born && born > firstYear - 10) return 'born ' + born;
  if (formed && formed > firstYear + 1) return 'formed ' + formed;
  return null;
}
export function firstBilledYear(billings) {
  const ys = (billings || []).map(b => +(/-((?:19|20)\d\d)(?![0-9])/.exec(String(b).replace(/^([^:]+).*$/, '$1')) || [])[1]).filter(Boolean);
  return ys.length ? Math.min(...ys) : null;
}
// The act's one Spotify artist id on its item, or null when it lists several.
export function spotifyIdOf(ent) {
  const ids = [...new Set(claimIds(ent, 'P1902'))].filter(v => /^[A-Za-z0-9]{22}$/.test(v));
  return ids.length === 1 ? ids[0] : null;
}
// Labels are matched as printed, so ask for the printed name, its aliases and
// its title case ("JHONY CHIEF" is filed as "Jhony Chief").
export function nameForms(a) {
  const title = s => s.toLowerCase().replace(/(^|[\s\-(.])(\p{L})/gu, (m, x, y) => x + y.toUpperCase());
  return [...new Set([a.name, ...(a.aliases || [])].flatMap(n => [n, title(n)]))];
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Wikimedia rate limits (2026): a client without contact details in its
// User-Agent gets 10 requests a minute. Every Wikimedia request goes through
// here, one at a time, at least GAP ms apart, honouring Retry-After.
let GAP = 6500, nextAt = 0;
export async function wmFetch(url) {
  let last = '';
  for (let i = 0; i < 6; i++) {
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    nextAt = Date.now() + GAP;
    const res = await fetch(url, { headers: { 'User-Agent': UA } }).catch(e => { last = 'network: ' + e.message; return null; });
    if (res && res.ok) return res;
    let backoff = 5000 * 2 ** i;
    if (res) {
      last = res.status + ' ' + (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
      const ra = +res.headers.get('retry-after');
      if (ra > 0) backoff = Math.max(backoff, ra * 1000);
      if (res.status !== 429 && res.status < 500) break;
    }
    nextAt = Date.now() + backoff;
  }
  throw new Error('request failed (' + last + '): ' + url.slice(0, 120));
}
export async function api(base, params) {
  let url = base + '?' + new URLSearchParams({ format: 'json', maxlag: '20', ...params });
  // maxlag: the servers ask bots to pause while replication is behind. Reads
  // here use 20 s, since Wikidata's lag often sits near 10 s for long spells.
  // Wikidata often lags for minutes, so wait it out (up to ~10 minutes).
  for (let i = 0; i < 40; i++) {
    const j = await (await wmFetch(url)).json();
    if (!j.error || j.error.code !== 'maxlag') return j;
    // The Wikidata QUERY SERVICE running behind (an hour, Dec 22 2026) is counted as lag so that
    // editing bots pause. These are reads and never touch it: ask again without maxlag, same pace.
    if (j.error.type === 'wikibase-queryservice') { url = base + '?' + new URLSearchParams({ format: 'json', ...params }); continue; }
    if (i % 6 === 0) console.log(`maxlag: ${j.error.lag ?? '?'} s behind, waiting`);
    nextAt = Date.now() + 15000;
  }
  throw new Error('maxlag persisted: ' + url.slice(0, 120));
}
const WD = 'https://www.wikidata.org/w/api.php';
export const COMMONS = 'https://commons.wikimedia.org/w/api.php';

const WDQS = 'https://query.wikidata.org/sparql';
// Candidate items for many names at once: anything with a music database id
// whose English (or every-language) label or alias is the name. Only names
// with a candidate that has an image or a Spotify id go on to be fetched.
async function catalogCandidates(artists) {
  const forms = new Map();
  for (const a of artists) for (const n of nameForms(a)) if (!/["\\\n]/.test(n)) forms.set(n, [...(forms.get(n) || []), a.key]);
  const names = [...forms.keys()], found = new Map(), useful = new Set();
  for (let i = 0; i < names.length; i += 200) {
    const values = names.slice(i, i + 200).flatMap(n => [JSON.stringify(n) + '@en', JSON.stringify(n) + '@mul']).join(' ');
    const query = `SELECT DISTINCT ?n ?i ?img ?sp WHERE { VALUES ?n { ${values} } ?i rdfs:label|skos:altLabel ?n . `
      + 'FILTER(EXISTS{?i wdt:P434 []} || EXISTS{?i wdt:P1902 []} || EXISTS{?i wdt:P1953 []} || EXISTS{?i wdt:P2850 []}) '
      + 'OPTIONAL{?i wdt:P18 ?img} OPTIONAL{?i wdt:P1902 ?sp} }';
    let j = null;
    for (let t = 0; t < 5 && !j; t++) {
      const res = await fetch(WDQS, { method: 'POST', body: new URLSearchParams({ query }), headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' } }).catch(() => null);
      if (res?.ok) j = await res.json().catch(() => null);
      if (!j) await sleep(1000 * Math.max(10 * (t + 1), +(res?.headers.get('retry-after')) || 0));
    }
    if (!j) throw new Error('Wikidata Query Service did not answer');
    for (const b of j.results.bindings) for (const key of forms.get(b.n.value) || []) {
      const id = b.i.value.split('/').pop();
      found.set(key, new Set([...(found.get(key) || []), id]));
      if (b.img || b.sp) useful.add(key);
    }
    await sleep(500);
  }
  return new Map([...found].filter(([k]) => useful.has(k)).map(([k, v]) => [k, [...v]]));
}

function loadArtists(args) {
  if (args.names) {
    // A run report's rows (e.g. recheck.json): find these artists again.
    const rows = JSON.parse(readFileSync(join(ROOT, args.names), 'utf8')).rows || [];
    return [...new Set(rows.map(r => r.artist))].map(name => ({ key: artistKey(name), name }));
  }
  if (args.festival) {
    globalThis.window = globalThis.window || globalThis;
    window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
    const file = join(ROOT, 'data/festivals', args.festival + '.js');
    // eslint-disable-next-line no-new-func
    new Function(readFileSync(file, 'utf8'))();
    const f = window.PLURSKY_FESTIVALS[args.festival];
    return [...new Set(f.artists.map(a => a.name))].map(name => ({ key: artistKey(name), name }));
  }
  const reg = JSON.parse(readFileSync(join(ROOT, 'data/artists/registry.json'), 'utf8'));
  const paged = args.catalog ? new Set(readdirSync(join(ROOT, 'artists'))) : null;
  return reg.filter(r => r.kind === 'performer' && (!paged || paged.has(r.key)))
    .map(r => ({ key: r.key, name: r.name, aliases: r.aliases || [], firstYear: firstBilledYear(r.billings) }));
}

export function parseArgs(argv) {
  const a = { width: WIDTH };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === '--all') a.all = true;
    else if (v === '--catalog') a.catalog = a.all = true;
    else if (v === '--dry-run') a.dry = true;
    else if (v === '--festival') a.festival = argv[++i];
    else if (v === '--limit') a.limit = +argv[++i];
    else if (v === '--offset') a.offset = +argv[++i];
    else if (v === '--gap') a.gap = +argv[++i];
    else if (v === '--width') a.width = +argv[++i];
    else if (v === '--report') a.report = argv[++i];
    else if (v === '--recheck') a.recheck = true;
    else if (v === '--names') a.names = argv[++i];
    // An unknown flag is an error, never ignored: "--dry" for "--dry-run" once
    // started a recheck that would have WRITTEN the ledger (Dec 2026).
    else throw new Error('unknown option ' + v + ' (see the usage at the top of this file)');
  }
  if (!a.all && !a.festival && !a.recheck && !a.names) throw new Error('pass --all, --catalog, --festival <id>, --names <report.json> or --recheck');
  return a;
}

// --recheck: hold every pipeline row already in the ledger to the current
// rules 1 and 2, by its recorded Wikidata item, and drop (row and asset) any
// that no longer clears them. Hand-reviewed rows are never touched, and a row
// chosen by eye goes only if its item is on the hold list.
async function recheck(args) {
  const ledger = JSON.parse(readFileSync(LEDGER, 'utf8'));
  const pipeline = ledger.filter(r => /^Commons pipeline/.test(r.reviewedBy || '') && r.wikidata);
  if (args.gap) GAP = args.gap;
  const ents = new Map(), ids = [...new Set(pipeline.map(r => r.wikidata))];
  for (let i = 0; i < ids.length; i += 50) {
    const j = await api(WD, { action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props: 'labels|aliases|claims|descriptions', languages: 'en|mul' });
    for (const [id, e] of Object.entries(j.entities || {})) ents.set(id, e);
  }
  const dropped = [], review = [], kept = [], hold = loadHold();
  for (const r of pipeline) {
    const e = ents.get(r.wikidata);
    if (!e || e.missing === '') continue;   // not fetched: leave it, report nothing
    kept.push({ artist: r.artist, wikidata: r.wikidata, description: describe(e) });
    const reason = ruleDrop(r, e, hold);
    if (reason) dropped.push({ artist: r.artist, wikidata: r.wikidata, reason, asset: r.asset, description: describe(e) });
  }
  // Rule 5 holds for every Commons row, hand-reviewed ones too: a deletion
  // request or a missing permission is the file's status, not a matching call.
  const commonsRows = ledger.filter(r => r.source === 'commons' && fileTitleOf(r.sourceUrl));
  const flags = await flagPages([...new Set(commonsRows.map(r => fileTitleOf(r.sourceUrl)))].map(t => 'File:' + t));
  partitionCommonsRows(commonsRows, r => flags.get(fileTitleOf(r.sourceUrl)), dropped, review);
  if (!args.dry) {
    const out = recheckRemovals(ledger, dropped);
    writeFileSync(LEDGER, JSON.stringify(out.ledger, null, 2) + '\n');
    for (const a of out.unlink) { try { unlinkSync(join(ROOT, a)); } catch {} }
  }
  const report = { ranAt: new Date().toISOString(), scope: 'recheck', checked: pipeline.length, commonsChecked: commonsRows.length,
    commonsUnread: commonsRows.filter(r => !flags.get(fileTitleOf(r.sourceUrl))).map(r => r.artist), dropped: dropped.length,
    byReason: dropped.reduce((m, d) => (m[d.reason] = (m[d.reason] || 0) + 1, m), {}), rows: dropped,
    // Heuristic matches on rows already in the ledger: a person looks, nothing is removed.
    review,
    // Every row's item description, so a person can look the faces over.
    kept: kept.filter(k => !dropped.some(d => d.wikidata === k.wikidata && d.artist === k.artist)) };
  if (args.report) { mkdirSync(dirname(join(ROOT, args.report)), { recursive: true }); writeFileSync(join(ROOT, args.report), JSON.stringify(report, null, 1) + '\n'); }
  console.log(`[commons] recheck: ${report.checked} pipeline rows, ${report.commonsChecked} Commons pages (${report.commonsUnread.length} not read), dropped ${report.dropped} ${JSON.stringify(report.byReason)}, ${review.length} for review (not removed)`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.recheck) return recheck(args);
  const ledger = JSON.parse(readFileSync(LEDGER, 'utf8'));
  const have = new Set(ledger.map(r => artistKey(r.artist)));
  // Slice the stable source order first, so --offset means the same artists
  // however many photos earlier chunks added to the ledger.
  const all = loadArtists(args);
  const from = args.offset || 0, to = args.limit ? from + args.limit : all.length;
  let artists = all.slice(from, to).filter(a => !have.has(a.key));
  // A billing that names several acts never gets one face.
  artists = artists.filter(a => !/\sb[23]b\s|\s[x×]\s|\spresents\s|\svs\.?\s/i.test(a.name));
  const heldKeys = loadHoldKeys();
  artists = artists.filter(a => !heldKeys.has(a.key));
  if (args.gap) GAP = args.gap;
  const skips = {}, added = [], hold = loadHold();
  const skip = (a, reason, extra = {}) => { (skips[reason] ||= []).push({ artist: a.name, ...extra }); };

  // 1. Search each billing (the API has no batch search). ~5 requests/s.
  const cands = args.catalog ? await catalogCandidates(artists) : new Map();
  for (const a of args.catalog ? [] : artists) {
    const j = await api(WD, { action: 'wbsearchentities', search: a.name, language: 'en', uselang: 'en', type: 'item', limit: '7' });
    cands.set(a.key, (j.search || []).map(s => s.id));
  }
  // 2. Fetch every candidate item, 50 per request.
  const ids = [...new Set([...cands.values()].flat())], ents = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const j = await api(WD, { action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props: 'labels|aliases|claims|descriptions', languages: 'en|mul' });
    for (const [id, e] of Object.entries(j.entities || {})) ents.set(id, e);
  }
  // 3. Apply the match rule.
  const matched = [], spotify = [];
  for (const a of artists) {
    const r = pickEntity(a.name, (cands.get(a.key) || []).map(id => ents.get(id)), hold);
    const ent = r.entity || (r.qid && ents.get(r.qid)), era = ent && wrongEra(ent, a.firstYear);
    if (era) { skip(a, 'wrong-era', { wikidata: ent.id, era, firstBilled: a.firstYear }); continue; }
    const sid = args.catalog && ent && spotifyIdOf(ent);
    if (sid) spotify.push({ key: a.key, artist: a.name, spotifyId: sid, wikidata: ent.id, description: describe(ent) });
    if (!r.entity) { skip(a, r.reason, r.qid ? { wikidata: r.qid } : {}); continue; }
    matched.push({ a, qid: r.entity.id, file: r.image, description: describe(r.entity) });
  }
  // 4. Read each file's license and author from Commons, 50 per request.
  const info = new Map();
  for (let i = 0; i < matched.length; i += 50) {
    const titles = matched.slice(i, i + 50).map(m => 'File:' + m.file);
    const j = await api(COMMONS, { action: 'query', titles: titles.join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: String(args.width) });
    const norm = new Map((j.query?.normalized || []).map(n => [n.to, n.from]));
    for (const p of Object.values(j.query?.pages || {})) info.set((norm.get(p.title) || p.title).replace(/^File:/, ''), p);
  }
  const flags = await flagPages(matched.map(m => 'File:' + m.file));
  const imgDir = join(ROOT, 'artist-photos'), descs = new Map();
  mkdirSync(imgDir, { recursive: true });
  for (const m of matched) {
    const page = info.get(m.file) || info.get(m.file.replace(/_/g, ' '));
    const ii = page && page.imageinfo && page.imageinfo[0];
    if (!ii || !ii.thumburl) { skip(m.a, 'no-file', { wikidata: m.qid }); continue; }
    if (!/^image\/(jpeg|png|webp|tiff)$/.test(ii.mime || '')) { skip(m.a, 'not-a-photo', { wikidata: m.qid, mime: ii.mime }); continue; }
    if (isRejected(page.title) || !bigEnough(ii.width, ii.height)) { skip(m.a, 'not-good-enough', { wikidata: m.qid }); continue; }
    const fp = flags.get(m.file.replace(/_/g, ' ')) || flags.get(page.title.replace(/^File:/, ''));
    if (!fp) { skip(m.a, 'commons-flags-unread', { wikidata: m.qid }); continue; }
    const flag = commonsFlag(fp);
    if (flag) { skip(m.a, flag.reason, { wikidata: m.qid, flag: flag.detail }); continue; }
    const md = ii.extmetadata || {};
    const lic = mapLicense(md.LicenseShortName?.value);
    if (!lic) { skip(m.a, 'license-not-admitted', { wikidata: m.qid, license: md.LicenseShortName?.value || null }); continue; }
    const author = cleanAuthor(md.Artist?.value);
    if (!author) { skip(m.a, 'no-usable-credit', { wikidata: m.qid }); continue; }
    const sourceUrl = 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(page.title.replace(/^File:/, '').replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%28/g, '(').replace(/%29/g, ')');
    const asset = 'artist-photos/' + m.a.key + '.webp';
    if (args.dry) { added.push({ artist: m.a.name, wikidata: m.qid, license: lic.license, author, sourceUrl, description: m.description }); continue; }
    const res = await wmFetch(ii.thumburl).catch(() => null);
    if (!res) { skip(m.a, 'download-failed', { wikidata: m.qid }); continue; }
    const tmp = join(imgDir, '.' + m.a.key + '.src');
    writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
    try { toWebp(tmp, join(ROOT, asset), ii.thumbwidth, ii.thumbheight); }
    catch { skip(m.a, 'convert-failed', { wikidata: m.qid }); continue; }
    const bytes = readFileSync(join(ROOT, asset));
    const row = {
      artist: m.a.name, author, source: 'commons', ...lic, sourceUrl,
      reviewedBy: 'Commons pipeline: Wikidata match', reviewedAt: new Date().toISOString(),
      allowExport: false, asset, sha256: createHash('sha256').update(bytes).digest('hex'),
      changes: `Wikimedia ${args.width}px thumbnail, converted to WebP. Display may crop and overlay.`,
      wikidata: m.qid,
      // A whole-catalog photo is not bundled into the iOS app (scripts/build.mjs).
      ...(args.catalog ? { online: true } : {}),
    };
    // The ledger's own check, one row at a time: a name or credit it refuses
    // costs that photo, never the whole run's work.
    try { validatePhoto(row, ROOT); } catch (e) {
      try { unlinkSync(join(ROOT, asset)); } catch {}
      skip(m.a, 'ledger-refused', { wikidata: m.qid, why: e.message }); continue;
    }
    added.push(row);
    descs.set(m.a.name, m.description);
  }
  if (!args.dry) writeFileSync(LEDGER, JSON.stringify([...ledger, ...added], null, 2) + '\n');
  if (args.catalog && !args.dry) {
    const file = join(ROOT, 'data/artist-photos/spotify-ids.json');
    const ids = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    for (const s of spotify) ids[s.key] = { id: s.spotifyId, wikidata: s.wikidata };
    writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(ids).sort(([x], [y]) => (x < y ? -1 : 1))), null, 1) + '\n');
  }
  const report = {
    ranAt: new Date().toISOString(), scope: args.festival || (args.catalog ? 'catalog' : 'registry'), width: args.width,
    total: all.length, offset: from, nextOffset: to < all.length ? to : null,
    considered: artists.length, added: added.length,
    skipped: Object.fromEntries(Object.entries(skips).map(([k, v]) => [k, v.length])),
    addedRows: added.map(r => ({ artist: r.artist, wikidata: r.wikidata, license: r.license, author: r.author, description: r.description || descs.get(r.artist) || '' })),
    // A catalog run skips thousands for want of any item: the count is enough.
    skips: args.catalog ? Object.fromEntries(Object.entries(skips).filter(([k]) => k !== 'no-item')) : skips,
    ...(args.catalog ? { spotify } : {}),
  };
  if (args.report) { mkdirSync(dirname(join(ROOT, args.report)), { recursive: true }); writeFileSync(join(ROOT, args.report), JSON.stringify(report, null, 1) + '\n'); }
  console.log(`[commons] considered ${report.considered}, added ${report.added}, skipped ${JSON.stringify(report.skipped)}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(e => { console.error(e); process.exit(1); });
}
