// "Who played on your birthday?" (/birthday/). Reads birthday/data.json
// (gen-birthday.mjs), lists the last sets of the night on one date in every
// year, and draws the picture to share. A shared link carries the date after
// the #, which browsers never send to a server.
(function () {
  "use strict";
  var FIRST_ROWS = 6, CARD_ROWS = 5, LEN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var $ = function (id) { return document.getElementById(id); };
  var DATA, YEAR = [], day = "", asked = "", picked = false, moreRows = false, cardBlob = null, cardRun = 0;

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function clock(t) { var p = t.split(":"), h = +p[0]; return ((h + 11) % 12 + 1) + ":" + p[1] + " " + (h < 12 ? "AM" : "PM"); }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function words(d) { return MONTHS[+d.slice(0, 2) - 1] + " " + +d.slice(3); }
  function plural(n, one) { return n + " " + one + (n === 1 ? "" : "s"); }
  function names(s) { return s[0].map(function (k) { return DATA.acts[k][0]; }).join(s[4] ? " b2b " : ", "); }

  // The nearest day with a festival on it, looking both ways round the year.
  function nearest(d) {
    var at = YEAR.indexOf(d), n = YEAR.length;
    for (var i = 0; i < n; i++) for (var s = 0; s < 2; s++) { var x = YEAR[(at + (s ? -i : i) + n) % n]; if (DATA.days[x]) return x; }
    return d;
  }
  function step(from, by) { var at = YEAR.indexOf(from), n = YEAR.length; do at = (at + by + n) % n; while (!DATA.days[YEAR[at]]); return YEAR[at]; }

  // The best known last sets, one per act, and one a festival while others can show.
  function best() {
    var all = [], acts = {}, fest = {}, out = [];
    DATA.days[day].forEach(function (r) { r[2].forEach(function (s) { all.push({ year: r[0], name: DATA.fests[r[1]][0], set: s }); }); });
    all.sort(function (a, b) { return b.set[3] - a.set[3] || b.year - a.year; });
    all = all.filter(function (x) { var k = x.set[0][0]; return acts[k] ? false : (acts[k] = true); });
    all.forEach(function (x) { if (!fest[x.name]) { fest[x.name] = true; out.push(x); } });
    return out.concat(all.filter(function (x) { return out.indexOf(x) < 0; })).slice(0, CARD_ROWS);
  }

  function night(r) {
    var box = el("article", "night"), h = el("h3"), f = DATA.fests[r[1]], ul = el("ul");
    if (f[1]) { var a = el("a", "", f[0]); a.href = "/past/" + r[1] + "/"; h.append(a); } else h.textContent = f[0];
    r[2].forEach(function (s) {
      var li = el("li"), w = el("div"), b = el("b");
      s[0].forEach(function (k, i) {
        if (i) b.append(s[4] ? " b2b " : ", ");
        if (DATA.acts[k][1]) { var l = el("a", "", DATA.acts[k][0]); l.href = "/artists/" + k + "/"; b.append(l); } else b.append(DATA.acts[k][0]);
      });
      w.append(b, el("span", "s", "Last set on " + s[1])); li.append(el("span", "t", clock(s[2])), w); ul.append(li);
    });
    box.append(h, ul); return box;
  }

  function draw() {
    var rows = DATA.days[day], years = {}, list = $("list");
    rows.forEach(function (r) { years[r[0]] = 1; });
    $("res-h").textContent = names(best()[0].set) + (picked && day === asked ? " closed a stage on your birthday." : " closed a stage on " + words(day) + ".");
    $("res-n").textContent = (day === asked ? "" : "No festival on " + words(asked) + " in our timetables yet, so this is the closest day, " + words(day) + ". ") + plural(rows.length, "festival night") + " on " + words(day) + (Object.keys(years).length > 1 ? " across " + Object.keys(years).length + " years." : ", in " + rows[0][0] + ".");
    list.textContent = "";
    (moreRows ? rows : rows.slice(0, FIRST_ROWS)).forEach(function (r) { list.append(night(r)); });
    $("more").hidden = moreRows || rows.length <= FIRST_ROWS; $("more").textContent = "Show all " + rows.length;
    $("prev").textContent = words(step(day, -1)); $("prev").setAttribute("aria-label", "Earlier: " + words(step(day, -1)));
    $("next").textContent = words(step(day, 1)); $("next").setAttribute("aria-label", "Later: " + words(step(day, 1)));
    $("said").textContent = ""; $("out").hidden = false; makeCard();
  }
  function fillDays() { var m = +$("m").value, was = +$("d").value || 1, d = $("d"); d.textContent = ""; for (var i = 1; i <= LEN[m - 1]; i++) d.append(new Option(i, i)); d.value = Math.min(was, LEN[m - 1]); }
  function show(d, isPick) {
    asked = d; picked = isPick; day = nearest(d); moreRows = false;
    $("m").value = +d.slice(0, 2); fillDays(); $("d").value = +d.slice(3); draw();
  }
  function choose() { fillDays(); var d = two(+$("m").value) + "-" + two(+$("d").value); history.replaceState(null, "", "#" + d.replace("-", "")); show(d, true); }
  function fromHash() { var m = /^#(\d\d)(\d\d)$/.exec(location.hash), d = m && m[1] + "-" + m[2]; return d && YEAR.indexOf(d) >= 0 ? d : null; }
  function start() {
    var d = new Date(), h = fromHash();
    show(h || two(d.getMonth() + 1) + "-" + two(d.getDate()), false);
  }

  // ── the picture: 1080 x 1920, the size of a phone story ──
  var sky = null;
  function getSky() { return sky || (sky = new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { sky = null; ok(null); }; i.src = "/night-peak.webp"; })); }
  function fit(g, text, max, weight, size, min, face) {
    for (; size > min; size -= 2) { g.font = weight + " " + size + "px " + face; if (g.measureText(text).width <= max) return text; }
    g.font = weight + " " + min + "px " + face;
    var full = text; while (text.length > 1 && g.measureText(text + (text === full ? "" : "…")).width > max) text = text.slice(0, -1).trimEnd();
    return text === full ? text : text + "…";
  }
  function makeCard() {
    var run = ++cardRun, rows = best(), on = day; cardBlob = null; $("send").disabled = true;
    var T = "Chivo, 'Helvetica Neue', sans-serif", U = "Geologica, 'Helvetica Neue', sans-serif";
    Promise.all([getSky(), document.fonts.load("800 60px Chivo"), document.fonts.load("400 30px Geologica")]).then(function (r) {
      if (run !== cardRun) return;
      var W = 1080, H = 1920, X = 80, M = W - 2 * X, c = document.createElement("canvas"), g = c.getContext("2d"); c.width = W; c.height = H;
      g.fillStyle = "#0B1420"; g.fillRect(0, 0, W, H);
      if (r[0]) { var k = Math.max(W / r[0].width, H / r[0].height), w = r[0].width * k, h = r[0].height * k; g.drawImage(r[0], (W - w) / 2, H - h, w, h); }
      var v = g.createLinearGradient(0, 0, 0, H); v.addColorStop(0, "rgba(11,20,32,.88)"); v.addColorStop(.75, "rgba(11,20,32,.82)"); v.addColorStop(1, "rgba(11,20,32,.5)"); g.fillStyle = v; g.fillRect(0, 0, W, H);
      g.textBaseline = "alphabetic"; g.fillStyle = "#F5F3ED";
      if ("letterSpacing" in g) g.letterSpacing = "-4px";
      g.fillText(fit(g, "They closed", M, 800, 148, 100, T), X - 6, 330); g.fillStyle = "#FFC545"; g.fillText(fit(g, words(on) + ".", M, 800, 148, 90, T), X - 6, 470);
      if ("letterSpacing" in g) g.letterSpacing = "-1px";
      rows.forEach(function (x, i) {
        var y = 620 + i * 200;
        g.fillStyle = "#F5F3ED"; g.fillText(fit(g, names(x.set), M, 800, 66, 40, T), X, y);
        g.fillStyle = "#C9D2CE"; g.fillText(fit(g, clock(x.set[2]) + " at " + x.name, M, 400, 36, 28, U), X, y + 56);
      });
      g.fillStyle = "#F5F3ED"; g.font = "800 44px " + T; g.shadowColor = "rgba(8,14,22,.8)"; g.shadowBlur = 16; g.fillText("plursky.com/birthday", X, 1700);
      $("card").alt = "Your picture: they closed " + words(on) + ". " + rows.map(function (x) { return names(x.set) + ", " + x.name; }).join("; ") + ".";
      c.toBlob(function (b) {
        if (run !== cardRun || !b) return;
        cardBlob = b; if ($("card").src) URL.revokeObjectURL($("card").src); $("card").src = URL.createObjectURL(b); $("send").disabled = false;
      }, "image/png");
    });
  }
  function send() {
    if (!cardBlob) return;
    var file = new File([cardBlob], "festival-birthday.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia("(pointer:coarse)").matches) { navigator.share({ files: [file] }).catch(function () {}); return; }
    var a = el("a"); a.href = $("card").src; a.download = file.name; document.body.append(a); a.click(); a.remove(); $("said").textContent = "Picture saved.";
  }
  function copy() {
    var url = "https://plursky.com/birthday/#" + day.replace("-", ""), no = function () { $("said").textContent = "Copy this link: " + url; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { $("said").textContent = "Link copied. It opens " + words(day) + "."; }, no); else no();
  }

  LEN.forEach(function (n, m) { for (var i = 1; i <= n; i++) YEAR.push(two(m + 1) + "-" + two(i)); $("m").append(new Option(MONTHS[m], m + 1)); });
  fetch("/birthday/data.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
    DATA = d; $("date").hidden = false; start();
    addEventListener("hashchange", start);
  }).catch(function () { $("res-h").textContent = "The set times didn't load."; $("res-n").textContent = "Check your connection and reload the page."; });
  $("date").addEventListener("submit", function (e) { e.preventDefault(); });
  $("m").addEventListener("change", choose); $("d").addEventListener("change", choose);
  function go(d) { history.replaceState(null, "", "#" + d.replace("-", "")); show(d, false); $("res-h").focus({ preventScroll: true }); $("results").scrollIntoView(); }
  $("prev").addEventListener("click", function () { go(step(day, -1)); }); $("next").addEventListener("click", function () { go(step(day, 1)); });
  $("more").addEventListener("click", function () { moreRows = true; draw(); var n = $("list").children[FIRST_ROWS]; if (n) { n.tabIndex = -1; n.focus({ preventScroll: true }); } });
  $("send").addEventListener("click", send); $("copy").addEventListener("click", copy);
})();
