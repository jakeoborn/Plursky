#!/usr/bin/env node
// Regression: a measured SET CLOCK places tracklist cues against when the set
// actually played. Crowd clips aligned to the set's recording give the wall
// time of the recording's 0:00 (config.setClocks[artistId].wallZeroMs); the
// cue under a photo is then SYNCED. Fail-closed cases, each its own check:
//   no clock                          -> scheduled start, LIKELY
//   clock measured on ANOTHER tracklist page -> ignored, LIKELY
//   photo within 15 s of a cue        -> the clock is right, the song is not: LIKELY
//   photo before the recording starts -> scheduled start, LIKELY
// The festival is NOT the active one, so the clock must be read through
// _DATA_SETS (CLAUDE.md section 5), never the active festival's globals.
// Tracklists are stubbed; no network, no personal media.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync } from 'node:fs';
import { serverReady } from './lib/server-ready.mjs';
import { wireVendor } from './lib/vendor-cdn.mjs';
const reservePort=()=>new Promise((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const a=s.address();s.close(e=>e?reject(e):resolve(a.port));});});
const FEST='edc-lv-2026', ACTIVE='acl-2026', TL='https://example.test/tl-measured';
const MIN=60000;
const TRACKS=[{timeMs:0,title:'Opener'},{timeMs:10*MIN,title:'Ten'},{timeMs:20*MIN,title:'Twenty'}];
const PORT=await reservePort();
const server=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:process.cwd(),stdio:'ignore'});
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath=['/opt/google/chrome/chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
  const browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
  const ctx=await browser.newContext({timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
  await wireVendor(ctx);
  await ctx.addInitScript(a=>{localStorage.setItem('onboarded','v1');localStorage.setItem('active_festival_id',a);localStorage.setItem('active_festival_explicit','1');},ACTIVE);
  await ctx.route(/supabase\.co\/rest\/v1\/tracklists/,route=>{
    const fid=(new URL(route.request().url()).searchParams.get('festival_id')||'').replace(/^eq\./,'');
    route.fulfill({status:200,contentType:'application/json',
      body:JSON.stringify(fid===FEST?[{tracks:TRACKS,source:'1001tracklists',source_url:TL}]:[])});
  });
  const page=await ctx.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>typeof _matchSongAtTime==='function'&&typeof _getTracklistForArtist==='function'&&window._DATA_SETS&&Array.isArray(window.ARTISTS)&&window.ARTISTS.length>0,null,{timeout:30000});
  const r=await page.evaluate(async ({FEST,TL,MIN})=>{
    const ds=window._DATA_SETS[FEST], cfg=ds.config, hhmm=/^\d{1,2}:\d{2}$/;
    const a=ds.artists.find(x=>hhmm.test(x.start||'')&&hhmm.test(x.end||'')&&cfg.dayDates&&cfg.dayDates[x.day]);
    const startMs=_wallMs(cfg.dayDates[a.day],a.start,cfg.tz);
    const data=await _getTracklistForArtist(a.name,FEST);
    const at=ms=>_checkinTakenAt(cfg,ms);
    const saved=cfg.setClocks;
    const run=(clock,ms,td=data)=>{cfg.setClocks=clock?{[a.id]:clock}:undefined;const m=_matchSongAtTime(a,td,at(ms),FEST);return m&&{song:m.song,confidence:m.confidence};};
    // First documented cue at 0:45 (an undocumented intro before it).
    const lateFirst={...data,tracks:[{timeMs:45000,title:'FirstCue'},{timeMs:10*MIN,title:'Ten'}]};
    // The set went on 7 minutes late. 15 min after the SCHEDULED start the
    // schedule says "Ten"; the real clock says 8 min in, so "Opener".
    const late={wallZeroMs:startMs+7*MIN,tracklistUrl:TL,spreadMs:400,n:3};
    const out={
      artist:a.name,
      none:run(null,startMs+15*MIN),
      synced:run(late,startMs+15*MIN),
      otherPage:run({...late,tracklistUrl:'https://example.test/another-recording'},startMs+15*MIN),
      nearCue:run(late,startMs+7*MIN+10*MIN-5000),
      before:run(late,startMs+5*MIN),
      // The set went on 2 minutes EARLY: a photo 1 minute before the scheduled
      // start is 1 minute into the recording. Before the fix this was null.
      early:run({...late,wallZeroMs:startMs-2*MIN},startMs-1*MIN),
      earlyNoClock:run(null,startMs-1*MIN),
      // 0:20 into the recording, before the first documented cue (0:45): the
      // clock is right but no cue covers the photo, so never SYNCED.
      beforeFirstCue:run({...late,wallZeroMs:startMs},startMs+20000,lateFirst),
      label:_songConfidenceLabel('synced'),
      activeHasNoClock:!(window.FESTIVAL_CONFIG.setClocks&&window.FESTIVAL_CONFIG.setClocks[a.id]),
    };
    cfg.setClocks=saved;
    return out;
  },{FEST,TL,MIN});
  await browser.close();
  const want={none:['Ten','likely'],synced:['Opener','synced'],otherPage:['Ten','likely'],nearCue:['Opener','likely'],before:['Opener','likely'],early:['Opener','synced']};
  const problems=[];
  for(const [k,[song,conf]] of Object.entries(want)){
    const g=r[k];
    if(!g||g.song!==song||g.confidence!==conf)problems.push(`${k}: got ${JSON.stringify(g)}, expected ${song} / ${conf}`);
  }
  if(r.beforeFirstCue&&r.beforeFirstCue.confidence==='synced')problems.push(`beforeFirstCue: a photo before the first documented cue was labelled SYNCED (${JSON.stringify(r.beforeFirstCue)})`);
  if(r.earlyNoClock!==null)problems.push(`earlyNoClock: got ${JSON.stringify(r.earlyNoClock)}, expected null (no clock, before the scheduled start)`);
  if(r.label!=='SYNCED')problems.push(`label for "synced" reads ${r.label}, must read SYNCED`);
  if(!r.activeHasNoClock)problems.push('the clock leaked into the ACTIVE festival config');
  if(problems.length){console.error(`✗ set clock [${r.artist}]:\n  `+problems.join('\n  '));process.exit(1);}
  console.log(`✓ set clock: a measured clock re-places cues (SYNCED), and it is ignored for another recording, near a cue, before 0:00 and when absent (8 cases, ${r.artist})`);
} finally {server.kill('SIGTERM');}
