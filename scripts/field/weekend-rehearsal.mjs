#!/usr/bin/env node
// Weekend rehearsal for "Your weekend" (SPEC-200 Build 3). Boots the REAL app
// with a fake clock and walks one pretend person through every night of a past
// festival: stand-in GPS that wanders and drops out, a stand-in for the
// iPhone's SetTrack plugin (one fix every 2 min inside set hours, armed only in
// front, closed by iOS once on night 2), a look at the phone every 50 min, a
// reload, the morning after, and 31 days later when the clock times are gone.
// Prints where they really were beside what the sheet says.
//
//   node scripts/field/weekend-rehearsal.mjs <festival-id> [weekend] [port] [native|web] [gps-noise-m]
//   node scripts/field/weekend-rehearsal.mjs acl-2026 2
//   OPEN=2 EVERY=15 node scripts/field/weekend-rehearsal.mjs ultra-miami-2026 1 8791 web
//
// A tool, not a gate: the walk and the GPS errors are guesses about a crowd,
// so it finds broken logic and wording, never real accuracy. About a minute.
// Screenshots go to reports/field/ (OUT=<dir> to change).
import {chromium} from 'playwright';import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {wireVendor} from '../lib/vendor-cdn.mjs';
const [,,FID,WK='1',PORT='8791',MODE='native',NOISE='14']=process.argv;
if(!FID){console.error('usage: weekend-rehearsal.mjs <festival-id> [weekend] [port] [native|web] [noise-m]');process.exit(2)}
const OUT=process.env.OUT||'reports/field';mkdirSync(OUT,{recursive:true});
const s=spawn('python3',['-m','http.server',PORT,'--bind','127.0.0.1'],{stdio:'ignore'});await new Promise(r=>setTimeout(r,800));
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
const c=await b.newContext({serviceWorkers:'block',viewport:{width:393,height:852},deviceScaleFactor:2});await wireVendor(c);await c.route(/supabase\.co/,r=>r.abort());
await c.addInitScript(({fid,mode,noise})=>{
  if(!localStorage.getItem('seeded')){for(const [k,v] of Object.entries({seeded:'1',onboarded:'v1',active_festival_id:fid,active_festival_explicit:'1',cloud_nudge_seen:'1',plursky_flag_your_weekend:'on'}))localStorage.setItem(k,v);}
  let vis=sessionStorage.vis||'visible';Object.defineProperty(document,'visibilityState',{get:()=>vis});Object.defineProperty(document,'hidden',{get:()=>vis==='hidden'});
  window.__vis=v=>{vis=v;sessionStorage.vis=v;document.dispatchEvent(new Event('visibilitychange'));};
  const plan=()=>JSON.parse(localStorage.getItem('__plan')||'[]');
  let seed=+(localStorage.__seed||7);const rnd=()=>{seed=(seed*16807)%2147483647;localStorage.__seed=seed;return seed/2147483647};
  const gauss=()=>Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(6.283*rnd());
  window.__pos=t=>{const p=plan();let a=null,n=null;for(const x of p){if(t>=x.from&&t<=x.to)return{lat:x.lat,lng:x.lng};if(x.to<t)a=x;else if(!n)n=x;}
    if(a&&n){const m=Math.hypot((n.lat-a.lat)*111320,(n.lng-a.lng)*111320*Math.cos(a.lat*Math.PI/180));const k=Math.max(0,Math.min(1,1-(n.from-t)/(m/1.2*1000)));return{lat:a.lat+(n.lat-a.lat)*k,lng:a.lng+(n.lng-a.lng)*k}}return null};
  window.__fixAt=t=>{const p=__pos(t);if(!p)return null;const r=rnd();if(r<.04)return null;const coarse=r<.12;const sg=coarse?90:noise;
    return{lat:p.lat+gauss()*sg/111320,lng:p.lng+gauss()*sg/(111320*Math.cos(p.lat*Math.PI/180)),accuracy:coarse?160:10+rnd()*25,timestamp:t,atMs:t}};
  const watchers={};let wid=0;
  Object.defineProperty(navigator,'geolocation',{value:{watchPosition(ok){const id=++wid;const f=()=>{const x=__fixAt(Date.now());if(x)ok({coords:{latitude:x.lat,longitude:x.lng,accuracy:x.accuracy},timestamp:x.timestamp})};watchers[id]=setInterval(f,15000);setTimeout(f,500);window.__watches=(window.__watches||0)+1;return id},clearWatch(id){clearInterval(watchers[id])},getCurrentPosition(ok,err){const x=__fixAt(Date.now());x?ok({coords:{latitude:x.lat,longitude:x.lng,accuracy:x.accuracy},timestamp:x.timestamp}):err&&err({code:3})}}});
  if(mode==='native'){ // behaves like SetTrackPlugin.swift: one fix each 2 min inside a window, armed only in front
    const get=()=>JSON.parse(localStorage.getItem('__nat')||'{"on":false,"held":[],"next":0,"w":[],"fid":null}'),put=n=>localStorage.setItem('__nat',JSON.stringify(n));
    const adv=n=>{const now=Date.now();if(n.on){while(n.next<=now){if(n.w.some(w=>n.next>=w.from&&n.next<=w.to)){const f=__fixAt(n.next);if(f)n.held.push({...f,festivalId:n.fid});}n.next+=120000;}
      if(!n.w.some(w=>now>=w.from-6*36e5&&now<=w.to))n.on=false;}return n};
    const P=f=>async a=>{const n=adv(get());const r=f(n,a||{});put(n);return r};
    const SetTrack={status:P(n=>({auth:'whenInUse',tracking:n.on,festivalId:n.fid,held:n.held.length,internal:false})),
      arm:P((n,a)=>{n.fid=a.festivalId;n.w=a.windows;const now=Date.now();const inS=n.w.some(w=>now>=w.from-6*36e5&&now<=w.to);if(!inS)n.on=false;else if(!n.on&&vis==='visible'){n.on=true;n.next=now}return{tracking:n.on}}),
      disarm:P(n=>{n.on=false;n.held=[];n.fid=null;return{}}),drain:P(n=>{const h=n.held;n.held=[];return{festivalId:n.fid,fixes:h}}),clear:P(n=>{n.held=[];return{}})};
    window.__kill=()=>{const n=adv(get());n.on=false;put(n)};
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',isPluginAvailable:()=>false,Plugins:{SetTrack}};
  }
},{fid:FID,mode:MODE,noise:+NOISE});
const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.clock.install({time:new Date('2026-01-01T12:00:00Z')});
const url=`http://127.0.0.1:${PORT}/index.html?f=${FID}&tab=me`;
const boot=async()=>{await p.goto(url,{waitUntil:'domcontentloaded'});for(let i=0;i<120;i++){if(await p.evaluate(f=>window.FESTIVAL_CONFIG?.id===f&&typeof window.YourWeekendSheet==='function',FID).catch(()=>0))break;await p.clock.runFor(200);await new Promise(r=>setTimeout(r,50))}await p.clock.runFor(1500)};
await boot();
// of sets at different stages, with different behaviours
const plan=await p.evaluate(wk=>{const cfg=window.FESTIVAL_CONFIG,M=60000,arts=_DATA_SETS[cfg.id].artists,an=new Map(attendEvidenceAnchors(cfg).map(a=>[a.stageId,a]));
  const acts=arts.filter(a=>an.has(a.stage)&&attendTimeClass(a)!=='blank'&&!(wk==='2'?a.weekend==='W1':a.weekend==='W2')).map(a=>{let w=attendSetWindowMs(a,cfg,[]);if(wk==='2'&&a.weekend!=='W2'){const k=cfg.weekendStartMs.W2-cfg.weekendStartMs.W1;w={startMs:w.startMs+k,endMs:w.endMs+k}}return{a,w}}).sort((x,y)=>x.w.startMs-y.w.startMs||x.a.id.localeCompare(y.a.id));
  const kinds=['full','leaveHalf','late','full','walkby','front'];const stays=[],truth=[];let t=0,k=0,last=null;
  for(const x of acts){const L=x.w.endMs-x.w.startMs;if(L<30*M)continue;const kind=kinds[k%kinds.length];
    const from=x.w.startMs+(kind==='late'?L*.4:kind==='walkby'?L*.3:-3*M),to=kind==='leaveHalf'?x.w.startMs+L*.5:kind==='walkby'?from+5*M:x.w.endMs+(kind==='front'?1:2)*M;
    if(from<t+(last===x.a.stage?1:9)*M)continue;const q=an.get(x.a.stage),ang=k*2.1,d=30+(k*17)%45;
    stays.push({from,to,stage:x.a.stage,lat:q.lat+Math.cos(ang)*d/111320,lng:q.lng+Math.sin(ang)*d/(111320*Math.cos(q.lat*Math.PI/180))});
    truth.push({id:x.a.id,name:x.a.name,day:x.a.day,stage:x.a.stage,kind,min:Math.round((Math.min(to,x.w.endMs)-Math.max(from,x.w.startMs))/M),of:L/M,s:x.w.startMs,e:x.w.endMs});t=to;last=x.a.stage;k++;}
  localStorage.setItem('__plan',JSON.stringify(stays));return{stays,truth,tz:cfg.tz}},WK);
console.log('sets planned',plan.truth.length);
const settle=async()=>{await p.clock.runFor(300);await new Promise(r=>setTimeout(r,60));await p.clock.runFor(300)};
const now=()=>p.evaluate(()=>Date.now());
const to=async ms=>{for(;;){const d=ms-await now();if(d<=0)break;await p.clock.fastForward(Math.min(Math.ceil(d),15*864e5))}};
const settings=async()=>{const b=p.locator('button[aria-expanded="false"]',{hasText:'Settings'});if(await b.count()){await b.first().evaluate(e=>e.click());await settle()}};
const F=plan.truth[0].s;const H=36e5;
await to(F-20*H);await boot();
await settings();
const tap=async sel=>{const n=await p.locator(sel).count();if(!n)return false;await p.locator(sel).first().evaluate(e=>e.click());await settle();return true};
console.log('setup',await tap('[data-set-tracking-setup]'),'accept',await tap('[data-set-tracking-accept]'),'|',await p.locator('[data-set-tracking-status]').innerText().catch(()=>'no card'));
await p.evaluate(()=>__vis('hidden'));
const days=[...new Set(plan.truth.map(t=>t.day))];
const sheet=async(tag)=>{await settle();await settings();const opened=await tap('[data-your-weekend-open]');if(!opened){console.log(tag,'no Your weekend button');return null}
  const r=await p.evaluate(()=>({sum:document.querySelector('[data-your-weekend-summary]')?.innerText,nights:[...document.querySelectorAll('[data-your-weekend-night]')].map(n=>[n.dataset.yourWeekendNight,n.querySelectorAll('[data-your-weekend-set]').length]),sets:[...document.querySelectorAll('[data-your-weekend-set]')].map(e=>({id:e.dataset.yourWeekendSet,tag:e.querySelector('[data-your-weekend-tag]').innerText,you:e.querySelector('[data-your-weekend-you]').innerText,line:e.innerText.split('\n')[2]}))}));
  await p.screenshot({path:`${OUT}/${FID}-${MODE}-${tag}.png`});console.log(tag,new Date(await now()).toISOString(),r.sum,JSON.stringify(r.nights));
  await p.keyboard.press('Escape');await settle();if(await p.locator('[data-your-weekend-summary]').count())console.log('  Escape did not close it');return r};
for(const d of days){const T=plan.truth.filter(t=>t.day===d);const a=T[0].s,z=T[T.length-1].e;
  await to(a-1*H);await p.evaluate(()=>__vis('visible'));await settle();await p.clock.runFor(61000);
  if(d===days[0])console.log('armed?',await p.locator('[data-set-tracking-status]').innerText().catch(()=>''));
  await p.evaluate(()=>__vis('hidden'));
  if(MODE==='native'){ // looks at the phone about every 50 min; closed by iOS once on day 2
    let i=0;for(let t=a+50*6e4;t<z;t+=50*6e4){await to(t);if(d===days[1]&&i===2){await p.evaluate(()=>__kill());await to(t+20*6e4);}
      if(i===1){await p.evaluate(()=>__vis('visible'));await boot();}await p.evaluate(()=>__vis('visible'));await settle();if(i===3)await sheet(`d${d}-mid`);await p.clock.runFor(61000);await p.evaluate(()=>__vis('hidden'));i++;}
  }else{const open=+(process.env.OPEN||2)*6e4,every=+(process.env.EVERY||15)*6e4;for(let t=a;t<z;t+=every){await to(t);await p.evaluate(()=>__vis('visible'));for(let k=0;k<open/15e3;k++)await p.clock.fastForward(15000);await p.evaluate(()=>__vis('hidden'));}}
  await to(z+2*H);await p.evaluate(()=>__vis('visible'));await settle();await p.clock.runFor(61000);await sheet(`d${d}-night`);await p.evaluate(()=>__vis('hidden'));}
const E=plan.truth.at(-1).e;
await to(E+14*H);await p.evaluate(()=>__vis('visible'));await boot();const fin=await sheet('after');
const got=new Map((fin?.sets||[]).map(x=>[x.id,x]));const clk=ms=>new Intl.DateTimeFormat('en-US',{timeZone:plan.tz,hour:'numeric',minute:'2-digit'}).format(ms);
for(const t of plan.truth){const g=got.get(t.id);got.delete(t.id);console.log(`${t.day} ${t.name.slice(0,24).padEnd(24)} ${t.stage.padEnd(14)} ${t.kind.padEnd(9)} true ${t.min}/${t.of}`.padEnd(75),g?`${g.tag} | ${g.you}`:'—',t.kind==='full'||t.kind==='front'?'':`(${clk(t.s)}-${clk(t.e)})`)}
for(const g of got.values()){console.log('EXTRA',g.id,g.tag,g.you,g.line)}
await to(E+31*24*H);await boot();const l=await sheet('month');console.log('month',l&&l.sets.slice(0,4).map(x=>x.tag+' | '+x.you),'sets',l?.sets.length);
console.log('errors',errs.slice(0,5));await b.close();s.kill();
