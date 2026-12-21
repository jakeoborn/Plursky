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
  ok(!!validateLedger([{...official,...labelPub,publisherRole:'label',roleEvidence:{url:'https://management.example/releases/night-drive', label:'Released on Fixture Records', entry:'Night Drive — Test Artist'}}],root), 'by the label, from a first-party release page, passes');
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
  refuse(ev({label:'Management'}), /isolated heading/);                     // a bare heading
  refuse(ev({label:'Red Light Management', }), /own words, not only in the company name/, {...official, publisher:'Red Light Management'});
  refuse(ev({label:'Our roster'}), /own words/);                             // a generic roster
  refuse(ev({label:'Booking enquiries'}), /affirmatively/);                      // a booking listing
  // bio lines that merely contain a role-ish word (the first live run, Dec 20)
  refuse(ev({label:'Achieved 4 Dance Radio #1s with their original releases.'}), /own words/, {...official, publisherRole:'label'});
  refuse(ev({label:'He managed to sell out every show on the tour'}), /own words/);
  refuse(ev({label:'Records live sets every weekend'}), /own words/, {...official, publisherRole:'label'});
  for (const [role, label] of [['management','Management roster'], ['management','Managed by Red Light Management'], ['management','Under our management'],
    ['label','Signed to Fixture Records'], ['label','Out now on Fixture Records'], ['label','Our label family'], ['label','Released via Fixture Records']])
    ok(!!validateLedger([{...official, ...(role === 'label' ? labelPub : {}), publisherRole:role, roleEvidence:{...official.roleEvidence, label}}], root), `role label accepted: ${label}`);
  refuse(ev({label:''}), /quoted text/);
  refuse(ev({entry:'Another Artist'}), /name the artist/);
  refuse(ev({entry:''}), /quoted text/);
  refuse(ev({label:'Artists we manage — contact press@management.example'}), /quoted text/);
  // Instinct's #785 review (Dec 21): three things the validator still accepted.
  // 1. Wrong relationship: a negation or an offer of services is not a relationship.
  refuse(ev({label:'Booking inquiries only; we do not provide management'}), /affirmatively/);
  refuse(ev({label:"We don't manage this artist"}), /affirmatively/);
  refuse(ev({label:'Not under our management'}), /affirmatively/);
  refuse(ev({label:'We offer label services to independent artists'}), /affirmatively/, {...official, publisherRole:'label'});
  refuse(ev({label:'Label services'}), /affirmatively/, {...official, publisherRole:'label'});
  refuse(ev({label:'Management services available'}), /affirmatively/);
  refuse(ev({label:'Our label team'}), /relationship phrase or a role-specific roster heading/, {...official, publisherRole:'label'});
  // 2. Wrong artist: a longer roster name that contains the artist's is another act.
  refuse(ev({entry:'Contest Artist Collective'}), /full roster name/);
  refuse(ev({entry:'Test Artist Collective'}), /full roster name/);
  refuse({publisherRole:'label', roleEvidence:{url:'https://management.example/releases/night-drive', label:'Released on Fixture Records', entry:'Night Drive — Contest Artist'}}, /full roster name/);
  for (const entry of ['TEST ARTIST', 'Tëst Artist', 'Test Artist (DJ Set)', 'Night Drive – Test Artist', 'Test Artist · Night Drive'])
    ok(!!validateLedger([{...official, roleEvidence:{...official.roleEvidence, entry}}], root), `the entry names the artist under its key: ${entry}`);
  // Instinct's #785 recut (Dec 21): the label's subject is bound to this artist.
  refuse(ev({label:'We manage Other Artist'}), /names another subject/);
  refuse(ev({label:'Managed by Red Light: Other Artist'}), /names another subject/);
  refuse(ev({label:'Signed to Other Records'}), /names another subject/, {...official, ...labelPub, publisherRole:'label'});
  ok(!!validateLedger([{...official, roleEvidence:{...official.roleEvidence, label:'We manage Test Artist'}}], root), 'a label naming this artist binds the claim to it');
  ok(!!validateLedger([{...official, roleEvidence:{...official.roleEvidence, label:'Artists managed by Red Light Management'}}], root), "the publisher's own name is not another subject");
  // Instinct (#785): only the publisher's full name stands for the publisher.
  assert.throws(() => validateLedger([{...official, roleEvidence:{...official.roleEvidence, label:'We manage Red Artist'}}], root), /names another subject/); checks++;
  refuse(ev({label:'Managed by Red Light'}), /names another subject/);
  ok(!!validateLedger([{...official, roleEvidence:{...official.roleEvidence, label:'Managed by Red Light Management'}}], root), 'the full publisher name stands for the publisher, through the ledger build');
  // Through the ledger BUILD, not only the validator: the wrong-subject row never reaches the display ledger.
  assert.throws(() => validateLedger([{...official, roleEvidence:{...official.roleEvidence, label:'We manage Other Artist', entry:'Test Artist'}}], root), /names another subject/); checks++;
  // Codex's #785 finding: an exact roster name with its own comma, slash or colon.
  for (const artist of ['AC/DC', 'Tyler, The Creator', 'Artist: Name'])
    ok(!!validateLedger([{...official, artist, roleEvidence:{...official.roleEvidence, entry:artist}}], root), `the whole entry matches first: ${artist}`);
  ok(!!validateLedger([{...official, artist:'Tyler, The Creator', roleEvidence:{...official.roleEvidence, label:'We manage Tyler, The Creator', entry:'Tyler, The Creator'}}], root), 'a named artist with its own comma binds as one name');
  refuse({artist:'AC/DC', roleEvidence:{...official.roleEvidence, entry:'AC/DC Tribute Band'}}, /full roster name/);
  // 3. Image instead of a source page: the asset, a query variant of it, or any image file.
  refuse({sourceUrl:official.assetUrl + '?w=1200'}, /bare image URL/);
  refuse({sourceUrl:'https://management.example/artists/test-artist.jpg'}, /bare image URL/);
  refuse({sourceUrl:'https://management.example/press/Test-Artist-2026.WEBP'}, /bare image URL/);
  refuse(ev({url:'https://management.example/artists/roster.png'}), /a page, not an image file/);
  refuse({publisherRole:'label'}, /own words/);                              // a management label does not prove a label role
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
const store = {'temporary':{url:'https://spotify.example/photo.jpg',source:'spotify',fetchedAt:1000}};
const permanent = {...row,url:'./artist-photos/test-artist.png'};
const sandbox = {window:{PLURSKY_ARTIST_PHOTOS:{'test artist':permanent}},localStorage:{getItem:()=>JSON.stringify(store)},Date};
runInNewContext(readFileSync(new URL('../data/artist-key.js', import.meta.url),'utf8'),sandbox);
sandbox.window.PLURSKY_ARTIST_PHOTOS={'test-artist':permanent};
runInNewContext(source.slice(start,end)+';this.get = getArtistImage;this.share=getShareableArtistImage;',sandbox);
assert.equal(sandbox.get('Test Artist').source,'commons');
assert.equal(sandbox.share('Test Artist'),null);
assert.equal(sandbox.get('temporary',1001).source,'spotify');
assert.equal(sandbox.get('temporary',1000+24*60*60*1000),null);
assert.equal(sandbox.share('temporary'),null);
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
console.log('Artist photo runtime: 15 checks passed');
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
  const pipeline = r => /^Commons pipeline/.test(r.reviewedBy || '');
  const notPrecached = ledger.filter(r => !pipeline(r) && !precached.has(r.asset)).map(r => r.asset);
  const orphans = [...precached].filter(p => !assets.has(p));
  assert.deepEqual(missingFile, [], `ledger assets missing on disk: ${missingFile.join(', ')}`);
  assert.deepEqual(notPrecached, [], `ledger assets missing from the sw.js precache: ${notPrecached.join(', ')}`);
  assert.deepEqual(orphans, [], `sw.js precaches portraits with no ledger row: ${orphans.join(', ')}`);
  const pc = ledger.filter(r => !pipeline(r)).length;
  console.log(`Artist photo precache: ${ledger.length} ledger portraits on disk, ${pc} hand-reviewed precached, ${ledger.length - pc} runtime-cached, no orphans`);
}
// The credit every artist-photo door shows (artist hero, onboarding/recap card),
// rendered from the COMPILED app code with a stub createElement: an official
// row credits its photographer "via" the publisher, or the publisher as the
// source; it never shows a licence, and Commons rows keep theirs.
{
  const built = readFileSync(new URL('../build/chrome.js', import.meta.url), 'utf8');
  const from = built.indexOf('function photoLicenseLabel('), to = built.indexOf('function festivalPhotoCredits(');
  assert.ok(from > 0 && to > from, 'credit functions found in build/chrome.js');
  const h = (type, props, ...kids) => ({ type, props: props || {}, kids: kids.flat() });
  const text = n => n == null || n === false ? '' : typeof n === 'string' || typeof n === 'number' ? String(n) : typeof n.type === 'function' ? text(n.type({ ...n.props, children: n.kids })) : n.kids.map(text).join('');
  const links = n => !n || typeof n !== 'object' ? [] : [...(n.type === 'a' ? [n.props.href] : []), ...n.kids.flatMap(links)];
  const ctx = { React: { createElement: h, Fragment: 'frag' } };
  runInNewContext(built.slice(from, to) + ';this.credit = artistPhotoCredit; this.PC = PhotoCredit;', ctx);
  const { license, licenseUrl, ...noLic } = row;
  const src = { ...noLic, source: 'official', publisher: 'Fixture Records', author: 'Fixture Records', sourceUrl: 'https://label.example/artists/test/' };
  const asSource = ctx.PC({ credit: ctx.credit(src) });
  assert.equal(text(asSource), 'Source: Fixture Records · Cropped', 'no photographer: the publisher is the source');
  assert.deepEqual(links(asSource), [src.sourceUrl], 'one link, to the publishing page, no licence deed');
  assert.match(asSource.props['aria-label'], /^Photo source: Fixture Records/);
  const byPhotographer = ctx.PC({ credit: ctx.credit({ ...src, photographer: 'Jane Doe', author: 'Jane Doe' }) });
  assert.equal(text(byPhotographer), 'Jane Doe · via Fixture Records · Cropped', 'a named photographer is credited via the publisher');
  assert.equal(ctx.credit({ ...src, publisher: undefined }), null, 'official with no publisher: no credit');
  const commons = ctx.PC({ credit: ctx.credit(row) });
  assert.equal(text(commons), 'Fixture Photographer · CC BY 4.0 · Cropped', 'Commons keeps author and licence');
  assert.deepEqual(links(commons), [row.sourceUrl, row.licenseUrl]);
  assert.equal(ctx.credit({ ...row, license: undefined }), null, 'Commons without a licence: no credit');
  assert.equal(ctx.credit({ ...row, source: 'spotify' }), null, 'unreviewed source: no credit');
  console.log('Artist photo credit: 10 checks passed');
}
