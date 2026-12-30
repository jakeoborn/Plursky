import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { validateLedger } from './lib/artist-photo-ledger.mjs';
const root = mkdtempSync(join(tmpdir(), 'artist-ledger-'));
mkdirSync(join(root, 'artist-photos'));
const asset = 'artist-photos/test-artist.png';
const bytes = Buffer.from('fixture bytes, not production artwork');
writeFileSync(join(root, asset), bytes);
const row = {artist:'Test Artist', author:'Fixture Photographer', source:'commons', license:'CC-BY-4.0', licenseUrl:'https://creativecommons.org/licenses/by/4.0/', sourceUrl:'https://commons.wikimedia.org/wiki/File:Fixture.png', reviewedBy:'Fixture Reviewer', reviewedAt:'2026-09-30T18:00:00-05:00', allowExport:false, asset, sha256:createHash('sha256').update(bytes).digest('hex')};
let checks = 0;
// Rows the ledger build returns, fed to the real runtime resolver below (build to runtime).
const builtForRuntime = [];
const ok = (v, msg) => { assert.ok(v, msg); checks++; };
try {
  ok(validateLedger([row], root)['test-artist'].url === './'+asset, 'maps reviewed local asset under its artist key');
  assert.throws(() => validateLedger([row,{...row,artist:'TÉST ARTIST'}], root)); checks++;
  ok(Object.keys(validateLedger([], root)).length === 0, 'empty stays honest');
  for (const patch of [
    {source:'spotify'}, {source:'instagram'}, {license:'all-rights-reserved'},
    {author:''}, {author:'x'.repeat(33)}, {reviewedBy:''}, {reviewedAt:'bad'}, {allowExport:true},
    {sourceUrl:'https://example.com/photo'}, {licenseUrl:'http://bad.invalid'},
    {sha256:'0'.repeat(64)}, {asset:'../outside.jpg'}, {asset:'artist-photos/file.svg'},
    {license:'Press-Grant'}, {source:'press-kit',license:'Press-Grant',grantUrl:'https://example.com/press',grantText:''},
    {source:'press-kit',license:'Press-Grant',sourceUrl:'https://www.instagram.com/p/test',grantUrl:'https://example.com/press',grantText:'Grant'},
  ]) { assert.throws(() => validateLedger([{...row,...patch}], root)); checks++; }
  assert.throws(() => validateLedger([row,row], root)); checks++;
  const press = {...row,source:'press-kit',license:'Press-Grant',sourceUrl:'https://artist.example/press',grantUrl:'https://artist.example/press-terms',grantText:'Fixture grant permits permanent display and storage.'};
  ok(!!validateLedger([press],root), 'explicit press grant passes');
  ok(!!validateLedger([{...press,grantType:'press-page'}],root), 'press page is the default grant type');
  const {grantUrl, ...noUrl} = press;
  const email = {...noUrl,grantType:'email',grantFrom:'Fixture Management (artist management)',grantDate:'2026-09-29',grantText:'Yes, you may store and display this photo in the app with credit.',grantEvidenceSha256:'a'.repeat(64)};
  ok(!!validateLedger([email],root), 'documented email grant passes');
  for (const patch of [
    {grantType:'dm'}, {grantUrl:'https://artist.example/press-terms'}, {grantFrom:''},
    {grantFrom:'manager@artist.example'}, {grantText:'OK. Reach me at manager@artist.example'},
    {grantDate:''}, {grantDate:'2026-10-01'}, {grantDate:'29/09/2026'}, {grantEvidenceSha256:''},
    {grantEvidenceSha256:'A'.repeat(64)}, {license:'CC-BY-4.0'},
  ]) { assert.throws(() => validateLedger([{...email,...patch}], root)); checks++; }
  { const {grantType, ...asPressPage} = email; assert.throws(() => validateLedger([asPressPage], root)); checks++; }
  // Official publication: the artist, label or management's own page, with
  // per-photo provenance and NO licence (the page is not a grant). Each refusal
  // names its reason, so a row cannot pass or fail for the wrong one.
  const {license:_l, licenseUrl:_lu, ...unlicensed} = row;
  const official = {...unlicensed, source:'official', author:'Red Light Management',
    publisher:'Red Light Management', publisherRole:'management', roleEvidence:{url:'https://management.example/artists/', label:'Artists we manage', entry:'Test Artist'},
    sourceUrl:'https://management.example/artists/test-artist/',
    assetUrl:'https://cdn.management.example/test-artist-press-2026.jpg', retrievedAt:'2026-12-19', displayUse:'artist-portrait', reviewedAt:'2026-12-20T12:00:00-06:00'};
  ok(!!validateLedger([official],root), 'official publication by management passes, publisher credited as the source');
  const labelPub = {publisher:'Fixture Records', author:'Fixture Records'};
  ok(!!validateLedger([{...official,...labelPub,publisherRole:'label',roleEvidence:{url:'https://management.example/label/roster', label:'Label roster', entry:'Test Artist'}}],root), 'by the label, under its roster heading, passes');
  ok(!!validateLedger([{...official,roleEvidence:{...official.roleEvidence, url:'https://www.management.example/roster'}}],root), 'www. is the same first-party site');
  { const {roleEvidence, ...own} = official; ok(!!validateLedger([{...own,publisherRole:'artist',publisher:'Test Artist',author:'Test Artist'}],root), "on the artist's own site passes, no role evidence needed"); }
  ok(!!validateLedger([{...official,photographer:'Jane Doe',author:'Jane Doe'}],root), 'a named photographer is the credit');
  const refuse = (patch, why, base = official) => { assert.throws(() => validateLedger([{...base,...patch}], root), why, JSON.stringify(patch)); checks++; };
  // unacceptable source categories, and a booking page relabelled as management
  for (const role of ['agency','booking-agency','promoter','publisher','platform','repost','fan', undefined, '']) refuse({publisherRole:role}, /artist, their label or their management/);
  refuse({roleEvidence:undefined}, /page's own words/);
  refuse({roleEvidence:'Artists we manage: Test Artist'}, /page's own words/);   // free text is not the three fields
  refuse({roleEvidence:undefined, publisherRole:'label'}, /page's own words/);
  const ev = patch => ({roleEvidence:{...official.roleEvidence, ...patch}});
  refuse(ev({url:'https://other.example/artists/'}), /first-party page/);
  refuse(ev({url:'http://management.example/artists/'}), /first-party page/);
  refuse(ev({url:undefined}), /first-party page/);
  refuse(ev({label:''}), /quoted text/);
  refuse(ev({entry:'Another Artist'}), /whole roster entry/);
  refuse(ev({entry:''}), /quoted text/);
  refuse(ev({label:'Artists we manage — contact press@management.example'}), /quoted text/);
  // Instinct's #785 hold (Dec 21): only a known neutral roster heading over an exact
  // roster entry shows a role. Every other wording goes to review, whatever it claims.
  for (const [role, label] of [['management','Artists we manage'], ['management','Management roster'], ['management','OUR MANAGEMENT CLIENTS'],
    ['label','Label roster'], ['label','Our label family'], ['label','Artists on the label']])
    ok(!!validateLedger([{...official, ...(role === 'label' ? labelPub : {}), publisherRole:role, roleEvidence:{...official.roleEvidence, label}}], root), `roster heading accepted: ${label}`);
  const toReview = [
    // reversed roles: the parser cannot tell who manages whom
    ['management','Managed by Test Artist'], ['management','Test Artist manages Red Light Management'], ['label','Test Artist signed Fixture Records'],
    ['label','Fixture Records released on Test Artist'],
    // relationship phrases accepted before this hold, now review-only
    ['management','We manage Test Artist'], ['management','Managed by Red Light Management'], ['management','Under our management'],
    ['label','Signed to Fixture Records'], ['label','Out now on Fixture Records'], ['label','Released on Fixture Records'],
    // wrong subject, prefix and publisher-only cases from the earlier holds
    ['management','We manage Other Artist'], ['management','We manage Red Artist'], ['management','Managed by Red Light'], ['label','Signed to Other Records'],
    ['management','Management'], ['management','Red Light Management'], ['management','Our roster'], ['management','Booking enquiries'],
    // negations, service offers and bio lines
    ['management','Booking inquiries only; we do not provide management'], ['management',"We don't manage this artist"], ['management','Not under our management'],
    ['management','Management services available'], ['management','He managed to sell out every show on the tour'],
    ['label','We offer label services to independent artists'], ['label','Label services'], ['label','Our label team'],
    ['label','Achieved 4 Dance Radio #1s with their original releases.'], ['label','Records live sets every weekend'],
    // a heading for the other role
    ['label','Artists we manage'], ['management','Label roster']];
  for (const [role, label] of toReview) {
    const rec = {...official, ...(role === 'label' ? labelPub : {}), publisherRole:role, roleEvidence:{...official.roleEvidence, label}};
    assert.throws(() => validateLedger([rec], root), /known neutral roster heading/, label); checks++;
    builtForRuntime.push([label, (() => { try { return validateLedger([rec], root); } catch { return {}; } })()]);
  }
  // 2. Wrong artist: a longer roster name that contains the artist's is another act.
  refuse(ev({entry:'Contest Artist Collective'}), /whole roster entry/);
  refuse(ev({entry:'Test Artist Collective'}), /whole roster entry/);
  refuse({publisherRole:'label', ...labelPub, roleEvidence:{url:'https://management.example/label/roster', label:'Label roster', entry:'Night Drive — Contest Artist'}}, /whole roster entry/);
  for (const entry of ['Night Drive – Test Artist', 'Test Artist · Night Drive', 'Test Artist / Other Artist', 'Test Artist, Other Artist'])
    refuse(ev({entry}), /whole roster entry/);
  for (const entry of ['TEST ARTIST', 'Tëst Artist', 'Test Artist (DJ Set)'])
    ok(!!validateLedger([{...official, roleEvidence:{...official.roleEvidence, entry}}], root), `the entry names the artist under its key: ${entry}`);
  // Codex's #785 finding: an exact roster name with its own comma, slash or colon.
  for (const artist of ['AC/DC', 'Tyler, The Creator', 'Artist: Name'])
    ok(!!validateLedger([{...official, artist, roleEvidence:{...official.roleEvidence, entry:artist}}], root), `the whole entry matches first: ${artist}`);
  refuse({artist:'AC/DC', roleEvidence:{...official.roleEvidence, entry:'AC/DC Tribute Band'}}, /whole roster entry/);
  // The positive control for the runtime check: the accepted row does display.
  // Instinct's #785 hold: a part of a longer name is not this artist's entry, through build and runtime.
  for (const [artist, entry] of [['AC', 'AC/DC'], ['Tyler', 'Tyler, The Creator']]) {
    const rec = {...official, artist, roleEvidence:{...official.roleEvidence, entry}};
    assert.throws(() => validateLedger([rec], root), /whole roster entry/, entry); checks++;
    builtForRuntime.push([`${entry} for ${artist}`, (() => { try { return validateLedger([rec], root); } catch { return {}; } })(), artist]);
  }
  builtForRuntime.push(['(control) Artists we manage', validateLedger([official], root)]);
  for (const artist of ['AC/DC', 'Tyler, The Creator'])
    builtForRuntime.push([`(control) ${artist}`, validateLedger([{...official, artist, roleEvidence:{...official.roleEvidence, entry:artist}}], root), artist]);
  // 3. Image instead of a source page: the asset, a query variant of it, or any image file.
  refuse({sourceUrl:official.assetUrl + '?w=1200'}, /bare image URL/);
  refuse({sourceUrl:'https://management.example/artists/test-artist.jpg'}, /bare image URL/);
  refuse({sourceUrl:'https://management.example/press/Test-Artist-2026.WEBP'}, /bare image URL/);
  refuse(ev({url:'https://management.example/artists/roster.png'}), /a page, not an image file/);
  refuse({publisherRole:'label'}, /known neutral roster heading/);                              // a management label does not prove a label role
  { const {roleEvidence, ...own} = official; refuse({publisherRole:'artist', publisher:'Test Artist', author:'Test Artist', roleEvidence}, /needs none/, own); }
  // the page is not a licence grant
  refuse({license:'Press-Grant'}, /carries no license/);
  refuse({license:'CC-BY-4.0', licenseUrl:'https://creativecommons.org/licenses/by/4.0/'}, /carries no license/);
  refuse({licenseUrl:official.sourceUrl}, /carries no license/);
  // credit: photographer when named, else the publisher as the source
  refuse({author:'Some Photographer'}, /named photographer, else the publisher/);
  refuse({photographer:'Jane Doe'}, /named photographer, else the publisher/);
  refuse({photographer:'jane@photo.example', author:'jane@photo.example'}, /photographer, when named/);
  refuse({publisher:'x'.repeat(33), photographer:'Jane Doe', author:'Jane Doe'}, /32 characters, the credit line/);   // "via <publisher>" prints too
  // bad or missing provenance
  for (const k of ['publisher','assetUrl','retrievedAt','displayUse']) { const {[k]:_, ...gone} = official; assert.throws(() => validateLedger([gone], root), undefined, 'missing '+k); checks++; }
  refuse({publisher:'press@management.example', author:'press@management.example'}, /publisher name required/);
  refuse({assetUrl:'http://cdn.management.example/a.jpg'}, /exact original asset URL/);
  refuse({assetUrl:official.sourceUrl}, /bare image URL/);
  refuse({sourceUrl:'https://www.instagram.com/p/abc/'}, /platform content/);
  refuse({sourceUrl:'https://soundcloud.com/test-artist'}, /platform content/);
  refuse({sourceUrl:'https://link.me/testartist'}, /platform content/);
  refuse({assetUrl:'https://i1.sndcdn.com/avatars-000-t500x500.jpg'}, /platform content/);
  refuse({assetUrl:'https://scontent.cdninstagram.com/v/t51/abc.jpg'}, /platform content/);
  refuse({sourceUrl:'http://management.example/artists/test-artist/'}, /license\/source evidence/);
  refuse({retrievedAt:'2026-12-21'}, /on or before review/);
  refuse({retrievedAt:'19/12/2026'}, /retrieval date/);
  refuse({displayUse:'share-card'}, /artist-portrait/);
  refuse({grantText:'Fixture grant'}, /not a press grant/);
  // denied export: display only, whatever the source
  refuse({allowExport:true}, /exports remain separately gated/);
  refuse({allowExport:undefined}, /exports remain separately gated/);
  // the other sources keep their behaviour and cannot borrow this one's fields
  for (const k of ['publisher','publisherRole','roleEvidence','photographer','assetUrl','displayUse']) refuse({[k]:official[k] ?? 'x'}, /only an official source/, row);
  refuse({publisherRole:'management'}, /only an official source/, press);
  ok(!!validateLedger([row, {...press, artist:'Press Artist'}, {...official, artist:'Official Artist', roleEvidence:{...official.roleEvidence, entry:'Official Artist'}}], root), 'Commons, press-kit and official rows coexist');
  console.log(`Artist photo ledger: ${checks} checks passed`);
} finally { rmSync(root,{recursive:true,force:true}); }
// Test the actual runtime resolver, not a duplicated implementation.
const { readFileSync } = await import('node:fs');
const { runInNewContext } = await import('node:vm');
const source = readFileSync(new URL('../chrome.jsx', import.meta.url), 'utf8');
const start = source.indexOf('const ARTIST_IMAGES_KEY');
const end = source.indexOf('// Drops expired Spotify');
const spotifyPhoto = {url:'https://spotify.example/photo.jpg',source:'spotify',fetchedAt:1000};
const store = {'temporary':spotifyPhoto,'held act':spotifyPhoto};
const permanent = {...row,url:'./artist-photos/test-artist.png'};
const sandbox = {window:{PLURSKY_ARTIST_PHOTOS:{'test artist':permanent}},localStorage:{getItem:()=>JSON.stringify(store)},Date,nameLookupHeld:n=>/^(held act|test artist)$/i.test(n)};
runInNewContext(readFileSync(new URL('../data/artist-key.js', import.meta.url),'utf8'),sandbox);
sandbox.window.PLURSKY_ARTIST_PHOTOS={'test-artist':permanent};
runInNewContext(source.slice(start,end)+';this.get = getArtistImage;this.share=getShareableArtistImage;',sandbox);
assert.equal(sandbox.get('Test Artist').source,'commons');
assert.equal(sandbox.share('Test Artist'),null);
assert.equal(sandbox.get('temporary',1001).source,'spotify');
assert.equal(sandbox.get('temporary',1000+24*60*60*1000),null);
assert.equal(sandbox.share('temporary'),null);
assert.equal(sandbox.get('held act',1001),null);   // no source ties the name to a profile; the reviewed photo above still shows
assert.equal(sandbox.get('Unknown Artist'),null);
// An official row displays (the app's source list matches the ledger's) and is never shareable.
{ const {license, licenseUrl, ...noLic} = permanent;
sandbox.window.PLURSKY_ARTIST_PHOTOS={'test-artist':{...noLic,source:'official',publisher:'Fixture Records'}};
assert.equal(sandbox.get('Test Artist').source,'official', 'an official row needs no licence to display');
sandbox.window.PLURSKY_ARTIST_PHOTOS={'test-artist':{...noLic,source:'official'}};
assert.equal(sandbox.get('Test Artist'),null, 'an official row with no publisher does not display');
sandbox.window.PLURSKY_ARTIST_PHOTOS={'test-artist':{...permanent,source:'commons',license:undefined}};
assert.equal(sandbox.get('Test Artist'),null, 'a Commons row still needs its licence');
sandbox.window.PLURSKY_ARTIST_PHOTOS={'test-artist':{...noLic,source:'official',publisher:'Fixture Records'}}; }
assert.equal(sandbox.share('Test Artist'),null);
sandbox.window.PLURSKY_ARTIST_PHOTOS={'test-artist':{...permanent,source:'official',publisher:'Fixture Records',allowExport:true}};
assert.equal(sandbox.share('Test Artist').source,'official', 'export stays a ledger decision (the ledger refuses true), not an app one');
sandbox.window.PLURSKY_ARTIST_PHOTOS={'test-artist':permanent};
// M3: the photo follows the artist key, not the exact billing string; a
// billing that names several people never borrows one member's photo.
for (const n of ['TEST ARTIST','Test Artist (Sunrise Set)','Tést Artist (live)']) assert.equal(sandbox.get(n)?.source,'commons',n);
for (const n of ['Test Artist b2b Other','Other presents Test Artist (Test Artist + Other)','Test Artist (Classics)']) assert.equal(sandbox.get(n),null,n);
sandbox.window.PLURSKY_ARTIST_PHOTOS['bad']={...permanent,url:'https://instagram.com/download.jpg'};
assert.equal(sandbox.get('bad'),null);
// The VM above loads artist-key.js by hand, so it cannot see the page. In the
// app chrome.jsx reads window.PlurskyArtistKey at call time: index.html must
// load the key before build/chrome.js, and sw.js must precache it. A merge
// once dropped the tag while every check above stayed green.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const keyAt = html.search(/<script src="data\/artist-key\.js\?v=/);
assert.ok(keyAt > 0 && keyAt < html.search(/<script src="build\/chrome\.js\?v=/), 'index.html loads data/artist-key.js before build/chrome.js');
assert.match(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), /\.\/data\/artist-key\.js\?v=/, 'sw.js precaches data/artist-key.js');
// Build to runtime (Instinct, #785): each review-only label leaves the build with no
// row, so the app's own resolver shows no photo; the accepted control does show one.
let runtimeChecks = 15;
for (const [label, built, artist = 'Test Artist'] of builtForRuntime) {
  sandbox.window.PLURSKY_ARTIST_PHOTOS = Object.fromEntries(Object.entries(built).map(([k, r]) => [k, {...r, url:'./' + r.asset}]));
  const shown = sandbox.get(artist);
  if (label.startsWith('(control)')) assert.equal(shown?.source, 'official', 'the accepted roster heading displays at runtime');
  else assert.equal(shown, null, `review-only label shows no photo at runtime: ${label}`);
  runtimeChecks++;
}
sandbox.window.PLURSKY_ARTIST_PHOTOS = {'test-artist':permanent};
console.log(`Artist photo runtime: ${runtimeChecks} checks passed`);
// The face-aware crop (Dec 2026): every measured face stays inside its avatar, worked out
// from the CSS the app really emits, never from the crop code's own numbers.
{
  const { pickFace } = await import('./focus-artist-photos.mjs');
  const { validatePhoto } = await import('./lib/artist-photo-ledger.mjs');
  const repo = new URL('..', import.meta.url).pathname;
  const ledger = JSON.parse(readFileSync(join(repo, 'data/artist-photos/ledger.json'), 'utf8'));
  const c = {}; runInNewContext(source.slice(source.indexOf('// Where to aim a photo.'), source.indexOf('// The entry to SHOW for an artist')) + ';this.face=artistFaceStyle;this.hero=artistHeroPosition;', c);
  const pct = s => s.split(' ').map(v => parseFloat(v) / 100);
  // Where a point of the image lands in a unit square box, 0..1 each way.
  const lands = (rec, px, py) => {
    const s = c.face(rec), ar = rec.face[4], W = Math.max(ar, 1), H = Math.max(1 / ar, 1);
    const [ox, oy] = pct(s.objectPosition), z = s.transform ? +/scale\(([\d.]+)\)/.exec(s.transform)[1] : 1, [u, v] = s.transformOrigin ? pct(s.transformOrigin) : [0, 0];
    const x = px * W - ox * (W - 1), y = py * H - oy * (H - 1);
    assert.ok(z >= 1 && z <= 2.01, 'zoom stays between 1x and 2x');
    return [(x - u) * z + u, (y - v) * z + v];
  };
  // The artist page's header (a phone, a small phone, a tablet column): the middle of the
  // face is on screen, under the buttons and above the name.
  for (const box of [393 / 486, 375 / 390, 320 / 337, 600 / 486]) for (const r of ledger.filter(r => r.face)) {
    const [x, y, w, h, ar] = r.face, [px, py] = pct(c.hero(r, box)), W = Math.max(1, ar / box), H = Math.max(1, box / ar);
    const cx = (x + w / 2) * W - px * (W - 1), cy = (y + h / 2) * H - py * (H - 1);
    assert.ok(cx > 0.05 && cx < 0.95, `${r.artist}: the face is off the side of the artist page header (${cx.toFixed(2)})`);
    assert.ok(cy > 0.05 && (cy < 0.72 || y + h / 2 > 0.6), `${r.artist}: the face is behind the name on the artist page (${cy.toFixed(2)})`);
  }
  assert.equal(c.hero({ url: 'x' }, 0.8), null); assert.equal(c.hero(null, 0.8), null);
  let measured = 0, groups = 0;
  for (const r of ledger.filter(r => r.face)) {
    const [x, y, w, h] = r.face, [cx, cy] = lands(r, x + w / 2, y + h / 2);
    // The avatar is a circle: both ends of the box keep to it, so the outer members of a group are not cut off.
    if (w * r.face[4] > h * 1.5) for (const px of [x + h / r.face[4] * 0.2, x + w - h / r.face[4] * 0.2]) {
      const [ex, ey] = lands(r, px, y + h / 2); assert.ok(Math.hypot(ex - 0.5, ey - 0.5) <= 0.5, `${r.artist}: a member at the edge of the group is outside the round avatar`);
      groups++;
    }
    assert.ok(cx > 0.1 && cx < 0.9 && cy > 0.1 && cy < 0.9, `${r.artist}: the face is outside its avatar (${cx.toFixed(2)}, ${cy.toFixed(2)})`);
    measured++;
  }
  assert.ok(groups > 100, `groups measured: ${groups}`);
  assert.ok(measured > ledger.length * 0.7, `most portraits carry a measured face (${measured} of ${ledger.length})`);
  assert.equal(c.face(null), null); assert.equal(c.face({ url: 'x' }), null, 'no measured face keeps the fixed crop');
  // One face wins over a distant bystander; a group is framed together; specks are ignored.
  assert.deepEqual(pickFace([[0.4, 0.1, 0.2, 0.2], [0.9, 0.5, 0.05, 0.05]], 500, 500), [0.4, 0.1, 0.2, 0.2, 1]);
  assert.deepEqual(pickFace([[0.1, 0.2, 0.2, 0.2], [0.6, 0.2, 0.2, 0.2]], 500, 500), [0.1, 0.2, 0.7, 0.2, 1]);
  // Three too far apart for any two to share the circle: the one in the middle, not the largest at the edge.
  assert.deepEqual(pickFace([[0, 0.2, 0.09, 0.2], [0.46, 0.2, 0.08, 0.2], [0.92, 0.2, 0.08, 0.2]], 1600, 800).slice(0, 2), [0.46, 0.2]);
  // Two faces as wide apart as the square still fit a square, but not the circle: frame one, whole.
  assert.deepEqual(pickFace([[0, 0, 0.1, 0.1], [0.84, 0, 0.1, 0.1]], 500, 500).slice(2, 4), [0.1, 0.1]);
  assert.equal(pickFace([[0.5, 0.5, 0.01, 0.01]], 500, 500), null);
  const any = ledger.find(r => r.face);
  for (const face of [[0, 0, 1], [0.9, 0, 0.2, 0.1, 1], [0, 0, 0, 0.1, 1], ['0', 0, 0.1, 0.1, 1]]) assert.throws(() => validatePhoto({ ...any, face }, repo), /face box/);
  console.log(`Artist photo crop: ${measured} measured faces land inside the avatar`);
}
// The shipped ledger and the SW precache agree: every hand-reviewed portrait
// is on disk and in the versioned precache (so it is there offline before a
// first online load), and the precache lists no portrait the ledger does not
// cover. Rows the Commons pipeline added (reviewedBy "Commons pipeline: ...")
// are catalog-scale, so they are runtime-cached on first view instead of
// precached; they must still be on disk.
{
  const { existsSync } = await import('node:fs');
  const repo = new URL('..', import.meta.url).pathname;
  const ledger = JSON.parse(readFileSync(join(repo, 'data/artist-photos/ledger.json'), 'utf8'));
  const sw = readFileSync(join(repo, 'sw.js'), 'utf8');
  const precached = new Set([...sw.matchAll(/'\.\/(artist-photos\/[^'?]+)'/g)].map(m => m[1]));
  const assets = new Set(ledger.map(r => r.asset));
  assert.ok(ledger.length > 0 && precached.size > 0, 'ledger and precache both read');
  const missingFile = ledger.filter(r => !existsSync(join(repo, r.asset))).map(r => r.asset);
  const pipeline = r => /^(Commons|Artist site) pipeline/.test(r.reviewedBy || '');
  const notPrecached = ledger.filter(r => !pipeline(r) && !precached.has(r.asset)).map(r => r.asset);
  const orphans = [...precached].filter(p => !assets.has(p));
  assert.deepEqual(missingFile, [], `ledger assets missing on disk: ${missingFile.join(', ')}`);
  assert.deepEqual(notPrecached, [], `ledger assets missing from the sw.js precache: ${notPrecached.join(', ')}`);
  assert.deepEqual(orphans, [], `sw.js precaches portraits with no ledger row: ${orphans.join(', ')}`);
  const pc = ledger.filter(r => !pipeline(r)).length;
  console.log(`Artist photo precache: ${ledger.length} ledger portraits on disk, ${pc} hand-reviewed precached, ${ledger.length - pc} runtime-cached, no orphans`);
}
// Only good photos (Dec 29 2026): nothing a person turned down is shown, and a
// photo added since is stored big enough to fill an artist page.
{
  const { isRejected, bigEnough, webpSize } = await import('./lib/photo-quality.mjs');
  const { candidate } = await import('./search-commons-photos.mjs');
  const repo = new URL('..', import.meta.url).pathname;
  const ledger = JSON.parse(readFileSync(join(repo, 'data/artist-photos/ledger.json'), 'utf8'));
  const turnedDown = Object.keys(JSON.parse(readFileSync(join(repo, 'data/artist-photos/rejected.json'), 'utf8')).files);
  assert.ok(turnedDown.length > 1000 && isRejected('File:' + turnedDown[0].replace(/ /g, '_')), 'the turned-down list is read');
  assert.deepEqual(ledger.filter(r => isRejected(r.sourceUrl)).map(r => r.artist), [], 'a photo that was turned down is back');
  const small = ledger.filter(r => r.source === 'commons' && r.reviewedAt > '2026-12-30' && webpSize(readFileSync(join(repo, r.asset)))[0] < 640).map(r => r.artist);
  assert.deepEqual(small, [], 'photos too small to fill an artist page');
  assert.ok(!bigEnough(1200, 500) && bigEnough(960, 1200));
  // The same good file passes by name, and fails once it is small or turned down.
  const page = (title, width, height) => ({ title, imageinfo: [{ mime: 'image/jpeg', width, height, extmetadata: { LicenseShortName: { value: 'CC BY 2.0' }, Artist: { value: 'A Photographer' }, ImageDescription: { value: 'Test Act' } } }] });
  assert.ok(candidate('Test Act', page('File:Test Act.jpg', 2000, 1500)), 'a large, clean file is a candidate');
  assert.equal(candidate('Test Act', page('File:Test Act.jpg', 600, 500)), null, 'a small original is not');
  assert.equal(candidate('Test Act', page('File:' + turnedDown[0], 2000, 1500)), null, 'a turned-down file is not');
  console.log(`Artist photo quality: ${turnedDown.length} turned-down files stay out of ${ledger.length} photos`);
}
