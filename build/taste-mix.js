var TASTE_NEW_ACTS = 14,
  TASTE_KNOWN_ACTS = 6;
var TASTE_STEPS = 3,
  TASTE_DECAY = 0.2;
var TASTE_FLOOR = 0.007;
var TASTE_TURNS = 0.6;
var TASTE_BACK = 0.05;
var TASTE_WEIGHT = {
  pick: 1,
  played: 0.9,
  saved: 0.8,
  saw: 0.8,
  library: 0.4
};
var TASTE_PICKS_KEPT = 24;
var TASTE_CAP = {
  pick: 12,
  saved: 10,
  saw: 6,
  played: 12,
  library: 10
};
function tasteSeeds(lists) {
  var seen = new Set(),
    out = [];
  for (var kind of ["pick", "saved", "saw", "played", "library"]) {
    var n = 0;
    for (var x of lists[kind] || []) {
      for (var name of _amActs(typeof x === "string" ? x : x.name)) {
        var key = _amNorm(name);
        if (!key || seen.has(key) || n >= TASTE_CAP[kind]) continue;
        seen.add(key);
        n++;
        out.push({
          name,
          key,
          kind,
          id: (kind === "pick" || kind === "played") && x.id || null,
          weight: TASTE_WEIGHT[kind]
        });
      }
    }
  }
  return out;
}
async function _tasteEach(list, fn, at = 3) {
  var out = new Array(list.length);
  var next = 0;
  await Promise.all(Array.from({
    length: Math.min(at, list.length)
  }, async () => {
    while (next < list.length) {
      var i = next++;
      out[i] = await fn(list[i], i);
    }
  }));
  return out;
}
function _tasteWalk(startId, near, steps) {
  var reach = new Map();
  var front = new Map([[startId, 1]]);
  var walked = new Set();
  var _loop = function (step) {
    var next = new Map();
    var _loop2 = function (id, v) {
      walked.add(id);
      (near.get(id) || []).forEach((a, rank) => {
        var add = v * TASTE_DECAY * (1 - rank / 40);
        next.set(a.id, (next.get(a.id) || 0) + add);
        var r = reach.get(a.id) || {
          score: 0,
          steps: step,
          via: step > 1 ? id : null,
          best: 0
        };
        r.score += add;
        if (r.steps === step && add > r.best) {
          r.best = add;
          r.via = step > 1 ? id : null;
        }
        reach.set(a.id, r);
      });
    };
    for (var [id, v] of front) {
      _loop2(id, v);
    }
    front = new Map([...next].filter(([id]) => !walked.has(id)));
  };
  for (var step = 1; step <= steps; step++) {
    _loop(step);
  }
  reach.delete(startId);
  return reach;
}
var _TASTE_SKIP = /\b(mixed|live|intro|outro|interlude|skit|commentary|karaoke|instrumental|acapella|a cappella|sped up|slowed|nightcore|megamix|continuous mix|dj mix|voice memo|christmas)\b/i;
var _TASTE_REMIX = /[([]([^)\]]*?)\s+(?:remix|rework|edit|bootleg|flip|vip|mix)\b[^)\]]*[)\]]/i;
function tastePickSongs(name, songs, n, {
  isNew,
  favorites = [],
  lastSongs,
  usedTitles,
  now = Date.now()
}) {
  var me = _amNorm(name);
  var dances = songs.filter(s => _amDances(s)).length > songs.length / 2;
  var list = songs.map((s, rank) => {
    var at = s.attributes || {},
      title = at.name || "",
      secs = (at.durationInMillis || 200000) / 1000;
    if (!_amCredited(s, name) || _TASTE_SKIP.test(title) || secs < 80 || secs > 540) return null;
    var credits = _amCredits(at.artistName),
      remixer = _amNorm((_TASTE_REMIX.exec(title) || [])[1]);
    var guest = favorites.find(f => f.key !== me && credits.includes(f.key));
    var score = 1 - rank * 0.03;
    if (guest) score += 0.25;
    if (remixer && !/^(extended|original|radio|club|vip|festival)?$/.test(remixer) && !remixer.includes(me)) score -= 0.4;else if (credits[0] !== me && !remixer.includes(me)) score -= 0.12;
    if (dances && !_amDances(s)) score -= 0.3;
    if (lastSongs?.has(s.id)) score -= 2;
    var age = (now - Date.parse(at.releaseDate || 0)) / 864e5;
    return {
      song: s,
      rank,
      score,
      guest: guest?.name || null,
      recent: age < 550,
      title: _amBaseTitle(title),
      date: at.releaseDate || ""
    };
  }).filter(Boolean);
  var out = [];
  var take = (rate, why) => {
    var best = list.filter(x => !usedTitles.has(x.title)).sort((a, b) => rate(b) - rate(a))[0];
    if (!best) return;
    usedTitles.add(best.title);
    out.push({
      ...best,
      why: best.guest ? `with ${best.guest}` : why(best)
    });
  };
  var known = x => x.rank < 3 ? "one of their most popular" : "a good way in";
  var fresh = x => x.recent ? "a recent release" : known(x);
  var signature = [x => x.score, known];
  var recent = [x => x.score + (x.recent ? 0.35 : 0), fresh];
  var plan = isNew ? [signature, recent, signature] : [[x => x.score + (x.recent ? 0.35 : 0) - (x.rank < 2 ? 0.3 : 0), x => x.recent ? "a recent release" : "not the obvious one"], signature, recent];
  for (var i = 0; i < n; i++) take(...plan[Math.min(i, 2)]);
  return out;
}
function tasteChain(acts, near) {
  if (acts.length < 3) return acts;
  var sets = new Map(acts.map(a => [a, new Set((near.get(a.id) || []).map(x => x.id))]));
  var alike = (a, b) => {
    var A = sets.get(a),
      B = sets.get(b);
    var both = 0;
    for (var x of A) if (B.has(x)) both++;
    return (A.has(b.id) ? 0.5 : 0) + (B.has(a.id) ? 0.5 : 0) + both / Math.max(1, A.size + B.size - both) + (a.like && a.like === b.like ? 0.1 : 0);
  };
  var left = [...acts],
    out = [left.shift()];
  var _loop3 = function () {
    var last = out[out.length - 1];
    var best = 0;
    left.forEach((a, i) => {
      if (alike(last, a) > alike(last, left[best])) best = i;
    });
    out.push(left.splice(best, 1)[0]);
  };
  while (left.length) {
    _loop3();
  }
  for (var pass = 0; pass < 20; pass++) {
    var better = false;
    for (var i = 1; i < out.length - 1; i++) for (var j = i + 1; j < out.length; j++) {
      var after = out[j + 1];
      var now = alike(out[i - 1], out[i]) + (after ? alike(out[j], after) : 0);
      var then = alike(out[i - 1], out[j]) + (after ? alike(out[i], after) : 0);
      if (then > now + 1e-9) {
        out.splice(i, j - i + 1, ...out.slice(i, j + 1).reverse());
        better = true;
      }
    }
    if (!better) break;
  }
  return out;
}
function tasteOrder(chain) {
  var out = [];
  var _loop4 = function (lap) {
    var row = (lap % 2 ? [...chain].reverse() : chain).filter(a => a.songs[lap]).map(a => ({
      act: a,
      ...a.songs[lap]
    }));
    if (row.length > 1 && out.length && out[out.length - 1].act === row[0].act) row.push(row.shift());
    out.push(...row);
  };
  for (var lap = 0; lap < 3; lap++) {
    _loop4(lap);
  }
  return out;
}
async function tasteMixPlan(ask) {
  var {
    seeds,
    lineup,
    knownNames = [],
    bigNames = [],
    last = {},
    catalog
  } = ask;
  var onStep = ask.onStep || (() => {});
  var missing = e => {
    if (e.status === 404) return {};
    throw e;
  };
  var findArtist = async (name, anyGenre) => {
    var term = encodeURIComponent(name);
    var list = (await catalog(`search?types=artists&limit=25&term=${term}`)).results?.artists?.data || [];
    var sure = _amPickArtist(list, name),
      first = list[0];
    if (sure || !first || _amNorm(first.attributes?.name) !== _amNorm(name) || !(anyGenre || _amDances(first))) return sure;
    var songs = _amPickArtistSongs((await catalog(`search?types=songs&limit=25&include[songs]=artists&term=${term}`)).results?.songs?.data, name, 25);
    var theirs = songs.filter(x => (x.relationships?.artists?.data || []).some(y => y.id === first.id)).length;
    return songs.length >= 8 && theirs >= songs.length * 0.8 ? first : null;
  };
  var bill = new Map();
  for (var act of lineup) {
    if (nameLookupHeld(act.name)) continue;
    for (var side of _amActs(act.name)) for (var n of [side, ..._amJointActs(side)]) {
      var key = _amNorm(n);
      if (key && !bill.has(key)) bill.set(key, {
        act,
        name: n
      });
    }
  }
  onStep("Getting to know your taste…");
  var starts = (await _tasteEach(seeds, async s => ({
    ...s,
    id: s.id || (await findArtist(s.name, !bill.has(s.key)))?.id || null
  }))).filter(s => s.id);
  var near = new Map(),
    names = new Map(starts.map(s => [s.id, s.name]));
  var load = async (ids, views) => {
    var want = [...new Set(ids)],
      got = [];
    var packs = [];
    for (var i = 0; i < want.length; i += 25) packs.push(want.slice(i, i + 25));
    await _tasteEach(packs, async p => {
      var j = await catalog(`artists?ids=${p.join(",")}&views=${views}&limit[artists:similar-artists]=20${views.includes("top-songs") ? "&limit[artists:top-songs]=20" : ""}`).catch(missing);
      for (var a of j.data || []) {
        got.push(a);
        var list = (a.views?.["similar-artists"]?.data || []).filter(x => x.attributes?.name).map(x => ({
          id: x.id,
          name: x.attributes.name
        }));
        near.set(a.id, list);
        for (var x of list) names.set(x.id, x.name);
      }
    });
    return got;
  };
  onStep("Finding acts that sound like your favorites…");
  await load(starts.map(s => s.id), "similar-artists");
  var walks = new Map();
  var _loop5 = async function (step) {
    walks = new Map(starts.map(s => [s, _tasteWalk(s.id, near, step)]));
    if (step === TASTE_STEPS) return 1;
    var each = Math.max(10, Math.floor(100 / Math.max(1, starts.length)));
    var go = [];
    for (var w of walks.values()) go.push(...[...w].filter(([id]) => !near.has(id)).sort((a, b) => b[1].score - a[1].score).slice(0, each).map(([id]) => id));
    await load(go.slice(0, 200), "similar-artists");
  };
  for (var step = 1; step <= TASTE_STEPS; step++) {
    if (await _loop5(step)) break;
  }
  var known = new Set([...seeds.map(s => s.key), ...knownNames.map(_amNorm)]);
  var found = new Map(),
    twice = new Set();
  for (var [seed, walk] of walks) {
    var reached = [...walk].filter(([id]) => bill.has(_amNorm(names.get(id))));
    var top = Math.max(0.6, ...reached.map(([, r]) => r.score));
    for (var [id, r] of reached) {
      var _key = _amNorm(names.get(id));
      if (known.has(_key)) continue;
      var f = found.get(_key) || {
        ...bill.get(_key),
        key: _key,
        id,
        links: []
      };
      if (f.id !== id) {
        twice.add(_key);
        continue;
      }
      if (r.score >= TASTE_FLOOR) f.links.push({
        seed,
        share: r.score / top * seed.weight,
        steps: r.steps,
        via: r.via ? names.get(r.via) : null
      });
      found.set(_key, f);
    }
  }
  var lastActs = new Set(last.acts || []),
    lastSongs = new Set(last.songs || []);
  var pool = [...found.values()].filter(f => f.links.length && !twice.has(f.key));
  await load(pool.map(f => f.id).filter(id => !near.has(id)), "similar-artists");
  var best20 = new Map([...walks].map(([seed, w]) => [seed, [...w.values()].map(r => r.score).sort((a, b) => b - a).slice(0, 20).reduce((t, x) => t + x, 0) || 1]));
  var big = new Set(bigNames.map(_amNorm));
  for (var _f of pool) {
    var _loop6 = async function (l) {
      var w = walks.get(l.seed);
      var back = (near.get(_f.id) || []).reduce((t, x) => t + (x.id === l.seed.id ? 1 : w.get(x.id)?.score || 0), 0) / best20.get(l.seed);
      l.share *= TASTE_BACK + Math.min(1, back);
      if (big.has(_f.key)) l.share *= l.steps === 1 ? 0.6 : 0.2;
    };
    for (var l of _f.links) {
      await _loop6(l);
    }
  }
  var served = new Map(),
    ranked = [];
  var _loop7 = async function () {
    var worth = f => f.links.reduce((t, l) => t + l.share / (1 + TASTE_TURNS * (served.get(l.seed) || 0)), 0) * (lastActs.has(f.act.id) ? 0.3 : 1);
    pool.sort((a, b) => worth(b) - worth(a) || a.name.localeCompare(b.name));
    var f = pool.shift();
    var lead = [...f.links].sort((a, b) => b.share - a.share)[0];
    var total = f.links.reduce((t, l) => t + l.share, 0);
    for (var _l of f.links) served.set(_l.seed, (served.get(_l.seed) || 0) + _l.share / total);
    ranked.push({
      ...f,
      lead
    });
  };
  while (pool.length && ranked.length < TASTE_NEW_ACTS + 10) {
    await _loop7();
  }
  onStep("Checking the names…");
  var sure = await _tasteEach(ranked, async f => (await findArtist(f.name))?.id === f.id);
  var used = new Set(),
    fresh = [];
  ranked.forEach((f, i) => {
    if (sure[i] && !used.has(f.act.id) && fresh.length < TASTE_NEW_ACTS) {
      used.add(f.act.id);
      fresh.push(f);
    }
  });
  var anchors = starts.filter(s => bill.has(s.key)).map(s => ({
    ...bill.get(s.key),
    key: s.key,
    id: s.id,
    seed: s
  })).filter(a => !used.has(a.act.id)).sort((a, b) => Number(lastActs.has(a.act.id)) - Number(lastActs.has(b.act.id)) || b.seed.weight - a.seed.weight).slice(0, TASTE_KNOWN_ACTS);
  onStep("Picking the songs…");
  var catalogActs = new Map((await load([...anchors, ...fresh].map(a => a.id), "similar-artists,top-songs")).map(a => [a.id, a]));
  var usedTitles = new Set();
  var per = fresh.length >= 8 ? 2 : 3;
  var build = (a, isNew) => ({
    ...a,
    isNew,
    like: isNew ? a.lead.seed.name : a.name,
    songs: tastePickSongs(a.name, catalogActs.get(a.id)?.views?.["top-songs"]?.data || [], isNew ? per : fresh.length >= 8 ? 1 : 2, {
      isNew,
      favorites: seeds,
      lastSongs,
      usedTitles
    }),
    reason: isNew ? tasteReason(a) : {
      pick: "One of your favorites",
      saved: "You saved them",
      saw: "You saw them",
      played: "You play them on Apple Music",
      library: "In your Apple Music library"
    }[a.seed.kind]
  });
  var acts = [...anchors.map(a => build(a, false)), ...fresh.map(f => build(f, true))].filter(a => a.songs.length);
  var order = tasteOrder(tasteChain(acts, near));
  return {
    acts,
    order,
    newActs: acts.filter(a => a.isNew).length,
    seeds: starts,
    unclear: seeds.filter(s => !starts.some(x => x.key === s.key)).map(s => s.name)
  };
}
function tasteReason(f) {
  var links = [...f.links].sort((a, b) => b.share - a.share);
  var direct = links.filter(l => l.steps === 1).slice(0, 2).map(l => l.seed.name);
  if (direct.length) return `Similar to ${direct.join(" and ")}`;
  var l = links[0];
  return l.via && l.steps === 2 ? `Close to ${l.seed.name}, by way of ${l.via.replace(/ \([A-Z]{2}\)$/, "")}` : `In the same circle as ${l.seed.name}`;
}
var TASTE_PICKS_KEY = "plursky_taste_picks_v1";
var TASTE_LAST_KEY = "plursky_taste_last_v1";
function readTastePicks() {
  try {
    var l = JSON.parse(localStorage.getItem(TASTE_PICKS_KEY) || "[]");
    return Array.isArray(l) ? l.filter(x => x?.name) : [];
  } catch {
    return [];
  }
}
function writeTastePicks(list) {
  try {
    localStorage.setItem(TASTE_PICKS_KEY, JSON.stringify(list));
  } catch {}
}
var _readTasteLast = () => {
  try {
    return JSON.parse(localStorage.getItem(TASTE_LAST_KEY) || "{}") || {};
  } catch {
    return {};
  }
};
function rememberTasteMix(mix) {
  var all = _readTasteLast();
  all[window.FESTIVAL_CONFIG?.id] = {
    acts: mix.acts.map(a => a.act.id),
    songs: mix.order.map(x => x.song.id)
  };
  try {
    localStorage.setItem(TASTE_LAST_KEY, JSON.stringify(all));
  } catch {}
}
function _tasteOwnSets(state) {
  var here = window.FESTIVAL_CONFIG?.id,
    sets = _attendedDataSets(),
    seen = getAttendedStore();
  var acts = (ids, bill) => {
    var by = new Map((bill || []).map(a => [a.id, a]));
    return [...new Set(ids)].map(id => by.get(id)).filter(a => a && !a.unlinked && !nameLookupHeld(a.name));
  };
  var own = {
    saved: acts(state.saved || [], ARTISTS),
    saw: acts(Object.values(getAllAttended()).flat(), ARTISTS)
  };
  for (var [fid, ds] of Object.entries(sets)) {
    if (fid === here) continue;
    var ids = _savedSetIds(fid);
    if (ids.length) own.saved.push(...acts(ids, ds.artists));
    if (seen[fid]) own.saw.push(...acts(Object.values(seen[fid]).flat(), ds.artists));
  }
  var once = list => {
    var k = new Set();
    return list.filter(a => !k.has(_amNorm(a.name)) && k.add(_amNorm(a.name)));
  };
  return {
    saved: once(own.saved),
    saw: once(own.saw)
  };
}
function tasteNameList(text) {
  var parts = String(text || "").split(/[\n\r\t,;•|]+/).map(x => x.replace(/^\s*(?:\d{1,3}[.)]\s+|[-*–]\s+)/, "").trim()).filter(x => x.length > 1 && x.length < 60 && !/https?:|\.com\//i.test(x));
  var seen = new Set();
  return parts.filter(x => {
    var k = _amNorm(x);
    return k && !seen.has(k) && seen.add(k);
  }).slice(0, TASTE_PICKS_KEPT);
}
var TASTE_FACES = ["Chris Lake", "Charlotte de Witte", "Black Coffee", "Skrillex", "Armin van Buuren", "Fred again..", "Anyma", "John Summit", "Chase & Status", "Sara Landry", "ODESZA", "Peggy Gou", "WhoMadeWho", "Michael Bibi", "Amelie Lens", "Excision", "Above & Beyond", "Disclosure", "Mau P", "KI/KI", "Illenium", "Four Tet", "Wildstylez", "RÜFÜS DU SOL"];
function tasteStarters(list) {
  var face = n => !!getPermanentArtistImage(n),
    seen = new Set(),
    out = [];
  var sounds = TASTE_FACES.filter(face),
    bill = list.map(a => a.name).filter(face);
  var add = n => {
    var k = _amNorm(n || "");
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push({
        name: n,
        start: true
      });
    }
  };
  while (sounds.length || bill.length) {
    add(sounds.shift());
    add(sounds.shift());
    add(bill.shift());
  }
  return out;
}
async function tasteSimilar(p) {
  var get = async path => {
    var r = await fetch(`https://api.music.apple.com/v1/catalog/us/${path}`, {
      headers: {
        Authorization: `Bearer ${_amDevToken()}`
      }
    });
    return r.ok ? r.json() : null;
  };
  try {
    var id = p.id || ((await get(`search?types=artists&limit=5&term=${encodeURIComponent(p.name)}`))?.results?.artists?.data || []).find(a => _amNorm(a.attributes?.name) === _amNorm(p.name))?.id;
    if (!id) return [];
    var list = (await get(`artists?ids=${id}&views=similar-artists`))?.data?.[0]?.views?.["similar-artists"]?.data || [];
    var acts = list.filter(a => a.attributes?.name).map(a => ({
      name: a.attributes.name,
      id: a.id
    }));
    var face = a => !!getPermanentArtistImage(a.name);
    return [...acts.filter(face), ...acts.filter(a => !face(a)).slice(0, 2)];
  } catch {
    return [];
  }
}
function _tasteLibrary(library, plays) {
  var brought = _amIntroduced(),
    ours = new Set((plays?.ours || []).map(_amNorm).filter(n => brought.has(n)));
  return ours.size ? library.filter(a => !ours.has(_amNorm(a.name))) : library;
}
async function tasteMixFor(state, opts) {
  var {
    picks = [],
    library = null,
    plays: given = null,
    bigNames = [],
    catalog,
    onStep
  } = opts;
  var {
    saved,
    saw
  } = _tasteOwnSets(state);
  var plays = given || (await fetchAppleMusicPlays());
  var lib = _tasteLibrary(library || (await fetchAppleMusicArtists()) || [], plays);
  var here = matchLineupArtists(lib),
    rest = lib.filter(x => x.name);
  var some = rest.filter((_, i) => i % Math.max(1, Math.floor(rest.length / 8)) === 0);
  var seeds = tasteSeeds({
    pick: [...picks].reverse(),
    saved,
    saw,
    played: plays?.artists,
    library: [...here, ...some]
  });
  if (!seeds.length) return {
    acts: [],
    order: [],
    newActs: 0,
    seeds: [],
    unclear: []
  };
  return tasteMixPlan({
    seeds,
    catalog,
    onStep,
    bigNames,
    lineup: ARTISTS,
    knownNames: [...[...picks, ...lib, ...saved, ...saw].flatMap(a => _amActs(a.name)), ...(plays?.known || [])],
    last: _readTasteLast()[window.FESTIVAL_CONFIG?.id] || {}
  });
}
function tasteMixNote(mix) {
  var like = [...mix.seeds].sort((a, b) => b.weight - a.weight).slice(0, 3).map(s => s.name);
  var names = like.length > 1 ? `${like.slice(0, -1).join(", ")} and ${like[like.length - 1]}` : like[0];
  return `${mix.newActs} act${mix.newActs === 1 ? "" : "s"} new to you, for fans of ${names}`;
}
function TasteMix({
  state,
  setState,
  library = null,
  suggestions = []
}) {
  var [picks, setPicks] = React.useState(readTastePicks);
  var [q, setQ] = React.useState("");
  var [hits, setHits] = React.useState(null);
  var [mix, setMix] = React.useState(null);
  var [all, setAll] = React.useState(false);
  var [note, setNote] = React.useState("");
  var own = _tasteOwnSets(state);
  var [plays, setPlays] = React.useState(null);
  var connected = library !== null;
  React.useEffect(() => {
    var off = false;
    if (!connected) setPlays(null);else fetchAppleMusicPlays().then(p => {
      if (!off) setPlays(p);
    });
    return () => {
      off = true;
    };
  }, [connected]);
  var lib = library && _tasteLibrary(library, plays);
  var known = picks.length || own.saved.length || own.saw.length || plays?.artists.length || lib?.length;
  var [open, setOpen] = React.useState(!known);
  var starters = React.useMemo(() => tasteStarters(suggestions), [suggestions]);
  var [tiles, setTiles] = React.useState([]);
  var [asking, setAsking] = React.useState(0);
  var has = name => picks.some(p => _amNorm(p.name) === _amNorm(name));
  var toggle = p => {
    var next = has(p.name) ? picks.filter(x => _amNorm(x.name) !== _amNorm(p.name)) : [...picks, p].slice(-TASTE_PICKS_KEPT);
    setPicks(next);
    writeTastePicks(next);
  };
  var addAll = names => {
    var add = names.filter(n => !has(n)).map(name => ({
      name
    }));
    var next = [...picks, ...add].slice(-TASTE_PICKS_KEPT);
    setPicks(next);
    writeTastePicks(next);
    setQ("");
    setHits(null);
    setNote(`Added ${add.length} name${add.length === 1 ? "" : "s"}.`);
  };
  var onPaste = e => {
    var text = e.clipboardData?.getData("text") || "",
      names = tasteNameList(text);
    if (names.length > 1) {
      e.preventDefault();
      addAll(names);
    } else if (/open\.spotify\.com|music\.apple\.com|spotify:/i.test(text)) {
      e.preventDefault();
      setNote("Plursky can't read a playlist from its link. Paste the artist names instead.");
    }
  };
  var SHOWN = 9;
  var taken = new Set([...picks, ...own.saved, ...own.saw].map(a => _amNorm(a.name)));
  var takenNow = React.useRef(taken);
  takenNow.current = taken;
  var shown = tiles.length ? tiles : starters.filter(t => !taken.has(_amNorm(t.name))).slice(0, SHOWN);
  var tapFace = async t => {
    if (has(t.name)) return;
    setNote("");
    setTiles(shown);
    setAsking(n => n + 1);
    toggle({
      name: t.name,
      ...(t.id ? {
        id: t.id
      } : {})
    });
    var like = await tasteSimilar(t);
    setTiles(now => {
      var out = new Set([...takenNow.current, ...now.map(x => _amNorm(x.name))]);
      var free = l => l.filter(x => !out.has(_amNorm(x.name)));
      var near = free(like).slice(0, 3),
        queue = [...near, ...(near.length ? [] : free(starters).slice(0, 1))];
      var spots = [now.findIndex(x => x.name === t.name), ...now.map((x, i) => x.start && !takenNow.current.has(_amNorm(x.name)) ? i : -1).filter(i => i >= 0).reverse()];
      var next = [...now];
      for (var i of spots) if (i >= 0 && queue.length) next[i] = queue.shift();
      return next;
    });
    setAsking(n => n - 1);
  };
  var others = () => {
    var now = new Set(shown.map(x => _amNorm(x.name))),
      rest = starters.filter(t => !taken.has(_amNorm(t.name)));
    var fresh = rest.filter(t => !now.has(_amNorm(t.name)));
    setTiles([...fresh, ...rest.filter(t => now.has(_amNorm(t.name)))].slice(0, SHOWN));
  };
  React.useEffect(() => {
    var term = q.trim();
    if (term.length < 2 || tasteNameList(term).length > 1) {
      setHits(null);
      return;
    }
    var off = false;
    var t = setTimeout(async () => {
      try {
        var r = await fetch(`https://api.music.apple.com/v1/catalog/us/search?types=artists&limit=6&term=${encodeURIComponent(term)}`, {
          headers: {
            Authorization: `Bearer ${_amDevToken()}`
          }
        });
        var list = r.ok ? (await r.json()).results?.artists?.data || [] : null;
        if (!off) setHits(list ? list.map(a => ({
          name: a.attributes.name,
          id: a.id,
          genre: a.attributes.genreNames?.[0] || ""
        })) : "down");
      } catch {
        if (!off) setHits("down");
      }
    }, 300);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [q]);
  var fresh = (mix?.acts || []).filter(a => a.isNew);
  var many = tasteNameList(q);
  var count = (n, one) => n ? `${n} ${one}${n === 1 ? "" : "s"}` : "";
  var have = [count(own.saved.length, "act") && `${count(own.saved.length, "act")} you saved`, own.saw.length && `${count(own.saw.length, "act")} you saw`, plays?.artists.length && `${count(plays.artists.length, "artist")} you play on Apple Music`, lib?.length && `${count(lib.length, "artist")} in your Apple Music library`].filter(Boolean);
  return React.createElement("div", {
    "data-taste-mix": true
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 24,
      lineHeight: 1.05,
      letterSpacing: -0.3,
      marginBottom: 10
    }
  }, "New acts for your taste"), React.createElement("div", {
    style: {
      fontSize: 14,
      opacity: 0.75,
      lineHeight: 1.5,
      marginBottom: 12
    }
  }, known ? "Your taste is ready. Plursky finds new acts to match it" : "Tap a few acts you love. Plursky finds who sounds like them", " on the ", FESTIVAL_CONFIG.shortName || "festival", " lineup and builds an Apple Music playlist. You need an Apple Music subscription."), have.length > 0 && React.createElement("div", {
    "data-taste-have": true,
    style: {
      fontSize: 14,
      lineHeight: 1.5,
      marginBottom: 8
    }
  }, "Already counted: ", have.length > 1 ? `${have.slice(0, -1).join(", ")} and ${have[have.length - 1]}` : have[0], "."), React.createElement("div", {
    "data-taste-picks": true,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      minHeight: 48,
      overflowX: "auto",
      scrollbarWidth: "none",
      marginBottom: 8
    }
  }, picks.length ? [...picks].reverse().map(p => React.createElement("button", {
    key: p.name,
    className: "duo-chip",
    "aria-pressed": "true",
    onClick: () => toggle(p),
    style: {
      flex: "0 0 auto"
    },
    "aria-label": `Remove ${p.name} from your favorites`
  }, React.createElement("span", null, p.name, " ×"))) : React.createElement("span", {
    style: {
      fontSize: 14,
      color: "var(--muted)"
    }
  }, have.length ? "Add favorites to sharpen it." : "Three or four taps are plenty.")), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      flexWrap: "wrap",
      alignItems: "center",
      minHeight: 48,
      marginBottom: 14
    }
  }, known ? React.createElement(AppleMusicPlaylistButton, {
    state: state,
    taste: {
      picks,
      library,
      plays,
      bigNames: suggestions.slice(0, 8).map(a => a.name)
    },
    onMix: m => {
      setMix(m);
      setAll(false);
      setOpen(false);
    }
  }) : React.createElement("button", {
    className: "duo-chip",
    disabled: true,
    style: {
      opacity: 0.5
    }
  }, React.createElement("span", null, "Build my mix"))), !open && React.createElement("button", {
    className: "duo-chip",
    onClick: () => setOpen(true)
  }, React.createElement("span", null, "Add more favorites")), open && shown.length > 0 && React.createElement("div", {
    "data-taste-faces": true,
    className: "vx-grid3",
    "aria-busy": asking > 0,
    style: {
      marginBottom: 8
    }
  }, shown.map(t => React.createElement(VxFaceTile, {
    key: t.name,
    name: t.name,
    sub: has(t.name) ? "Added" : "",
    "aria-label": `Add ${t.name} to your favorites`,
    style: {
      aspectRatio: 1,
      opacity: has(t.name) ? 0.5 : 1
    },
    onClick: () => tapFace(t)
  }))), open && starters.length > SHOWN && React.createElement("button", {
    className: "duo-chip",
    onClick: others,
    style: {
      marginBottom: 8
    }
  }, React.createElement("span", null, "Show other acts")), open && React.createElement("input", {
    value: q,
    onChange: e => {
      setQ(e.target.value);
      setNote("");
    },
    onPaste: onPaste,
    className: "duo-input",
    placeholder: "Type or paste artist names",
    "aria-label": "Type or paste artist names",
    onKeyDown: e => {
      if (e.key === "Enter" && many.length > 1) addAll(many);
    },
    style: {
      width: "100%",
      padding: "0 14px"
    }
  }), many.length > 1 && React.createElement("button", {
    className: "duo-chip",
    onClick: () => addAll(many),
    style: {
      marginTop: 8
    }
  }, React.createElement("span", null, "Add ", many.length, " names")), note && React.createElement("div", {
    role: "status",
    style: {
      fontSize: 13,
      color: "var(--muted)",
      marginTop: 8
    }
  }, note), hits === "down" && React.createElement("div", {
    role: "status",
    style: {
      fontSize: 13,
      color: "var(--muted)",
      marginTop: 8
    }
  }, "Couldn't reach Apple Music's search. Try again in a moment."), Array.isArray(hits) && React.createElement("div", {
    "data-taste-hits": true,
    style: {
      marginTop: 4
    }
  }, !hits.length && React.createElement("div", {
    role: "status",
    style: {
      fontSize: 13,
      color: "var(--muted)",
      padding: "8px 0"
    }
  }, "No artist by that name on Apple Music."), hits.map(h => React.createElement("button", {
    key: h.id,
    onClick: () => {
      if (!has(h.name)) toggle({
        name: h.name,
        id: h.id
      });
      setQ("");
      setHits(null);
    },
    style: {
      display: "flex",
      width: "100%",
      minHeight: 44,
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      padding: "0 4px",
      background: "none",
      border: 0,
      borderBottom: "1px solid var(--line)",
      color: "var(--ink)",
      font: "inherit",
      fontSize: 15,
      textAlign: "left",
      cursor: "pointer"
    }
  }, React.createElement("span", null, h.name), React.createElement("span", {
    style: {
      fontSize: 13,
      color: "var(--muted)"
    }
  }, h.genre)))), mix?.unclear?.length > 0 && React.createElement("div", {
    role: "status",
    style: {
      fontSize: 13,
      color: "var(--muted)",
      lineHeight: 1.45,
      marginTop: 10
    }
  }, "Left out because Apple Music has no clear match: ", mix.unclear.slice(0, 6).join(", "), ". Type the name and tap the right artist to add them."), fresh.length > 0 && React.createElement("div", {
    "data-taste-why": true,
    style: {
      marginTop: 16
    }
  }, React.createElement("div", {
    className: "duo-label duo-ink2",
    style: {
      marginBottom: 4
    }
  }, "NEW TO YOU, AND WHY"), (all ? fresh : fresh.slice(0, 5)).map(a => React.createElement("div", {
    key: a.key,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      borderBottom: "1px solid var(--line)"
    }
  }, React.createElement("button", {
    onClick: () => setState(s => ({
      ...s,
      artist: a.act.id
    })),
    style: {
      display: "flex",
      flex: 1,
      minWidth: 0,
      minHeight: 56,
      alignItems: "center",
      gap: 12,
      padding: "6px 0",
      background: "none",
      border: 0,
      color: "var(--ink)",
      font: "inherit",
      textAlign: "left",
      cursor: "pointer"
    }
  }, React.createElement(ArtistSwatch, {
    artist: a.act,
    size: 40
  }), React.createElement("span", {
    style: {
      minWidth: 0
    }
  }, React.createElement("span", {
    style: {
      display: "block",
      fontSize: 15,
      fontWeight: 600
    }
  }, a.act.name), React.createElement("span", {
    style: {
      display: "block",
      fontSize: 13,
      color: "var(--muted)",
      lineHeight: 1.35
    }
  }, a.reason))), React.createElement("button", {
    className: "duo-chip",
    "aria-pressed": has(a.name),
    "aria-label": `I already love ${a.name}`,
    onClick: () => toggle({
      name: a.name,
      id: a.id
    })
  }, React.createElement("span", null, has(a.name) ? "Favorite" : "Know them")))), fresh.length > 5 && !all && React.createElement("button", {
    className: "duo-chip",
    onClick: () => setAll(true)
  }, React.createElement("span", null, "Show all ", fresh.length))));
}
Object.assign(window, {
  TasteMix,
  tasteSeeds,
  tasteMixPlan,
  tasteMixFor,
  tasteMixNote,
  tastePickSongs,
  tasteChain,
  tasteOrder,
  tasteNameList,
  tasteStarters,
  readTastePicks
});