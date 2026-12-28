// The taste playlist (taste-mix.jsx): favorites in, acts on the bill that sound
// like them and are new to the listener out. Runs the real compiled build in a
// vm against a made-up Apple Music catalog, so every rule has a case that breaks
// it. No network.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = f => readFileSync(join(ROOT, "build", f), "utf8");
let checks = 0, failures = 0;
const check = (ok, name, detail) => { checks++; if (ok) console.log(`  ✓ ${name}`); else { failures++; console.log(`  ✗ ${name}${detail ? `: ${detail}` : ""}`); } };

const noop = () => {}, store = {};
const ctx = {
  console: { log: noop, warn: noop, error: noop }, URL, URLSearchParams, TextEncoder, Promise, Date, Math, JSON, setTimeout, clearTimeout,
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  location: { hostname: "localhost", search: "", hash: "", pathname: "/", href: "http://localhost/", origin: "http://localhost" },
  navigator: { userAgent: "node" }, document: { createElement: () => ({}), head: { appendChild: noop }, addEventListener: noop },
  addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, CustomEvent: function () {}, fetch: async () => { throw new Error("no network"); },
  _b2bParts: n => n.split(/ b2b /i), nameLookupHeld: n => n === "Held Act", photoLookupName: n => n, React: { createElement: noop },
};
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ["spotify-api.js", "taste-mix.js"]) vm.runInContext(read(f), ctx, { filename: f });

// ── The catalog: id → { name, genre, near: [ids], songs } ──
const A = {}, day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const songsOf = name => Array.from({ length: 8 }, (_, i) => ({ name: `${name} ${i + 1}`, by: name, date: day(i === 4 ? 60 : 3000), genre: "House" }));
const artist = (id, name, near = [], x = {}) => { A[id] = { id, name, near, genre: x.genre || "House", songs: x.songs || songsOf(name) }; };
const techno = Array.from({ length: 10 }, (_, i) => `t${i}`), bass = Array.from({ length: 10 }, (_, i) => `b${i}`);
techno.forEach((id, i) => artist(id, `Techno ${i}`, ["f1", ...techno.filter(x => x !== id)]));
bass.forEach((id, i) => artist(id, `Bass ${i}`, ["f2", ...bass.filter(x => x !== id)]));
artist("f1", "Fav Techno", ["hub", ...techno.slice(0, 7), "mid", "lib", "held", "twinA"]);
artist("f2", "Fav Bass", ["hub", ...bass, "twinB"]);
artist("hub", "Hub", ["p1", "p2", "p3", "p4"]);
["p1", "p2", "p3", "p4"].forEach(p => artist(p, `Pop ${p}`, ["hub"]));
artist("mid", "Mid", ["deep", ...techno]);
artist("deep", "Deep Cut", [...techno, "mid"]);
artist("lib", "Library Act", techno); artist("held", "Held Act", techno);
artist("twinA", "Twin", techno); artist("twinB", "Twin", bass);
artist("big", "Famous", techno); artist("small1", "Famous", []); artist("small2", "Famous", []);
artist("rap", "Loud Name", bass, { genre: "Hip-Hop/Rap" }); artist("dj", "Loud Name", techno);
artist("lone", "Loner", ["far"]); artist("far", "Nobody Near", ["lone"]);

const views = a => ({
  "similar-artists": { data: a.near.map(id => ({ id, attributes: { name: A[id].name } })) },
  "top-songs": { data: a.songs.map((s, i) => ({ id: `${a.id}-${i}`, attributes: { name: s.name, artistName: s.by, releaseDate: s.date, durationInMillis: s.ms || 200000, genreNames: [s.genre, "Music"] } })) },
});
let asked = [];
const catalog = async path => {
  asked.push(path);
  const q = new URLSearchParams(path.split("?")[1]);
  if (path.startsWith("artists?")) return { data: q.get("ids").split(",").map(id => ({ id, attributes: { name: A[id].name, genreNames: [A[id].genre] }, views: views(A[id]) })) };
  const same = Object.values(A).filter(a => a.name.toLowerCase() === q.get("term").toLowerCase());
  if (q.get("types") === "artists") return { results: { artists: { data: same.map(a => ({ id: a.id, attributes: { name: a.name, genreNames: [a.genre] } })) } } };
  return { results: { songs: { data: same.length ? Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, attributes: { name: `Hit ${i}`, artistName: same[0].name, genreNames: ["Dance"] }, relationships: { artists: { data: [{ id: same[0].id }] } } })) : [] } } };
};
const act = name => ({ id: name.toLowerCase().replace(/\W+/g, "-"), name });
const lineup = ["Fav Techno", ...techno.map(i => A[i].name), ...bass.slice(1).map(i => A[i].name), "Bass 0 B2B Somebody", "Hub", "Deep Cut", "Library Act", "Held Act", "Twin"].map(act);
const plan = (lists, extra = {}) => { asked = []; return ctx.tasteMixPlan({ seeds: ctx.tasteSeeds(lists), lineup, catalog, ...extra }); };
const names = r => r.acts.filter(a => a.isNew).map(a => a.name);

// ── Which acts ──
const two = await plan({ pick: ["Fav Techno", "Fav Bass"], library: ["Library Act"] });
const got = names(two);
check(got.length === 14, "a full mix brings 14 acts new to the listener", String(got.length));
const t = got.filter(n => /^Techno/.test(n)).length, b = got.filter(n => /^Bass/.test(n)).length;
check(t >= 5 && b >= 5, "both favorites are served, not only the loudest", `${t} techno, ${b} bass`);
check(!got.includes("Library Act"), "an act already in the library is not called new");
check(!got.includes("Held Act"), "an act we have not linked is left out");
check(!got.includes("Twin"), "a name that means two artists is left out");
check(got.indexOf("Hub") < 0, "the name everyone's list leads to does not push out real neighbors", got.join(", "));
check(two.acts.some(a => a.name === "Fav Techno" && !a.isNew) && two.order.filter(x => x.act.name === "Fav Techno").length === 1, "a favorite who plays here gets one song");
const b2b = two.acts.find(a => a.name === "Bass 0");
check(!got.includes("Bass 0") || b2b.act.name === "Bass 0 B2B Somebody", "a B2B is found by either side");
check(asked.length <= 60, "few enough requests for Apple", String(asked.length));

const one = await plan({ pick: ["Fav Techno"] });
check(names(one).includes("Deep Cut"), "an act two steps away is found", names(one).join(", "));
check(one.acts.find(a => a.name === "Deep Cut")?.reason === "Close to Fav Techno, by way of Mid", "and says how", one.acts.find(a => a.name === "Deep Cut")?.reason);
check(one.acts.find(a => a.name === "Techno 0").reason === "Similar to Fav Techno", "a direct neighbor says who it is similar to");
check(names(await plan({ pick: ["Nobody Near"] })).length === 0, "no act is called close when none is");

const headliner = names(await plan({ pick: ["Fav Techno", "Fav Bass"] }, { bigNames: ["Techno 0"] }));
check(headliner.indexOf("Techno 0") !== 0 && headliner.length === 14, "a headliner is not the first discovery", headliner.join(", "));
const many = ctx.tasteSeeds({ pick: Array.from({ length: 30 }, (_, i) => `Fan ${i}`) });
check(many.length === 12, "any number of favorites, a dozen asked about", String(many.length));

const listed = ctx.tasteNameList("1. KETTAMA\n2) Prospa\n- Cloonee, KI/KI; kettama");
check(listed.join("|") === "KETTAMA|Prospa|Cloonee|KI/KI", "a pasted list is names, once each", listed.join("|"));
check(ctx.tasteNameList("Chase & Status").length === 1, "one name is not a list");

// ── Whose name it is ──
const famous = await plan({ pick: ["Famous"] });
check(famous.seeds[0]?.id === "big", "a famous name shared by others means the one every song belongs to");
lineup.push(act("Loud Name"));
check((await plan({ pick: ["Loud Name"] })).unclear.includes("Loud Name"), "a name on this bill is never taken for a rapper of the same name");
lineup.pop();
check((await plan({ pick: [{ name: "Loud Name", id: "dj" }] })).seeds[0].id === "dj", "a favorite chosen from the search keeps the artist that was tapped");

check(ctx.tasteSeeds({ saved: [{ id: "edcmx27-fisher", name: "Fisher" }] })[0].id === null, "a saved set's own id is never sent to Apple as an artist's");

// ── The order, and building again ──
const ids = two.order.map(x => x.act.id);
check(ids.every((x, i) => x !== ids[i + 1]), "an act never plays twice in a row");
check(new Set(two.order.map(x => x.song.id)).size === two.order.length, "no song twice");
const kinds = two.order.slice(0, two.acts.length).map(x => x.act.name.replace(/Fav /, "").split(" ")[0]);
check(kinds.filter((k, i) => i && k !== kinds[i - 1]).length <= 2, "neighbors sound alike: techno together, bass together", kinds.join(" "));
const last = { acts: two.acts.map(a => a.act.id), songs: two.order.map(x => x.song.id) };
const again = await plan({ pick: ["Fav Techno", "Fav Bass"], library: ["Library Act"] }, { last });
check(!again.order.some(x => last.songs.includes(x.song.id)), "building again repeats no song");
check(names(again).filter(n => !got.includes(n)).length >= 4, "and brings other acts forward", names(again).filter(n => !got.includes(n)).join(", "));

// ── Which songs ──
const song = (id, name, by, x = {}) => ({ id, attributes: { name, artistName: by, releaseDate: x.date || "2015-01-01", durationInMillis: (x.secs || 200) * 1000, genreNames: [x.genre || "House"] } });
const pick = (songs, n, o = {}) => ctx.tastePickSongs("Act", songs, n, { isNew: true, usedTitles: new Set(), ...o }).map(x => x.song.id).join(",");
const base = [song("live", "Hit (Live)", "Act"), song("mixed", "Hit (Mixed)", "Act"), song("intro", "Intro", "Act"), song("short", "Tag", "Act", { secs: 40 }), song("other", "Hit", "Someone"), song("hit", "Hit", "Act"), song("two", "Second", "Act"), song("new", "Fresh", "Act", { date: day(30) })];
check(pick(base, 1) === "hit", "opens with the best known real song: no live cut, DJ mix, intro or stranger", pick(base, 1));
check(pick(base, 2) === "hit,new", "then something recent", pick(base, 2));
check(pick([song("r", "Hit (Other Remix)", "Act"), song("o", "Second", "Act")], 1) === "o", "someone else's remix does not introduce an act");
check(pick([song("pop", "Crossover", "Act", { genre: "Pop" }), song("a", "Club", "Act"), song("b", "Club Two", "Act")], 1) === "a", "nor does the one song that is not their sound");
check(pick([song("a", "Hit", "Act"), song("b", "Together", "Act & Fav Techno")], 1, { favorites: ctx.tasteSeeds({ pick: ["Fav Techno"] }) }) === "b", "a song with a favorite on it comes first");
check(pick([song("a", "Hit", "Act"), song("a2", "Hit (Extended Mix)", "Act"), song("b", "Second", "Act")], 2) === "a,b", "one song, one version");

console.log(failures ? `✗ taste mix: ${failures} of ${checks} failed` : `✓ taste mix: ${checks} checks`);
process.exit(failures ? 1 : 0);
