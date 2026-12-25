// The /crossed/ page. One person picks the sets they saw (from their photos'
// times, or by tapping), sends a link, and the other person does the same. The
// answer is worked out on the second person's phone. Nothing is uploaded: the
// link carries the picked sets after the "#", which browsers never send to a
// server, and neither person is shown the other's full list.
(function () {
  "use strict";
  var X = window.PlurskyCrossed, P = window.PlurskyPhotos, F = window.PlurskyCrossedFilm;
  var app = document.getElementById("app"), sayEl = document.getElementById("say");
  var EDS = window.PLURSKY_CROSSED_EDITIONS_URL || "../data/historical/editions/";
  var STORE = "https://apps.apple.com/us/app/plursky-live/id6768888507?pt=128699342&ct=web-crossed&mt=8";
  var KEY = "plursky_crossed_v1";
  var rows = [], byId = {}, cache = {}, raf = 0;
  var me = { name: "", sets: {}, days: {}, eds: [] };   // sets: setId → edition; days: "ed|n" → true
  var hits = {};                                        // edition → { sure, times: [{ d, at }] } from photos
  var them = null;                                      // decoded link
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var say = function (s) { sayEl.textContent = ""; setTimeout(function () { sayEl.textContent = s; }, 30); };
  var track = function (n, p) { try { window.plurskyTrack && window.plurskyTrack(n, p); } catch (e) {} };
  var fold = function (s) { return String(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(); };
  var BACK = '<button class="back" id="back">Back</button>';
  function save() { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch (e) {} }
  function show(html, focus) {
    cancelAnimationFrame(raf); app.innerHTML = '<div class="top"><a class="wm" href="https://plursky.com/">PLURSKY</a>' + (html.indexOf(BACK) === 0 ? BACK + '</div>' + html.slice(BACK.length) : '</div>' + html); window.scrollTo(0, 0);
    var h = app.querySelector("h1,h2"); if (h && focus !== false) { h.tabIndex = -1; h.focus({ preventScroll: true }); h.style.outline = "none"; }
  }
  var on = function (sel, ev, fn) { app.querySelectorAll(sel).forEach(function (el) { el.addEventListener(ev, function (e) { fn(el, e); }); }); };
  function load(id) { return cache[id] || (cache[id] = fetch(EDS + id + ".json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(X.index).catch(function (e) { delete cache[id]; throw e; })); }
  var picked = function () { return Object.keys(me.sets).length; };
  var daysOf = function (id) { return Object.keys(me.days).filter(function (k) { return k.split("|")[0] === id; }).length; };
  var setsOf = function (id) { return Object.keys(me.sets).filter(function (k) { return me.sets[k] === id; }).length; };
  var dayName = function (l) { return String(l || "").replace(/^Weekend (\d) · /, "W$1 "); };
  function range(e) { var a = e.days[0].date, b = e.days[e.days.length - 1].date; return X.dateWords(a, true).replace(/, \d{4}$/, "") + (a === b ? "" : " to " + X.dateWords(b, true).replace(/, \d{4}$/, "")); }
  function drawLoop(cv, d, from) { cv.width = 540; cv.height = 960; var c = cv.getContext("2d"), still = matchMedia("(prefers-reduced-motion:reduce)").matches; if (still) return F.still(c, d); var t0 = performance.now() - (from || 0) * 1000; var tick = function () { if (!cv.isConnected) return; var t = (performance.now() - t0) / 1000; F.draw(c, t % (F.DUR + 1.5) > F.DUR ? F.DUR : t % (F.DUR + 1.5), d); raf = requestAnimationFrame(tick); }; tick(); }

  // ── 1. Start ────────────────────────────────────────────────────────────
  function start() {
    var who = them && them.name;
    show('<h1>' + (them ? (who ? esc(who) + " thinks you two crossed paths." : "Did you two cross paths?") : "Did you two cross paths?") + '</h1>' +
      '<p class="dim">' + (them ? "Before you met, you may have been in the same crowd. Add your festivals and find out." : "Before you met, you may have been in the same crowd. You each add your festivals, and Plursky finds the set you both saw.") + '</p>' +
      '<canvas class="hero" id="hero" aria-hidden="true"></canvas>' +
      '<button class="full primary" id="photos">Find mine from my photos</button><button class="full" id="pick">Pick them myself</button>' +
      '<p class="dim small" style="margin-top:14px">Your photos never leave your phone. Plursky only reads when they were taken.</p><input id="file" type="file" accept="image/*,.heic" multiple hidden>' +
      (picked() || me.eds.length ? '<button class="full" id="go">Carry on where I left off</button>' : ""), false);
    var cv = document.getElementById("hero"); cv.width = 900; cv.height = 720; hero(cv);
    on("#photos", "click", function () { document.getElementById("file").click(); });
    on("#file", "change", function (el) { if (el.files.length) scan([].slice.call(el.files)); });
    on("#pick", "click", function () { track("photo_scan_started", { source: "crossed", mode: "pick" }); festivals(); });
    on("#go", "click", function () { me.eds.length ? festivals() : festivals(); });
  }
  function hero(cv) {
    var c = cv.getContext("2d"), t0 = performance.now(), still = matchMedia("(prefers-reduced-motion:reduce)").matches;
    var tick = function () {
      if (!cv.isConnected) return; var t = still ? 5 : ((performance.now() - t0) / 1000) % 9;
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = "#1E2829"; c.fillRect(0, 0, 900, 720);
      for (var i = 0; i < 300; i++) { var x = (i * 379.3) % 900, y = (i * 213.7 + Math.sin(t + i) * 5) % 720, d = Math.hypot(x - 450, y - 330), r = t > 5 ? Math.exp(-Math.pow((d - (t - 5) * 260) / 50, 2)) : 0; c.globalAlpha = 0.16 + (i % 5) * 0.05 + r * 0.8; c.fillStyle = r > 0.3 ? "#FFC545" : "#F2F3EB"; c.beginPath(); c.arc(x, y, 2.5 + (i % 3) + r * 3, 0, 7); c.fill(); }
      [[-1, "#FF6B4A"], [1, "#88D7C8"]].forEach(function (s) {
        var pt = function (k) { return [450 + s[0] * 470 * Math.pow(1 - k, 1.2) * Math.cos(k * 3) , 330 + s[0] * 260 * (1 - k) * Math.sin(k * 5 + 1)]; }, K = Math.min(1, t / 5), n = 80;
        for (var i = 1; i <= n * K; i++) { var a = pt((i - 1) / n), b = pt(i / n); c.globalAlpha = 0.15 + 0.85 * i / (n * K); c.strokeStyle = s[1]; c.lineWidth = 7; c.lineCap = "round"; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
        var e = pt(K); c.globalAlpha = 1; c.fillStyle = s[1]; c.beginPath(); c.arc(e[0], e[1], 17, 0, 7); c.fill();
      });
      if (!still) raf = requestAnimationFrame(tick);
    }; tick();
  }

  // ── 2. Photos → festival years ─────────────────────────────────────────
  async function scan(files) {
    track("photo_scan_started", { source: "crossed", files: files.length });
    show('<h2>Reading your photos</h2><p class="dim" id="n">0 of ' + files.length + '</p><div class="prog"><i id="p"></i></div>');
    var read = 0, dated = 0, i = 0; hits = {};
    var one = async function () {
      while (i < files.length) {
        var f = files[i++], r = null; try { r = await P.read(f); } catch (e) {}
        read++; if (r) { dated++; P.place(r, rows).forEach(function (h) { var x = hits[h.id] || (hits[h.id] = { sure: 0, times: [] }); if (h.sure) x.sure++; x.times.push({ d: h.d, at: h.at }); }); }
        if (read % 5 === 0 || read === files.length) { var n = document.getElementById("n"); if (n) { n.textContent = read + " of " + files.length; document.getElementById("p").style.width = 100 * read / files.length + "%"; } }
      }
    };
    await Promise.all([one(), one(), one(), one()]);
    // A festival the photo's own location confirms is added; a date alone is only offered.
    Object.keys(hits).forEach(function (id) { if (hits[id].sure && me.eds.indexOf(id) < 0) me.eds.push(id); });
    save(); festivals({ scanned: files.length, dated: dated });
  }

  // ── 3. Which festivals ─────────────────────────────────────────────────
  function festivals(info) {
    var maybe = Object.keys(hits).filter(function (id) { return !hits[id].sure && me.eds.indexOf(id) < 0; }).sort(function (a, b) { return hits[b].times.length - hits[a].times.length || byId[b].size - byId[a].size; });
    var head = info ? (me.eds.length ? "We found " + (me.eds.length === 1 ? "a festival" : me.eds.length + " festivals") + " in your photos." : maybe.length ? "Were you at any of these?" : "Which festivals did you go to?") : "Which festivals did you go to?";
    var line = info ? (!info.dated ? "Those photos don't say when they were taken. Add your festivals here instead." : !me.eds.length && maybe.length ? "Your photos have the dates but not the place, so tap the ones you were at." : !me.eds.length ? "None of those photos were taken during a festival we know. Add yours here." : "Add any we missed.") : "Every year counts. The older the better.";
    show('<h2>' + head + '</h2><p class="dim">' + line + '</p><ul class="list" id="mine"></ul><ul class="list" id="maybe" style="border:0;margin:0"></ul>' +
      '<label class="sr" for="q">Search festivals</label><input id="q" type="search" placeholder="Search, like EDC 2019" autocomplete="off" style="margin-top:18px"><ul class="list" id="res"></ul><div class="bar"><div><button class="primary" id="next"></button></div></div>');
    var item = function (e, on) { return '<li><button class="row" data-ed="' + e.id + '" aria-pressed="' + on + '"><span class="g"><b>' + esc(e.name) + '</b><small>' + range(e) + (setsOf(e.id) ? " · " + setsOf(e.id) + (setsOf(e.id) === 1 ? " set" : " sets") : "") + '</small></span><span class="tick" aria-hidden="true"></span></button></li>'; };
    var paint = function () {
      document.getElementById("mine").innerHTML = me.eds.map(function (id) { return item(byId[id], true); }).join("");
      document.getElementById("mine").hidden = !me.eds.length;
      document.getElementById("maybe").innerHTML = maybe.filter(function (id) { return me.eds.indexOf(id) < 0; }).slice(0, 12).map(function (id) { return item(byId[id], false); }).join("");
      var words = fold(document.getElementById("q").value).split(/\s+/).filter(Boolean);
      var r = !words.length ? (maybe.length && info ? [] : POP.map(function (id) { return byId[id]; }).filter(Boolean)) : rows.filter(function (e) { return words.every(function (w) { return e.hay.indexOf(w) >= 0; }); });
      r = r.filter(function (e) { return me.eds.indexOf(e.id) < 0; });
      document.getElementById("res").innerHTML = r.slice(0, 30).map(function (e) { return item(e, false); }).join("") || (words.length ? '<li><p class="dim" style="padding:14px 2px;margin:0">No match. We have ' + rows.length + ' festival years since 2010, and more every week.</p></li>' : "");
      var b = document.getElementById("next"); b.disabled = !me.eds.length; b.textContent = me.eds.length ? "Next: what you saw" : "Pick a festival";
      on("[data-ed]", "click", function (el) { var id = el.dataset.ed, k = me.eds.indexOf(id), q = document.getElementById("q"); if (k < 0) { me.eds.push(id); load(id).catch(function () {}); say(byId[id].name + " added"); if (q.value) { q.value = ""; } } else { me.eds.splice(k, 1); Object.keys(me.sets).forEach(function (s) { if (me.sets[s] === id) delete me.sets[s]; }); Object.keys(me.days).forEach(function (s) { if (s.indexOf(id + "|") === 0) delete me.days[s]; }); say(byId[id].name + " removed"); } save(); paint(); });
    };
    document.getElementById("q").addEventListener("input", paint); paint();
    me.eds.forEach(function (id) { load(id).catch(function () {}); });
    document.getElementById("next").addEventListener("click", function () { sets(0); });
  }
  var POP = ["edc-las-vegas-2023", "edc-las-vegas-2022", "coachella-2023", "ultra-miami-2023", "edc-las-vegas-2019", "coachella-2018", "tomorrowland-2019", "electric-forest-2022"];

  // ── 4. What you saw, one festival at a time ────────────────────────────
  async function sets(i) {
    var id = me.eds[i], e = byId[id], last = i === me.eds.length - 1;
    show(BACK + '<h2>' + esc(e.name) + '</h2><p class="dim" id="lead">Getting the lineup</p>');
    on("#back", "click", function () { i ? sets(i - 1) : festivals(); });
    var ix; try { ix = await load(id); } catch (err) {
      document.getElementById("lead").textContent = "The lineup didn't load. Check your connection.";
      app.insertAdjacentHTML("beforeend", '<button class="full primary" id="again">Try again</button><button class="full" id="skip">Skip this one</button>');
      on("#again", "click", function () { sets(i); }); on("#skip", "click", function () { last ? done() : sets(i + 1); }); return;
    }
    var times = (hits[id] ? hits[id].times : []).slice().sort(function (a, b) { return a.at - b.at; }), timed = ix.list.some(function (s) { return s.start != null; });
    // Photos → at most eight "who was this?" moments, one per set-length of time.
    var moments = []; times.forEach(function (t) { var m = moments[moments.length - 1]; if (!m || t.at - m.at > 40 || t.d !== m.d) moments.push({ d: t.d, at: t.at, n: 1 }); else m.n++; });
    moments = moments.filter(function (m) { return ix.list.some(function (s) { return s.day === m.d && s.start != null && s.start <= m.at + 5 && (s.end == null ? s.start + 90 : s.end) >= m.at - 5; }); }).sort(function (a, b) { return b.n - a.n; }).slice(0, 8).sort(function (a, b) { return a.at - b.at; });
    var day = moments.length ? moments[0].d : (Object.keys(me.days).filter(function (k) { return k.indexOf(id + "|") === 0; }).map(function (k) { return +k.split("|")[1]; })[0] || 1);
    document.getElementById("lead").textContent = moments.length ? "You took photos at these times. Tap who you were watching." : "Tap everyone you saw. A few is plenty.";
    app.insertAdjacentHTML("beforeend", (moments.length ? '<div class="tabs" role="tablist" id="mom"></div>' : "") + (e.days.length > 1 ? '<div class="tabs" role="tablist" id="days"></div>' : "") + '<label class="sr" for="aq">Search artists</label><input id="aq" type="search" placeholder="Search artists" autocomplete="off" style="margin-top:12px"><ul class="list" id="acts"></ul><div class="bar"><div><button class="primary" id="next"></button></div></div>');
    var now = moments.length ? 0 : -1;
    var row = function (s) { var on = !!me.sets[s.id]; return '<li><button class="row" data-set="' + esc(s.id) + '" aria-pressed="' + on + '">' + (s.start != null ? '<span class="t">' + X.clock(s.start) + '</span>' : "") + '<span class="g"><b>' + esc(s.artist) + '</b><small>' + esc([s.stage, q() ? dayName(s.dayLabel) : ""].filter(Boolean).join(", ")) + '</small></span><span class="tick" aria-hidden="true"></span></button></li>'; };
    var q = function () { return fold(document.getElementById("aq").value).trim(); };
    var paint = function () {
      var list, w = q();
      if (w) list = ix.list.filter(function (s) { return fold(s.artist).indexOf(w) >= 0; });
      else if (now >= 0) { var m = moments[now]; list = ix.list.filter(function (s) { return s.day === m.d && s.start != null && s.start <= m.at + 5 && (s.end == null ? s.start + 90 : s.end) >= m.at - 5; }); }
      else list = ix.list.filter(function (s) { return s.day === day; });
      document.getElementById("acts").innerHTML = (!w && now < 0 ? '<li><button class="row" data-day="' + day + '" aria-pressed="' + !!me.days[id + "|" + day] + '"><span class="g"><b>I was there ' + (e.days.length > 1 ? "on " + esc(dayName(e.days[day - 1].label) || "this day") : "") + '</b><small>Even if you can\'t remember who you saw</small></span><span class="tick" aria-hidden="true"></span></button></li>' : "") + list.slice(0, 400).map(row).join("") || '<li><p class="dim" style="padding:14px 2px;margin:0">Nobody by that name here.</p></li>';
      var mo = document.getElementById("mom"), da = document.getElementById("days");
      if (mo) mo.innerHTML = moments.map(function (m, k) { return '<button role="tab" data-m="' + k + '" aria-selected="' + (now === k) + '">' + (e.days.length > 1 ? esc(X.dateWords(e.days[m.d - 1].date).slice(0, 3)) + " " : "") + X.clock(m.at) + '</button>'; }).join("") + '<button role="tab" data-m="-1" aria-selected="' + (now < 0) + '">Full lineup</button>';
      if (da) { da.hidden = now >= 0 || !!w; da.style.display = da.hidden ? "none" : ""; da.innerHTML = e.days.map(function (d) { return '<button role="tab" data-d="' + d.d + '" aria-selected="' + (day === d.d) + '">' + esc(dayName(d.label) || "Day " + d.d) + '</button>'; }).join(""); }
      var b = document.getElementById("next"), n = setsOf(id); b.textContent = (last ? "Done" : "Next: " + byId[me.eds[i + 1]].name) + (n ? " (" + n + (n === 1 ? " set)" : " sets)") : "");
      on("[data-set]", "click", function (el) { var s = el.dataset.set; if (me.sets[s]) delete me.sets[s]; else { me.sets[s] = id; me.days[id + "|" + ix.sets[s].day] = true; } el.setAttribute("aria-pressed", !!me.sets[s]); save(); var k = setsOf(id); b.textContent = (last ? "Done" : "Next: " + byId[me.eds[i + 1]].name) + (k ? " (" + k + (k === 1 ? " set)" : " sets)") : ""); if (now >= 0 && me.sets[s] && now < moments.length - 1) setTimeout(function () { if (document.contains(el)) { now++; paint(); } }, 380); });
      on("[data-day]", "click", function (el) { var k = id + "|" + el.dataset.day; if (me.days[k]) delete me.days[k]; else me.days[k] = true; el.setAttribute("aria-pressed", !!me.days[k]); save(); });
      on("[data-m]", "click", function (el) { now = +el.dataset.m; document.getElementById("aq").value = ""; paint(); });
      on("[data-d]", "click", function (el) { day = +el.dataset.d; paint(); });
    };
    if (!timed) document.getElementById("lead").textContent = "We have who played but not when. Tap everyone you saw.";
    document.getElementById("aq").addEventListener("input", paint); paint();
    document.getElementById("next").addEventListener("click", function () { if (!setsOf(id) && !daysOf(id)) e.days.forEach(function (d) { if (hits[id] && hits[id].times.some(function (t) { return t.d === d.d; })) me.days[id + "|" + d.d] = true; }); save(); last ? done() : sets(i + 1); });
  }

  function mine() { return { name: me.name, sets: Object.keys(me.sets).map(function (s) { return { e: me.sets[s], s: s }; }), days: Object.keys(me.days).map(function (k) { var i = k.lastIndexOf("|"); return { e: k.slice(0, i), d: +k.slice(i + 1) }; }) }; }
  var base = function () { return location.href.split("#")[0]; };

  // ── 5. Send it, or see the answer ──────────────────────────────────────
  function done() {
    if (!picked() && !Object.keys(me.days).length) return festivals();
    if (them) return answer();
    show('<button class="back" id="back">Back</button><h2>Now ask someone.</h2><p class="dim">Your partner, your best friend, the person you met last year. Send them the link. They add theirs and you find out together.</p>' +
      '<label for="name" class="small dim">Your first name</label><input id="name" type="text" maxlength="24" autocomplete="given-name" value="' + esc(me.name) + '" style="margin-top:6px"><button class="full primary" id="send">Send the link</button><button class="full" id="copy">Copy the link</button>' +
      '<details><summary>What the link carries</summary><p class="dim small">Your first name and the ' + picked() + (picked() === 1 ? " set" : " sets") + ' and days you picked, so their phone can compare. They are shown only what you two have in common. No photos, no locations, and nothing is saved on our servers.</p></details>');
    var link = function () { me.name = X.cleanName(document.getElementById("name").value); save(); return base() + "#" + X.encode(mine()); };
    on("#back", "click", function () { sets(me.eds.length - 1); });
    on("#send", "click", async function (b) { var u = link(); if (navigator.share) { try { await navigator.share({ title: "Did we cross paths?", text: "I think we were at the same set before we met. Add yours and find out.", url: u }); track("festival_opened", { source: "crossed", mode: "invite" }); } catch (e) {} } else copy(u, b); });
    on("#copy", "click", function (b) { copy(link(), b); });
  }
  async function copy(u, b) { var was = b.textContent; try { await navigator.clipboard.writeText(u); b.textContent = "Copied"; say("Link copied"); } catch (e) { window.prompt("Copy this link", u); } setTimeout(function () { if (b.isConnected) b.textContent = was; }, 1600); }

  async function answer() {
    show('<h2>Comparing your nights</h2><p class="dim">One second.</p>');
    var M = mine(), want = {}; them.editions.forEach(function (b) { want[b.code] = 1; });
    var ids = rows.filter(function (e) { return want[e.code]; }).map(function (e) { return e.id; }), all = ids.concat(me.eds.filter(function (id) { return ids.indexOf(id) < 0; }));
    var by = {}, fail = 0; await Promise.all(all.map(function (id) { return load(id).then(function (ix) { by[X.code(id)] = ix; }, function () { fail++; }); }));
    if (fail) { show('<h2>That didn\'t load.</h2><p class="dim">Check your connection and try again. Your picks are saved.</p><button class="full primary" id="again">Try again</button>'); on("#again", "click", answer); return; }
    var A = X.resolve(X.decode(X.encode(M)), by), B = X.resolve(them, by);
    var r = X.match(A, B); reveal(r, "", them.name);
  }
  function reveal(r, a, b) {
    var w = X.words(r, a, b), d = { yes: !!w.yes, head: w.head, big: w.big, line: w.line, when: w.when, names: (a || "You") + " and " + (b || "them"), me: a || "You", them: b || "Them", opener: "Before you met…", where: r.kind === "none" ? "Two people, two different summers." : [r.a && (r.a.edition || ""), w.yes ? "" : ""].filter(Boolean).join("") };
    show('<canvas class="film" id="film" role="img" aria-label="' + esc([w.head, w.big, w.line, w.when].filter(Boolean).join(" ")) + '"></canvas><div id="words" class="sr">' + esc([w.head, w.big, w.line, w.when, w.more].filter(Boolean).join(" ")) + '</div>' + (w.more ? '<p class="note">' + esc(w.more) + '</p>' : "") +
      '<button class="full primary" id="film-save">Save the film</button><div class="prog" id="fp" hidden><i></i></div><div class="two"><button id="img">Save the picture</button><button id="tell">' + (b ? "Tell " + esc(b) : "Tell them") + '</button></div><button class="full" id="ask">Ask someone else</button>' +
      '<a class="btn full" href="' + STORE + '" rel="noopener">Keep every set you see with Plursky</a>');
    var cv = document.getElementById("film"); document.fonts.load("600 40px Sora").catch(function () {}).then(function () { if (cv.isConnected) drawLoop(cv, d); });
    track("festival_opened", { source: "crossed", mode: r.kind }); say([w.head, w.big, w.line, w.when].filter(Boolean).join(" "));
    var out = async function (blob, name, title) { var f = new File([blob], name, { type: blob.type }); if (navigator.canShare && navigator.canShare({ files: [f] }) && /iphone|ipad|android/i.test(navigator.userAgent)) { try { await navigator.share({ files: [f], title: title }); return; } catch (e) { if (e.name === "AbortError") return; } } var u = URL.createObjectURL(blob), l = document.createElement("a"); l.href = u; l.download = name; l.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); };
    var ready = null;
    on("#film-save", "click", async function (btn) {
      if (ready) return out(ready.blob, "crossed-paths." + (ready.type === "video/mp4" ? "mp4" : "webm"), "We crossed paths");
      btn.disabled = true; btn.textContent = "Making your film"; var p = document.getElementById("fp"); p.hidden = false; ready = null; var v = null;
      try { v = await F.record(d, function (k) { p.firstChild.style.width = 100 * k + "%"; }); } catch (e) {}
      p.hidden = true; btn.disabled = false; if (!v) { btn.textContent = "This phone can't record. Save the picture."; return; }
      ready = v; btn.textContent = "Share the film"; if (!/iphone|ipad|android/i.test(navigator.userAgent)) out(v.blob, "crossed-paths." + (v.type === "video/mp4" ? "mp4" : "webm"), "");
    });
    on("#img", "click", function () { var c = document.createElement("canvas"); c.width = 1080; c.height = 1920; F.still(c.getContext("2d"), d); c.toBlob(function (bl) { out(bl, "crossed-paths.png", "We crossed paths"); }, "image/png"); });
    on("#tell", "click", async function (btn) { var text = [w.head, w.big, w.line, w.when].filter(Boolean).join(" "); if (navigator.share) { try { await navigator.share({ title: "Did we cross paths?", text: text, url: base() }); } catch (e) {} } else copy(text + " " + base(), btn); });
    on("#ask", "click", function () { them = null; history.replaceState(null, "", base()); done(); });
  }

  // ── Boot ────────────────────────────────────────────────────────────────
  function fromHash() { them = location.hash.length > 1 ? X.decode(location.hash) : null; return location.hash.length > 1 && !them; }
  (async function () {
    try { var s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && s.sets && s.eds) me = s; } catch (e) {}
    var data = window.PLURSKY_CROSSED_EDITIONS || null;
    try { if (!data) data = await fetch("editions.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }); } catch (e) { show('<h2>That didn\'t load.</h2><button class="full primary" id="r">Try again</button>'); on("#r", "click", function () { location.reload(); }); return; }
    rows = data.editions.map(function (e) { var x = { id: e[0], name: e[1], fest: e[2], year: e[3], days: e[4].map(function (d, i) { var k = d.indexOf("|"); return { d: i + 1, date: d.slice(0, k), label: d.slice(k + 1) }; }), gps: e[5] ? [e[5][0], e[5][1]] : null, km: e[5] ? e[5][2] : 0, timed: !!e[6], size: e[7] }; x.code = X.code(x.id); x.hay = fold(x.name + " " + x.fest + " " + x.year + " " + (ALSO[x.id.replace(/-\d{4}$/, "")] || "")); byId[x.id] = x; return x; });
    me.eds = (me.eds || []).filter(function (id) { return byId[id]; }); me.days = me.days || {};
    var bad = fromHash(); start(); if (bad) app.querySelector("h1").insertAdjacentHTML("afterend", '<p class="note">That link was cut short. Ask them to send it again, or start your own.</p>');
    window.addEventListener("hashchange", function () { fromHash(); start(); });
  })();
  var ALSO = { "edc-las-vegas": "electric daisy carnival edclv vegas", "acl": "austin city limits", "tomorrowland": "tml belgium", "electric-forest": "ef", "ultra-miami": "umf ultra music festival", "beyond-wonderland-socal": "beyond" };
  window.__crossed = { reveal: reveal, load: load };
})();
