#!/usr/bin/env node
// The Commons photo pipeline's match, license and credit rules
// (scripts/find-commons-photos.mjs), offline. A wrong face is worse than
// initials, so each rule has a case that must be refused.
import assert from 'node:assert/strict';
import { pickEntity, isMusicAct, namesBilling, mapLicense, cleanAuthor, commonsFlag, recheckAction, partitionCommonsRows, recheckRemovals, ruleDrop, parseArgs, wrongEra, firstBilledYear, spotifyIdOf, nameForms } from './find-commons-photos.mjs';
import { candidate, addFlag } from './search-commons-photos.mjs';

let checks = 0;
const ok = (v, m) => { checks++; assert.ok(v, m); };
const eq = (a, b, m) => { checks++; assert.deepEqual(a, b, m); };
const snak = v => ({ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: v } } });
const ent = (id, label, claims = {}, aliases = [], description) => ({
  id, labels: { en: { value: label } }, aliases: { en: aliases.map(value => ({ value })) },
  ...(description ? { descriptions: { en: { value: description } } } : {}),
  claims: Object.fromEntries(Object.entries(claims).map(([p, vs]) => [p, vs.map(snak)])),
});
const person = { P31: [{ id: 'Q5' }], P106: [{ id: 'Q639669' }] };
const music = { ...person, P18: ['Act.jpg'] };

// 1. Same artist key, music id, image: matched, with its image.
eq(pickEntity('GRiZ', [ent('Q1', 'Griz', music)]).image, 'Act.jpg', 'case-folded label matches');
eq(pickEntity('Tiësto', [ent('Q2', 'Tiesto', music)]).entity?.id, 'Q2', 'accent-folded label matches');
eq(pickEntity('ISOxo', [ent('Q3', 'Someone Else', music, ['ISOxo'])]).entity?.id, 'Q3', 'an alias matches');
// A name spelled the same in every language carries only Wikidata's "mul" label (Dec 2026).
const mul = { ...ent('Q40', '', music), labels: { mul: { value: 'Dua Lipa' } } };
eq(pickEntity('Dua Lipa', [mul]).entity?.id, 'Q40', 'a label kept only under "mul" matches');
eq(pickEntity('Dua Lipo', [mul]).reason, 'no-item', 'a "mul" label is held to the same key');
// Refusals.
eq(pickEntity('Kasbo', [ent('Q4', 'Kasbon', music)]).reason, 'no-item', 'near name is not a match');
eq(pickEntity('Daniel Allan', [ent('Q12', 'Daniel Allan', { P31: [{ id: 'Q5' }], P106: [{ id: 'Q130857' }], P18: ['DJ.jpg'] })]).image, 'DJ.jpg', 'a DJ occupation counts as music');
eq(pickEntity('The Resistance', [ent('Q13', 'The Resistance', { P31: [{ id: 'Q215380' }], P18: ['Band.jpg'] })]).image, 'Band.jpg', 'a musical group counts as music');
eq(pickEntity('Levity', [ent('Q14', 'Levity', { P31: [{ id: 'Q5' }], P106: [{ id: 'Q36180' }], P18: ['Writer.jpg'] })]).reason, 'no-music-item', 'a writer namesake is refused');
eq(pickEntity('Levity', [ent('Q5', 'Levity', { P18: ['Book.jpg'] })]).reason, 'no-music-item', 'a namesake with no music id is refused');
eq(pickEntity('Zingara', [ent('Q6', 'Zingara', music), ent('Q7', 'Zingara', { ...person, P18: ['B.jpg'] })]).reason, 'ambiguous', 'two musical namesakes are refused');
eq(pickEntity('Deathpact', [ent('Q8', 'Deathpact', person)]).reason, 'no-image', 'no image');
const dep = ent('Q9', 'Crankdat', { ...person, P18: ['Old.jpg'] }); dep.claims.P18[0].rank = 'deprecated';
eq(pickEntity('Crankdat', [dep]).reason, 'no-image', 'a deprecated image is not used');
const pref = ent('Q10', 'Kasbo', { ...person, P18: ['A.jpg', 'B.jpg'] }); pref.claims.P18[1].rank = 'preferred';
eq(pickEntity('Kasbo', [pref]).image, 'B.jpg', 'the preferred image wins');
eq(pickEntity('Kasbo', [undefined, { id: 'Q11', missing: '' }]).reason, 'no-item', 'missing items are ignored');

// The Nov 2026 catalog spot check: namesakes that carried a music id.
eq(pickEntity('Nero', [ent('Q1413', 'Nero', { P31: [{ id: 'Q5' }], P106: [{ id: 'Q82955' }], P434: ['m'], P18: ['Bust.jpg'] })]).reason, 'no-music-item', 'an emperor with a MusicBrainz id is refused');
eq(pickEntity('Koa', [ent('Q20', 'Koa', { P31: [{ id: 'Q1060829' }], P434: ['m'], P18: ['Hall.jpg'] })]).reason, 'no-music-item', 'a building with a music id is refused');
eq(pickEntity('Zero', [ent('Q21', 'Zero', { P31: [{ id: 'Q15632617' }], P106: [{ id: 'Q177220' }], P18: ['Figure.jpg'] })]).reason, 'no-music-item', 'a fictional singer is refused');
eq(pickEntity('SJ', [ent('Q22', 'Super Junior', { P31: [{ id: 'Q215380' }], P18: ['Group.jpg'] }, ['SJ'])]).reason, 'no-item', 'a two-letter alias is not a match');
eq(pickEntity('Q', [ent('Q23', 'Quincy Jones', music, ['Q'])]).reason, 'no-item', 'a one-letter alias is not a match');
eq(pickEntity('Duo Act', [ent('Q24', 'Duo Act', { P31: [{ id: 'Q9212979' }], P18: ['Duo.jpg'] })]).image, 'Duo.jpg', 'a musical duo counts');
ok(isMusicAct(ent('Q25', 'X', music)) && !isMusicAct(ent('Q26', 'X', { P434: ['m'] })), 'a music id alone is not a musical act');
{ // A photo chosen by eye outlives the automatic rules, not the hold list.
  const other = ent('Q28', 'Other'), row = by => ({ artist: 'Kasbo', wikidata: 'Q28', reviewedBy: by }), eye = "Commons pipeline: chosen by eye from the act's Commons files (Claude, 2026-12-23)";
  ok(ruleDrop(row('Commons pipeline: Wikidata match'), other, new Set()) === 'no-item', 'an automatic match with another name is dropped');
  ok(ruleDrop(row(eye), other, new Set()) === null, 'a photo chosen by eye is kept');
  ok(ruleDrop(row(eye), other, new Set(['Q28'])) === 'held', 'the hold list still removes it');
}
ok(namesBilling('Kasbo', ent('Q27', 'Kasbo')) && !namesBilling('Kasbo', ent('Q28', 'Other', {}, ['Kasb'])), 'label match, near alias refused');

// The recheck's over-correction: real acts Wikidata types loosely.
const img = { P18: ['Face.jpg'] };
eq(pickEntity('Michael Bibi', [ent('Q30', 'Michael Bibi', { P31: [{ id: 'Q5' }], ...img }, [], 'British DJ and record producer')]).image, 'Face.jpg', 'a human described as a DJ counts');
eq(pickEntity('Japanese Breakfast', [ent('Q31', 'Japanese Breakfast', { P31: [{ id: 'Q99' }], ...img }, [], 'American indie pop band')]).image, 'Face.jpg', 'a project described as a band counts');
eq(pickEntity('KATSEYE', [ent('Q32', 'Katseye', { P31: [{ id: 'Q641066' }], ...img })]).image, 'Face.jpg', 'a girl group counts');
eq(pickEntity('P!NK', [ent('Q33', 'Pink', { ...person, ...img }, ['P!nk'])]).image, 'Face.jpg', 'a three-letter alias matches');
eq(pickEntity('O.A.R.', [ent('Q34', 'O.A.R. (band)', { P31: [{ id: 'Q5741069' }], ...img })]).image, 'Face.jpg', "a label's own disambiguation is ignored");
eq(pickEntity('Nero', [ent('Q35', 'Nero', { P31: [{ id: 'Q5' }], ...img }, [], 'Roman emperor from 54 to 68')]).reason, 'no-music-item', 'an emperor is still refused');
eq(pickEntity('Zero', [ent('Q36', 'Zero', img, [], 'fictional singer in an anime series')]).reason, 'no-music-item', 'a fictional singer by description is refused');
eq(pickEntity('Twin Peaks', [ent('Q37', 'Twin Peaks', img, [], 'American comedy duo')]).reason, 'no-music-item', 'a comedy duo is refused');
eq(pickEntity('Pulse', [ent('Q38', 'Pulse', img, [], 'song by an American band')]).reason, 'no-music-item', 'a song is refused');
eq(pickEntity('Adam Scott', [ent('Q39', 'Adam Scott', { P31: [{ id: 'Q5' }], P106: [{ id: 'Q33999' }], ...img }, [], 'American actor')]).reason, 'no-music-item', 'an actor namesake is refused');
eq(pickEntity('Corbu', [ent('Q4724', 'Corbu', { ...person, ...img })], new Set(['Q4724'])).reason, 'no-item', 'a held item is never used');

// Licenses: only the ledger's allow-list, with its canonical https URL.
eq(mapLicense('CC BY-SA 4.0'), { license: 'CC-BY-SA-4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' }, 'BY-SA 4.0');
eq(mapLicense('CC0')?.license, 'CC0-1.0', 'CC0');
eq(mapLicense('Public domain')?.license, 'Public-Domain', 'public domain');
eq(mapLicense('CC BY-SA 3.0 de')?.license, 'CC-BY-SA-3.0-DE', 'German 3.0 port');
for (const bad of ['CC BY-NC 2.0', 'CC BY-SA 2.5', 'GFDL', 'Copyrighted free use', 'All rights reserved', '', undefined])
  eq(mapLicense(bad), null, `refused: ${bad}`);

// Rule 5: a flagged Commons page is refused, whatever its license field says.
// The flagged fixtures are the live pages of the five files #419 dropped
// (read Nov 2026); each must be REFUSED with its reason. (Evan Giia went by
// ruling: its page carries no flag, see the clean cases below.)
const pg = (title, templates = [], categories = [], extra = {}) => ({ title: 'File:' + title,
  templates: templates.map(t => ({ ns: 10, title: 'Template:' + t })), categories: categories.map(c => ({ ns: 14, title: 'Category:' + c })), ...extra });
const flagged = [
  [pg('Gallant-Plaid-Suit-Yellow-Green.jpg', ['Deletion template tag', 'No permission since', 'No permission since/en'], ['All media missing permission', 'CC-Zero', 'Media missing permission as of 8 November 2026']), 'commons-deletion-request'],
  [pg('Gallant-Plaid-Suit-Yellow-Green.jpg', [], ['All media missing permission', 'CC-Zero']), 'commons-missing-permission'],
  [pg('R3hab (Cropped).jpg', ['Delete', 'Delete/en', 'FlickreviewR/link'], ['CC-BY-2.0', 'Deletion requests October 2026', 'Flickr images reviewed by trusted users']), 'commons-deletion-request'],
  [pg('R3hab (Cropped).jpg', [], ['Deletion requests October 2026']), 'commons-deletion-request'],
  [pg('Fujii Kaze (cropped) (2).jpg', ['Extracted from deleted', 'Extracted from deleted/en'], ['CC-BY-4.0', 'Extracted images with broken file links (unreviewed)']), 'commons-source-deleted'],
  [pg('Katseye at Wango Tango 2025 (cropped).jpg', ['Extracted from deleted'], ['CC-BY-4.0', 'Extracted images with broken file links (unreviewed)']), 'commons-source-deleted'],
  [pg('Copied.jpg', ['Copyvio']), 'commons-copyright-dispute'],
  [pg('Copied.jpg', [], ['Copyright violations']), 'commons-copyright-dispute'],
  [pg('NoSource.jpg', ['No source since']), 'commons-no-source-or-license'],
  [pg('NoLicense.jpg', [], ['Media without a license as of 1 November 2026']), 'commons-no-source-or-license'],
  [pg('Gone.jpg', [], [], { missing: '' }), 'commons-file-missing'],
];
for (const [page, reason] of flagged) eq(commonsFlag(page)?.reason, reason, `refused (${reason}): ${page.title}`);
// Clean pages pass: review, extraction and undeletion are not flags.
for (const page of [
  pg('Skrillex.jpg', ['Information', 'Cc-by-2.0', 'FlickreviewR/link', 'Flickrreview'], ['CC-BY-2.0', 'Flickr images reviewed by FlickreviewR', 'Skrillex']),
  pg('Act (cropped).jpg', ['Extracted from', 'Self'], ['CC-BY-SA-4.0', 'Extracted images', 'Self-published work']),
  pg('Restored.jpg', ['Undeleted'], ['Undeleted files', 'License review needed? no']),
  pg('Plain.jpg'),
  // A broken link is not a flag: Gesaffelstein's crop links a deleted copy made
  // FROM it; Evan Giia's links a stray "TestPhoto2.jpg" (live pages, Nov 2026).
  pg('Brodinski&Gesaffelstein crop.jpg', ['Information', 'Image extracted', 'Cc-by-2.0'], ['Gesaffelstein', 'Files with broken file links']),
  pg('Evan GIIA performing in Montreal (cropped).jpg', ['Information', 'Extracted from', 'Self'], ['CC-BY-SA-4.0', 'Extracted images', 'Files with broken file links', 'Self-published work']),
]) eq(commonsFlag(page), null, `clean: ${page.title}`);
eq(commonsFlag(undefined), null, 'no page read: no claim (the caller skips it as unread)');
// A mistyped flag must stop the run: "--dry" once fell through to a WRITING recheck.
checks++; assert.throws(() => parseArgs(['--recheck', '--dry']), /unknown option --dry/, '--dry (for --dry-run) is refused');
eq(parseArgs(['--recheck', '--dry-run']).dry, true, '--dry-run still parses');
// Rule 6: a logo or an app icon is not a portrait. The three pages the Nov 11
// run imported as portraits (live Commons metadata, read Dec 20 2026); each
// must be refused, and each by a different door.
for (const [page, why] of [
  [pg('Adventure Club.jpg', [], ['Logos of Montreal', 'Logos of musical groups from Canada'], { description: 'Logo For Montreal Dubstep Duo Adventure Club' }), 'category + description'],
  [pg('Binary Finary Logo 2013-11-13 09-10.png', [], ['Logos of musical groups from the United Kingdom'], { description: 'Binary Finary Logo' }), 'file name'],
  [pg('TopRadio.png', [], ['Disc jockeys from Belgium'], { description: 'App icon from TopRadio' }), 'description only'],
  [pg('Plain name.jpg', [], ['Logos of musical groups']), 'category only'],
  [pg('Some Act Logo 2014.png'), 'file name only'],
  [pg('Logo of Some Act.png'), 'file name starting with the label'],
  [pg('Some Act app icon.png'), 'file name ending in app icon'],
  [pg('Plain name.jpg', [], [], { description: 'Official logo of Some Act' }), 'leading label in the description'],
  [pg('Plain name.jpg', [], ['App icons']), 'App icons category'],
  [pg('Plain name.jpg', [], [], { description: 'Binary Finary Logo' }), 'description ending in Logo'],
]) eq(commonsFlag(page)?.reason, 'commons-not-a-portrait', `refused (not a portrait, ${why}): ${page.title}`);
// …and a photo of the act that merely MENTIONS a logo or icon stays.
for (const page of [
  pg('Skrillex at Mothership.jpg', [], ['Skrillex', 'Iconic venues'], { description: 'Skrillex performing in front of the festival logo' }),
  pg('Act live.jpg', [], ['Musicians from Canada'], { description: 'An icon of Canadian dance music on stage at Osheaga' }),
  // Instinct's #784 review: a logo mentioned MID-sentence is a photo, not a logo (exact text).
  pg('DJ at festival.jpg', [], ['Disc jockeys'], { description: 'A photo of the DJ performing below the logo of the festival' }),
  pg('Artist portrait.jpg', [], ['Musicians'], { description: 'A real artist photo beside a logo for the venue' }),
  pg('Act wordmark wall.jpg', [], [], { description: 'The duo posing in front of the wordmark from their tour' }),
  // a band or venue called Icon, and a file name that mentions a logo mid-way
  pg('Icon Club stage 2019.jpg', [], ['Icon (band)', 'Iconic venues']),
  pg('Skrillex in front of the logo at EDC 2019.jpg', [], ['Skrillex']),
  // Instinct's second #784 review: a short sentence ENDING in "logo" is still a sentence (exact text)
  pg('Act one.jpg', [], [], { description: 'DJ behind the festival logo' }),
  pg('Act two.jpg', [], [], { description: 'Artist beside the venue logo.' }),
  pg('DJ behind the festival logo.jpg', [], [], { description: 'Live at the main stage' }),
  pg('Skrillex under the festival logo 2019.jpg', [], [], { description: 'Live at the main stage' }),
  // the same class through the LEADING form
  pg('Act three.jpg', [], [], { description: 'The logo above the stage as Skrillex plays' }),
  pg('Logo projected behind the DJ during the set.jpg', [], [], { description: 'Live at the main stage' }),
]) eq(commonsFlag(page), null, `clean (mentions, not is): ${page.title}`);

// --recheck on rows ALREADY in the ledger (Instinct's third #784 review: a word
// list will not converge). Commons' own status drops a row; a file-name or
// caption match is review-only and never removes a row or unlinks a file.
for (const [page] of flagged) eq(recheckAction(commonsFlag(page)), 'drop', `recheck drops on Commons status: ${page.title}`);
eq(recheckAction(commonsFlag(pg('Plain name.jpg', [], ['Logos of musical groups']))), 'drop', 'recheck drops on Commons\' own Logos category');
eq(recheckAction(commonsFlag(pg('Binary Finary Logo 2013-11-13 09-10.png'))), 'review', 'recheck only reviews a file-name match');
eq(recheckAction(commonsFlag(pg('TopRadio.png', [], [], { description: 'App icon from TopRadio' }))), 'review', 'recheck only reviews a caption match');
eq(recheckAction(null), 'keep', 'recheck keeps a clean row');
// An unchecked licence claim: no new pick, and a look, not a removal, for a photo in use.
for (const c of ['License review needed', 'YouTube review needed']) {
  const page = pg('Still.png', [], [c]);
  eq(commonsFlag(page)?.reason, 'commons-licence-unreviewed', `refused: ${c}`);
  eq(recheckAction(commonsFlag(page)), 'review', `recheck asks for a look: ${c}`);
}
eq(recheckAction(commonsFlag(pg('Still.png', [], ['License review needed', 'Logos of musical groups']))), 'drop', 'an unchecked licence does not hide a logo');
// Mixed signals: Commons' own Logos category wins over either heuristic, so the
// row drops (the exact case Instinct ran live, and the live Binary Finary page).
for (const page of [
  pg('Some Act Logo 2014.png', [], ['Logos of musical groups']),
  pg('Binary Finary Logo 2013-11-13 09-10.png', [], ['Logos of musical groups from the United Kingdom'], { description: 'Binary Finary Logo' }),
  pg('Plain name.jpg', [], ['Logos of Montreal'], { description: 'Logo For Montreal Dubstep Duo Adventure Club' }),
]) {
  eq(recheckAction(commonsFlag(page)), 'drop', `mixed signal drops on the category: ${page.title}`);
  const row = { artist: 'Mixed', asset: 'artist-photos/mixed.webp', reviewedBy: 'Commons pipeline: Wikidata match', page };
  const { dropped } = partitionCommonsRows([row], r => r.page);
  eq(recheckRemovals([row], dropped).unlink, ['artist-photos/mixed.webp'], `mixed signal is removed end to end: ${page.title}`);
}
// The rule's known limits, pinned: these captions and file name (Instinct's,
// exact) are photos the import heuristic still refuses. That costs a missed
// photo at import; on an existing row it is review-only, so nothing is removed.
for (const page of [
  pg('Act four.jpg', [], ['Disc jockeys'], { description: 'DJ framed through venue logo' }),
  pg('Act five.jpg', [], ['Disc jockeys'], { description: 'Logo projected while Skrillex mixes' }),
  pg('DJ framed through venue logo.jpg', [], ['Disc jockeys']),
]) eq(recheckAction(commonsFlag(page)), 'review', `known limit, review-only on recheck: ${page.title}`);
// End to end through the recheck's own pass and write-filter: a ledger of a
// hand-reviewed caption match, a pipeline file-name match, a Commons deletion
// and a clean row. Only the deletion is removed; both heuristic rows stay.
{
  const rows = [
    { artist: 'Hand', asset: 'artist-photos/hand.webp', reviewedBy: 'Jake', page: pg('Act four.jpg', [], [], { description: 'DJ framed through venue logo' }) },
    { artist: 'Pipe', asset: 'artist-photos/pipe.webp', reviewedBy: 'Commons pipeline: Wikidata match', page: pg('Pipe Logo 2014.png') },
    { artist: 'Gone', asset: 'artist-photos/gone.webp', reviewedBy: 'Commons pipeline: Wikidata match', page: pg('R3hab (Cropped).jpg', [], ['Deletion requests October 2026']) },
    { artist: 'Fine', asset: 'artist-photos/fine.webp', reviewedBy: 'Commons pipeline: Wikidata match', page: pg('Fine live.jpg', [], ['Disc jockeys']) },
  ];
  const { dropped, review } = partitionCommonsRows(rows, r => r.page);
  eq(dropped.map(d => d.artist), ['Gone'], 'recheck drops only the Commons deletion');
  eq(review.map(d => d.artist), ['Hand', 'Pipe'], 'both heuristic matches are review-only');
  const out = recheckRemovals(rows, dropped);
  eq(out.ledger.map(r => r.artist), ['Hand', 'Pipe', 'Fine'], 'the written ledger keeps both heuristic rows');
  eq(out.unlink, ['artist-photos/gone.webp'], 'only the deleted file is unlinked');
}

// Credits: text only, never cut mid-name, never longer than 32.
eq(cleanAuthor('<a href="//commons.wikimedia.org/wiki/User:Jane">Jane Doe</a>'), 'Jane Doe', 'link text');
eq(cleanAuthor('Rich &amp; Co'), 'Rich & Co', 'entities');
eq(cleanAuthor('Jane Doe from Denver, Colorado, United States of America'), 'Jane Doe', 'flickr place suffix dropped');
eq(cleanAuthor('A Very Long Photographer Name Indeed Beyond'), null, 'too long, no safe cut');
eq(cleanAuthor('Unknown author'), null, 'unknown author refused');
eq(cleanAuthor(''), null, 'empty refused');

// The item's era against the act's first billing, and the bulk run's names.
{
  const t = (p, y) => ({ [p]: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: { time: `+${y}-00-00T00:00:00Z` } } } }] });
  const sp = (...v) => ({ claims: { P1902: v.map(x => ({ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: x } } })) } });
  eq(wrongEra({ claims: t('P570', 1994) }, 2015), 'died 1994', 'a namesake who died before the billing');
  eq(wrongEra({ claims: t('P570', 2020) }, 2015), null, 'an artist who died after playing');
  eq(wrongEra({ claims: t('P576', 1980) }, 2015), 'split 1980', 'a band that split before the billing');
  eq(wrongEra({ claims: t('P571', 2022) }, 2015), 'formed 2022', 'a band formed after the billing');
  eq(wrongEra({ claims: t('P571', 2016) }, 2015), null, 'a year of slack on formation dates');
  eq(wrongEra({ claims: t('P569', 2010) }, 2015), 'born 2010', 'a five-year-old');
  eq(wrongEra({ claims: {} }, 2015), null, 'no dates, no opinion');
  eq(firstBilledYear(['edc-lv-2026:k7', 'acl-2019:d3:t-mobile:1700:fisher']), 2019, 'earliest edition year, never a clock time');
  eq(firstBilledYear(['groove:d1:2012']), null, 'no edition year');
  eq(spotifyIdOf(sp('2qxJFvFYMEDqd7ui6kSAcq')), '2qxJFvFYMEDqd7ui6kSAcq', 'one Spotify id');
  eq(spotifyIdOf(sp('2qxJFvFYMEDqd7ui6kSAcq', '1VJ0briNOlXRtJUAzoUJdt')), null, 'two Spotify ids are ambiguous');
  eq(nameForms({ name: 'JHONY CHIEF' }), ['JHONY CHIEF', 'Jhony Chief'], 'printed name and title case');
}

{ // Search by name: the whole name, an open license and a credit, or it is not shown.
  const v = value => ({ value }), pg = (title, extra = {}, mime = 'image/jpeg') => ({ title, imageinfo: [{ mime, width: 1200, height: 800, extmetadata: { LicenseShortName: v('CC BY-SA 4.0'), Artist: v('Ana'), ...extra } }] });
  eq(addFlag(undefined)?.reason, 'commons-flags-unread', 'flags that could not be read refuse the photo');
  eq(candidate('Tiësto', pg('File:Tiesto live.jpg'))?.where, 'title', 'accents do not matter');
  eq(candidate('GRiZ', pg('File:Grizzly bear.jpg')), null, 'part of a longer word is not the name');
  eq(candidate('DJ Diesel', pg('File:Shaq 2018.jpg', { ImageDescription: v('Shaq, as <b>DJ Diesel</b>, performs') }))?.where, 'text', 'a caption names the act');
  eq(candidate('GRiZ', pg('File:GRiZ.jpg', { LicenseShortName: v('CC BY-NC 4.0') })), null, 'a license that is not open');
  eq(candidate('GRiZ', pg('File:GRiZ.jpg', { Artist: v('') })), null, 'no credit');
  eq(candidate('GRiZ', pg('File:GRiZ logo.svg', {}, 'image/svg+xml')), null, 'not a photo');
}

console.log(`commons-photos: ${checks} checks`);
