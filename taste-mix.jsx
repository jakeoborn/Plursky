// taste-mix.jsx: chooses the songs for "your taste" playlists.
//
// Taste is what the listener told Plursky (favorite acts they tapped, sets they
// saved or saw) and their own Apple Music library. Nothing from Spotify: its
// developer policy forbids studying it or moving it to another service.
// The answer is acts on this lineup they do not know yet but should like.
//
//  1. Walk Apple Music's "similar artists" outward from each favorite, three
//     steps at most. An act close to a favorite, or reached by several paths,
//     scores high.
//  2. Pick acts favorite by favorite, so a taste for techno and bass gets both
//     and one loud favorite cannot fill the list. Acts from the last mix wait
//     their turn, so building again brings others forward.
//  3. A new act opens with the song that introduces it best and follows with
//     something recent. A favorite gets one song that is not the obvious one.
//  4. Neighbors in the order sound alike, and an act's songs sit far apart.
//
// A name is never guessed: an act whose name means several artists on Apple
// Music is left out (_amPickArtist).

const TASTE_NEW_ACTS = 14, TASTE_KNOWN_ACTS = 6;
const TASTE_STEPS = 3, TASTE_DECAY = 0.2;
// Weaker links than this are acts everything leads to in the end.
const TASTE_FLOOR = 0.007;
// How hard favorites take turns: 0 lets the loudest one fill the mix.
const TASTE_TURNS = 0.6;
// What an act is worth with no neighbor in common, against 1 more for all of them.
const TASTE_BACK = 0.05;
const TASTE_WEIGHT = { pick: 1, played: 0.9, saved: 0.8, saw: 0.8, library: 0.4 };
// The newest favorites lead; older ones still count as known.
const TASTE_PICKS_KEPT = 24;
const TASTE_CAP = { pick: 12, saved: 10, saw: 6, played: 12, library: 10 };

// One list, one entry per artist, strongest word first; each kind capped, since
// every name costs a request.
function tasteSeeds(lists) {
  const seen = new Set(), out = [];
  for (const kind of ["pick", "saved", "saw", "played", "library"]) {
    let n = 0;
    for (const x of lists[kind] || []) {
      for (const name of _amActs(typeof x === "string" ? x : x.name)) {
        const key = _amNorm(name);
        if (!key || seen.has(key) || n >= TASTE_CAP[kind]) continue;
        seen.add(key); n++;
        // Only a tapped favorite and a played act carry Apple Music's id; a saved set's is ours.
        out.push({ name, key, kind, id: ((kind === "pick" || kind === "played") && x.id) || null, weight: TASTE_WEIGHT[kind] });
      }
    }
  }
  return out;
}

// fn over list, a few at a time: Apple answers 429 when asked faster.
async function _tasteEach(list, fn, at = 3) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(at, list.length) }, async () => {
    while (next < list.length) { const i = next++; out[i] = await fn(list[i], i); }
  }));
  return out;
}

// How near every reachable artist is to one favorite: { id: { score, steps, via } }.
function _tasteWalk(startId, near, steps) {
  const reach = new Map();
  let front = new Map([[startId, 1]]);
  const walked = new Set();
  for (let step = 1; step <= steps; step++) {
    const next = new Map();
    for (const [id, v] of front) {
      walked.add(id);
      (near.get(id) || []).forEach((a, rank) => {
        const add = v * TASTE_DECAY * (1 - rank / 40);
        next.set(a.id, (next.get(a.id) || 0) + add);
        const r = reach.get(a.id) || { score: 0, steps: step, via: step > 1 ? id : null, best: 0 };
        r.score += add;
        if (r.steps === step && add > r.best) { r.best = add; r.via = step > 1 ? id : null; }
        reach.set(a.id, r);
      });
    }
    front = new Map([...next].filter(([id]) => !walked.has(id)));
  }
  reach.delete(startId);
  return reach;
}

const _TASTE_SKIP = /\b(mixed|live|intro|outro|interlude|skit|commentary|karaoke|instrumental|acapella|a cappella|sped up|slowed|nightcore|megamix|continuous mix|dj mix|voice memo|christmas)\b/i;
const _TASTE_REMIX = /[([]([^)\]]*?)\s+(?:remix|rework|edit|bootleg|flip|vip|mix)\b[^)\]]*[)\]]/i;

// Which n songs speak for this act. songs come best known first.
function tastePickSongs(name, songs, n, { isNew, favorites = [], lastSongs, usedTitles, now = Date.now() }) {
  const me = _amNorm(name);
  const dances = songs.filter(s => _amDances(s)).length > songs.length / 2;
  const list = songs.map((s, rank) => {
    const at = s.attributes || {}, title = at.name || "", secs = (at.durationInMillis || 200000) / 1000;
    if (!_amCredited(s, name) || _TASTE_SKIP.test(title) || secs < 80 || secs > 540) return null;
    const credits = _amCredits(at.artistName), remixer = _amNorm((_TASTE_REMIX.exec(title) || [])[1]);
    const guest = favorites.find(f => f.key !== me && credits.includes(f.key));
    let score = 1 - rank * 0.03;
    if (guest) score += 0.25;                                      // a familiar name on it
    if (remixer && !/^(extended|original|radio|club|vip|festival)?$/.test(remixer) && !remixer.includes(me)) score -= 0.4;   // someone else's version
    else if (credits[0] !== me && !remixer.includes(me)) score -= 0.12;   // a guest on another act's song
    if (dances && !_amDances(s)) score -= 0.3;                     // the crossover single, not their sound
    if (lastSongs?.has(s.id)) score -= 2;                          // last mix's song, only if nothing else is left
    const age = (now - Date.parse(at.releaseDate || 0)) / 864e5;
    return { song: s, rank, score, guest: guest?.name || null, recent: age < 550, title: _amBaseTitle(title), date: at.releaseDate || "" };
  }).filter(Boolean);
  const out = [];
  const take = (rate, why) => {
    const best = list.filter(x => !usedTitles.has(x.title)).sort((a, b) => rate(b) - rate(a))[0];
    if (!best) return;
    usedTitles.add(best.title);
    out.push({ ...best, why: best.guest ? `with ${best.guest}` : why(best) });
  };
  const known = x => x.rank < 3 ? "one of their most popular" : "a good way in";
  const fresh = x => x.recent ? "a recent release" : known(x);
  const signature = [x => x.score, known];
  const recent = [x => x.score + (x.recent ? 0.35 : 0), fresh];
  const plan = isNew ? [signature, recent, signature] : [[x => x.score + (x.recent ? 0.35 : 0) - (x.rank < 2 ? 0.3 : 0), x => x.recent ? "a recent release" : "not the obvious one"], signature, recent];
  for (let i = 0; i < n; i++) take(...plan[Math.min(i, 2)]);
  return out;
}

// Order acts so neighbors sound alike: nearest first, then swap stretches while
// that helps.
function tasteChain(acts, near) {
  if (acts.length < 3) return acts;
  const sets = new Map(acts.map(a => [a, new Set((near.get(a.id) || []).map(x => x.id))]));
  const alike = (a, b) => {
    const A = sets.get(a), B = sets.get(b);
    let both = 0; for (const x of A) if (B.has(x)) both++;
    return (A.has(b.id) ? 0.5 : 0) + (B.has(a.id) ? 0.5 : 0) + both / Math.max(1, A.size + B.size - both)
      + (a.like && a.like === b.like ? 0.1 : 0);
  };
  const left = [...acts], out = [left.shift()];
  while (left.length) {
    const last = out[out.length - 1];
    let best = 0;
    left.forEach((a, i) => { if (alike(last, a) > alike(last, left[best])) best = i; });
    out.push(left.splice(best, 1)[0]);
  }
  for (let pass = 0; pass < 20; pass++) {
    let better = false;
    for (let i = 1; i < out.length - 1; i++) for (let j = i + 1; j < out.length; j++) {
      const after = out[j + 1];
      const now = alike(out[i - 1], out[i]) + (after ? alike(out[j], after) : 0);
      const then = alike(out[i - 1], out[j]) + (after ? alike(out[i], after) : 0);
      if (then > now + 1e-9) { out.splice(i, j - i + 1, ...out.slice(i, j + 1).reverse()); better = true; }
    }
    if (!better) break;
  }
  return out;
}

// First songs down the chain, second songs back up it, so the mix ends on the
// sound it began with and an act's songs are far apart.
function tasteOrder(chain) {
  const out = [];
  for (let lap = 0; lap < 3; lap++) {
    const row = (lap % 2 ? [...chain].reverse() : chain).filter(a => a.songs[lap]).map(a => ({ act: a, ...a.songs[lap] }));
    if (row.length > 1 && out.length && out[out.length - 1].act === row[0].act) row.push(row.shift());
    out.push(...row);
  }
  return out;
}

// seeds: tasteSeeds(). lineup: the festival's acts. knownNames: everything the
// listener already has. bigNames: the headliners. last: { acts, songs } of the
// mix before. catalog(path) asks Apple Music's catalog.
/** @param {any} ask */
async function tasteMixPlan(ask) {
  const { seeds, lineup, knownNames = [], bigNames = [], last = {}, catalog } = ask;
  /** @type {(step: string) => void} */
  const onStep = ask.onStep || (() => {});
  const missing = e => { if (e.status === 404) return {}; throw e; };
  // Many artists can share a famous name ("FISHER" is ten). It is still clear
  // when nearly every song Apple finds under that name is its first answer's.
  // A name off the bill must be a dance act too: the Luciano playing here is not
  // the rapper most songs belong to.
  const findArtist = async (name, anyGenre) => {
    const term = encodeURIComponent(name);
    const list = (await catalog(`search?types=artists&limit=25&term=${term}`)).results?.artists?.data || [];
    const sure = _amPickArtist(list, name), first = list[0];
    if (sure || !first || _amNorm(first.attributes?.name) !== _amNorm(name) || !(anyGenre || _amDances(first))) return sure;
    const songs = _amPickArtistSongs((await catalog(`search?types=songs&limit=25&include[songs]=artists&term=${term}`)).results?.songs?.data, name, 25);
    const theirs = songs.filter(x => (x.relationships?.artists?.data || []).some(y => y.id === first.id)).length;
    return songs.length >= 8 && theirs >= songs.length * 0.8 ? first : null;
  };

  // Every name on the bill, a B2B under each of its acts.
  const bill = new Map();
  for (const act of lineup) {
    if (nameLookupHeld(act.name)) continue;
    for (const side of _amActs(act.name)) for (const n of [side, ..._amJointActs(side)]) {
      const key = _amNorm(n);
      if (key && !bill.has(key)) bill.set(key, { act, name: n });
    }
  }

  onStep("Getting to know your taste…");
  const starts = (await _tasteEach(seeds, async s => ({ ...s, id: s.id || (await findArtist(s.name, !bill.has(s.key)))?.id || null }))).filter(s => s.id);

  const near = new Map(), names = new Map(starts.map(s => [s.id, s.name]));
  const load = async (ids, views) => {
    const want = [...new Set(ids)], got = [];
    const packs = []; for (let i = 0; i < want.length; i += 25) packs.push(want.slice(i, i + 25));
    await _tasteEach(packs, async p => {
      const j = await catalog(`artists?ids=${p.join(",")}&views=${views}&limit[artists:similar-artists]=20${views.includes("top-songs") ? "&limit[artists:top-songs]=20" : ""}`).catch(missing);
      for (const a of j.data || []) {
        got.push(a);
        const list = (a.views?.["similar-artists"]?.data || []).filter(x => x.attributes?.name).map(x => ({ id: x.id, name: x.attributes.name }));
        near.set(a.id, list);
        for (const x of list) names.set(x.id, x.name);
      }
    });
    return got;
  };

  onStep("Finding acts that sound like your favorites…");
  await load(starts.map(s => s.id), "similar-artists");
  let walks = new Map();
  for (let step = 1; step <= TASTE_STEPS; step++) {
    walks = new Map(starts.map(s => [s, _tasteWalk(s.id, near, step)]));
    if (step === TASTE_STEPS) break;
    // The strongest unread names each favorite leads to, at most 100 in all.
    const each = Math.max(10, Math.floor(100 / Math.max(1, starts.length)));
    const go = [];
    for (const w of walks.values()) go.push(...[...w].filter(([id]) => !near.has(id)).sort((a, b) => b[1].score - a[1].score).slice(0, each).map(([id]) => id));
    await load(go.slice(0, 200), "similar-artists");
  }

  // What each favorite says about each act on the bill.
  const known = new Set([...seeds.map(s => s.key), ...knownNames.map(_amNorm)]);
  const found = new Map(), twice = new Set();
  for (const [seed, walk] of walks) {
    const reached = [...walk].filter(([id]) => bill.has(_amNorm(names.get(id))));
    // A favorite with nobody close here does not get to call a far act close.
    const top = Math.max(0.6, ...reached.map(([, r]) => r.score));
    for (const [id, r] of reached) {
      const key = _amNorm(names.get(id));
      if (known.has(key)) continue;
      const f = found.get(key) || { ...bill.get(key), key, id, links: [] };
      if (f.id !== id) { twice.add(key); continue; }              // two artists of one name
      if (r.score >= TASTE_FLOOR) f.links.push({ seed, share: (r.score / top) * seed.weight, steps: r.steps, via: r.via ? names.get(r.via) : null });
      found.set(key, f);
    }
  }
  const lastActs = new Set(last.acts || []), lastSongs = new Set(last.songs || []);
  const pool = [...found.values()].filter(f => f.links.length && !twice.has(f.key));

  // Everyone's list leads to the biggest names sooner or later. The question back
  // is what tells them apart: are this act's own neighbors the favorite's too?
  await load(pool.map(f => f.id).filter(id => !near.has(id)), "similar-artists");
  const best20 = new Map([...walks].map(([seed, w]) => [seed, [...w.values()].map(r => r.score).sort((a, b) => b - a).slice(0, 20).reduce((t, x) => t + x, 0) || 1]));
  const big = new Set(bigNames.map(_amNorm));
  for (const f of pool) for (const l of f.links) {
    const w = walks.get(l.seed);
    const back = (near.get(f.id) || []).reduce((t, x) => t + (x.id === l.seed.id ? 1 : w.get(x.id)?.score || 0), 0) / best20.get(l.seed);
    l.share *= TASTE_BACK + Math.min(1, back);
    // Nobody needs a headliner discovered for them, least of all a distant one.
    if (big.has(f.key)) l.share *= l.steps === 1 ? 0.6 : 0.2;
  }

  // Favorite by favorite: the more acts a favorite has brought, the less its
  // next one counts.
  const served = new Map(), ranked = [];
  while (pool.length && ranked.length < TASTE_NEW_ACTS + 10) {
    const worth = f => f.links.reduce((t, l) => t + l.share / (1 + TASTE_TURNS * (served.get(l.seed) || 0)), 0) * (lastActs.has(f.act.id) ? 0.3 : 1);
    pool.sort((a, b) => worth(b) - worth(a) || a.name.localeCompare(b.name));
    const f = pool.shift();
    const lead = [...f.links].sort((a, b) => b.share - a.share)[0];
    const total = f.links.reduce((t, l) => t + l.share, 0);
    for (const l of f.links) served.set(l.seed, (served.get(l.seed) || 0) + l.share / total);
    ranked.push({ ...f, lead });
  }

  onStep("Checking the names…");
  const sure = await _tasteEach(ranked, async f => (await findArtist(f.name))?.id === f.id);
  const used = new Set(), fresh = [];
  ranked.forEach((f, i) => { if (sure[i] && !used.has(f.act.id) && fresh.length < TASTE_NEW_ACTS) { used.add(f.act.id); fresh.push(f); } });

  // Favorites who play here anchor the mix; the ones left out last time first.
  const anchors = starts.filter(s => bill.has(s.key)).map(s => ({ ...bill.get(s.key), key: s.key, id: s.id, seed: s }))
    .filter(a => !used.has(a.act.id))
    .sort((a, b) => Number(lastActs.has(a.act.id)) - Number(lastActs.has(b.act.id)) || b.seed.weight - a.seed.weight).slice(0, TASTE_KNOWN_ACTS);

  onStep("Picking the songs…");
  const catalogActs = new Map((await load([...anchors, ...fresh].map(a => a.id), "similar-artists,top-songs")).map(a => [a.id, a]));
  const usedTitles = new Set();
  const per = fresh.length >= 8 ? 2 : 3;
  const build = (a, isNew) => ({
    ...a, isNew, like: isNew ? a.lead.seed.name : a.name,
    songs: tastePickSongs(a.name, catalogActs.get(a.id)?.views?.["top-songs"]?.data || [], isNew ? per : fresh.length >= 8 ? 1 : 2,
      { isNew, favorites: seeds, lastSongs, usedTitles }),
    reason: isNew ? tasteReason(a) : ({ pick: "One of your favorites", saved: "You saved them", saw: "You saw them", played: "You play them on Apple Music", library: "In your Apple Music library" })[a.seed.kind],
  });
  const acts = [...anchors.map(a => build(a, false)), ...fresh.map(f => build(f, true))].filter(a => a.songs.length);
  const order = tasteOrder(tasteChain(acts, near));
  return { acts, order, newActs: acts.filter(a => a.isNew).length, seeds: starts, unclear: seeds.filter(s => !starts.some(x => x.key === s.key)).map(s => s.name) };
}

function tasteReason(f) {
  const links = [...f.links].sort((a, b) => b.share - a.share);
  const direct = links.filter(l => l.steps === 1).slice(0, 2).map(l => l.seed.name);
  if (direct.length) return `Similar to ${direct.join(" and ")}`;
  const l = links[0];
  return l.via && l.steps === 2 ? `Close to ${l.seed.name}, by way of ${l.via.replace(/ \([A-Z]{2}\)$/, "")}` : `In the same circle as ${l.seed.name}`;
}

// ── What the app knows of the listener ───────────────────────
const TASTE_PICKS_KEY = "plursky_taste_picks_v1";
const TASTE_LAST_KEY = "plursky_taste_last_v1";
function readTastePicks() {
  try { const l = JSON.parse(localStorage.getItem(TASTE_PICKS_KEY) || "[]"); return Array.isArray(l) ? l.filter(x => x?.name) : []; } catch { return []; }
}
function writeTastePicks(list) { try { localStorage.setItem(TASTE_PICKS_KEY, JSON.stringify(list)); } catch {} }
const _readTasteLast = () => { try { return JSON.parse(localStorage.getItem(TASTE_LAST_KEY) || "{}") || {}; } catch { return {}; } };
function rememberTasteMix(mix) {
  const all = _readTasteLast();
  all[window.FESTIVAL_CONFIG?.id] = { acts: mix.acts.map(a => a.act.id), songs: mix.order.map(x => x.song.id) };
  try { localStorage.setItem(TASTE_LAST_KEY, JSON.stringify(all)); } catch {}
}

// The sets that speak for the listener, this festival's first and then every
// other one's: nobody tells us their taste twice. An act we have not linked says
// nothing: looking it up by name would find a stranger.
function _tasteOwnSets(state) {
  const here = window.FESTIVAL_CONFIG?.id, sets = _attendedDataSets(), seen = getAttendedStore();
  const acts = (ids, bill) => {
    const by = new Map((bill || []).map(a => [a.id, a]));
    return [...new Set(ids)].map(id => by.get(id)).filter(a => a && !a.unlinked && !nameLookupHeld(a.name));
  };
  const own = { saved: acts(state.saved || [], ARTISTS), saw: acts(Object.values(getAllAttended()).flat(), ARTISTS) };
  for (const [fid, ds] of Object.entries(sets)) {
    if (fid === here) continue;
    const ids = _savedSetIds(fid);
    if (ids.length) own.saved.push(...acts(ids, ds.artists));
    if (seen[fid]) own.saw.push(...acts(Object.values(seen[fid]).flat(), ds.artists));
  }
  const once = list => { const k = new Set(); return list.filter(a => !k.has(_amNorm(a.name)) && k.add(_amNorm(a.name))); };
  return { saved: once(own.saved), saw: once(own.saw) };
}

// "KETTAMA, Prospa" or a pasted column of names, numbered or not. A name alone
// is not a list. Links hold no names we may read.
function tasteNameList(text) {
  const parts = String(text || "").split(/[\n\r\t,;•|]+/).map(x => x.replace(/^\s*(?:\d{1,3}[.)]\s+|[-*–]\s+)/, "").trim())
    .filter(x => x.length > 1 && x.length < 60 && !/https?:|\.com\//i.test(x));
  const seen = new Set();
  return parts.filter(x => { const k = _amNorm(x); return k && !seen.has(k) && seen.add(k); }).slice(0, TASTE_PICKS_KEPT);
}

// The first faces: a way in for every sound, whoever plays here, with every
// third place for one of this lineup's big names. The bill carries no genres to
// sort by, so the sounds are named here, one of each before a second of any.
const TASTE_FACES = [
  "Chris Lake", "Charlotte de Witte", "Black Coffee", "Skrillex", "Armin van Buuren", "Fred again..",
  "Anyma", "John Summit", "Chase & Status", "Sara Landry", "ODESZA", "Peggy Gou",
  "WhoMadeWho", "Michael Bibi", "Amelie Lens", "Excision", "Above & Beyond", "Disclosure",
  "Mau P", "KI/KI", "Illenium", "Four Tet", "Wildstylez", "RÜFÜS DU SOL",
];
function tasteStarters(list) {
  const face = n => !!getPermanentArtistImage(n), seen = new Set(), out = [];
  const sounds = TASTE_FACES.filter(face), bill = list.map(a => a.name).filter(face);
  const add = n => { const k = _amNorm(n || ""); if (k && !seen.has(k)) { seen.add(k); out.push({ name: n, start: true }); } };
  while (sounds.length || bill.length) { add(sounds.shift()); add(sounds.shift()); add(bill.shift()); }
  return out;
}

// Who Apple Music says is like an act. [] when it can't tell.
async function tasteSimilar(p) {
  const get = async path => {
    const r = await fetch(`https://api.music.apple.com/v1/catalog/us/${path}`, { headers: { Authorization: `Bearer ${_amDevToken()}` } });
    return r.ok ? r.json() : null;
  };
  try {
    const id = p.id || ((await get(`search?types=artists&limit=5&term=${encodeURIComponent(p.name)}`))?.results?.artists?.data || [])
      .find(a => _amNorm(a.attributes?.name) === _amNorm(p.name))?.id;
    if (!id) return [];
    const list = (await get(`artists?ids=${id}&views=similar-artists`))?.data?.[0]?.views?.["similar-artists"]?.data || [];
    const acts = list.filter(a => a.attributes?.name).map(a => ({ name: a.attributes.name, id: a.id }));
    // Known faces first, and two names without a photo at most.
    const face = a => !!getPermanentArtistImage(a.name);
    return [...acts.filter(face), ...acts.filter(a => !face(a)).slice(0, 2)];
  } catch { return []; }
}

// A library without the acts that only a playlist of ours put there: they were
// our idea, not the listener's taste.
function _tasteLibrary(library, plays) {
  const brought = _amIntroduced(), ours = new Set((plays?.ours || []).map(_amNorm).filter(n => brought.has(n)));
  return ours.size ? library.filter(a => !ours.has(_amNorm(a.name))) : library;
}

/** @param {any} state @param {any} opts */
async function tasteMixFor(state, opts) {
  const { picks = [], library = null, plays: given = null, bigNames = [], catalog, onStep } = opts;
  const { saved, saw } = _tasteOwnSets(state);
  const plays = given || (await fetchAppleMusicPlays());
  const lib = _tasteLibrary(library || (await fetchAppleMusicArtists()) || [], plays);
  // A library can hold a thousand names. The ones playing here say most; the
  // rest are sampled evenly, since Apple lists them by the alphabet.
  const here = matchLineupArtists(lib), rest = lib.filter(x => x.name);
  const some = rest.filter((_, i) => i % Math.max(1, Math.floor(rest.length / 8)) === 0);
  const seeds = tasteSeeds({ pick: [...picks].reverse(), saved, saw, played: plays?.artists, library: [...here, ...some] });
  if (!seeds.length) return { acts: [], order: [], newActs: 0, seeds: [], unclear: [] };
  return tasteMixPlan({
    seeds, catalog, onStep, bigNames, lineup: ARTISTS,
    knownNames: [...[...picks, ...lib, ...saved, ...saw].flatMap(a => _amActs(a.name)), ...(plays?.known || [])],
    last: _readTasteLast()[window.FESTIVAL_CONFIG?.id] || {},
  });
}

function tasteMixNote(mix) {
  const like = [...mix.seeds].sort((a, b) => b.weight - a.weight).slice(0, 3).map(s => s.name);
  const names = like.length > 1 ? `${like.slice(0, -1).join(", ")} and ${like[like.length - 1]}` : like[0];
  return `${mix.newActs} act${mix.newActs === 1 ? "" : "s"} new to you, for fans of ${names}`;
}

// ── The favorites picker, its button, and why each act is in ─
/** @param {any} props */
function TasteMix({ state, setState, library = null, suggestions = [] }) {
  const [picks, setPicks] = React.useState(readTastePicks);
  const [q, setQ] = React.useState("");
  const [hits, setHits] = React.useState(null);
  const [mix, setMix] = React.useState(null);
  const [all, setAll] = React.useState(false);
  const [note, setNote] = React.useState("");
  const own = _tasteOwnSets(state);
  // Read once Apple Music is connected, so the card can say what it goes by.
  const [plays, setPlays] = React.useState(null);
  const connected = library !== null;
  React.useEffect(() => {
    let off = false;
    if (!connected) setPlays(null);
    else fetchAppleMusicPlays().then(p => { if (!off) setPlays(p); });
    return () => { off = true; };
  }, [connected]);
  const lib = library && _tasteLibrary(library, plays);
  const known = picks.length || own.saved.length || own.saw.length || plays?.artists.length || lib?.length;
  // With a taste on file the button comes first and the faces wait behind a tap.
  const [open, setOpen] = React.useState(!known);
  const starters = React.useMemo(() => tasteStarters(suggestions), [suggestions]);
  const [tiles, setTiles] = React.useState([]);
  const [asking, setAsking] = React.useState(0);
  const has = name => picks.some(p => _amNorm(p.name) === _amNorm(name));
  const toggle = p => {
    const next = has(p.name) ? picks.filter(x => _amNorm(x.name) !== _amNorm(p.name)) : [...picks, p].slice(-TASTE_PICKS_KEPT);
    setPicks(next); writeTastePicks(next);
  };
  const addAll = names => {
    const add = names.filter(n => !has(n)).map(name => ({ name }));
    const next = [...picks, ...add].slice(-TASTE_PICKS_KEPT);
    setPicks(next); writeTastePicks(next); setQ(""); setHits(null);
    setNote(`Added ${add.length} name${add.length === 1 ? "" : "s"}.`);
  };
  const onPaste = e => {
    const text = e.clipboardData?.getData("text") || "", names = tasteNameList(text);
    if (names.length > 1) { e.preventDefault(); addAll(names); }
    else if (/open\.spotify\.com|music\.apple\.com|spotify:/i.test(text)) { e.preventDefault(); setNote("Plursky can't read a playlist from its link. Paste the artist names instead."); }
  };

  const SHOWN = 9;
  const taken = new Set([...picks, ...own.saved, ...own.saw].map(a => _amNorm(a.name)));
  const takenNow = React.useRef(taken);
  takenNow.current = taken;
  // The big names arrive a moment after the page does.
  const shown = tiles.length ? tiles : starters.filter(t => !taken.has(_amNorm(t.name))).slice(0, SHOWN);
  // A tapped face makes room for acts like it: its own place, and two places of
  // starters nobody tapped. The other faces stay where they are, and tapping on
  // never waits for Apple's answer.
  const tapFace = async t => {
    if (has(t.name)) return;
    setNote(""); setTiles(shown); setAsking(n => n + 1);
    toggle({ name: t.name, ...(t.id ? { id: t.id } : {}) });
    const like = await tasteSimilar(t);
    setTiles(now => {
      const out = new Set([...takenNow.current, ...now.map(x => _amNorm(x.name))]);
      const free = l => l.filter(x => !out.has(_amNorm(x.name)));
      const near = free(like).slice(0, 3), queue = [...near, ...(near.length ? [] : free(starters).slice(0, 1))];
      const spots = [now.findIndex(x => x.name === t.name), ...now.map((x, i) => (x.start && !takenNow.current.has(_amNorm(x.name)) ? i : -1)).filter(i => i >= 0).reverse()];
      const next = [...now];
      for (const i of spots) if (i >= 0 && queue.length) next[i] = queue.shift();
      return next;
    });
    setAsking(n => n - 1);
  };
  const others = () => {
    const now = new Set(shown.map(x => _amNorm(x.name))), rest = starters.filter(t => !taken.has(_amNorm(t.name)));
    const fresh = rest.filter(t => !now.has(_amNorm(t.name)));
    setTiles([...fresh, ...rest.filter(t => now.has(_amNorm(t.name)))].slice(0, SHOWN));
  };

  // Any artist, not only this lineup: Apple Music's catalog answers, so the one
  // tapped is a known artist and no name has to be guessed.
  React.useEffect(() => {
    const term = q.trim();
    if (term.length < 2 || tasteNameList(term).length > 1) { setHits(null); return; }
    let off = false;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`https://api.music.apple.com/v1/catalog/us/search?types=artists&limit=6&term=${encodeURIComponent(term)}`, { headers: { Authorization: `Bearer ${_amDevToken()}` } });
        const list = r.ok ? (await r.json()).results?.artists?.data || [] : null;
        if (!off) setHits(list ? list.map(a => ({ name: a.attributes.name, id: a.id, genre: a.attributes.genreNames?.[0] || "" })) : "down");
      } catch { if (!off) setHits("down"); }
    }, 300);
    return () => { off = true; clearTimeout(t); };
  }, [q]);

  const fresh = (mix?.acts || []).filter(a => a.isNew);
  const many = tasteNameList(q);
  const count = (n, one) => n ? `${n} ${one}${n === 1 ? "" : "s"}` : "";
  const have = [count(own.saved.length, "act") && `${count(own.saved.length, "act")} you saved`, own.saw.length && `${count(own.saw.length, "act")} you saw`,
    plays?.artists.length && `${count(plays.artists.length, "artist")} you play on Apple Music`,
    lib?.length && `${count(lib.length, "artist")} in your Apple Music library`].filter(Boolean);
  return (
    <div data-taste-mix>
      <div className="serif" style={{ fontSize: 24, lineHeight: 1.05, letterSpacing: -0.3, marginBottom: 10 }}>New acts for your taste</div>
      <div style={{ fontSize: 14, opacity: 0.75, lineHeight: 1.5, marginBottom: 12 }}>
        {known ? "Your taste is ready. Plursky finds new acts to match it" : "Tap a few acts you love. Plursky finds who sounds like them"} on the {FESTIVAL_CONFIG.shortName || "festival"} lineup and builds an Apple Music playlist. You need an Apple Music subscription.
      </div>
      {have.length > 0 && <div data-taste-have style={{ fontSize: 14, lineHeight: 1.5, marginBottom: 8 }}>
        Already counted: {have.length > 1 ? `${have.slice(0, -1).join(", ")} and ${have[have.length - 1]}` : have[0]}.
      </div>}
      <div data-taste-picks style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 48, overflowX: "auto", scrollbarWidth: "none", marginBottom: 8 }}>
        {picks.length ? [...picks].reverse().map(p => (
          <button key={p.name} className="duo-chip" aria-pressed="true" onClick={() => toggle(p)} style={{ flex: "0 0 auto" }}
            aria-label={`Remove ${p.name} from your favorites`}><span>{p.name} ×</span></button>
        )) : <span style={{ fontSize: 14, color: "var(--muted)" }}>{have.length ? "Add favorites to sharpen it." : "Three or four taps are plenty."}</span>}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", minHeight: 48, marginBottom: 14 }}>
        {known ? <AppleMusicPlaylistButton state={state} taste={{ picks, library, plays, bigNames: suggestions.slice(0, 8).map(a => a.name) }} onMix={m => { setMix(m); setAll(false); setOpen(false); }} />
          : <button className="duo-chip" disabled style={{ opacity: 0.5 }}><span>Build my mix</span></button>}
      </div>
      {!open && <button className="duo-chip" onClick={() => setOpen(true)}><span>Add more favorites</span></button>}
      {open && shown.length > 0 && <div data-taste-faces className="vx-grid3" aria-busy={asking > 0} style={{ marginBottom: 8 }}>
        {shown.map(t => <VxFaceTile key={t.name} name={t.name} sub={has(t.name) ? "Added" : ""} aria-label={`Add ${t.name} to your favorites`}
          style={{ aspectRatio: 1, opacity: has(t.name) ? 0.5 : 1 }} onClick={() => tapFace(t)} />)}
      </div>}
      {open && starters.length > SHOWN && <button className="duo-chip" onClick={others} style={{ marginBottom: 8 }}><span>Show other acts</span></button>}
      {open && <input value={q} onChange={e => { setQ(e.target.value); setNote(""); }} onPaste={onPaste} className="duo-input" placeholder="Type or paste artist names" aria-label="Type or paste artist names"
        onKeyDown={e => { if (e.key === "Enter" && many.length > 1) addAll(many); }}
        style={{ width: "100%", padding: "0 14px" }} />}
      {many.length > 1 && <button className="duo-chip" onClick={() => addAll(many)} style={{ marginTop: 8 }}><span>Add {many.length} names</span></button>}
      {note && <div role="status" style={{ fontSize: 13, color: "var(--muted)", marginTop: 8 }}>{note}</div>}
      {hits === "down" && <div role="status" style={{ fontSize: 13, color: "var(--muted)", marginTop: 8 }}>Couldn't reach Apple Music's search. Try again in a moment.</div>}
      {Array.isArray(hits) && <div data-taste-hits style={{ marginTop: 4 }}>
        {!hits.length && <div role="status" style={{ fontSize: 13, color: "var(--muted)", padding: "8px 0" }}>No artist by that name on Apple Music.</div>}
        {hits.map(h => (
          <button key={h.id} onClick={() => { if (!has(h.name)) toggle({ name: h.name, id: h.id }); setQ(""); setHits(null); }} style={{
            display: "flex", width: "100%", minHeight: 44, alignItems: "center", justifyContent: "space-between", gap: 12, padding: "0 4px",
            background: "none", border: 0, borderBottom: "1px solid var(--line)", color: "var(--ink)", font: "inherit", fontSize: 15, textAlign: "left", cursor: "pointer",
          }}><span>{h.name}</span><span style={{ fontSize: 13, color: "var(--muted)" }}>{h.genre}</span></button>
        ))}
      </div>}
      {mix?.unclear?.length > 0 && <div role="status" style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.45, marginTop: 10 }}>
        Left out because Apple Music has no clear match: {mix.unclear.slice(0, 6).join(", ")}. Type the name and tap the right artist to add them.
      </div>}
      {fresh.length > 0 && <div data-taste-why style={{ marginTop: 16 }}>
        <div className="duo-label duo-ink2" style={{ marginBottom: 4 }}>NEW TO YOU, AND WHY</div>
        {(all ? fresh : fresh.slice(0, 5)).map(a => (
          <div key={a.key} style={{ display: "flex", alignItems: "center", gap: 8, borderBottom: "1px solid var(--line)" }}>
            <button onClick={() => setState(s => ({ ...s, artist: a.act.id }))} style={{
              display: "flex", flex: 1, minWidth: 0, minHeight: 56, alignItems: "center", gap: 12, padding: "6px 0",
              background: "none", border: 0, color: "var(--ink)", font: "inherit", textAlign: "left", cursor: "pointer",
            }}>
              <ArtistSwatch artist={a.act} size={40} />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{a.act.name}</span>
                <span style={{ display: "block", fontSize: 13, color: "var(--muted)", lineHeight: 1.35 }}>{a.reason}</span>
              </span>
            </button>
            {/* Already a fan: a favorite from now on, so the next mix finds someone else. */}
            <button className="duo-chip" aria-pressed={has(a.name)} aria-label={`I already love ${a.name}`} onClick={() => toggle({ name: a.name, id: a.id })}><span>{has(a.name) ? "Favorite" : "Know them"}</span></button>
          </div>
        ))}
        {fresh.length > 5 && !all && <button className="duo-chip" onClick={() => setAll(true)}><span>Show all {fresh.length}</span></button>}
      </div>}
    </div>
  );
}

Object.assign(window, { TasteMix, tasteSeeds, tasteMixPlan, tasteMixFor, tasteMixNote, tastePickSongs, tasteChain, tasteOrder, tasteNameList, tasteStarters, readTastePicks });
