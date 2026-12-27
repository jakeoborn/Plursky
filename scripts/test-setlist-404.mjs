#!/usr/bin/env node
// Regression (#765 read-behind, 2026-12-18): fetchSetlists cached EVERY 404 as
// a confirmed "No setlists documented yet" for 24 h. setlist.fm's own
// no-result 404 is a real empty, but a missing or unavailable proxy route is a
// 404 too, and must stay a retryable error with no cache write. The real
// fetchSetlists runs against stubbed proxy responses; no network.
// Bodies are the two 404 shapes read live from the proxy on 2026-12-18.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync } from 'node:fs';
import { serverReady } from './lib/server-ready.mjs';
import { wireVendor } from './lib/vendor-cdn.mjs';
const reservePort=()=>new Promise((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const a=s.address();s.close(e=>e?reject(e):resolve(a.port));});});
const UPSTREAM_EMPTY='{\n   "code" : 404,\n   "status" : "Not Found",\n   "message" : "not found",\n   "timestamp" : "2026-12-18T15:26:19.169+0000"\n}';
const ROUTE_MISSING='{"code":"NOT_FOUND","message":"Requested function was not found"}';
const OK=JSON.stringify({type:'setlists',setlist:[{id:'a1',eventDate:'13-12-2026',venue:{name:'V',city:{name:'C'}},sets:{set:[{song:[{name:'S1'}]}]}}]});
// artist name (lowercased, as the test calls it) → stub response
const STUBS={
  'case empty':{status:404,body:UPSTREAM_EMPTY},
  'case route':{status:404,body:ROUTE_MISSING},
  'case html':{status:404,body:'<html>not found</html>',contentType:'text/html'},
  'case down':{status:503,body:'{"error":"unavailable"}'},
  'case ok':{status:200,body:OK},
  'case stale':{status:200,body:OK},
  // 200s that are not setlist.fm's result: a proxy/error object, a
  // captive-portal HTML page, and an empty object. None may cache.
  'case foreign':{status:200,body:'{"ok":true,"note":"maintenance"}'},
  'case portal':{status:200,body:'<html><body>Sign in to Wi-Fi</body></html>',contentType:'text/html'},
  'case blank':{status:200,body:'{}'},
};
const PORT=await reservePort();
const server=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:process.cwd(),stdio:'ignore'});
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath=['/opt/google/chrome/chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
  const browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
  const ctx=await browser.newContext({serviceWorkers:'block'});
  await wireVendor(ctx);
  await ctx.addInitScript(()=>{localStorage.setItem('onboarded','v1');
    // A browser that already holds a v3 false empty from before the fix.
    localStorage.setItem('setlist_case_stale_v3',JSON.stringify({data:[],fetchedAt:Date.now()}));});
  const hits={};
  await ctx.route(/proxy-setlist/,route=>{
    const name=(new URL(route.request().url()).searchParams.get('artistName')||'').toLowerCase();
    hits[name]=(hits[name]||0)+1;
    const s=STUBS[name]; if(!s) return route.fulfill({status:500,body:'unstubbed'});
    return route.fulfill({status:s.status,contentType:s.contentType||'application/json',body:s.body||'',...(s.headers?{headers:s.headers}:{})});
  });
  const page=await ctx.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>typeof fetchSetlists==='function',null,{timeout:30000});
  const r=await page.evaluate(async names=>{
    const out={};
    for(const n of names){
      const key=`setlist_${n.toLowerCase().replace(/\W+/g,'_')}_v4`;
      let res,err=null;
      try{res=await fetchSetlists(n);}catch(e){err=e&&e._retry?'retry':String(e&&e.name||e);}
      out[n]={len:Array.isArray(res)?res.length:null,err,cached:localStorage.getItem(key)!==null};
    }
    // Second call: a confirmed empty is served from cache; a retryable error is not.
    for(const n of ['Case Empty','Case Route','Case Foreign']){
      try{await fetchSetlists(n);}catch{}
    }
    // Redirects. Playwright cannot serve a followed redirect from route.fulfill,
    // so window.fetch is stubbed for these two names only:
    // (a) the request must ask the browser to reject redirects; when it does,
    //     the stub rejects the way Chrome does (TypeError), else it hands back
    //     setlist.fm's empty body as if a redirect had been followed;
    // (b) a response marked redirected must not cache even if the option were lost.
    const realFetch=window.fetch, EMPTY=JSON.stringify({code:404,status:'Not Found',message:'not found'});
    const redirected=()=>{const r=new Response(EMPTY,{status:404,headers:{'content-type':'application/json'}});Object.defineProperty(r,'redirected',{value:true});return r;};
    out.redirectOpt=[];
    window.fetch=async(url,init)=>{
      const u=String(url);
      if(u.includes('Case%20Redirect%20A')){out.redirectOpt.push(init&&init.redirect);if(init&&init.redirect==='error')throw new TypeError('Failed to fetch');return redirected();}
      if(u.includes('Case%20Redirect%20B'))return redirected();
      return realFetch(url,init);
    };
    for(const n of ['Case Redirect A','Case Redirect B']){
      const key=`setlist_${n.toLowerCase().replace(/\W+/g,'_')}_v4`;
      let res,err=null;
      try{res=await fetchSetlists(n);}catch(e){err=e&&e._retry?'retry':String(e&&e.name||e);}
      out[n]={len:Array.isArray(res)?res.length:null,err,cached:localStorage.getItem(key)!==null};
    }
    window.fetch=realFetch;
    return out;
  },['Case Empty','Case Route','Case Html','Case Down','Case Ok','Case Stale','Case Foreign','Case Portal','Case Blank']);
  await browser.close();
  const p=[];
  const e=r['Case Empty'],rt=r['Case Route'],h=r['Case Html'],d=r['Case Down'],ok=r['Case Ok'],st=r['Case Stale'],ra=r['Case Redirect A'],rb=r['Case Redirect B'];
  if(!(e.len===0&&!e.err&&e.cached))p.push(`setlist.fm's own no-result 404 is not a cached empty: ${JSON.stringify(e)}`);
  if(!(rt.err==='retry'&&!rt.cached))p.push(`a missing proxy route (404 NOT_FOUND) was not a retryable, uncached error: ${JSON.stringify(rt)}`);
  if(!(h.err==='retry'&&!h.cached))p.push(`a non-JSON 404 was not a retryable, uncached error: ${JSON.stringify(h)}`);
  if(!(d.err==='retry'&&!d.cached))p.push(`a 503 was not a retryable, uncached error: ${JSON.stringify(d)}`);
  if(!(ok.len===1&&!ok.err&&ok.cached))p.push(`a 200 with a setlist did not load and cache: ${JSON.stringify(ok)}`);
  if(!(st.len===1&&!st.err))p.push(`an old cached v3 empty masked the fix: ${JSON.stringify(st)}`);
  if(!(r.redirectOpt.length===1&&r.redirectOpt[0]==='error'))p.push(`the setlist request does not ask the browser to reject redirects (redirect: ${JSON.stringify(r.redirectOpt)})`);
  if(!(ra.err&&ra.len===null&&!ra.cached))p.push(`a redirected request was not rejected (or wrote a v4 entry): ${JSON.stringify(ra)}`);
  if(!(rb.err&&rb.len===null&&!rb.cached))p.push(`a response marked redirected with setlist.fm's empty body was cached as a genuine empty: ${JSON.stringify(rb)}`);
  for(const k of ['Case Foreign','Case Portal','Case Blank']){const x=r[k];if(!(x.err==='retry'&&!x.cached&&x.len===null))p.push(`a 200 without setlist.fm's shape (${k}) was not a retryable, uncached error: ${JSON.stringify(x)}`);}
  if(hits['case foreign']!==2)p.push(`a foreign 200 was cached instead of retried (${hits['case foreign']} requests)`);
  if(hits['case empty']!==1)p.push(`a confirmed empty was refetched instead of read from cache (${hits['case empty']} requests)`);
  if(hits['case route']!==2)p.push(`a route-missing 404 was cached instead of retried (${hits['case route']} requests)`);
  if(p.length){console.error('✗ setlist 404 handling:\n  '+p.join('\n  '));process.exit(1);}
  console.log('✓ setlist 404s: only setlist.fm\'s own no-result body caches as empty; a missing route, a non-JSON 404 and a 503 stay retryable and uncached; a redirect is rejected uncached; a 200 counts only with setlist.fm\'s shape; old v3 empties are not read');
} finally {server.kill('SIGTERM');}
