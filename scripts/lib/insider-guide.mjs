// The insider's guide on /f/<id>/: a short narrated guide (audio/guides/<id>.mp3)
// with its words written out under it. Data: data/insider-guides.json.
//
// The section is added to the finished page from the emit step, not from the
// render slice, so adding a guide re-dates only its own festival's page
// (lib/sitemap-fingerprint.mjs hashes the slice into every page's date).
//
// A guide drops off its page by itself when the festival is over, or when an
// act it talks about is no longer on the lineup: better no guide than a voice
// recommending a set that isn't happening. Re-record it, then update `acts`.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const guideFile = id => `audio/guides/${id}.mp3`;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

export function loadGuides(root) {
  const guides = JSON.parse(readFileSync(path.join(root, 'data', 'insider-guides.json'), 'utf8'));
  for (const [id, g] of Object.entries(guides)) {
    const bad = !existsSync(path.join(root, guideFile(id))) ? `${guideFile(id)} is missing`
      : !(g.seconds > 0) ? 'seconds is missing'
      : !g.acts?.length ? 'acts is empty'
      : !g.transcript?.length ? 'transcript is empty'
      : !g.sources?.length || g.sources.some(s => !/^https:\/\//.test(s[1])) ? 'sources need https links' : null;
    if (bad) throw new Error(`data/insider-guides.json ${id}: ${bad}`);
  }
  return guides;
}

// Acts the guide names that the lineup no longer lists.
export const missingActs = (guide, names) => guide.acts.filter(a => !names.includes(a));

// The guide a page shows, or null.
export function guideFor(guides, id, names, status) {
  const g = Object.hasOwn(guides, id) ? guides[id] : null;
  return g && status !== 'past' && !missingActs(g, names).length ? g : null;
}

const CSS = `  /* the insider's guide: play button, progress, the words */
  section.guide .player { display:flex; align-items:center; gap:16px; margin:14px 0 0; padding:14px 16px; background:var(--paper-2); border:1px solid var(--line); border-left:4px solid var(--fest); border-radius:8px; }
  section.guide .player[hidden] { display:none; }
  section.guide .play { flex:0 0 auto; display:inline-flex; align-items:center; gap:10px; min-height:52px; padding:0 20px; border:0; border-radius:4px; background:#F5F3ED; color:#151C1D; font:600 16px/1.2 var(--f-ui); cursor:pointer; }
  section.guide .play:hover { background:#fff; }
  section.guide .play svg { width:18px; height:18px; fill:currentColor; }
  section.guide .play .pause, section.guide .playing .play .start { display:none; }
  section.guide .playing .play .pause { display:block; }
  section.guide .seek { flex:1 1 auto; min-width:0; height:44px; margin:0; accent-color:var(--signal); cursor:pointer; }
  section.guide .time { flex:0 0 auto; color:var(--text-2); font-size:14px; font-variant-numeric:tabular-nums; }
  section.guide audio { width:100%; margin-top:14px; }
  section.guide details { margin-top:12px; }
  section.guide summary { cursor:pointer; min-height:44px; display:flex; align-items:center; color:var(--signal); font-weight:600; }
  section.guide .words p { max-width:62ch; margin:0 0 12px; }
  @media (max-width:420px) { section.guide .player { flex-wrap:wrap; } section.guide .play { flex:1 1 100%; justify-content:center; } }
`;

// Without JavaScript the browser's own player shows instead of the button.
const JS = `<script>(function(){var s=document.querySelector('section.guide');if(!s)return;var a=s.querySelector('audio'),p=s.querySelector('.player'),b=s.querySelector('.play'),l=b.querySelector('.label'),r=s.querySelector('.seek'),t=s.querySelector('.time'),n=+r.max;function c(x){x=Math.floor(x);return Math.floor(x/60)+':'+('0'+x%60).slice(-2)}function u(){r.value=a.currentTime;r.setAttribute('aria-valuetext',c(a.currentTime)+' of '+c(n));t.textContent=a.currentTime?c(a.currentTime)+' / '+c(n):c(n)}function st(){var on=!a.paused&&!a.ended;p.classList.toggle('playing',on);l.textContent=on?'Pause':a.currentTime&&!a.ended?'Resume':'Listen'}a.controls=false;a.hidden=true;p.hidden=false;b.addEventListener('click',function(){if(a.paused){var q=a.play();if(q)q.catch(function(){a.hidden=false;a.controls=true})}else a.pause()});r.addEventListener('input',function(){a.currentTime=+r.value;u()});['play','pause','ended'].forEach(function(e){a.addEventListener(e,st)});a.addEventListener('timeupdate',u);u()})();</script>
`;

export function guideSection(id, festivalName, g) {
  return `
  <section class="guide" aria-labelledby="guide-h">
    <h2 id="guide-h">The insider's guide</h2>
    <p>The sets to plan around, the ones to watch and where to stand at ${esc(festivalName)}.</p>
    <div class="player" hidden>
      <button type="button" class="play"><svg class="start" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3l15 9-15 9z"/></svg><svg class="pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h5v18H5zM14 3h5v18h-5z"/></svg><span class="label">Listen</span></button>
      <input class="seek" type="range" min="0" max="${g.seconds}" step="1" value="0" aria-label="Position in the guide">
      <span class="time" aria-hidden="true">${clock(g.seconds)}</span>
    </div>
    <audio controls preload="none" src="/${guideFile(id)}"></audio>
    <details>
      <summary>Read it instead</summary>
      <div class="words">
${g.transcript.map(p => `        <p>${esc(p)}</p>`).join('\n')}
        <p class="note">Sources: ${g.sources.map(([n, u]) => `<a href="${esc(u)}" rel="noopener">${esc(n)}</a>`).join(', ')}. Lineup counts are Plursky's own.</p>
      </div>
    </details>
    <p class="note">Read by an AI voice.</p>
  </section>
${JS}`;
}

// Puts the guide first on the finished page, with its link first in the jump
// bar. Throws if the page has nowhere to put it, so a template change cannot
// silently drop every guide.
export function withGuide(html, id, festivalName, g) {
  if (!g) return html;
  const main = html.indexOf('<main>'), first = html.indexOf('\n  <section ', main), style = html.indexOf('</style>');
  if (main < 0 || first < 0 || style < 0) throw new Error(`insider guide: no place for it on /f/${id}/`);
  let out = html.slice(0, style) + CSS + html.slice(style, first) + guideSection(id, festivalName, g) + html.slice(first);
  const jumps = /(<nav class="jumps"[^>]*><div class="wrap">)/;
  if (jumps.test(out)) out = out.replace(jumps, '$1<a href="#guide-h">Listen</a>');
  return out;
}
