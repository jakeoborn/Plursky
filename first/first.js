// "Who did you see first?" (/first/). Reads first/data.json (gen-saw-first.mjs),
// keeps the picks in this browser, and draws the picture to share. A shared
// link carries the picks after the #, which browsers never send to a server.
(function () {
  "use strict";
  var KEY = "plursky_saw_first_v1", FIRST_ROWS = 8, CARD_ROWS = 5, UP_ROWS = 3;
  var POPULAR = ["edc-lv", "coachella", "ultra-miami", "lollapalooza", "electric-forest", "tomorrowland", "edc-orlando", "lost-lands"];
  var $ = function (id) { return document.getElementById(id); };
  var plain = function (s) { return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); };
  var DATA, ED = {}, picks = [], dropped = [], shared = false, showAll = false, moreRows = false, allUps = false, climbers = false, cardBlob = null, cardRun = 0;

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function clock(t) { var p = t.split(":"), h = +p[0]; return ((h + 11) % 12 + 1) + ":" + p[1] + " " + (h < 12 ? "AM" : "PM"); }
  function nth(n) { var t = n % 100, u = n % 10; return n + (t > 10 && t < 14 ? "th" : u === 1 ? "st" : u === 2 ? "nd" : u === 3 ? "rd" : "th"); }
  function slot(pos, of) { return pos === 1 ? "First set" : pos === of ? "Last set" : pos === of - 1 ? "Next to last set" : nth(pos) + " of " + of + " sets"; }
  function night(t) { var p = t.split(":"); return (p[0] < 8 ? +p[0] + 24 : +p[0]) * 60 + +p[1]; } // 1:00 AM belongs to the night before
  function plural(n, one) { return n + " " + one + (n === 1 ? "" : "s"); }

  function load() {
    try { var v = JSON.parse(localStorage.getItem(KEY) || "{}"); return { p: Array.isArray(v.p) ? v.p : [], x: Array.isArray(v.x) ? v.x : [] }; } catch (e) { return { p: [], x: [] }; }
  }
  function save() { if (!shared) try { localStorage.setItem(KEY, JSON.stringify({ p: picks, x: dropped })); } catch (e) { /* private mode: the page still works */ } }

  // #p=<editions>&x=<removed acts> is someone's list; #add=<edition> adds one to yours.
  function readHash() {
    var h = new URLSearchParams(location.hash.slice(1)), ids = function (v) { return (v || "").split(",").filter(Boolean); }, mine = load();
    shared = h.has("p") && ids(h.get("p")).some(function (id) { return ED[id]; });
    picks = shared ? ids(h.get("p")) : mine.p.concat(ids(h.get("add")).filter(function (id) { return mine.p.indexOf(id) < 0; }));
    dropped = shared ? ids(h.get("x")) : mine.x;
    picks = picks.filter(function (id, i) { return ED[id] && picks.indexOf(id) === i; });
    if (!shared && h.has("add")) { save(); history.replaceState(null, "", location.pathname + location.search); }
  }
  function shareUrl() {
    var here = finds(true).map(function (f) { return f.key; }), x = dropped.filter(function (k) { return here.indexOf(k) >= 0; });
    return "https://plursky.com/first/#p=" + picks.join(",") + (x.length ? "&x=" + x.join(",") : "");
  }

  // One line per act: the earliest time any of the picked festivals had it.
  function finds(all) {
    var by = {};
    picks.forEach(function (id) {
      ED[id].finds.forEach(function (f) {
        var a = DATA.acts[f[0]], was = by[f[0]];
        if ((!all && dropped.indexOf(f[0]) >= 0) || (was && was.date <= f[1])) return;
        by[f[0]] = { key: f[0], name: a.n, page: a.p, date: f[1], stage: f[2], start: f[3], pos: f[4], of: f[5], before: f[6], since: f[7], fest: ED[id].name, late: a.late[f[8]],
          rank: 0 };
        // How far they came: more festivals since, an earlier slot, a later start now.
        by[f[0]].rank = f[7] * (1.4 - f[4] / f[5]) * (f[6] === 0 ? 1.2 : 1) * (.5 + Math.max(0, Math.min(480, night(by[f[0]].late[2]) - night(f[3]))) / 240);
      });
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.rank - a.rank || (a.key < b.key ? -1 : 1); });
  }

  function side(cls, label, time, words) {
    var d = el("div", cls); d.append(el("dt", "", label));
    var t = el("dd", "t", time), w = el("dd", "w", words); d.append(t, w); return d;
  }
  function row(f, kind) { // drop: yours, with a way out. add: a climb, with a way in.
    var box = el("article", "find"), h = el("h3"), l = f.late, dl = el("dl", "tn");
    if (f.page) { var a = el("a", "", f.name); a.href = "/artists/" + f.key + "/"; h.append(a); } else h.textContent = f.name;
    box.append(h);
    if (kind === "drop") {
      var b = el("button", "drop", "Missed it"); b.type = "button"; b.setAttribute("aria-label", "I missed " + f.name + ", remove");
      b.addEventListener("click", function () { dropped.push(f.key); save(); draw(); $("res-h").focus({ preventScroll: true }); }); box.append(b);
    } else if (kind === "add") {
      var on = picks.indexOf(f.id) >= 0, w = el("button", "drop", on ? "Added" : "I was there"); w.type = "button"; w.setAttribute("aria-pressed", String(on)); w.setAttribute("aria-label", "I was at " + f.fest);
      w.addEventListener("click", function () {
        var i = picks.indexOf(f.id); if (i < 0) picks.push(f.id); else picks.splice(i, 1);
        save(); draw(); drawUps(); var again = document.querySelector('#ups [data-key="' + f.key + '"]'); if (again) again.focus({ preventScroll: true });
      });
      w.dataset.key = f.key; box.append(w);
    } else box.append(el("span"));
    dl.append(side("then", f.fest, clock(f.start), slot(f.pos, f.of) + " on " + f.stage), side("now", l[0], clock(l[2]), slot(l[3], l[4]) + " on " + l[1]));
    box.append(dl, el("p", "since", kind === "next" ? "On Plursky's records: " + plural(f.n, "festival") + " in the last year, " + (f.was ? "up from " + f.was + "." : "none the year before.") : kind === "add" ? f.since + " more festivals since." : "Their " + ["first", "second", "third", "fourth"][f.before] + " festival on Plursky's records" + ", with " + f.since + " more since."));
    return box;
  }

  // Festivals still ahead of today, each to its page.
  function ahead(list) {
    var d = new Date(), today = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
    return list.filter(function (x) { return x[2] ? x[2] >= today : +x[1].slice(-4) >= d.getFullYear(); });
  }
  // Catch them next: the acts whose slots are getting later now (data.next).
  function drawNext() {
    var box = $("ups"), all = DATA.next.map(function (t) { return { t: t, next: ahead(t[7]) }; }).filter(function (x) { return x.next.length; });
    (allUps ? all : all.slice(0, UP_ROWS)).forEach(function (x) {
      var t = x.t, a = t[5], r = row({ key: t[0], name: t[1], page: t[2], was: t[3], n: t[4], fest: a[0], stage: a[1], start: a[2], pos: a[3], of: a[4], late: t[6] }, "next");
      var p = el("p", "since see", "See them at "), few = x.next.slice(0, 3);
      few.forEach(function (f, i) {
        if (i) p.append(i === few.length - 1 && x.next.length <= 3 ? " and " : ", ");
        if (f[3]) { var l = el("a", "", f[1]); l.href = "/f/" + f[0] + "/"; p.append(l); } else p.append(f[1]);
      });
      p.append(x.next.length > 3 ? " and " + (x.next.length - 3) + " more." : "."); r.append(p); box.append(r);
    });
    $("ups-all").hidden = allUps || all.length <= UP_ROWS; $("ups-all").textContent = "Show all " + all.length;
  }

  // Before they blew up: the biggest climbs in the records (data.top), each
  // with a way to add the festival it happened at.
  function drawUps() {
    var box = $("ups"); box.textContent = "";
    $("tab-ups").setAttribute("aria-pressed", String(!climbers)); $("tab-next").setAttribute("aria-pressed", String(climbers));
    $("blew-h").textContent = climbers ? "Catch them next" : "Before they blew up";
    $("blew-n").textContent = climbers ? "New artists whose slots are getting later. See them while it's early." : "Small slots, then the last set on a big stage. Were you there?";
    if (climbers) return drawNext();
    (allUps ? DATA.top : DATA.top.slice(0, UP_ROWS)).forEach(function (t) {
      var f = ED[t[0]].finds.filter(function (x) { return x[0] === t[1]; })[0], a = DATA.acts[t[1]];
      box.append(row({ id: t[0], key: t[1], name: a.n, page: a.p, start: f[3], stage: f[2], pos: f[4], of: f[5], before: f[6], since: f[7], fest: ED[t[0]].name, late: a.late[t[2]] }, "add"));
    });
    $("ups-all").hidden = allUps || DATA.top.length <= UP_ROWS; $("ups-all").textContent = "Show all " + DATA.top.length;
  }

  function drawPicker() {
    var q = plain($("q").value), words = q.split(" ").filter(Boolean), ul = $("fests"), open = {};
    ul.querySelectorAll("details[open]").forEach(function (d) { open[d.dataset.id] = 1; });
    var pop = function (s) { var i = POPULAR.indexOf(s.id); return i < 0 ? 99 : i; };
    var chosen = function (s) { return s.eds.filter(function (e) { return picks.indexOf(e[0]) >= 0; }).length; };
    var hits = DATA.series.filter(function (s) { return words.every(function (w) { return s.find.indexOf(w) >= 0; }); });
    if (!q) hits = hits.slice().sort(function (a, b) { return pop(a) - pop(b) || (a.name < b.name ? -1 : 1); });
    var shown = q || showAll ? hits : hits.filter(function (s, i) { return i < FIRST_ROWS || chosen(s); });
    ul.textContent = "";
    shown.forEach(function (s) {
      var li = el("li"), d = el("details"), sum = el("summary"), n = chosen(s), box = el("div", "years");
      var tell = function () { var c = chosen(s), t = sum.lastChild; t.className = c ? "on" : ""; t.textContent = c ? plural(c, "year") + " picked" : plural(s.eds.length, "year"); };
      d.dataset.id = s.id; sum.append(el("strong", "", s.name), el("span", n ? "on" : "")); tell();
      s.eds.forEach(function (e) {
        var b = el("button", "", String(e[1])); b.type = "button"; b.setAttribute("aria-pressed", String(picks.indexOf(e[0]) >= 0)); b.setAttribute("aria-label", s.name + " " + e[1]);
        b.addEventListener("click", function () {
          var i = picks.indexOf(e[0]); if (i < 0) picks.push(e[0]); else picks.splice(i, 1);
          b.setAttribute("aria-pressed", String(i < 0)); tell(); save(); drawResults(); drawUps();
        });
        box.append(b);
      });
      d.open = !!open[s.id] || (!!q && shown.length === 1); d.append(sum, box); li.append(d); ul.append(li);
    });
    $("none").textContent = hits.length ? "" : "No festival by that name with set times yet.";
    $("all").hidden = !!q || showAll || shown.length >= hits.length;
    $("all").textContent = "Show all " + DATA.series.length + " festivals";
  }

  function drawResults() {
    var fs = finds(), n = fs.length, gone = finds(true).length - n, any = picks.length > 0;
    $("results").hidden = !any;
    $("bar").hidden = shared || !any || resultsSeen; document.body.classList.toggle("picking", !$("bar").hidden);
    $("bar-n").textContent = n ? plural(n, "artist") + " caught early" : "Nobody early yet";
    if (!any) return;
    $("res-h").textContent = n ? (shared ? "They" : "You") + " caught " + plural(n, "artist") + " early." : gone ? "You removed everyone." : "Nobody early yet.";
    var where = picks.length < 4 ? picks.map(function (id) { return ED[id].name; }).join(", ") : picks.length + " festivals";
    $("res-n").textContent = n || gone ? "At " + where + "." : "None of the early acts at " + where + " have closed a big stage since. Recent years need more time, so try an older one.";
    var list = $("list"); list.textContent = "";
    (moreRows ? fs : fs.slice(0, FIRST_ROWS)).forEach(function (f) { list.append(row(f, shared ? "" : "drop")); });
    $("more").hidden = moreRows || n <= FIRST_ROWS; $("more").textContent = "Show all " + n;
    $("undo").hidden = shared || !gone; $("undo").textContent = "Bring back " + gone + " removed";
    $("share").hidden = !n || shared; $("said").textContent = "";
    if (n && !shared) makeCard(fs);
  }
  function draw() { drawPicker(); drawResults(); }

  // ── the picture: 1080 x 1920, the size of a phone story ──
  var sky = null;
  function getSky() { return sky || (sky = new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { sky = null; ok(null); }; i.src = "/night-dusk.webp"; })); }
  function fit(g, text, max, weight, size, min, face) {
    for (; size > min; size -= 2) { g.font = weight + " " + size + "px " + face; if (g.measureText(text).width <= max) return text; }
    g.font = weight + " " + min + "px " + face;
    while (text.length > 1 && g.measureText(text + "…").width > max) text = text.slice(0, -1).trimEnd();
    return g.measureText(text).width <= max && text.slice(-1) !== "…" ? text : text + "…";
  }
  // At most two from one festival while others have someone to show.
  function cardRows(fs) {
    var per = {}, a = fs.filter(function (f) { per[f.fest] = (per[f.fest] || 0) + 1; return per[f.fest] <= 2; });
    return a.concat(fs.filter(function (f) { return a.indexOf(f) < 0; })).slice(0, CARD_ROWS);
  }
  function makeCard(fs) {
    var run = ++cardRun; cardBlob = null; $("send").disabled = true;
    var T = "Chivo, 'Helvetica Neue', sans-serif", U = "Geologica, 'Helvetica Neue', sans-serif";
    Promise.all([getSky(), document.fonts.load("800 60px Chivo"), document.fonts.load("400 30px Geologica")]).then(function (r) {
      if (run !== cardRun) return;
      var W = 1080, H = 1920, X = 80, M = W - 2 * X, c = document.createElement("canvas"), g = c.getContext("2d"); c.width = W; c.height = H;
      g.fillStyle = "#0B1420"; g.fillRect(0, 0, W, H);
      if (r[0]) { var k = Math.max(W / r[0].width, H / r[0].height), w = r[0].width * k, h = r[0].height * k; g.drawImage(r[0], (W - w) / 2, H - h, w, h); }
      var v = g.createLinearGradient(0, 0, 0, H); v.addColorStop(0, "rgba(11,20,32,.86)"); v.addColorStop(.72, "rgba(11,20,32,.8)"); v.addColorStop(1, "rgba(11,20,32,.45)"); g.fillStyle = v; g.fillRect(0, 0, W, H);
      g.textBaseline = "alphabetic"; g.fillStyle = "#F5F3ED";
      if ("letterSpacing" in g) g.letterSpacing = "-4px";
      g.font = "800 148px " + T; g.fillText("I saw them", X - 6, 330); g.fillText("first.", X - 6, 470);
      if ("letterSpacing" in g) g.letterSpacing = "-1px";
      var rows = cardRows(fs), step = 210, y = 610;
      rows.forEach(function (f) {
        var l = f.late, t;
        g.fillStyle = "#F5F3ED"; t = fit(g, f.name, M, 800, 66, 40, T); g.fillText(t, X, y);
        g.fillStyle = "#C9D2CE"; t = fit(g, clock(f.start) + " at " + f.fest, M, 400, 34, 28, U); g.fillText(t, X, y + 54);
        g.fillStyle = "#FFC545"; t = fit(g, "Later " + clock(l[2]) + (l[3] === l[4] ? ", closing a stage at " : ", next to last on a stage at ") + l[0], M, 600, 34, 28, U); g.fillText(t, X, y + 102);
        y += step;
      });
      if (fs.length > rows.length) { g.fillStyle = "#F5F3ED"; g.font = "800 44px " + T; g.fillText("and " + (fs.length - rows.length) + " more", X, y - 10); }
      g.fillStyle = "#F5F3ED"; g.font = "800 44px " + T; g.shadowColor = "rgba(8,14,22,.8)"; g.shadowBlur = 16; g.fillText("plursky.com/first", X, 1700);
      $("card").alt = "Your picture: I saw them first. " + rows.map(function (f) { return f.name; }).join(", ") + (fs.length > rows.length ? " and " + (fs.length - rows.length) + " more." : ".");
      c.toBlob(function (b) {
        if (run !== cardRun || !b) return;
        cardBlob = b; if ($("card").src) URL.revokeObjectURL($("card").src); $("card").src = URL.createObjectURL(b); $("send").disabled = false;
      }, "image/png");
    });
  }
  function send() {
    if (!cardBlob) return;
    var file = new File([cardBlob], "i-saw-them-first.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia("(pointer:coarse)").matches) { navigator.share({ files: [file] }).catch(function () {}); return; }
    var a = el("a"); a.href = $("card").src; a.download = file.name; document.body.append(a); a.click(); a.remove(); $("said").textContent = "Picture saved.";
  }
  function copy() {
    var url = shareUrl(), ok = function () { $("said").textContent = "Link copied. It opens your list."; };
    var no = function () { $("said").textContent = "Copy this link: " + url; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, no); else no();
  }

  var resultsSeen = false;
  function start() {
    readHash(); showAll = moreRows = allUps = false; climbers = location.hash === "#next";
    $("title").textContent = shared ? "They saw them first." : "Who did you see first?";
    $("intro").textContent = shared ? "A friend sent you the artists they caught early, before they closed the stage." : "Pick the festivals you went to. We'll show you the artists you caught early, before they closed the stage.";
    $("pick").hidden = shared; $("theirs").hidden = !shared;
    // It opens the page for someone new and closes it for someone with picks.
    // Placed only here, so picking a year never moves the list under a thumb.
    $("blew").hidden = shared; if (picks.length) $("how").before($("blew")); else $("pick").before($("blew"));
    draw(); drawUps();
  }
  fetch("/first/data.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
    DATA = d;
    d.series.forEach(function (s) { s.find = plain(s.name + " " + (s.s || "")) + " " + plain(s.name).split(" ").map(function (w) { return w[0]; }).join(""); s.eds.forEach(function (e) { ED[e[0]] = { name: s.name + " " + e[1], finds: e[2] }; }); });
    $("odds").textContent = "\"Climbing now\" lists artists who joined these timetables in the last five years, played at least four festivals in the last year and more than the year before, and moved later on their stages, but haven't closed one of the stronger stages. It's a pattern, not a promise: of the " + d.odds[1] + " artists it would have picked in seven earlier years, " + d.odds[0] + " closed one within three years.";
    $("odds").hidden = false;
    start(); openHow();
    new IntersectionObserver(function (es) { resultsSeen = es[es.length - 1].isIntersecting; $("bar").hidden = shared || !picks.length || resultsSeen; document.body.classList.toggle("picking", !$("bar").hidden); }, { rootMargin: "0px 0px -35% 0px" }).observe($("results"));
    addEventListener("hashchange", function () { if (shared || /^#(p=|add=|next$)/.test(location.hash)) { start(); scrollTo(0, 0); } });
  }).catch(function () { $("pick").hidden = false; $("fests").hidden = $("q").hidden = $("all").hidden = true; $("none").textContent = "The set times didn't load. Check your connection and reload the page."; });

  $("q").addEventListener("input", drawPicker);
  $("all").addEventListener("click", function () { showAll = true; drawPicker(); });
  // Past festival pages link straight to the rules.
  function openHow() { if (location.hash === "#how") { $("how-d").open = true; $("how").scrollIntoView(); } }
  addEventListener("hashchange", openHow); openHow();
  $("tab-ups").addEventListener("click", function () { climbers = allUps = false; drawUps(); });
  $("tab-next").addEventListener("click", function () { climbers = true; allUps = false; drawUps(); });
  $("ups-all").addEventListener("click", function () { allUps = true; drawUps(); var n = $("ups").querySelectorAll(climbers ? "h3 a" : ".drop")[UP_ROWS]; if (n) n.focus({ preventScroll: true }); });
  $("more").addEventListener("click", function () { moreRows = true; drawResults(); });
  $("undo").addEventListener("click", function () { dropped = []; save(); draw(); });
  $("send").addEventListener("click", send); $("copy").addEventListener("click", copy);
  $("see").addEventListener("click", function () { $("results").scrollIntoView(); $("res-h").focus({ preventScroll: true }); });
  $("mine").addEventListener("click", function () { history.pushState(null, "", location.pathname); start(); scrollTo(0, 0); });
})();
