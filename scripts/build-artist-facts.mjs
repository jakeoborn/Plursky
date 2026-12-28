#!/usr/bin/env node
// Career facts for the artist pages: where an act is from, its first release,
// albums, labels it started and side projects (data/artists/facts.json).
//
//   node scripts/build-artist-facts.mjs --extract <dumps> --cache <dir>   (about 10 minutes)
//   node scripts/build-artist-facts.mjs --wikidata --cache <dir>
//   node scripts/build-artist-facts.mjs --build --cache <dir>
//
// <dumps> holds area, artist, event and release-group .tar.xz from one folder of
// https://data.metabrainz.org/pub/musicbrainz/data/json-dumps/ (check SHA256SUMS).
// Runs by hand, never in CI: the site is built from facts.json alone.
//
// Sources and rights. MusicBrainz core data and Wikidata are CC0 (public
// domain), so the facts may be stored and shown. MusicBrainz tags, genres,
// ratings and annotations are NOT (CC BY-NC-SA): this script never reads them.
//
// Whose facts they are matters more than having them. A name alone picks the
// wrong act too often ("Anna" is 80 artists), so a key gets facts only by:
//   reviewed   the Wikidata item a person reviewed for its photo or Spotify id
//              (data/artist-photos), through that item's MusicBrainz id;
//   festival   MusicBrainz credits exactly one artist of this name at the same
//              festival and year as one of the act's own billings here;
//   dance      exactly one artist of this name is on Beatport or Resident
//              Advisor, the act is billed mostly at dance festivals (or is
//              the only artist of its name), no namesake
//              is described as a dance act too, and neither its description nor
//              its first release points at someone else;
//   confirmed  a person checked it (data/artists/facts-overrides.json).
// The same file's `hold` lists keys a person found to have the wrong act. Billings held for a shared name (hold.json keys) and keys under review get none.
//
// Left out on purpose: birth dates, legal names, relatives and partners.
import { createReadStream, readFileSync, writeFileSync, existsSync, createWriteStream } from 'node:fs';
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import path from 'node:path';
import '../data/artist-key.js';

const { artistKey } = globalThis.PlurskyArtistKey;
const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const json = f => JSON.parse(readFileSync(f, 'utf8'));
const CACHE = arg('--cache') || '.artist-facts-cache', at = f => path.join(CACHE, f);
const careers = json('data/artists/careers.json'), KEYS = new Set(Object.keys(careers.artists));
KEYS.delete('x');   // where every name with no Latin letters folds
// Slurs and sexual crudeness that would read as Plursky's own words in a card or a clip. The name is left out, never altered.
const CRUDE = /cunt|\btits?\b|nigg|fagg|\brape|\bwhore|retard|\bpuss(y|ies)\b/i;
const hold = json('data/artist-photos/hold.json'), HELD_ITEMS = new Set(hold.wikidata), HELD_KEYS = new Set(hold.keys);
const overrides = json('data/artists/facts-overrides.json'), CONFIRMED = new Map(overrides.confirm.map(c => [c.key, c.mb])), WRONG = new Set(overrides.hold.map(h => h.key));
const UA = 'ArtistCareerFacts/1.0 (artist career facts; low rate)';

// The reviewed Wikidata item of each key.
const itemOf = {};
for (const r of json('data/artist-photos/ledger.json')) if (r.wikidata) itemOf[artistKey(r.artist)] = r.wikidata;
for (const [k, v] of Object.entries(json('data/artist-photos/spotify-ids.json'))) if (v.wikidata) itemOf[k] = v.wikidata;
for (const k of Object.keys(itemOf)) if (HELD_ITEMS.has(itemOf[k])) delete itemOf[k];
const ITEMS = new Set(Object.values(itemOf));

async function* dump(dir, name) {
  const p = spawn('sh', ['-c', 'xz -dc "$1" | tar xOf - "mbdump/$2"', 'sh', path.join(dir, `${name}.tar.xz`), name], { stdio: ['ignore', 'pipe', 'inherit'] });
  const done = new Promise((ok, no) => p.on('close', c => (c ? no(new Error(`${name}: exit ${c}`)) : ok())));
  for await (const l of readline.createInterface({ input: p.stdout, crlfDelay: Infinity })) yield JSON.parse(l);
  await done;
}
async function* rows(f) { for await (const l of readline.createInterface({ input: createReadStream(at(f)), crlfDelay: Infinity })) if (l) yield JSON.parse(l); }
const itemUrl = r => (r['target-type'] === 'url' && r.type === 'wikidata' ? r.url.resource.split('/').pop() : null);

async function extract(dir) {
  const only = arg('--only');
  const write = async (name, pick) => {
    if (only && only !== name) return;
    const o = createWriteStream(at(`${name}.ndjson`)); let n = 0, kept = 0;
    for await (const x of dump(dir, name)) { n++; const y = pick(x); if (y) { kept++; o.write(JSON.stringify(y) + '\n'); } }
    await new Promise(r => o.end(r));
    console.log(`${name}: kept ${kept} of ${n}`);
  };
  const seen = new Map();
  const ours = a => { if (!a) return false; if (!seen.has(a.id)) seen.set(a.id, KEYS.has(artistKey(a.name))); return seen.get(a.id); };
  await Promise.all([
    write('area', a => ({ id: a.id, n: a.name, t: a.type, iso: a['iso-3166-1-codes']?.[0],
      up: (a.relations || []).filter(r => r['target-type'] === 'area' && r.type === 'part of' && r.direction === 'backward' && !r.ended).map(r => r.area.id) })),
    write('event', e => {
      const act = (e.relations || []).filter(r => r['target-type'] === 'artist' && ours(r.artist)).map(r => [r.artist.id, artistKey(r.artist.name)]);
      return act.length && e['life-span']?.begin ? { n: e.name, d: e['life-span'].begin, act } : null;
    }),
    write('artist', a => {
      const rel = a.relations || [], wd = rel.map(itemUrl).filter(Boolean);
      if (!ours(a) && !wd.some(q => ITEMS.has(q))) return null;
      const to = t => rel.filter(r => r['target-type'] === t);
      return { id: a.id, n: a.name, k: artistKey(a.name), t: a.type, d: a.disambiguation, area: a.area?.id, from: a['begin-area']?.id, born: a['life-span']?.begin, wd,
        dance: to('url').some(r => /\/\/(www\.)?(beatport\.com|ra\.co|residentadvisor\.net)\//.test(r.url.resource)),
        labels: to('label').filter(r => r.type === 'label founder' || r.type === 'owner').map(r => [r.type, r.label.name, r.label.id]),
        acts: to('artist').filter(r => r.type === 'member of band' || r.type === 'is person' || r.type === 'collaboration' || r.type === 'subgroup')
          .map(r => [r.type, r.direction, r.artist.name, r.artist.id, r.artist.type, !!r.ended]) };
    }),
    write('release-group', g => {
      const cr = g['artist-credit'] || [];
      if (!cr.some(x => ours(x.artist))) return null;
      return { id: g.id, t: g.title, p: g['primary-type'], s: g['secondary-types'], d: g['first-release-date'], ref: [...new Set((g.relations || []).filter(r => r['target-type'] === 'url').map(r => r.type))], by: cr.map(x => x.artist?.id) };
    }),
  ]);
}

async function wikidata() {
  // Every reviewed item, and the item of each dance or festival-credited act, whose birthplace has to agree.
  const credited = new Set(); for await (const e of rows('event.ndjson')) for (const [id] of e.act) credited.add(id);
  const all = new Set(ITEMS); for await (const a of rows('artist.ndjson')) if (a.k !== 'x' && (a.dance || credited.has(a.id))) a.wd.forEach(q => all.add(q));
  const qs = [...all].filter(q => /^Q\d+$/.test(q)).sort(), out = {};
  for (let i = 0; i < qs.length; i += 400) {
    const query = `SELECT ?a ?p ?v ?l WHERE { VALUES ?a { ${qs.slice(i, i + 400).map(q => `wd:${q}`).join(' ')} } VALUES (?p ?t) { (wd:P434 wdt:P434) (wd:P19 wdt:P19) } ?a ?t ?v. OPTIONAL { ?v rdfs:label ?l. FILTER(LANG(?l) = "en") } }`;
    for (let n = 0; ; n++) {
      const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query }) });
      if (r.ok) {
        for (const b of (await r.json()).results.bindings) {
          const e = (out[b.a.value.split('/').pop()] ??= { mb: [], born: [] });
          if (b.p.value.endsWith('P434')) e.mb.push(b.v.value); else if (b.l) e.born.push(b.l.value);
        }
        break;
      }
      if (n === 5) throw new Error(`Wikidata answered ${r.status}`);
      await new Promise(s => setTimeout(s, 10000 * (n + 1)));
    }
  }
  writeFileSync(at('wikidata.json'), JSON.stringify(out));
  console.log(`wikidata: ${Object.keys(out).length} items`);
}

// A MusicBrainz event name that is one of our festivals.
const EVENT = {
  acl: /austin city limits/i, awakenings: /awakenings/i, 'beyond-wonderland-socal': /beyond wonderland(?!.*gorge)/i, bottlerock: /bottlerock/i, bumbershoot: /bumbershoot/i, coachella: /coachella/i,
  creamfields: /^creamfields\b/i, defqon1: /defqon/i, dwp: /djakarta warehouse/i, 'edc-lv': /(electric daisy|\bedc\b).*las vegas/i, 'edc-mexico': /(electric daisy|\bedc\b).*m[eé]xico/i, 'edc-orlando': /(electric daisy|\bedc\b).*orlando/i,
  'electric-forest': /electric forest/i, 'electric-love': /electric love/i, 'governors-ball': /governors ball/i, 'hard-summer': /hard summer/i, 'iii-points': /iii points/i, 'kappa-futurfestival': /futurfestival/i,
  'lightning-in-a-bottle': /lightning in a bottle/i, lollapalooza: /^lollapalooza\b(?!.*(argentina|chile|bra[sz]il|berlin|paris|stockholm|india))/i, 'lollapalooza-argentina': /lollapalooza.*argentina/i, 'lollapalooza-brasil': /lollapalooza.*bra[sz]il/i,
  'lollapalooza-chile': /lollapalooza.*chile/i, 'lost-lands': /lost lands/i, movement: /movement.*(detroit|festival)/i, 'nocturnal-wonderland': /nocturnal wonderland/i, 'outside-lands': /outside lands/i, parookaville: /parookaville/i, portola: /portola/i,
  'primavera-sound': /primavera sound(?!.*(porto|los angeles|s[aã]o paulo|santiago|buenos))/i, shambhala: /shambhala/i, sonar: /s[oó]nar\b(?!.*(lisboa|istanbul|hong|reykjav|s[aã]o))/i, summerfest: /summerfest/i, sziget: /sziget/i, 'time-warp': /time warp/i,
  tomorrowland: /^tomorrowland\b(?!.*(bra[sz]il|winter|thailand))/i, 'tomorrowland-brasil': /tomorrowland.*bra[sz]il/i, 'ultra-europe': /ultra europe/i, 'ultra-miami': /^ultra music festival/i, untold: /untold/i, 'world-club-dome': /world club dome/i,
};
// Festivals that bill rock, pop and rap beside dance acts, where a namesake is likelier.
const MIXED = new Set(['acl', 'bottlerock', 'bumbershoot', 'coachella', 'governors-ball', 'lollapalooza', 'lollapalooza-argentina', 'lollapalooza-brasil', 'lollapalooza-chile', 'lollapalooza-india', 'outside-lands', 'primavera-sound', 'sonar', 'suenos', 'summerfest', 'sziget', 'untold', 'feq', 'iii-points', 'portola', 'parookaville', 'lightning-in-a-bottle', 'electric-forest', 'medusa', 'world-club-dome']);
// MusicBrainz's one-line descriptions: a dance act's, and one that names another kind of act.
const DANCE_DESC = /\b(dj|producers?|disc jockey|dub ?step|(hard|tech|deep|electro|progressive|psy)?-? ?(techno|house|trance|style|core)|electronica?|electronic music|bass music|dnb|d&b|drum ?(&|and|n|'n'|‐|-)? ?bass|edm|garage|psytrance|gabber|frenchcore|hardstyle|electro|minimal|rave|monstercat)\b/i;
const OTHER_DESC = /\b(rapp?er|rap|hip.?hop|grime|rock|metal|punk|soul|r&b|reggae|dub artist|singer|vocalist|band|pop|folk|country|jazz|disco|dub|synth\w*|musical|composer|cut two albums)\b/i;
const NOT_ALBUM = new Set(['Compilation', 'DJ-mix', 'Live', 'Remix', 'Soundtrack', 'Mixtape/Street', 'Demo', 'Interview', 'Audiobook', 'Audio drama', 'Spokenword', 'Field recording']);
// Mixes, shows and reissues filed as plain albums.
const NOT_ALBUM_TITLE = /\b(episode|a state of trance|asot|extended (versions?|mixes)|remix(es|ed)|best of|greatest hits|live (at|from|in)|dj.?mix|mixed by|continuous mix|radio show|podcast|instrumentals)\b/i;
const THE = /^(United States|United Kingdom|Netherlands|Philippines|Czech Republic|Dominican Republic|United Arab Emirates|Bahamas)$/;

async function build() {
  const wd = json(at('wikidata.json')), acts = new Map(), byKey = new Map(), byItem = new Map(), areas = new Map(), seenAt = new Map();
  for await (const a of rows('artist.ndjson')) {
    if (a.k === 'x' && !a.wd.some(q => ITEMS.has(q))) continue;
    acts.set(a.id, a);
    if (!byKey.has(a.k)) byKey.set(a.k, []); byKey.get(a.k).push(a);
    for (const q of a.wd) { if (!byItem.has(q)) byItem.set(q, []); byItem.get(q).push(a.id); }
  }
  for await (const a of rows('area.ndjson')) areas.set(a.id, a);
  for await (const e of rows('event.ndjson')) for (const [b, re] of Object.entries(EVENT)) if (re.test(e.n)) for (const [id, k] of e.act) {
    const s = `${k}|${b}|${e.d.slice(0, 4)}`; if (!seenAt.has(s)) seenAt.set(s, new Set()); seenAt.get(s).add(id);
  }
  const releases = new Map();
  for await (const g of rows('release-group.ndjson')) if (acts.has(g.by[0])) { if (!releases.has(g.by[0])) releases.set(g.by[0], []); releases.get(g.by[0]).push(g); }
  const match = new Map(), why = { reviewed: 0, festival: 0, dance: 0, confirmed: 0 }, conflict = [];
  for (const [k, a] of Object.entries(careers.artists)) {
    if (a.pending || HELD_KEYS.has(k) || WRONG.has(k)) continue;
    if (CONFIRMED.has(k)) { match.set(k, { id: CONFIRMED.get(k), by: 'confirmed' }); why.confirmed++; continue; }
    const eds = a.b.map(r => careers.festivals[r[1]]), fest = new Set(eds.flatMap(f => [...(seenAt.get(`${k}|${f.brand}|${f.year}`) || [])]).filter(id => acts.has(id)));
    const q = itemOf[k], ids = q ? [...new Set([...(wd[q]?.mb || []), ...(byItem.get(q) || [])])].filter(id => acts.has(id)) : [];
    let id = null, by = null;
    if (ids.length === 1) {
      if (fest.size && !fest.has(ids[0])) { conflict.push(k); continue; }
      [id, by] = [ids[0], 'reviewed'];
    } else if (fest.size === 1 && (!ids.length || ids.includes([...fest][0]))) [id, by] = [[...fest][0], 'festival'];
    else if (!fest.size && !ids.length) {
      const all = byKey.get(k) || [], dance = all.filter(x => x.dance), brands = eds.map(f => f.brand), mixed = brands.filter(b => MIXED.has(b)).length;
      const x = dance[0], rival = all.some(y => y !== x && ((y.wd.length && mixed) || DANCE_DESC.test(y.d || '')));
      const firstBilled = Math.min(...eds.map(f => f.year)), firstOut = x && Math.min(...(releases.get(x.id) || []).map(g => Number((g.d || '9999').slice(0, 4)) || 9999));
      const other = x && !DANCE_DESC.test(x.d || '') && (OTHER_DESC.test(x.d || '') || firstOut < firstBilled - 15);
      if (k.replace(/-/g, '').length >= 3 && dance.length === 1 && (mixed * 2 < brands.length || all.length === 1) && !rival && !other && !(q && dance[0].wd.length && !dance[0].wd.includes(q))) [id, by] = [dance[0].id, 'dance'];
    }
    if (id) { match.set(k, { id, by }); why[by]++; }
  }
  // One MusicBrainz artist for two keys means at least one key is a guess: keep a reviewed one, else neither.
  const holders = new Map();
  for (const [k, m] of match) { if (!holders.has(m.id)) holders.set(m.id, []); holders.get(m.id).push(k); }
  for (const ks of holders.values()) if (ks.length > 1) { const keep = ks.filter(k => artistKey(acts.get(match.get(k).id).n) === k); for (const k of ks) if (!(keep.length === 1 && keep[0] === k)) match.delete(k); }
  const keyOf = new Map([...match].map(([k, m]) => [m.id, k]));

  const chain = id => { const out = [], q = [id], seen = new Set(); while (q.length) { const x = areas.get(q.shift()); if (!x || seen.has(x.id)) continue; seen.add(x.id); out.push(x); q.push(...x.up); } return out; };
  const land = id => { const c = chain(id).find(x => x.iso && x.t === 'Country'); return c ? (THE.test(c.n) ? `the ${c.n}` : c.n) : null; };
  const place = id => { const x = areas.get(id), c = land(id); return x && c && x.t !== 'Country' ? `${x.n}, ${c}` : c; };

  const out = {}, asOf = arg('--as-of') || json('data/artists/facts.json').asOf;
  for (const [k, { id, by }] of [...match].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
    const a = acts.get(id), f = { mb: id, by }, group = a.t === 'Group';
    const birth = a.t === 'Person' && a.born ? Number(a.born.slice(0, 4)) : null, since = group && a.born ? Number(a.born.slice(0, 4)) : null;
    const firstBilled = Math.min(...careers.artists[k].b.map(r => careers.festivals[r[1]].year));
    // Where: a group's founding place; a person's birthplace only when Wikidata names the same one; else
    // the country MusicBrainz identifies the act with, which may be where they live, not where they were born.
    const town = areas.get(a.from);
    if (group && town && place(a.from)) f.from = ['Formed in', place(a.from)];
    else if (town && town.t !== 'Country' && [itemOf[k], ...a.wd].some(q => wd[q]?.born.includes(town.n)) && place(a.from)) f.from = ['Born in', place(a.from)];
    else if (land(a.area || a.from)) f.from = ['Home base', land(a.area || a.from)];
    if (since) f.since = since;
    const rel = (releases.get(id) || []).filter(g => /^\d{4}/.test(g.d || '') && g.d <= asOf && ['Album', 'EP', 'Single'].includes(g.p)).map(g => ({ ...g, y: Number(g.d.slice(0, 4)) }))
      .filter(g => !birth || g.y >= birth + 12).sort((x, y) => x.d.localeCompare(y.d) || x.t.localeCompare(y.t));
    const own = rel.filter(g => !g.s.some(s => NOT_ALBUM.has(s)));
    // An act already on a lineup before its "first" release has earlier ones MusicBrainz lacks, so none is named.
    if (own.length && own[0].y <= firstBilled && !CRUDE.test(own[0].t)) f.first = [own[0].t, own[0].p === 'Album' ? 'album' : own[0].p === 'EP' ? 'EP' : 'single', own[0].y];
    const seen = new Set(), albums = own.filter(g => g.p === 'Album' && !NOT_ALBUM_TITLE.test(g.t) && !CRUDE.test(g.t) && !seen.has(g.t.toLowerCase()) && seen.add(g.t.toLowerCase()));
    // MusicBrainz files bootlegs and samplers as albums too. A real one is linked to its page
    // somewhere (Wikidata, Discogs, AllMusic, a review), so once an act has one linked album
    // only linked ones are listed. A small act with none linked keeps its plain list.
    const linked = albums.filter(g => g.ref.length), listed = linked.length ? linked : albums;
    if (listed.length) f.albums = listed.map(g => [g.t, g.y]);
    const uniq = xs => [...new Set(xs)];
    const labels = uniq(a.labels.filter(l => l[0] === 'label founder').map(l => l[1]));
    if (labels.length) f.labels = labels;
    const link = (n, i) => (keyOf.has(i) ? [n, keyOf.get(i)] : [n]);
    const pairs = rs => [...new Map(rs.map(r => [r[2].toLowerCase(), link(r[2], r[3])])).values()].filter(p => artistKey(p[0]) !== k && !CRUDE.test(p[0]));
    const projects = pairs(a.acts.filter(r => (r[0] === 'member of band' || r[0] === 'collaboration') && r[1] === 'forward'));
    const aliases = pairs(a.acts.filter(r => r[0] === 'is person' && r[1] === 'forward' && a.t === 'Person'));
    if (projects.length) f.projects = projects;
    if (aliases.length) f.aliases = aliases;
    if (f.from || f.first || f.labels || f.projects || f.aliases) out[k] = f;
  }
  writeFileSync('data/artists/facts.json', `{\n"version": 1,\n"asOf": ${JSON.stringify(asOf)},\n"source": "MusicBrainz core data and Wikidata, both CC0",\n"artists": {\n${Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n}\n`);
  const has = p => Object.values(out).filter(p).length;
  console.log(`facts for ${Object.keys(out).length} acts`, why, { from: has(f => f.from), first: has(f => f.first), albums: has(f => f.albums), labels: has(f => f.labels), projects: has(f => f.projects), aliases: has(f => f.aliases) });
  if (conflict.length) console.log('reviewed item and festival credit disagree, no facts:', conflict.join(', '));
}

if (process.argv.includes('--extract')) await extract(arg('--extract'));
if (process.argv.includes('--wikidata')) await wikidata();
if (process.argv.includes('--build')) await build();
if (!existsSync('data/artists/facts.json')) process.exitCode = 1;
