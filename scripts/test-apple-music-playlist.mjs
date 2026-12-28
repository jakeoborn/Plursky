#!/usr/bin/env node
// Apple Music playlist integration: the real createAppleMusicPlaylist in the
// booted app, with api.music.apple.com stubbed at the network layer.
// Proves (1) a song is used only when the catalog CREDITS the billed act or
// the moment's artist (the first search result used to be taken as a
// fallback, seeding a stranger's song); (2) an act or song with no credited
// match is skipped and named, never guessed; (3) every failure carries a
// user-facing sentence with its reason; (4) the request Apple receives holds
// exactly the expected track ids. No network, no Apple account.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync } from 'node:fs';
import { serverReady } from './lib/server-ready.mjs';
import { wireVendor } from './lib/vendor-cdn.mjs';
const reservePort=()=>new Promise((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const a=s.address();s.close(e=>e?reject(e):resolve(a.port));});});
const PORT=await reservePort();
const server=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:process.cwd(),stdio:'ignore'});
let failures=0, passes=0;
const check=(name,ok,detail)=>{ if(ok){passes++;console.log(`  ✓ ${name}`);} else {failures++;console.log(`  ✗ ${name}${detail?` — ${detail}`:''}`);} };
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath=['/opt/google/chrome/chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
  const browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
  const ctx=await browser.newContext({serviceWorkers:'block'});
  await wireVendor(ctx);
  await ctx.addInitScript(()=>{localStorage.setItem('onboarded','v1');localStorage.setItem('active_festival_id','acl-2026');localStorage.setItem('active_festival_explicit','1');
    try{Object.defineProperty(navigator,'getBattery',{value:undefined});}catch{}});
  // Catalog stub: term → songs. Mode switches per case through window.__amMode.
  const song=(id,name,artistName)=>({id,type:'songs',attributes:{name,artistName}});
  let mode='ok', posted=null;
  await ctx.route(/api\.music\.apple\.com\/v1\/me\/storefront/,r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:[{id:'us'}]})}));
  let asked=[], busy=0;
  const artist=(id,name,genre)=>({id,type:'artists',attributes:{name,genreNames:[genre]}});
  await ctx.route(/api\.music\.apple\.com\/v1\/catalog\/us\/artists\/[^/]+\/view\/top-songs/,r=>{
    const id=/artists\/([^/]+)\//.exec(r.request().url())[1];
    return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:id==='ar1'?[song('u1','Born','SHORTNAME')]:id==='ar5'?[song('l0','Royals','Lorde')]:id==='ar6'?[song('a1','One','ALPHA')]:[song('x9','Wrong','LUCKY')]})});
  });
  // Who sounds like whom, for the taste playlist: ALPHA and Lorde, each other.
  await ctx.route(/api\.music\.apple\.com\/v1\/catalog\/us\/artists\?/,r=>{
    const near=(id,name)=>({data:[{id,type:'artists',attributes:{name}}]});
    const all={ar6:{...artist('ar6','ALPHA','Techno'),views:{'similar-artists':near('ar5','Lorde'),'top-songs':{data:[song('a1','One','ALPHA')]}}},ar5:{...artist('ar5','Lorde','House'),views:{'similar-artists':near('ar6','ALPHA'),'top-songs':{data:[song('l0','Royals','Lorde')]}}}};
    const ids=new URL(r.request().url()).searchParams.get('ids').split(',');
    return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:ids.map(i=>all[i]).filter(Boolean)})});
  });
  await ctx.route(/api\.music\.apple\.com\/v1\/me\/library\/artists/,r=>r.fulfill({status:200,contentType:'application/json',body:'{"data":[]}'}));
  await ctx.route(/api\.music\.apple\.com\/v1\/catalog\/us\/search/,r=>{
    if(mode==='search503') return r.fulfill({status:503,body:'{}'});
    if(busy>0){busy--;return r.fulfill({status:429,body:'{}'});}
    const q=new URL(r.request().url()).searchParams, term=q.get('term');
    if(q.get('types')==='artists'){
      const A={
        'SHORTNAME':[artist('ar1','SHORTNAME','Electronic'),artist('ar2','Shortname','Hip-Hop/Rap')],
        'Lorde':[artist('ar5','Lorde','House')],'ALPHA':[artist('ar6','ALPHA','Techno')],'RAPPER':[artist('ar7','RAPPER','Hip-Hop/Rap')],
        'LUCKY':[artist('ar3','Lucky','Rock'),artist('ar4','Lucky','Electronic')],
      };
      return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({results:{artists:{data:A[term]||[]}}})});
    }
    asked.push(term);
    const T={
      'ALPHA': [song('x1','Alpha Song','Somebody Else'),song('a1','One','ALPHA'),song('a2','Two','Guest & ALPHA'),song('a3','Three','ALPHA feat. Guest')],
      'NOMATCH': [song('x2','Nomatch','A Different Act'),song('x3','Nomatch (Cover)','Cover Band')],
      'Lorde': [song('l0','Royals','Lorde')],
      'Ribs Lorde': [song('x4','Ribs','Lorde Tribute Band'),song('l2','Ribs (Live)','Lorde'),song('l1','Ribs','Lorde')],
      'Ghost Song Nobody': [song('x5','Ghost Song','Someone Real')],
    };
    return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({results:{songs:{data:T[term]||[]}}})});
  });
  await ctx.route(/api\.music\.apple\.com\/v1\/me\/library\/playlists/,r=>{
    posted=JSON.parse(r.request().postData()||'{}');
    if(mode==='create500') return r.fulfill({status:500,contentType:'application/json',body:JSON.stringify({errors:[{detail:'Upstream unavailable'}]})});
    if(mode==='create403') return r.fulfill({status:403,body:'{}'});
    if(mode==='create401') return r.fulfill({status:401,body:'{}'});
    return r.fulfill({status:201,contentType:'application/json',body:JSON.stringify({data:[{id:'p.TEST123'}]})});
  });
  const page=await ctx.newPage();
  const logs=[];
  page.on('console',m=>{ if(m.text().includes('[plursky:applemusic]')) logs.push(m.text()); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>typeof createAppleMusicPlaylist==='function'&&typeof _amPickArtistSongs==='function'&&Array.isArray(window.ARTISTS)&&window.ARTISTS.length>1,null,{timeout:30000});
  const setup=await page.evaluate(()=>{
    // Two fixture acts in the active lineup, then saved. Names are synthetic so
    // no real catalog result can stand in for them.
    const a=window.ARTISTS[0], b=window.ARTISTS[1];
    a.name='ALPHA'; a.tier=3; b.name='NOMATCH'; b.tier=1;
    localStorage.setItem('am_user_token','test-user-token');
    window._readMoments=()=>({n1:[{confirmedTitle:'Ribs',confirmedArtist:'Lorde'},{confirmedTitle:'Ghost Song',confirmedArtist:'Nobody'},{confirmedTitle:'No Artist'}]});
    return { saved:[a.id,b.id], dev: typeof APPLE_DEV_TOKEN==='string' && APPLE_DEV_TOKEN.length>20 };
  });
  check('developer token is configured',setup.dev);
  const run=async(m,opts={})=>{ mode=m; posted=null; return page.evaluate(async({saved,opts})=>{ localStorage.setItem('am_user_token','test-user-token'); return createAppleMusicPlaylist({saved},opts); },{saved:setup.saved,opts}); };

  // Pure matcher cases.
  const pure=await page.evaluate(()=>{
    const s=(id,name,artistName)=>({id,attributes:{name,artistName}});
    return {
      spacing:_amPickArtistSongs([s('1','x','MissLupe & Guest')],'Miss Lupe',5).length,
      above:_amPickArtistSongs([s('1','x','Above & Beyond')],'Above & Beyond',5).length,
      b2b:_amPickArtistSongs([s('1','x','Peach'),s('2','y','Shanti Celeste'),s('3','z','Peachy Keen')],'Shanti Celeste B2B Peach',5).map(x=>x.id).join(','),
      collab:_amPickArtistSongs([s('1','x','Fred again.., Skrillex & Four Tet')],'Four Tet',5).length,
      substr:_amPickArtistSongs([s('1','x','Lorde Tribute Band'),s('2','y','Lordes')],'Lorde',5).length,
      diacritic:_amPickArtistSongs([s('1','x','Beyoncé')],'Beyonce',5).length,
      setNote:_amPickArtistSongs([s('1','x','GZA'),s('2','y','Liquid Swords Band')],'GZA performing Liquid Swords',5).map(x=>x.id).join(','),
      paren:_amPickArtistSongs([s('1','x','Small (danny g luvs u B2B Bori)'),s('2','y','Small (danny g luvs u')],'Small (danny g luvs u B2B Bori)',5).map(x=>x.id).join(','),
      noArtistSong:_amPickMomentSong([s('1','Ribs','Lorde')],'Ribs',''),
      exactFirst:_amPickMomentSong([s('2','Ribs (Live)','Lorde'),s('1','Ribs','Lorde')],'Ribs','Lorde')?.id,
    };
  });
  check('"Above & Beyond" matches its own credit',pure.above===1,JSON.stringify(pure));
  check('spacing is not identity ("Miss Lupe" = "MissLupe")',pure.spacing===1);
  check('a B2B billing matches either side, not a lookalike',pure.b2b==='1,2',pure.b2b);
  check('a multi-artist credit matches one of its artists',pure.collab===1);
  check('a substring is not a credit ("Lorde Tribute Band", "Lordes")',pure.substr===0);
  check('diacritics fold ("Beyoncé" = "Beyonce")',pure.diacritic===1);
  check('a set note is not part of the name ("GZA performing Liquid Swords" = GZA)',pure.setNote==='1',pure.setNote);
  check('a B2B inside a parenthetical is one act',pure.paren==='1',pure.paren);
  check('a moment song with no artist never matches',pure.noArtistSong===null);
  check('an exact title beats a base-title match',pure.exactFirst==='1',pure.exactFirst);

  // 1. Saved sets: only credited songs; the act with no credited song is skipped and named.
  let r=await run('ok');
  const ids=(posted?.relationships?.tracks?.data||[]).map(t=>t.id).join(',');
  check('saved: Apple receives exactly the credited songs',ids==='a1,a2,a3',ids);
  check('saved: the first (uncredited) search result is never used',!ids.includes('x'));
  check('saved: NOMATCH skipped and named, not guessed',r.ok&&r.missed===1&&r.skipped?.some(x=>x.name==='NOMATCH'&&x.reason==='no_match'),JSON.stringify(r.skipped));
  // An unlinked act is never searched, so it is not reported as missing from Apple Music.
  await page.evaluate(()=>{window.__held=window.nameLookupHeld;window.nameLookupHeld=n=>n==='NOMATCH';});
  const u=await run('ok');
  check('saved: an unlinked act is skipped without being counted as missing',u.ok&&u.missed===0&&u.skipped?.some(x=>x.name==='NOMATCH'&&x.reason==='unlinked'),JSON.stringify(u.skipped));
  await page.evaluate(()=>{window.nameLookupHeld=()=>true;});
  const w=await run('ok');
  check('saved: only unlinked acts says so, not "no songs"',!w.ok&&w.reason==='unlinked',JSON.stringify(w));
  await page.evaluate(()=>{window.nameLookupHeld=window.__held;});
  check('saved: playlist url returned',r.url==='https://music.apple.com/library/playlist/p.TEST123',r.url);

  // The Music app on an iPhone or iPad cannot open one library playlist ("Item Not
  // Available"), so there the button opens the Library and names the playlist.
  const devices={iphone:['Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) CriOS/143.0 Mobile/15E148',5],ipad:['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26.1 Safari/605.1.15',5],mac:['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26.1 Safari/605.1.15',0],android:['Mozilla/5.0 (Linux; Android 16) Chrome/143.0 Mobile',5]};
  const opened=async([ua,touch])=>{
    await page.evaluate(([ua,touch])=>{for(const [k,v] of [['userAgent',ua],['maxTouchPoints',touch]])Object.defineProperty(navigator,k,{value:v,configurable:true});},[ua,touch]);
    await page.evaluate(saved=>{localStorage.setItem('am_user_token','t');document.getElementById('am-probe')?.remove();const d=document.createElement('div');d.id='am-probe';document.body.append(d);ReactDOM.createRoot(d).render(React.createElement(AppleMusicPlaylistButton,{state:{saved}}));},setup.saved);
    await page.locator('#am-probe button').evaluate(b=>b.click());
    await page.waitForFunction(()=>/✓/.test(document.querySelector('#am-probe button')?.textContent||''),null,{timeout:20000});
    return {text:await page.locator('#am-probe').innerText(),target:await page.evaluate(url=>_amOpenTarget(url),r.url),name:posted.attributes.name};
  };
  for(const d of ['iphone','ipad']){ const o=await opened(devices[d]); check(`${d}: opens the Library and says which playlist to look for`,o.target==='music://music.apple.com/library'&&/open your library/.test(o.text)&&o.text.includes(`“${o.name}”`),JSON.stringify(o)); }
  for(const d of ['mac','android']){ const o=await opened(devices[d]); check(`${d}: opens the playlist itself`,o.target===r.url&&/open ↗/.test(o.text)&&!/Library/.test(o.text),JSON.stringify(o)); }
  await page.evaluate(()=>{delete navigator.userAgent;delete navigator.maxTouchPoints;document.getElementById('am-probe').remove();});

  // 1b. What Apple's real catalog did on 2026-12-27: a B2B searched as one name
  // finds nothing, and a short name's songs are buried under other acts'.
  const named=async(n0,n1='NOMATCH')=>{ await page.evaluate(([x,y])=>{window.ARTISTS[0].name=x;window.ARTISTS[1].name=y;},[n0,n1]); asked=[]; const out=await run('ok'); return {out,ids:(posted?.relationships?.tracks?.data||[]).map(t=>t.id).join(',')}; };
  let c=await named('ALPHA B2B Lorde');
  check('a B2B asks for each side and takes turns',c.ids==='a1,l0,a2,a3'&&!asked.includes('ALPHA B2B Lorde'),c.ids+' | '+asked.join(' / '));
  c=await named('ALPHA x Lorde');
  check('"A x B" is split when the whole name finds nothing',c.ids==='a1,l0'&&asked[0]==='ALPHA x Lorde',c.ids);
  c=await named('ALPHA + RAPPER');
  check('a half that is not clearly a dance act is left out',c.ids==='a1',c.ids);
  c=await named('ALPHA presents A Show');
  check('"X presents Y" is X',c.ids==='a1,a2,a3',c.ids);
  c=await named('SHORTNAME');
  check('a buried short name uses its own artist page',c.ids==='u1',c.ids);
  c=await named('LUCKY','ALPHA');
  check('a name several artists share is left out, not guessed',c.ids==='a1,a2,a3'&&c.out.missed===1,c.ids);
  busy=2; c=await named('ALPHA');
  check('Apple says slow down (429): it waits and asks again',c.ids==='a1,a2,a3'&&!c.out.unchecked,JSON.stringify(c.out.skipped));
  check('the playlist note names no weekday',!/FRI|SAT|SUN|headliners/.test(posted.attributes.description)&&/^2 sets · /.test(posted.attributes.description),posted.attributes.description);
  await named('ALPHA');

  // 2. Soundtrack: the credited exact title, never the tribute band's or the live cut.
  r=await run('ok',{soundtrack:true});
  const sids=(posted?.relationships?.tracks?.data||[]).map(t=>t.id);
  check('soundtrack: "Ribs" by Lorde resolves to the exact credited song',sids[0]==='l1'&&!sids.includes('x4')&&!sids.includes('l2'),sids.join(','));
  check('soundtrack: an uncredited result is skipped ("Ghost Song")',!sids.includes('x5')&&r.skipped?.some(x=>x.kind==='song'&&x.reason==='no_match'));
  check('soundtrack: a song with no artist is skipped with its reason',r.skipped?.some(x=>x.kind==='song'&&x.reason==='no_artist'));
  check('soundtrack: songsMatched counts only real matches',r.songsMatched===1,String(r.songsMatched));

  const only=await page.evaluate(async()=>{localStorage.setItem('am_user_token','t');return createAppleMusicPlaylist({saved:[]},{soundtrack:true});});
  check('soundtrack: songs from moments are enough with no set saved',only.ok&&only.songsMatched===1,JSON.stringify(only));

  // 2b. Nothing saved: the lineup itself, in the order given.
  await page.evaluate(()=>{window.ARTISTS[0].name='Lorde';window.ARTISTS[1].name='ALPHA';window.ARTISTS[1].tier=3;});
  const bill=await page.evaluate(async([a,b])=>{localStorage.setItem('am_user_token','t');return createAppleMusicPlaylist({saved:[]},{source:'lineup',ids:[b,a]});},setup.saved);
  check('lineup: a playlist with nothing saved, best known acts first',bill.ok&&posted.relationships.tracks.data.map(t=>t.id).join(',')==='a1,a2,a3,l0'&&/Lineup$/.test(posted.attributes.name)&&/2 acts on the lineup/.test(posted.attributes.description),JSON.stringify(posted.attributes));
  // 2c. Taste: type a favorite, tap it, build. The act on the bill that sounds
  // like them is in, with the reason on screen.
  await page.evaluate(()=>{localStorage.removeItem('plursky_taste_picks_v1');const d=document.createElement('div');d.id='am-taste';document.body.append(d);ReactDOM.createRoot(d).render(React.createElement(TasteMix,{state:{saved:[]},setState(){},library:[],suggestions:[]}));});
  const taste=page.locator('#am-taste');
  check('taste: nothing to build before a favorite is tapped',await taste.locator('button:disabled',{hasText:'Build my mix'}).count()===1);
  await taste.locator('input').evaluate((i)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'ALPHA');i.dispatchEvent(new Event('input',{bubbles:true}));});
  await taste.locator('[data-taste-hits] button').first().waitFor({state:'attached',timeout:10000});
  await taste.locator('[data-taste-hits] button').first().evaluate(b=>b.click());
  check('taste: the favorite is kept for next time',await page.evaluate(()=>localStorage.getItem('plursky_taste_picks_v1'))==='[{"name":"ALPHA","id":"ar6"}]');
  posted=null; await taste.getByText('Build my mix').evaluate(b=>b.click());
  await taste.locator('[data-taste-why]').waitFor({state:'attached',timeout:20000});
  const why=await taste.locator('[data-taste-why]').innerText();
  check('taste: the similar act is in the playlist and says why',/Lorde/.test(why)&&/Similar to ALPHA/.test(why)&&posted.relationships.tracks.data.map(t=>t.id).sort().join(',')==='a1,l0',why);
  check('taste: the playlist says whose taste it is',/Your Taste$/.test(posted.attributes.name)&&/^1 act new to you, for fans of ALPHA · /.test(posted.attributes.description),JSON.stringify(posted.attributes));
  await taste.getByText('Know them').evaluate(b=>b.click());
  check('taste: an act they already know becomes a favorite',await page.evaluate(()=>readTastePicks().map(p=>p.name).join())==='ALPHA,Lorde'&&await taste.getByText(/open/).count()>0);
  check('taste: another mix can be built',await taste.getByText('Build a different mix').count()===1);
  // A saved set or a library name is a favorite too, and its lineup id is not Apple's.
  for(const [from,state,library] of [['a saved set',{saved:[setup.saved[1]]},[]],['the Apple Music library',{saved:[]},[{name:'ALPHA'}]]]){
    posted=null; const s1=await page.evaluate(([state,library])=>createAppleMusicPlaylist(state,{source:'taste',picks:[],library}),[state,library]);
    check(`taste: ${from} is enough to start`,s1.ok&&s1.mix.newActs===1&&posted.relationships.tracks.data.map(t=>t.id).sort().join(',')==='a1,l0',JSON.stringify(s1.userMessage||s1.mix?.acts.map(a=>a.name)));
  }
  // What they play counts, with nothing tapped; a playlist we built does not.
  const J=o=>({status:200,contentType:'application/json',body:JSON.stringify(o)}), credit=(id,...by)=>({id,type:'songs',attributes:{name:id},relationships:{artists:{data:by.map(([i,name])=>({id:i,type:'artists',attributes:{name}}))}}});
  const kept=id=>({id:'i.'+id,type:'library-songs',attributes:{playParams:{catalogId:id}}}), list=(id,standard)=>({id,type:'library-playlists',attributes:{canEdit:true,name:id,...(standard?{description:{standard}}:{})}});
  const onPlays=r=>{const u=r.request().url();
    if(u.includes('recent/played'))return r.fulfill(J({data:u.includes('offset')?[]:[{id:'s1',type:'songs'}]}));
    if(u.includes('/p.mine/'))return r.fulfill(J({data:[kept('s1')]}));
    if(u.includes('/p.ours/'))return r.fulfill(J({data:[kept('s2')]}));
    if(u.includes('/me/library/playlists')&&r.request().method()==='GET')return r.fulfill(J({data:[list('p.mine'),list('p.ours','28 acts · built with Plursky · Dec 28')]}));
    if(u.includes('/songs?ids='))return r.fulfill(J({data:[credit('s1',['ar6','ALPHA']),credit('s2',['ar5','Lorde'])]}));
    return r.fallback();};
  await ctx.route(/api\.music\.apple\.com/,onPlays);
  await page.evaluate(()=>{_amPlaysAsked=null;}); posted=null; const pl=await page.evaluate(async()=>({plays:await fetchAppleMusicPlays(),had:_tasteLibrary([{name:'Lorde'}],await fetchAppleMusicPlays()).length,_:localStorage.setItem('plursky_am_introduced_v1','["lorde"]'),made:await createAppleMusicPlaylist({saved:[]},{source:'taste',picks:[],library:[{name:'Lorde'}]})}));
  // Disconnecting while a playlist is read sends nothing more.
  let after=0,cut=false; const onCut=async r=>{const u=r.request().url(); if(u.includes('/p.')){ if(cut)after++; else {cut=true;await page.evaluate(()=>{_amEpoch++;});} } else if(cut)after++; return onPlays(r);};
  await ctx.unroute(/api\.music\.apple\.com/,onPlays); await ctx.route(/api\.music\.apple\.com/,onCut);
  const gone=await page.evaluate(()=>{_amPlaysAsked=null;return fetchAppleMusicPlays();});
  await ctx.unroute(/api\.music\.apple\.com/,onCut); await ctx.route(/api\.music\.apple\.com/,onPlays);
  check('taste: disconnecting stops the reads',cut&&gone===null&&after===0,String(after));
  check('taste: an artist the library already had stays in it',pl.had===1,String(pl.had));
  await ctx.unroute(/api\.music\.apple\.com/,onPlays); await page.evaluate(()=>{_amPlaysAsked=null;});
  check('taste: what they play is their taste, a playlist of ours is not',pl.plays?.artists.map(a=>a.name+a.id).join()==='ALPHAar6'&&pl.plays.ours.join()==='Lorde',JSON.stringify(pl.plays));
  check('taste: plays alone build a mix, and our own earlier pick is still new to them',pl.made.ok&&pl.made.mix.newActs===1&&/You play them/.test(pl.made.mix.acts.map(a=>a.reason).join()),JSON.stringify(pl.made.userMessage||pl.made.mix?.acts.map(a=>[a.name,a.reason])));
  const own=await page.evaluate(([held,seen])=>{const was=[window.nameLookupHeld,window.getAllAttended];window.nameLookupHeld=n=>n==='Lorde';window.getAllAttended=()=>({1:[seen,held]});localStorage.removeItem('plursky_attended_v2');
    const o=_tasteOwnSets({saved:[held]});[window.nameLookupHeld,window.getAllAttended]=was;return {saved:o.saved.length,saw:o.saw.map(a=>a.name).join()};},setup.saved);
  check('taste: a set they saw counts, an unlinked act never does',own.saved===0&&own.saw==='ALPHA',JSON.stringify(own));
  // Taste carries over: a set saved at another festival counts here.
  const far=await page.evaluate(()=>{const [fid,ds]=Object.entries(_DATA_SETS).find(([id,d])=>id!==FESTIVAL_CONFIG.id&&d.artists.some(a=>!a.unlinked&&!nameLookupHeld(a.name)));
    const a=ds.artists.find(a=>!a.unlinked&&!nameLookupHeld(a.name)),key=fid+'_saved_v1',was=localStorage.getItem(key);localStorage.setItem(key,JSON.stringify([a.id]));
    const got=_tasteOwnSets({saved:[]}).saved.map(x=>x.name);if(was===null)localStorage.removeItem(key);else localStorage.setItem(key,was);return {want:a.name,got};});
  check('taste: a set saved at another festival counts too',far.got.includes(far.want),JSON.stringify(far));
  await taste.getByText('Add more favorites').evaluate(b=>b.click());
  // A pasted column of names becomes favorites in one go; a playlist link says why it can't.
  const paste=t=>taste.locator('input').evaluate((i,t)=>{const d=new DataTransfer();d.setData('text',t);i.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));},t);
  await paste('1. KETTAMA\n2. Prospa\n3. Cloonee');
  await page.waitForTimeout(100);
  check('taste: a pasted list adds every name',await page.evaluate(()=>readTastePicks().slice(-3).map(p=>p.name).join())==='KETTAMA,Prospa,Cloonee');
  await paste('https://open.spotify.com/playlist/x');
  await taste.getByText(/can't read a playlist from its link/).waitFor({state:'attached',timeout:3000}).then(()=>check('taste: a pasted playlist link says what to do',true),()=>check('taste: a pasted playlist link says what to do',false));
  // One tap on a face is one favorite, and its place goes to someone like it.
  await page.evaluate(()=>{localStorage.removeItem('plursky_taste_picks_v1');window._faceWas=window.getPermanentArtistImage;window.getPermanentArtistImage=n=>_faceWas(n==='ALPHA'?'Chris Lake':n);const d=document.createElement('div');d.id='am-faces';document.body.append(d);ReactDOM.createRoot(d).render(React.createElement(TasteMix,{state:{saved:[]},setState(){},library:[],suggestions:[{id:'x',name:'ALPHA',genre:'House'}]}));});
  const faces=page.locator('#am-faces [data-taste-faces] button'),alpha=faces.filter({hasText:'ALPHA'});
  await alpha.waitFor({state:'attached',timeout:5000});await alpha.evaluate(b=>b.click());
  await page.locator('#am-faces [data-taste-faces] button[aria-label*="Lorde"]').waitFor({state:'attached',timeout:8000}).catch(()=>{});
  check('taste: a tapped face is a favorite and brings up a similar act',(await page.evaluate(()=>readTastePicks().map(p=>p.name).join()))==='ALPHA'&&/Lorde/.test((await faces.allTextContents()).join()),(await faces.allTextContents()).join());
  await page.evaluate(()=>{document.getElementById('am-faces').remove();window.getPermanentArtistImage=window._faceWas;});
  const none=await page.evaluate(()=>createAppleMusicPlaylist({saved:[]},{source:'taste',picks:[],library:[]}));
  check('taste: no favorite yet says what to do',none.reason==='no_taste'&&/Tap a few acts/.test(none.userMessage),none.userMessage);
  await page.evaluate(()=>{document.getElementById('am-taste').remove();localStorage.removeItem('plursky_taste_picks_v1');});
  await page.evaluate(()=>{window.ARTISTS[0].name='ALPHA';window.ARTISTS[1].name='NOMATCH';window.ARTISTS[1].tier=1;});

  // 3. Failures each carry a user-facing sentence with the reason.
  r=await run('create500');
  check('create 500: reason + Apple detail reach the user',r.reason==='create_fail'&&/500/.test(r.userMessage)&&/Upstream unavailable/.test(r.userMessage),r.userMessage);
  r=await run('create401');
  const tokenGone=await page.evaluate(()=>localStorage.getItem('am_user_token'));
  check('create 401: reconnect message, stale token cleared',r.reason==='reconnect'&&/reconnect/i.test(r.userMessage),r.userMessage);
  check('create 401: token removed',tokenGone===null,String(tokenGone));
  r=await run('create403');
  check('create 403: says what Apple needs, not only "expired"',r.reason==='reconnect'&&/subscription with Sync Library/.test(r.userMessage),r.userMessage);
  r=await run('search503');
  check('every search fails: connection message, not "no songs"',r.reason==='no_tracks'&&r.searchFailed===true&&/connection/i.test(r.userMessage),r.userMessage);
  r=await page.evaluate(async(saved)=>{ localStorage.removeItem('am_user_token'); return createAppleMusicPlaylist({saved},{}); },setup.saved);
  check('not connected (localhost): the reason reaches the user',r.reason==='not_connected'&&/plursky\.com/.test(r.userMessage||''),r.userMessage);
  r=await page.evaluate(async()=>{ localStorage.setItem('am_user_token','t'); return createAppleMusicPlaylist({saved:[]},{}); });
  check('nothing saved: "Save sets first"',r.reason==='empty'&&/save sets/i.test(r.userMessage),r.userMessage);
  // Every reason the code can return has words.
  const reasons=await page.evaluate(()=>['not_configured','not_connected','empty','sync_off','no_tracks','reconnect','create_fail','no_taste','no_close','mystery'].map(reason=>appleMusicFailureMessage({ok:false,reason,skipped:[]})));
  check('every failure reason has a non-empty sentence',reasons.every(x=>x&&x.length>10),JSON.stringify(reasons));
  check('every outcome is logged with the [plursky:applemusic] tag',logs.filter(l=>/created|failed/.test(l)).length>=7,`${logs.length} log lines`);
  await browser.close();
} finally { server.kill(); }
console.log(`Apple Music playlist: ${passes} passed, ${failures} failed`);
process.exit(failures?1:0);
