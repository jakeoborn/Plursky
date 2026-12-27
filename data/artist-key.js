// One artist key for every door (artist repository, M3). The registry build
// (scripts/build-artist-registry.mjs), the photo ledger build and the app's
// photo lookup (chrome.jsx) all call this, so a reviewed photo follows the
// artist and not the exact billing string: "Above & Beyond (Sunrise Set)",
// "ABOVE & BEYOND" and "Above & Beyond" are one key.
//
//   foldKey(s)       the historical library's slug, after folding letters NFKD
//                    cannot decompose ("RØZ" → roz; "¥" is a stylised Y)
//   splitSetTag(s)   lifts a trailing set tag ("(Sunrise Set)", "(live)",
//                    "[LIVE]", "*Millennium set*", "– live"); a
//                    parenthetical that names people, or any other one, stays
//                    (a renamed act files under its first name: FILED_AS)
//   artistKey(s)     foldKey of the billing without its set tag
//
// A billing that names several people ("A b2b B", "A presents B") keys as the
// whole printing here, so it never borrows one member's photo; the avatar
// splits a b2b into faces itself.
(function (g) {
  var LETTERS = { "¥": "Y", "Ø": "O", "ø": "o", "Æ": "AE", "æ": "ae", "Œ": "OE", "œ": "oe", "ß": "ss", "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "Þ": "Th", "þ": "th", "Ð": "D", "ð": "d" };
  var SET_TAG = /^(?:.*\bset|sunrise|sunset|live|hybrid|in the round|unmasked)$/i;
  var PEOPLE_IN_PARENS = /\s[x×+]\s|\sb[23]b\s|,|\s&\s/i;
  var PRESENTS_A_SET = /^(.*?\S)\s+(?:presents?|pres\.?)\s*:?\s+((?:hybrid )?live(?:\/dj set| band)?|(?:[^\s:]+ ){1,4}set)$/i;
  var BARE_SET = /^(.*?[^\s&])\s+(dj[ -]?set|(?:detox|throwback|trap|dnb|d&b|hybrid|hardstyle|melodic|disco|club|extended|classics|downtempo|old school) set)$/i;
  var BARE_LIVE = /^(.*?\S)\s+((?:hybrid )?live(?: set| band)?)$/i;
  // "Live" is part of these names (AMP Live), or ends a phrase ("Circle of Live").
  var NAMED_LIVE = /^(?:amp|metro)$|\b(?:dpr|of|long|we|to|the|and|new)$/i;
  // A show, a pairing or a title before "live" stays whole: the parser or a ruling reads it.
  var MORE_THAN_A_NAME = /[:+|"'‘’“”]|\s[-–—x×]\s|\b(?:presents?|pres|feat|ft|b[23]b)\b/i;
  // One act, two names: the key a new or other spelling is filed under. An act
  // keeps the key it was first recorded with, so its page, photo, career and
  // saved tags all carry over. The source for each is in the display entry of
  // data/artists/overrides.json, or in the note here.
  var FILED_AS = {
    "chris-stassy": "chris-stussy",          // renamed August 2026 (awakenings.com/en/artists/chris-stussy/248/)
    "brutalismus3000": "brutalismus-3000"    // creamfields.com prints it without the space
  };
  function filedAs(key) { return Object.prototype.hasOwnProperty.call(FILED_AS, key) ? FILED_AS[key] : key; }
  function foldKey(s) { return filedAs(printedKey(s)); }
  // The name as printed, before FILED_AS.
  function printedKey(s) {
    return String(s).replace(/[¥ØøÆæŒœßŁłĐđÞþÐð]/g, function (c) { return LETTERS[c]; })
      .normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
  }
  function splitSetTag(printed) {
    var name = String(printed).trim();
    // A set tag the page marks with square brackets or stars ("Noisecontrollers
    // [LIVE]", "Ophidian *BLACKBOX SET*") is lifted like a bracketed one; any
    // other such mark stays part of the name ("A*S*Y*S*", "MARLO [TECH ENERGY]").
    var t = name.match(/^(.*?)\s*(?:\[([^\[\]]+)\]|\*([^*]+)\*)\s*$/);
    if (t && t[1] && SET_TAG.test((t[2] || t[3]).trim())) return { name: t[1].trim(), setTag: (t[2] || t[3]).trim(), paren: null };
    // A set tag printed after a spaced dash ("Squarepusher – live", "Moby - DJ
    // set") is lifted the same way; an unspaced hyphen stays part of the name.
    var d = name.match(/^(.*\S)\s+[-–—]\s+([^-–—()]+)$/);
    if (d && SET_TAG.test(d[2].trim())) return { name: d[1].trim(), setTag: d[2].trim(), paren: null };
    var m = name.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
    if (!m) {
      // A set described with no marks round it: "Madeon presents: Live" and
      // "SBTRKT DJ SET" are the act and a kind of set, never an act called "Live".
      var p = name.match(PRESENTS_A_SET) || name.match(BARE_SET);
      if (!p) { p = name.match(BARE_LIVE); if (p && (NAMED_LIVE.test(p[1]) || MORE_THAN_A_NAME.test(p[1]))) p = null; }
      if (p) return { name: p[1].trim(), setTag: p[2].trim(), paren: null };
      return { name: name, setTag: null, paren: null };
    }
    var inner = m[2].trim();
    if (SET_TAG.test(inner) && !PEOPLE_IN_PARENS.test(inner)) return { name: m[1].trim(), setTag: inner, paren: null };
    return { name: name, setTag: null, paren: PEOPLE_IN_PARENS.test(inner) ? "people" : "unknown" };
  }
  function artistKey(printed) { return foldKey(splitSetTag(printed).name); }
  g.PlurskyArtistKey = { foldKey: foldKey, printedKey: printedKey, filedAs: filedAs, splitSetTag: splitSetTag, artistKey: artistKey };
})(typeof window !== "undefined" ? window : globalThis);
