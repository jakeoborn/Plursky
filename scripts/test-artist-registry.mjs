#!/usr/bin/env node
// Artist registry gate (artist repository, M1). Every billing row maps or is
// excluded with a reason, the identity rules hold on the cases that defined
// them, review rows are flagged and never guessed, and the generated files
// are current. No network.
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, checkHolds, parseBilling, keyOf, indexStages, rulingApplies } from './build-artist-registry.mjs';
import { undatedOwnPost } from './historical/lib.mjs';

const problems = []; let checks = 0;
const check = (ok, msg) => { checks++; if (!ok) problems.push(msg); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const keys = p => p.performers.map(x => `${x.key}:${x.role}`);

// ── The rules, on the cases that defined them ─────────────────────────────
{
  const p = parseBilling('Above & Beyond (Sunrise Set)');
  check(same(keys(p), ['above-and-beyond:performer']) && p.setTag === 'Sunrise Set' && !p.review, `set tag: "Above & Beyond (Sunrise Set)" → ${JSON.stringify(p)}`);
  // EDC Orlando prints a bare "(SUNSET)" for the sunset slot: a set tag, so
  // the act keeps one key with its untagged sets.
  const ss = parseBilling('KASKADE (SUNSET)');
  check(same(keys(ss), ['kaskade:performer']) && ss.setTag === 'SUNSET' && !ss.review, `set tag: "KASKADE (SUNSET)" → ${JSON.stringify(ss)}`);
  const t = parseBilling('Adventure Club (Throwback Set)');
  check(same(keys(t), ['adventure-club:performer']) && t.setTag === 'Throwback Set', `set tag: "Adventure Club (Throwback Set)" → ${JSON.stringify(t)}`);
  const amp = parseBilling('Walker & Royce');
  check(same(keys(amp), ['walker-and-royce:performer']) && !amp.review, `"&" never splits: ${JSON.stringify(amp)}`);
  const b2b = parseBilling('GRiZ b2b Wooli');
  check(same(keys(b2b), ['griz:b2b', 'wooli:b2b']) && b2b.act === 'griz-b2b-wooli', `b2b: ${JSON.stringify(b2b)}`);
  const b3b = parseBilling('Josh Baker b3b Kettama b3b Prospa');
  check(same(keys(b3b), ['josh-baker:b2b', 'kettama:b2b', 'prospa:b2b']), `b3b: ${JSON.stringify(b3b)}`);
  const unnamed = parseBilling('VNSSA B2B ????');
  check(same(keys(unnamed), ['vnssa:b2b']), `an unnamed partner never becomes an artist: ${JSON.stringify(unnamed)}`);
  const present = parseBilling('Bicep present Chroma');
  check(present.kind === 'project' && present.performers[0].key === 'chroma' && same(present.performers[0].parents, ['bicep']), `"present" is "presents": ${JSON.stringify(present)}`);
  const proj = parseBilling('Levity presents Lasership');
  check(proj.kind === 'project' && proj.performers[0].key === 'lasership' && same(proj.performers[0].parents, ['levity']), `presents: ${JSON.stringify(proj)}`);
  const people = parseBilling('Skull Machine (Black Tiger Sex Machine x Kai Wachi)');
  check(/names people/.test(people.review || '') && people.performers.length === 1, `a parenthetical that names people goes to review: ${JSON.stringify(people)}`);
  const unknownTag = parseBilling('Rabbit In The Moon (1994)');
  check(/not a known set tag/.test(unknownTag.review || ''), `an unknown parenthetical goes to review: ${JSON.stringify(unknownTag)}`);
  check(/"\+"/.test(parseBilling('Mefjus + Daxta MC').review || ''), '"+" goes to review');
  check(/feat/.test(parseBilling('Fallen with MC Dino').review || ''), '"with" goes to review');
  const xKnown = parseBilling('Zara Larsson x Davis Burleson', new Set(['zara-larsson', 'davis-burleson']));
  check(xKnown.kind === 'collab' && same(xKnown.performers[0].parents, ['davis-burleson', 'zara-larsson'].sort()) || same(xKnown.performers[0].parents, ['zara-larsson', 'davis-burleson']), `"x" with both sides known is a collab: ${JSON.stringify(xKnown)}`);
  check(/"x"/.test(parseBilling('Wave X Nile', new Set()).review || ''), '"x" with unknown sides goes to review');
}

// ── Letters the slug cannot decompose fold into keys (M2) ─────────────────
check(keyOf('RØZ') === 'roz' && keyOf('ØTTA') === 'otta' && keyOf('BØRNS') === 'borns' && keyOf('Æon:Mode') === keyOf('AEON:MODE'), `Ø / Æ fold: ${keyOf('RØZ')} ${keyOf('ØTTA')} ${keyOf('BØRNS')}`);
check(keyOf('¥ØU$UK€ ¥UK1MAT$U') === keyOf('YØU$UK€ ¥UK1MAT$U'), 'a stylised ¥ is a Y');

// ── The whole build ───────────────────────────────────────────────────────
const out = build();
{
  const { registry, billings, review, excluded, counts } = out;
  check(counts.billings + counts.excluded === counts.rows, `orphans: ${counts.rows} rows, ${counts.billings} billings + ${counts.excluded} excluded`);
  check(new Set(billings.map(b => b.id)).size === billings.length, 'billing ids are not unique');
  // Every current festival's billing of this act lands on one artist, however
  // its poster spells it. (Two past lineups print it a third way; a ruling
  // there would rename an act people may have marked.)
  const yuk = new Set(billings.filter(b => b.source === 'live' && /UK1?I?MAT\$?S?U/i.test(b.printed)).flatMap(b => b.performers.map(p => p.key)));
  check(yuk.size === 1, `¥ØU$UK€ ¥UK1MAT$U is ${yuk.size} artists: ${[...yuk].join(', ')}`);
  // TALK (Lollapalooza 2023) is a rock artist, not a talk: a name that reads
  // like a programme item is only dropped when the billing shows it is one.
  check(billings.some(b => b.festivalId === 'lollapalooza-2023' && b.act === 'talk'), 'TALK, a rock artist, was dropped as if it were a talk');
  check(counts.rows >= 3700, `control: only ${counts.rows} rows read (the scan broke?)`);
  const regKeys = new Set(registry.map(r => r.key));
  const missing = billings.flatMap(b => b.performers.map(p => p.key)).filter(k => !regKeys.has(k));
  check(!missing.length, `performer keys missing from the registry: ${[...new Set(missing)].slice(0, 5)}`);
  // Case and accent variants are one key (the 101 spelling groups → 0).
  const fold = s => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const byFold = new Map(); for (const r of registry) { const f = fold(r.name); byFold.set(f, (byFold.get(f) || 0) + 1); }
  check([...byFold.values()].every(n => n === 1), `spelling variants left as separate artists: ${[...byFold].filter(([, n]) => n > 1).slice(0, 5).map(([f]) => f)}`);
  const fc = registry.find(r => r.key === 'fcukers');
  check(fc && fc.name === 'Fcukers' && fc.aliases.includes('FCUKERS'), `display name: fcukers → ${JSON.stringify(fc && { name: fc.name, aliases: fc.aliases })}`);
  // A renamed act keeps its old name for the page and the in-app search, which
  // must look at it; a respelled one (Fcukers) has no old name.
  const cs = registry.find(r => r.key === 'chris-stussy');
  check(cs && cs.name === 'Chris Stassy' && cs.was === 'Chris Stussy' && !('was' in fc), `renamed act: ${JSON.stringify(cs && { name: cs.name, was: cs.was })}`);
  check(JSON.parse(readFileSync('data/artists/directory.json', 'utf8')).artists.find(a => a.k === 'chris-stussy')?.w === 'Chris Stussy', 'the directory row carries no old name for a renamed act');
  // One key for every door: the photo and career lookups in the app call artistKey on whatever name is shown.
  // "X presents: Live" is X playing live, not an act called Live; words that are
  // part of a name stay in it.
  for (const [printed, key] of [['Madeon presents: Live', 'madeon'], ['SBTRKT DJ SET', 'sbtrkt'], ['BICEP LIVE', 'bicep'], ['Excision presents: Detox Set', 'excision'],
    ['Circle of Live', 'circle-of-live'], ['AMP Live', 'amp-live'], ['Hazmat Live', 'hazmat'], ['The Summer Set', 'the-summer-set']]) {
    const p = parseBilling(printed);
    check(same(p.performers.map(x => x.key), [key]) && !!p.setTag === !printed.toLowerCase().endsWith(key.split('-').join(' ')), `"${printed}" is filed as ${JSON.stringify(p)}, not ${key}`);
  }
  const K = globalThis.PlurskyArtistKey, photos = JSON.parse(readFileSync('data/artist-photos/ledger.json', 'utf8'));
  for (const [now, was] of [['Chris Stassy', 'Chris Stussy'], ['CHRIS STASSY (live)', 'Chris Stussy'], ['BRUTALISMUS3000', 'Brutalismus 3000']]) {
    const k = K.artistKey(now);
    check(k === K.artistKey(was) && registry.some(r => r.key === k), `${now} and ${was} are not one artist (${k})`);
    check(!registry.some(r => r.key === K.printedKey(K.splitSetTag(now).name)), `${now} still has a record of its own`);
  }
  // His photo, or the note that a person turned it down (rejected.json), is found under the new name.
  const turnedDown = Object.values(JSON.parse(readFileSync('data/artist-photos/rejected.json', 'utf8')).files);
  check([...photos.map(p => p.artist), ...turnedDown].some(n => K.artistKey(n) === K.artistKey('Chris Stassy')), 'the renamed act finds no photo under its new name');
  for (const id of ['awakenings-2027:awk27-chris-stassy', 'creamfields-2027:cream27-brutalismus3000']) {
    const b = billings.find(x => x.id === id);
    check(b && b.performers.some(x => x.key === K.artistKey(b.printed)), `${id}: the career lookup finds no performer by the printed name`);
  }
  const cf = JSON.parse(readFileSync('data/historical/editions/creamfields-2026.json', 'utf8')).artists.find(a => a.key === 'chris-stussy');
  check(cf && cf.id === 'creamfields-2026:chris-stassy' && cf.name === 'CHRIS STASSY', `Creamfields 2026 must keep the act id saved photos use, and the name it printed: ${JSON.stringify(cf)}`);
  check(/Formerly billed as Chris Stussy\./.test(readFileSync('artists/chris-stussy/index.html', 'utf8')), 'the page of a renamed act does not say its old name');
  // No email address in the public files ("Cigarettes @ Sunset" is a band).
  const email = /[\w.+-]+@[\w-]+\.[\w.]+/;
  check(!email.test(JSON.stringify(registry)) && !email.test(JSON.stringify(billings)), 'an email address in the generated artist files');
  check(review.some(r => r.id === 'key:klo'), 'klo (tech house at EDC, bass at Lost Lands) is not in review');
  // The genre trigger on its own (klo is also a short name): a key whose only
  // flag is a genre-family conflict.
  check(review.some(r => r.id.startsWith('key:') && /^genre families conflict/.test(r.reason)), 'the genre-family trigger flagged nothing');
  // Stage-level labels (every Ultra stage carries one or two) and b2b-row
  // labels never trigger; per-artist labels still do.
  for (const k of ['armin-van-buuren', 'lilly-palmer', 'laidback-luke', 'bolo', 'bullet-tooth', 'chris-lorenzo'])
    check(!review.some(r => r.id === `key:${k}`), `${k} is flagged by a stage-level or b2b label`);
  // The stop line was 100 until batch 6 (Tomorrowland 2017–2023): eleven
  // rows no standing rule settles (seven "x" billings, four short names now
  // billed at Tomorrowland too) took the pending queue to 109. Raised to 110
  // and reported in that pull request. Batch 8 (Coachella 2014 to 2016)
  // added four more short names billed at a second brand (Nas, UZ, Zoé, RAC),
  // each left separate by the standing short-name rule: raised to 120 under
  // Jake's standing "make the best decision" call, and reported in that pull
  // request. Batch 11 (Shambhala 2011 to 2016) added five billings no
  // standing rule settles (four "Name (Act)" parentheticals, the Bunny (Rabbit
  // in the Moon) case, and WAVS (VS. + Wakcutt ft. Lyndi Lush)) and two more
  // short names billed at a second brand (TJR, R/D): 125 rows. Raised to 130
  // under the same standing call and reported in that pull request.
  // Coachella 2027 added two x billings no standing rule settles (135).
  // Lollapalooza 2012 added one more short name billed at a second brand
  // (LP, also at ACL), left separate by the standing short-name rule: 136
  // rows. Raised to 140 under the same standing call and reported in that
  // pull request. ACL 2011 and 2012 then added two more (Dev and WAX,
  // both also at Lollapalooza 2012) and one more "+" billing:
  // 139 rows. Governors Ball 2011 and 2012 added one (Big Boi (of
  // Outkast)): 140. Tomorrowland 2013 to 2016 (2,079 sets) ruled 41 billings
  // under the existing feat., MC and aka rules and left six as printed: an
  // "ID" guest, an ambiguous "vs", two one-name parentheticals, a "+" billing
  // and the short name GMS (seven rows: the "ID" billing prints on both
  // weekends). 147 rows, raised here and reported in that pull
  // request. Shambhala 2024 and 2025 ruled ten billings under the existing
  // feat./with and event-title rules and left four as printed: three
  // "Name (Act)" parentheticals (Shawna (KMLN), on both years; DJ Pee .Wee
  // (Anderson .Paak); GUNFINGAZ (WRAZ & SUBSTANCE)) and one "x" billing
  // (Parkbreezy x TF Marz): 152 rows, raised here and reported in that pull
  // request. EDC Las Vegas 2012 and 2013 ruled two billings under the
  // feat./with rule and left three as printed: "Lee Curtiss, Ryan Crosson,
  // Shaun Reeves (Visionquest)", the short name BT, and Cosmic Gate feat.
  // Emma Hewitt (already pending, now printed in 2012 too): 155 rows, raised
  // here and reported in that pull request. Tomorrowland 2010 to 2012 ruled 26
  // billings under the existing feat., MC, aka and band rules and left six as
  // printed: five parentheticals naming the people or crew behind a billing
  // (Airscape, Club Cheval, Frequency 7 and Killa Productions, NGA, Fiocco)
  // and the short name NU: 161 rows, raised here and reported in that pull
  // request. Lollapalooza 2018 ruled three billings under the existing
  // country-code and feat. rules (Slaves (UK), BONES (UK), LL COOL J FEAT. DJ
  // Z-TRIP) and left the short name NAV as printed (Coachella 2017 and
  // Lollapalooza 2018): 162 rows, raised here and reported in that pull
  // request. Governors Ball 2015 ruled Pat Mahoney's DJ set under the existing
  // band-parenthetical rule and left one "+" billing as printed (Florence +
  // The Machine): 163 rows, raised here and reported in that pull request.
  // Primavera Sound 2016 ruled three billings under the existing feat., set
  // tag and band-parenthetical rules (BEN WATT BAND FEAT. BERNARD BUTLER, BOB
  // MOULD (SOLO ELECTRIC), FARIS BADWAN (THE HORRORS)) and left one
  // parenthetical as printed (OPTIMO (ESPACIO)): 164 rows, raised here and
  // reported in that pull request. Primavera Sound 2017 ruled three more under
  // the same band-parenthetical and set tag rules and a new one for a name
  // printed with how it is said (PATRICK CODENYS (FRONT 242), !!! (CHK CHK
  // CHK) and its DJ SET), leaving the queue at 164. Primavera Sound 2019
  // ruled one billing under the existing feat. rule (HURRICANE G FEAT TONY
  // TOUCH) and left six as printed: two parentheticals naming the people
  // behind an act (SHAKTI ALLIANCE (IVY, MODET, VIR), TONY TOUCH & FRIENDS
  // (DON CHEZINA + SONI WITHANEYE)), three feat. billings whose guests the
  // printing does not settle (a show title, a one-letter guest, a "&" that
  // may be one act or two) and the short name IDK: 170 rows, raised here and
  // reported in that pull request. Primavera Sound 2018 ruled LIMINAL
  // SOUNDBATH WITH JÓNSI, ALEX SOMERS AND PAUL CORLEY under the feat. rule
  // and left two curated days as printed (FOUR TET PRESENTS and DEKMANTEL
  // PRESENTS, names joined by "/" in one all-day block, as Crew Love): 172
  // rows, raised here and reported in that pull request. Primavera Sound
  // 2012 ruled Barry Hogan DJ (ATP) and Jeff Mangum (Neutral Milk Hotel) and
  // left the short name OFF! (Primavera Sound 2012 and Coachella 2015) to a
  // first-party link: 173 rows, raised here and reported in that pull
  // request. Outside Lands 2022 to 2025 ruled nine billings under the
  // existing feat./with, band-parenthetical and project rules (the Dolores'
  // drag shows' guests, The Far Side (formerly of The Pharcyde), Beck with an
  // unnamed symphony, Girl Math (VNSSA b2b Nala)) and left four as printed:
  // Diesel (Shaquille O'Neal) (no "aka"), an "x" billing with an unsettled
  // guest list, a feat. list whose "&" may be one act or two, and the short
  // name J.I.D (Lollapalooza 2019 and Outside Lands 2023): 177 rows, raised
  // here and reported in that pull request. Outside Lands' widget hides set
  // titles, so its feat. list is now billed as the act's own name ("A Family
  // Affair featuring ...", no longer a review row, 176), and Lightning in a
  // Bottle 2018-2019 adds seven pending rows: a crew takeover listing its DJs,
  // an "x" billing (Carlo x Ofier), a feat. list whose "&" may be one act or
  // two (SOULECTION ft ...), Andres (SOULECTION) (a short name the crew tag
  // cannot settle), and three short names billed at other brands (B3K, LUM,
  // Tor): 183 rows. Outside Lands 2018-2019 adds four: Florence + the
  // Machine (the "+" rule, already pending at ACL 2012), SOB x RBE (an "x"
  // billing) and two feat. lists whose "&" may be one act or two (Groove
  // Well Ft. ..., As You Like It Ft. ...): 187 rows. Sónar Barcelona
  // 2016-2019 and 2022 add six: four billings whose "&" may join one act or
  // two (Congo Natty feat. ... Nãnci & Phoebe, bRUNA & Wooky + Alba G.
  // Corral, Ratkje & Barruk, LAO & Wasted Fates) and two short names also
  // billed at Primavera Sound (MOW, Za!): 193 rows. Sziget 2010-2011 adds
  // one: a feat. list whose guests are printed with nicknames in quotes
  // (Muzsikas feat. Ildiko Toth "Fecske" and Zoltan Farkas "Batyu"); its
  // country-tagged billings ("The Cribs (UK)") are ruled under its house
  // style: 194 rows. Defqon.1 2015 adds four: three billings joined by "ft."
  // or "with" (Mad Dog ft. Jeff, Kasparov & System Shock ft Diesel, Qlubtempo
  // Parade with Pavo, Pila, Trilok & Chiren) and one "a.k.a." parenthetical
  // (Elkabass (a.k.a. The Prophet)): 198 rows. Lollapalooza 2024 and
  // Governors Ball 2024 add two: a billing joined by "with" (LAUFEY WITH THE
  // CHICAGO PHILHARMONIC) and a short name now at three brands (FLO): 200
  // rows. Ultra Miami 2022 and 2023 add three: an "x" billing whose sides are
  // not both known acts (KVSH X PONTIFEXX), a "+" billing (ASH TRÉS + MOSES
  // JAZZ) and a short name now at two brands (Kx5): 203 rows. Lollapalooza
  // 2021 to 2023 add eight, all pending with no claim: four "x" or "+"
  // billings (TOMORROW X TOGETHER twice, KOSINE X FRAYNE VIBEZ, DPR IAN + DPR
  // LIVE), a BONNIE X CLYDE billing under its existing pending entry, and
  // three short names now at more than one brand (CAM, BIA, YG): 211 rows.
  // Ultra Miami 2016, 2017 and 2019 add one, pending with no claim: a second
  // BONNIE X CLYDE billing (2019 Saturday) under its existing pending entry:
  // 212 rows. III Points 2014 adds two, pending with no claim: VI (THE DEEP
  // END) and LAURA (OF MIAMI), each a parenthetical that is not sourced (the
  // Bunny (Rabbit in the Moon) rule): 214 rows. LAUFEY WITH THE CHICAGO
  // PHILHARMONIC is then ruled under the "with" rule (the orchestra's own event
  // page bills the set as Laufey's): 213 rows. Coachella 2022 adds four, all
  // pending with no claim: "The Blessed Madonna + Honey Dijon" (two rows, one
  // per weekend's Sunday), "Loboman x Massio" (Weekend 2 Saturday) and PUP, a
  // short name now at two brands (Lollapalooza 2017, Coachella 2022): 217 rows.
  // Coachella 2010, 2011, 2023 and 2024 add fifteen, all pending with no claim,
  // and drop one: "Loboman x Massio" now reads as a collab of two known acts
  // (Loboman plays Coachella 2023 and 2024). The fifteen: "Thao with the Get
  // Down Stay Down" and "Andy C. + GQ" (2011); "Dennis Cruz + PAWSA", "DJ Tennis
  // + Carlita", "Fisher + Chris Lake" and "DPR LIVE + DPR IAN" (2023, two rows
  // each, one per weekend); "Triste Juventud x TÓTEM" (2023) and "Triste
  // Juventud x TOTEM" (2024); "Jamie xx x Floating Points x Daphni" (2024); and
  // UMI and Maz, short names now at more than one brand: 231 rows. The cap is
  // 231.
  // Coachella 2025 adds five, all pending with no claim: "Triste Juventud x
  // Tótem", "Fcukers DJ set x HAAi", "Barry Can't Swim x 2manydjs x salute",
  // "Kaskade Redux x IDRIS" and "Alesso Body Hi x Gorgon City": 236 rows.
  // Coachella 2026 adds five, all pending with no claim, and drops three: 2026
  // prints "Triste Juventud" alone, so the three "Triste Juventud x Tótem" rows
  // (2023, 2024, 2025) now read as a collab of known acts. The five: "Afrojack
  // x Shimza", "DJ Snake x RL Grime x Flosstradamus", "JOY (Anonymous)" and
  // "Girl Math (VNSSA x NALA)" (two rows, one per weekend's Sunday): 238 rows.
  // No fixed row cap since 2026-12-21 (it was 1000 from 2026-11-22). Instead
  // every pending row must name why it waits (checked below), and each data PR
  // lists every review row it adds or removes, with the reason for each.
  check(review.every(r => r.reason) && excluded.every(e => e.reason && e.category), 'a review or excluded row without its reason');
  check(excluded.some(e => e.category === 'unnamed-slot'), 'control: no unnamed slot was excluded');
  // #308: every billing names at least one performer; an all-unnamed b2b is excluded.
  const empty = billings.filter(b => !b.performers || b.performers.length === 0);
  check(empty.length === 0, `billing(s) with no performer: ${empty.map(b => b.id).join(', ')}`);
  check(parseBilling('Special Guest b2b Special Guest').performers.length === 0, 'an all-unnamed b2b should parse to no performers');
  // Bare non-acts never become artists; a NAMED kids act ("Special Guest: The
  // Happiness Club") is a real billing and stays.
  check(!registry.some(r => /^(special-guest|surprise-guest|fireworks|closing-fireworks|tba|silent-disco)$/.test(r.key)), 'a non-act became an artist');
  const lasership = registry.find(r => r.key === 'lasership');
  check(lasership && lasership.kind === 'project' && lasership.parents.includes('levity'), `Lasership is not Levity's project: ${JSON.stringify(lasership)}`);
  const cl = billings.find(b => /Cloonee/i.test(b.printed) && b.source === 'live');
  // Summerfest 2024: J.P. opened at 19:15 for a bill that starts 19:30, so he did not close; nobody on the bill is known to have.
  const sf = (d, w) => billings.filter(b => b.festivalId === 'summerfest-2024' && b.stage === 'American Family Insurance Amphitheater' && b.day === d && w(b));
  const jp = billings.find(b => b.festivalId === 'summerfest-2024' && b.printed === 'J.P.' && b.start === '19:15');
  check(jp && jp.closing === false && sf(jp.day, b => !b.start).length > 1 && sf(jp.day, b => !b.start).every(b => b.closing === null), `a timed opener is recorded as closing over a later shared bill: ${JSON.stringify(jp)}`);
  check([4, 7].every(d => sf(d, () => true).length && sf(d, b => b.closing).length === 0), 'a night whose time is disputed still names a closing set');
  check(cl && cl.closing !== null && cl.date, `control: a timed live billing has no closing flag or date: ${JSON.stringify(cl)}`);
}

// ── A live 2026 dataset is credited once ─────────────────────────────────
// A live_dataset edition (data/historical) copies a 2026 dataset the app
// still carries; while that dataset is live its rows are read as live rows,
// so the copy's sets are not read again.
{
  const H = new URL('../data/historical/editions/', import.meta.url);
  const copies = readdirSync(H).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(new URL(f, H), 'utf8')))
    .filter(e => e.provenance?.extractionMethod === 'live_dataset');
  for (const e of copies) {
    const rid = e.provenance.dataset.registryId;
    check(!out.rows.some(r => r.source === 'edition' && r.festivalId === e.id), `${e.id}: its sets are credited again beside the live ${rid} rows`);
    check(out.rows.some(r => r.source === 'live' && r.festivalId === rid), `control: the live ${rid} rows are read (else ${e.id} is credited nowhere)`);
  }
}

// ── Every archived set carries its source's date ─────────────────────────
// An official_sources graphic has no Wayback timestamp: its own publish date
// stands in (Escape 2024 read null until the graphic kind was handled).
{
  const ed = out.rows.filter(r => r.source === 'edition');
  check(ed.length > 1000, `control: ${ed.length} archived rows read`);
  // The one exception: a day whose only sources are the festival's own listed
  // Instagram posts, which print no date (none is inferred from a shortcode),
  // so the card shows none. Dreamstate 2023 and 2025 are that case; the
  // predicate is the validator's own (undatedOwnPost), so the two cannot drift.
  const undated = (id, day) => {
    const caps = JSON.parse(readFileSync(new URL(`../data/historical/editions/${id}.json`, import.meta.url), 'utf8')).provenance.captures.filter(c => c.day === day);
    return caps.length > 0 && caps.every(c => undatedOwnPost(id, c));
  };
  const missing = ed.filter(r => !r.published && !undated(r.festivalId, r.day));
  check(missing.length === 0, `archived sets with no "as published" date: ${[...new Set(missing.map(r => r.festivalId))]}`);
  {
    const real = JSON.parse(readFileSync(new URL('../data/historical/editions/dreamstate-socal-2023.json', import.meta.url), 'utf8')).provenance.captures[0];
    const other = { ...real, foundAt: 'https://www.instagram.com/p/UNRELATED_POST/', receipt: { ...real.receipt, url: 'https://www.instagram.com/p/UNRELATED_POST/embed/captioned/' }, rehostedBy: 'Another Instagram account' };
    check(undatedOwnPost('dreamstate-socal-2023', real), 'control: the real undated Dreamstate 2023 post is accepted');
    check(!undatedOwnPost('dreamstate-socal-2023', other), 'an unrelated post by another account is accepted as undated');
    check(!undatedOwnPost('escape-halloween-2024', real), "another festival's edition borrows Dreamstate's undated post");
  }
  const ig = ed.filter(r => /^dreamstate-socal-202[35]$/.test(r.festivalId));
  check(ig.length === 154 && ig.every(r => r.published == null), `Dreamstate 2023 + 2025 sets carry no inferred date: ${ig.length} rows, ${ig.filter(r => r.published).length} dated`);
  const nk = ed.filter(r => r.festivalId === 'escape-halloween-2019' && /^nukid$/i.test(r.printed)).map(r => `${r.printed} ${r.published}`).sort();
  check(nk.join() === 'NUKID 2019-10-21,NuKid 2020-08-17', `a set keeps its own printing and its own source's date (Escape 2019 NuKid): ${nk}`);
}

// ── M2: every review row is ruled or explicitly pending ───────────────────
{
  const { review, billings, registry, sources, overrides: ov, counts } = out;
  check(counts.unruled === 0, `${counts.unruled} review rows are neither ruled nor pending: ${review.filter(r => !r.pending).slice(0, 3).map(r => r.printed)}`);
  check(review.every(r => !r.pending || r.why), 'a pending row without its why');
  check((ov.billing || []).length >= 30 && (ov.pending || []).length >= 10, `control: overrides not read (${(ov.billing || []).length} rulings, ${(ov.pending || []).length} pending)`);
  // A ruling cites the page its billing was recorded from, and matches a row.
  for (const o of ov.billing || []) {
    const rec = sources.get(o.printed);
    check(rec, `ruling matches no billing: "${o.printed}"`);
    for (const u of [].concat(o.source)) check(rec && rec.has(u), `ruling "${o.printed}" cites ${u}, not a page that billing was recorded from`);
  }
  // #309: a ruling is evidence only where its page printed the act. Every row
  // a ruling applies to must have been recorded from one of the ruling's own
  // sources, not just from some page that printed the same text at another
  // festival. Rows below use a ruling whose source is another page, and no
  // read has yet confirmed their own page prints the act. Each stays listed,
  // NOT VERIFIED, until a read adds its page to the ruling or rules it
  // per festival. A listed row that becomes cited fails as stale.
  const RULING_SRC_UNVERIFIED = new Set([
    'defqon1-2012:d3:brown:1800:mark-with-a-k',
    'awakenings-2018:d1:area-a:2015:headstrong-randomer-and-clouds',
    'lights-all-night-2026:lan-skull-machine-black-tiger-sex-machine-x-kai-wachi',
    'edc-las-vegas-2024:d1:quantum-valley:2000:paul-oakenfold-full-on-fluoro',
    'edc-las-vegas-2024:d2:cosmic-meadow:0400:worship-sub-focus-b2b-dimension-b2b-culture-shock-b2b-1991',
    'edc-las-vegas-2024:d2:basspod:1900:fallen-with-mc-dino',
    'edc-orlando-2024:d2:circuit-grounds:1300:fury-with-mc-dino',
    'nocturnal-wonderland-2015:d1:queen-s-grounds:1600:fury-mc-dino',
    'electric-forest-2014:d2:tripolee:1330:fury-mc-dino',
    'das-energi-2025:d2:synergy-station:2200:fury-mc-dino',
    'das-energi-2024:d2:synergy-station:2000:fury-mc-dino',
    'edc-mexico-2023:d2:wasteland:1700:nightstalker-mc-xyz',
    'bass-canyon-2022:d2:hilltop-stage:1500:fury-mc-dino',
    'das-energi-2022:d1:synergy-station:1945:fury-with-mc-dino',
    'electric-forest-2022:d2:tripolee:1400:fury-mc-dino',
    'tomorrowland-winter-2022:d5:cage:0100:mark-with-a-k-and-mc-chucky',
    'das-energi-2021:d2:synergy-station:2100:fury-mc-dino',
    'electric-forest-2019:d2:tripolee:1400:fury-mc-dino',
    'escape-halloween-2018:d1:ghoul-s-graveyard:1600:nightstalker-mc-xyz',
    'electric-forest-2017:d2:tripolee:1330:fury-mc-dino',
    'tomorrowland-2025:d1:elixir-hosted-by-mc-rim:2100:flo-windey-ft-skyve',
    'ultra-miami-2016:d2:ultra-main-stage:1915:tiesto-sunset-slot',
    'ultra-miami-2019:d1:worldwide-stage:2330:dog-blood-skrillex-boys-noize',
    'ultra-miami-2022:d2:live-stage:2300:kshmr-the-live-experience',
    // A fan timetable's row (Clashfinder, coachella-2019): it has no first-party page of its own.
    'coachella-2019:d5:do-lab:1830:escapade-walker-and-royce-ardalan',
    // Fan timetable rows (Clashfinder, EDC Las Vegas 2019 and 2021).
    'edc-las-vegas-2019:d1:quantumvalley:0300:gentech-mark-sherry-and-scot-project',
    'edc-las-vegas-2019:d3:cosmicmeadow:0000:tchami-x-malaa-no-redemption',
    'edc-las-vegas-2021:d3:basspod:1900:fury-mc-dino',
    // Awakenings 2010-2017: the festival's own pages, read as they are now, print the pair
    // and link both artists, but such a row carries no page for the ruling to cite.
    'awakenings-2010:d1:y:1515:ben-klock-and-marcel-dettmann',
    'awakenings-2011:d1:x:1700:ben-klock-and-marcel-dettmann',
    'awakenings-2013:d1:area-y:2100:ben-klock-and-marcel-dettmann',
    'awakenings-2014:d2:area-z:2100:ben-klock-and-marcel-dettmann',
    'awakenings-2015:d2:area-x:2100:ben-klock-and-marcel-dettmann',
    'awakenings-2016:d2:area-x:2115:ben-klock-and-marcel-dettmann',
    'awakenings-2017:d2:area-x-tent:2100:ben-klock-and-marcel-dettmann',
    // Press timetable rows (Sónar 2014): no first-party page of their own.
    'sonar-2014:d1:despacio:1530:despacio-james-murphy-2manydjs',
    'sonar-2014:d2:despacio:1530:despacio-james-murphy-2manydjs',
    'sonar-2014:d3:despacio:1530:despacio-james-murphy-2manydjs',
    // An unofficial set-times page's row (festivaldust.com, Lights All Night 2023): no first-party page of its own.
    'lights-all-night-2023:d1:the-lonestar:2330:sultan-shepard',
    // Fan timetable row (Clashfinder ultra13, Ultra Miami 2013): the same printing as the ruled "Wolf + Lamb vs. Soul Clap".
    'ultra-miami-2013:d3:bayfront-stage:1330:wolf-lamb-vs-soul-clap',
  ]);
  {
    const rulingOf = new Map((ov.billing || []).map(o => [o.printed, [].concat(o.source)]));
    const ovOf = new Map((ov.billing || []).map(o => [o.printed, o]));
    const organizerPages = new Set(out.rows.map(r => r.src).filter(Boolean));
    const dropped = new Set(out.excluded.map(e => e.id));
    // A row the ruling covers (a fan-only ruling covers only its own timetable's
    // rows) whose own page, organizer or fan, the ruling does not cite.
    const uncited = out.rows.filter(r => rulingOf.has(r.printed) && !dropped.has(r.id) && rulingApplies(ovOf.get(r.printed), r, organizerPages)
      && !rulingOf.get(r.printed).includes(r.src) && !(r.fanSrc && rulingOf.get(r.printed).includes(r.fanSrc)));
    const unlisted = uncited.filter(r => !RULING_SRC_UNVERIFIED.has(r.id));
    check(unlisted.length === 0, `a ruling applied where its source never printed the row: ${unlisted.slice(0, 5).map(r => `${r.id} (${r.src})`).join(', ')}`);
    const live = new Set(uncited.map(r => r.id));
    const stale = [...RULING_SRC_UNVERIFIED].filter(id => !live.has(id));
    check(stale.length === 0, `stale RULING_SRC_UNVERIFIED entries (now cited, or gone): ${stale.join(', ')}`);
    check(uncited.length >= 1 || RULING_SRC_UNVERIFIED.size === 0, 'control: the per-row source check read no rows');
  }
  // The one act called Live is the band billed "LIVE" and "LĪVE".
  check(billings.filter(b => b.performers.some(x => x.key === 'live')).every(b => /^L[iIīĪ]VE$/i.test(b.printed)), 'a set printed as something else is filed under the band Live');
  for (const k of ['dj-set', 'vip-happy-hour', 'bicep-live']) check(!registry.some(r => r.key === k), `"${k}" is filed as an artist`);
  const ids = new Set(review.map(r => r.id)), printed = new Set(review.map(r => r.printed));
  for (const o of ov.pending || []) check(o.key ? ids.has(`key:${o.key}`) : printed.has(o.printed), `stale pending entry: ${o.key || o.printed}`);
  const by = t => billings.find(b => b.printed === t);
  const roles = b => b && b.performers.map(x => `${x.key}:${x.role}`).join(' ');
  check(roles(by('Fallen with MC Dino')) === 'fallen:performer mc-dino:mc', `MC ruling: ${roles(by('Fallen with MC Dino'))}`);
  // A past edition's billing, so a lineup refresh cannot remove the fixture
  // (BT + Matt Fax left the Dreamstate SoCal 2026 lineup on 2026-11-20).
  check(roles(by('Nosaj Thing + Daito Manabe')) === 'nosaj-thing:cobilled daito-manabe:cobilled', `co-billed ruling: ${roles(by('Nosaj Thing + Daito Manabe'))}`);
  const a = by('Above & Beyond (Anjunabeats Classics)');
  check(roles(a) === 'above-and-beyond:performer' && a.setTag === 'Anjunabeats Classics', `set-tag ruling: ${JSON.stringify(a && { p: roles(a), t: a.setTag })}`);
  const key = registry.find(r => r.key === 'key4050'), bk = registry.find(r => r.key === 'bryan-kearney');
  check(key && key.kind === 'project' && key.parents.includes('bryan-kearney') && bk && bk.projects.includes('key4050'), `project ruling: ${JSON.stringify({ key, bk })}`);
  const regKeys = new Set(registry.map(r => r.key));
  check(registry.every(r => r.parents.every(p => regKeys.has(p))), 'a parent without a registry record');
  check(review.some(r => r.id === 'key:klo' && r.pending), 'klo is not pending');
  check(!billings.some(b => b.printed === 'Sultan + Shepard' && b.performers.length > 1), '"+" split without a ruling');
  // An unbuilt override kind throws instead of being ignored.
  let threw = false; try { build(undefined, { merge: [{ into: 'a', from: ['b'], why: 'w', source: 's' }] }); } catch { threw = true; }
  check(threw, 'a merge override was silently ignored');
}

// ── M3: the app's photo key is the registry's key ─────────────────────────
{
  const { slug } = await import('./historical/lib.mjs');
  const { artistKey } = globalThis.PlurskyArtistKey;
  const ruledPrinted = new Set((out.overrides.billing || []).map(o => o.printed));
  let solo = 0; const off = [];
  for (const b of out.billings) {
    if (b.performers.length !== 1 || b.performers[0].role !== 'performer' || ruledPrinted.has(b.printed)) continue;
    solo++; if (artistKey(b.printed) !== b.performers[0].key) off.push(b.printed);
  }
  check(solo >= 3000, `control: only ${solo} solo billings compared`);
  check(!off.length, `app photo key differs from the registry key for ${off.length}: ${off.slice(0, 3)}`);
  // Outside the folded letters, the key is the historical library's slug.
  // Every folded letter folds in both cases: the table had ð but not Ð, so
  // Lollapalooza 2024's "DAÐI FREYR" keyed apart from "Daði Freyr".
  const pairs = 'ØøÆæŒœŁłĐđÞþÐð';
  for (let i = 0; i < pairs.length; i += 2)
    check(artistKey(`A${pairs[i]}B`) === artistKey(`a${pairs[i + 1]}b`) && artistKey(`a${pairs[i]}b`) !== 'a-b', `${pairs[i]} / ${pairs[i + 1]} fold to different keys`);
  check(artistKey('DAÐI FREYR') === artistKey('Daði Freyr'), 'DAÐI FREYR and Daði Freyr are two keys');
  const plain = out.billings.map(b => b.printed).filter(t => !/[¥ØøÆæŒœßŁłĐđÞþÐð]/.test(t));
  check(plain.every(t => keyOf(t) === globalThis.PlurskyArtistKey.filedAs(slug(t))), 'keyOf drifted from the historical slug');
}

// ── M4: stage overlay ─────────────────────────────────────────────────────
{
  const { billings, stageErrors } = out;
  const doc = JSON.parse(readFileSync('data/artists/stages.json', 'utf8'));
  const lineages = Object.values(doc.brands).flatMap(b => b.lineages);
  check(lineages.length >= 120, `control: only ${lineages.length} stage lineages read`);
  check(!stageErrors.length, `stage overlay: ${stageErrors.slice(0, 3).join(' · ')}`);
  const staged = billings.filter(b => b.stage != null);
  check(staged.length >= 3000 && staged.every(b => b.stageLineage), `${staged.filter(b => !b.stageLineage).length} billings with a stage have no lineage`);
  check(billings.filter(b => b.stage == null).every(b => b.stageLineage === null && b.mainStage === null), 'a billing without a stage carries a lineage or a main-stage claim');
  check(!billings.some(b => b.stage === 'Schedule TBA'), 'the app placeholder "Schedule TBA" is read as a stage');
  const lin = (fid, stage) => billings.find(b => b.festivalId === fid && b.stage === stage)?.stageLineage;
  check(lin('governors-ball-2025', 'GOVBALLNYC') === lin('governors-ball-2026', 'GovBallNYC'), 'case variants of one stage name are two lineages');
  check(lin('acl-2025', 'T-MOBILE') !== lin('acl-2026', 'T-Mobile Stage') && lin('hard-summer-2025', 'HARD Stage') !== lin('hard-summer-2026', 'HARD'), 'a rename was joined without a source');
  // Main stage: only where an official page names it, per edition, and every
  // other stage of that edition is false; every other edition makes no claim.
  const claims = billings.filter(b => b.mainStage !== null);
  check(claims.length && claims.every(b => b.festivalId === 'ultra-miami-2026'), `main-stage claims outside the sourced edition: ${[...new Set(claims.filter(b => b.festivalId !== 'ultra-miami-2026').map(b => b.festivalId))]}`);
  check(claims.filter(b => b.mainStage).every(b => b.stage === 'ULTRA Main Stage') && claims.some(b => b.mainStage) && claims.some(b => b.mainStage === false), 'Ultra 2026 main stage is not exactly ULTRA Main Stage');
  check(!billings.some(b => b.festivalBrand === 'edc-lv' && b.mainStage !== null), 'EDC LV carries a main-stage claim (no official page names one)');
  // The rules reject what they should, on planted documents.
  const L = (id, names, extra = {}) => ({ id, names: names.map(p => ({ printed: p, editions: ['x-2026'] })), joins: [], mainStage: null, ...extra });
  const bad = brands => indexStages({ version: 1, brands }).errors.length > 0;
  check(bad({ x: { lineages: [L('x:a', ['A Stage', 'B Stage'])] } }), 'two names in one lineage without a join were accepted');
  check(bad({ x: { lineages: [L('x:a', ['A Stage', 'B Stage'], { joins: [{ from: 'A Stage', to: 'B Stage', why: 'w' }] })] } }), 'a join without a source was accepted');
  check(!bad({ x: { lineages: [L('x:a', ['A Stage', 'B Stage'], { joins: [{ from: 'A Stage', to: 'B Stage', why: 'w', source: 'https://x', observedAt: '2026-10-06' }] })] } }), 'control: a sourced join was rejected');
  check(bad({ x: { lineages: [L('x:a', ['A']), L('x:b', ['a'])] } }), 'one printed name in two lineages was accepted');
  check(bad({ x: { lineages: [L('x:a', ['A'], { mainStage: { editions: ['x-2026'], source: 'https://x', observedAt: '2026-10-06' } })] } }), 'a main stage without its quote was accepted');
  const ms = { editions: ['x-2026'], source: 'https://x', quote: 'q', observedAt: '2026-10-06' };
  check(bad({ x: { lineages: [L('x:a', ['A'], { mainStage: ms }), L('x:b', ['B'], { mainStage: ms })] } }), 'two main stages in one edition were accepted');
}

// ── A hold keeps one billing row out of every artist record ───────────────
{
  const base = build();
  const rowOf = new Map(base.rows.map(r => [r.id, r]));
  const hold = (row, extra = {}) => ({ id: row.id, printed: row.printed, why: 'test', source: row.src, ...extra });
  const withHolds = (...h) => build(undefined, { ...base.overrides, hold: [...(base.overrides.hold || []), ...h] });
  const throws = fn => { try { fn(); return false; } catch { return true; } };
  const liveB = base.billings.find(b => b.source === 'live' && rowOf.get(b.id).src && b.performers.length === 1 && base.registry.find(r => r.key === b.performers[0].key)?.billings.length > 1);
  check(!!liveB, 'control: no live solo billing of a multi-billing artist to hold');
  const live = liveB && rowOf.get(liveB.id);
  if (live) {
    const key = liveB.performers[0].key;
    const held = withHolds(hold(live));
    check(!held.billings.some(b => b.id === live.id), 'a held row still became a billing');
    check(held.excluded.some(e => e.id === live.id && e.category === 'identity-hold' && e.source === live.src), 'a held row is not ledgered with its source');
    check(!held.registry.find(r => r.key === key).billings.includes(live.id), 'a held row still sits on the artist record');
    check(held.registry.find(r => r.key === key).billings.length === base.registry.find(r => r.key === key).billings.length - 1, 'a hold changed more than its one row');
    check(held.counts.billings + held.counts.excluded === held.counts.rows, 'a hold orphaned a row');
    check(throws(() => withHolds(hold(live, { source: 'https://x' }))), 'a hold citing a page other than the row\'s recorded organizer page was accepted');
    check(throws(() => withHolds(hold(live, { printed: live.printed + ' (other)' }))), 'a hold whose printed name is not the row\'s was accepted');
    check(throws(() => withHolds(hold(live, { source: undefined }))), 'a hold without a source was accepted');
    check(throws(() => withHolds(hold(live), hold(live, { why: 'w2' }))), 'a hold listed twice was accepted');
    check(throws(() => withHolds(hold(live, { source: 'see thread' }))), 'a hold whose source is not a URL was accepted');
    // The generated ledger carries only the neutral reason and the source, never the ruling's why.
    const e = withHolds(hold(live, { why: 'INTERNAL-WHY' })).excluded.find(x => x.id === live.id);
    check(e && !JSON.stringify(e).includes('INTERNAL-WHY') && Object.keys(e).sort().join() === 'category,id,printed,reason,source,stage', `a held row leaks more than reason and source: ${JSON.stringify(e)}`);
    // Exactly one row per id: none and two both stop the build.
    check(throws(() => checkHolds([hold(live)], [live, { ...live }])), 'a hold matching two rows was accepted');
  }
  check(throws(() => withHolds({ id: 'no-such:row', printed: 'x', why: 'w', source: 'https://x' })), 'a hold matching no row was accepted');

  // A held row is not "billed on their own": it cannot make another billing a collab.
  const solo = new Map();
  for (const b of base.billings) if (b.performers.length === 1 && b.performers[0].role === 'performer') { const k = b.performers[0].key; if (!solo.has(k)) solo.set(k, []); solo.get(k).push(b); }
  let collabCase = null;
  for (const b of base.billings) if (!collabCase && b.performers.some(p => p.role === 'collab'))
    for (const par of base.registry.find(r => r.key === b.performers[0].key)?.parents || []) { const s = solo.get(par) || []; if (!collabCase && s.length === 1 && rowOf.get(s[0].id).src) collabCase = { collab: b, sole: rowOf.get(s[0].id) }; }
  check(!!collabCase, 'control: no collab whose side is billed on its own exactly once');
  if (collabCase) {
    const after = withHolds(hold(collabCase.sole)).billings.find(b => b.id === collabCase.collab.id);
    check(after && !after.performers.some(p => p.role === 'collab'), `a held row still made ${collabCase.collab.printed} a collab`);
  }

  // A held row is not the closing set: the next-latest start on that stage-night closes.
  const nightOf = b => `${b.festivalId}|${b.date || b.day}|${b.stage}`;
  const closer = base.billings.find(b => b.closing && rowOf.get(b.id).src && base.billings.some(o => o.id !== b.id && nightOf(o) === nightOf(b) && o.start && o.closing === false));
  check(!!closer, 'control: no closing set with another timed set on its stage-night');
  if (closer) {
    const after = withHolds(hold(rowOf.get(closer.id))).billings.filter(b => nightOf(b) === nightOf(closer));
    check(after.some(b => b.closing === true), 'a held closing set still kept every other set on its stage-night from closing');
  }
}

// A held third label must not turn a stage label into an artist genre claim.
{
  const root = mkdtempSync(join(tmpdir(), 'plursky-stage-label-hold-'));
  try {
    mkdirSync(join(root, 'data/festivals'), { recursive: true });
    mkdirSync(join(root, 'data/historical/editions'), { recursive: true });
    const fid = 'stage-label-test-2026';
    const source = 'https://example.invalid/lineup';
    const target = 'Stage Label Test Artist';
    const held = { id: 'third-label', name: 'Stage Label Held Artist', stage: 'primary', genre: 'Trance' };
    const rows = [
      { id: 'target-primary', name: target, stage: 'primary', genre: 'House' },
      ...Array.from({ length: 9 }, (_, i) => ({ id: `other-${i}`, name: `Stage Label Test Other ${i}`, stage: 'primary', genre: 'Techno' })),
      { id: 'target-other', name: target, stage: 'other', genre: 'Bass' },
    ];
    const dataset = { stages: [{ id: 'primary', name: 'Primary' }, { id: 'other', name: 'Other' }] };
    const loadRows = artists => writeFileSync(join(root, 'data.jsx'), `
      const FESTIVALS_REGISTRY = ${JSON.stringify([{ config: { id: fid, year: 2026, lineupSource: { url: source } } }])};
      const _DATA_SETS = ${JSON.stringify({ [fid]: { ...dataset, artists } })};
      const _scheduleActs = null, _festivalEventDates = null, festivalWeekendShifts = null, actPlaysWeekend = null;
    `);
    const review = out => out.review.some(r => r.id === `key:${keyOf(target)}` && r.reason.startsWith('genre families conflict'));
    loadRows(rows);
    const before = build(root, {});
    loadRows([...rows, held]);
    check(!review(before) && review(build(root, {})), 'stage-label control: counting the third label must create a genre review');
    const after = build(root, { hold: [{ id: `${fid}:${held.id}`, printed: held.name, source, why: 'fixture' }] });
    check(!review(after) && after.excluded.some(r => r.id === `${fid}:${held.id}` && r.category === 'identity-hold'), 'a held third label changed the stage-label classification or was not excluded');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// #789: a fan-timetable ruling covers only its own timetable's rows, a fan
// page never backs an organizer-only hold, and a multipart fan timetable
// claims no page for its rows.
{
  const throws = fn => { try { fn(); return false; } catch { return true; } };
  const root = mkdtempSync(join(tmpdir(), 'plursky-fan-ruling-'));
  try {
    mkdirSync(join(root, 'data/festivals'), { recursive: true });
    mkdirSync(join(root, 'data/historical/editions'), { recursive: true });
    writeFileSync(join(root, 'data.jsx'), `
      const FESTIVALS_REGISTRY = [];
      const _DATA_SETS = {};
      const _scheduleActs = null, _festivalEventDates = null, festivalWeekendShifts = null, actPlaysWeekend = null;
    `);
    const printed = 'Fixture Fan DJ (Deep/Tech House)';
    const SA = 'https://fan.invalid/a/', SB = 'https://fan.invalid/b/', SM1 = 'https://fan.invalid/m1/', SM2 = 'https://fan.invalid/m2/', SP = 'https://press.invalid/p/';
    const edition = (id, source, extra = []) => ({ id, festivalId: id.replace(/-\d+$/, ''), name: id, year: 2024, timezone: 'UTC', completeness: 'full',
      days: [{ day: 1, date: '2024-06-01', label: 'Saturday' }], stages: [{ id: `${id}:main`, name: 'Main' }],
      artists: [{ id: `${id}:dj`, name: printed, key: 'fixture-fan-dj-deep-tech-house', performers: ['fixture-fan-dj-deep-tech-house'] }],
      sets: [{ id: `${id}:d1:main:2000:dj`, artistId: `${id}:dj`, day: 1, stageId: `${id}:main`, start: '20:00', end: '21:00', billing: printed }, ...extra.map(x => ({ ...x, id: `${id}:${x.id}`, artistId: `${id}:dj`, stageId: `${id}:main`, billing: printed }))],
      provenance: { extractionMethod: 'fan_timetable', unofficial: true, source } });
    const write = ed => writeFileSync(join(root, 'data/historical/editions', `${ed.id}.json`), JSON.stringify(ed));
    // A also lists the act once more as billed only: that row came from a lineup sheet, not the timetable.
    write(edition('fanfix-a-2024', { kind: 'fan_timetable', url: SA }, [{ id: 'd1:main:billed:dj', day: 1, start: null, end: null, billedOnly: true }]));
    write(edition('fanfix-p-2024', { kind: 'press', url: SP }));
    write(edition('fanfix-b-2024', { kind: 'fan_timetable', url: SB }));
    write(edition('fanfix-m-2024', { kind: 'fan_timetable', url: SM1, parts: [{ kind: 'fan_timetable', url: SM1 }, { kind: 'fan_timetable', url: SM2 }] }));
    const ruling = (src, more = {}) => ({ billing: [{ printed, performers: [{ name: 'Fixture Fan DJ', role: 'performer' }], source: src, why: 'fixture', ...more }] });
    // The ruled performer, not the act (an act key keeps the printing).
    const actOf = (out, ed, set = 'd1:main:2000:dj') => out.billings.find(b => b.id === `${ed}:${set}`)?.performers?.map(x => x.key).join('+');
    const out = build(root, ruling(SA));
    const rowOf = ed => out.rows.find(r => r.festivalId === ed);
    check(rowOf('fanfix-a-2024')?.fanSrc === SA && rowOf('fanfix-a-2024')?.src === null, 'a one-page fan timetable row must carry its page as fanSrc, never as the organizer src');
    check(rowOf('fanfix-m-2024')?.fanSrc === null, 'a multipart fan timetable row claimed a page (it cannot say which part it came from)');
    check(actOf(out, 'fanfix-a-2024') === 'fixture-fan-dj', 'a fan ruling did not apply to its own timetable row');
    check(actOf(out, 'fanfix-b-2024') !== 'fixture-fan-dj', 'a fan ruling citing timetable A was applied to the same printing on timetable B');
    check(actOf(out, 'fanfix-m-2024') !== 'fixture-fan-dj', 'a fan ruling citing timetable A was applied to a multipart edition');
    check(rowOf('fanfix-p-2024')?.fanSrc === null, 'a press schedule row was given a fan page');
    check(actOf(out, 'fanfix-a-2024', 'd1:main:billed:dj') !== 'fixture-fan-dj' && out.rows.find(r => r.id === 'fanfix-a-2024:d1:main:billed:dj')?.fanSrc === null,
      'a billed-only row (from a lineup sheet) was attributed to the timetable');
    // counts.ruled counts rows a ruling covered, not every row sharing its printing (5 rows share it here).
    check(out.counts.ruled === 1, `counts.ruled must be exactly 1, the one covered row (got ${out.counts.ruled})`);
    const press = build(root, ruling(SP));
    check(['fanfix-a-2024', 'fanfix-b-2024', 'fanfix-m-2024', 'fanfix-p-2024'].every(ed => actOf(press, ed) !== 'fixture-fan-dj') && press.counts.ruled === 0,
      'a ruling citing a press schedule was applied as if it were a fan timetable');
    const tagged = build(root, ruling(SA, { setTag: 'Sunrise Set' }));
    check(actOf(tagged, 'fanfix-a-2024') !== 'fixture-fan-dj' && tagged.counts.ruled === 0, 'a set-tag ruling was backed by a fan page (the edition filing does not take one)');
    // Second-part witness: a ruling citing the multipart edition's second page covers nothing.
    const m2 = build(root, ruling(SM2));
    check(['fanfix-a-2024', 'fanfix-b-2024', 'fanfix-m-2024'].every(ed => actOf(m2, ed) !== 'fixture-fan-dj'), 'a ruling citing a multipart second page was applied to a row');
    // A fan page never backs an organizer-only hold.
    const id = rowOf('fanfix-a-2024').id;
    check(throws(() => build(root, { hold: [{ id, printed, source: SA, why: 'fixture' }] })), 'a hold citing a fan timetable was accepted as the organizer page');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// ── Overrides need a why and a source ─────────────────────────────────────
{
  let threw = false;
  try { build(undefined, { display: [{ key: 'fcukers', name: 'FCUKERS' }] }); } catch { threw = true; }
  check(threw, 'an override without why and source was accepted');
}

// ── The files on disk are this build ──────────────────────────────────────
{
  const text = v => JSON.stringify(v, null, 1) + '\n';
  for (const [f, v] of Object.entries({ 'registry.json': out.registry, 'billings.json': out.billings, 'review.json': out.review, 'excluded.json': out.excluded })) {
    let disk = null; try { disk = readFileSync(`data/artists/${f}`, 'utf8'); } catch {}
    check(disk === text(v), `data/artists/${f} is stale — run: node scripts/build-artist-registry.mjs`);
  }
  // The slices the app ships are written compact. directory.json went stale
  // on main (ecda893 moved III Points' RC95 close) while this checked only
  // the four files above.
  for (const [f, v] of Object.entries({ 'directory.json': out.directory, 'careers.json': out.careers })) {
    let disk = null; try { disk = readFileSync(`data/artists/${f}`, 'utf8'); } catch {}
    check(disk === JSON.stringify(v) + '\n', `data/artists/${f} is stale — run: node scripts/build-artist-registry.mjs`);
  }
}

if (problems.length) {
  console.log(`  ✗ artist registry: ${problems.length} of ${checks} checks failed`);
  for (const p of problems) console.log(`    ✗ ${p}`);
  process.exit(1);
}
console.log(`  ✓ artist registry: ${checks} checks — ${out.counts.rows} rows → ${out.counts.billings} billings (${out.counts.ruled} by ruling), ${out.counts.artists} artists, ${out.counts.review} in review (${out.counts.pending} pending, ${out.counts.unruled} unruled), ${out.counts.excluded} excluded`);
