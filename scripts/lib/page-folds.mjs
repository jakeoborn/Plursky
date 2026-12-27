// Folding for the long generated pages (/f/ and /past/): a set-times list opens
// as a short list of days and stages, and each one unfolds in place. Everything
// folded stays in the HTML, so crawlers, "find an act" and links with a #target
// all still reach it. Shared by gen-festival-pages.mjs and gen-past-pages.mjs.

// A schedule this short reads fine unfolded.
export const FOLD_OVER_SETS = 40;

const setsN = n => `${n} set${n === 1 ? '' : 's'}`;

// One fold. `head` is the heading element; it and the count each keep their own
// line, which is how test-past-pages.mjs reads a schedule.
export function fold({ kind, head, count, body, open = false, ymd = '' }) {
  return `    <details class="fold ${kind}"${ymd ? ` data-ymd="${ymd}"` : ''}${open ? ' open' : ''}>
    <summary>
    ${head}
    <span class="n">${setsN(count)}</span>
    </summary>
${body}
    </details>`;
}

// Hidden until the script runs: without it the box would do nothing.
export const findBox = (label) => `    <p class="find" hidden><label><span>${label}</span><input type="search" autocomplete="off" enterkeyhint="search" placeholder="Artist or stage"></label><span class="found" role="status"></span></p>`;

export const FOLD_CSS = `  details.fold > summary { cursor:pointer; list-style:none; display:flex; align-items:center; gap:12px; border-bottom:1px solid var(--line); }
  details.fold > summary::-webkit-details-marker, details.more > summary::-webkit-details-marker { display:none; }
  details.fold > summary > :is(h3,h4,h5) { margin:0; min-width:0; overflow-wrap:anywhere; }
  details.fold > summary .n { margin-left:auto; flex:none; color:var(--text-2); font-size:14px; font-variant-numeric:tabular-nums; }
  details.fold > summary::after, details.more > summary::after { content:"+"; flex:none; width:16px; text-align:center; color:var(--text-2); font-size:24px; font-weight:400; line-height:1; }
  details.fold[open] > summary::after, details.more[open] > summary::after { content:"\\2212"; }
  details.day > summary { min-height:60px; }
  details.day > summary > :is(h3,h4) { font:800 21px/1.2 var(--f-title,Chivo),sans-serif; letter-spacing:-.015em; text-transform:none; color:var(--ink); }
  details.day[open] { margin-bottom:20px; }
  details.stage > summary { min-height:50px; }
  details.stage > summary > :is(h4,h5) { font-size:15px; font-weight:600; letter-spacing:0; text-transform:none; color:var(--ink); }
  details.stage[open] { margin-bottom:12px; }
  details.stage[open] > summary > :is(h4,h5) { color:var(--signal); }
  details.stage > ul.sets { border-top:0; margin-top:0; }
  details.more > summary { list-style:none; cursor:pointer; display:flex; align-items:center; gap:12px; min-height:48px; color:var(--signal); font-weight:600; font-size:15px; }
  details.more > summary::after { margin-left:auto; }
  .find { margin:14px 0 6px; } .find[hidden], .sets li[hidden], details.fold[hidden] { display:none !important; }
  .find label > span { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
  .find input { width:100%; max-width:420px; min-height:48px; padding:0 14px; border:1px solid var(--line-2,rgba(242,243,235,.3)); border-radius:4px; background:var(--paper-2); color:var(--ink); font:inherit; font-size:16px; }
  .find input::placeholder { color:var(--text-2); opacity:1; }
  .find .found { display:block; min-height:22px; margin-top:4px; color:var(--text-2); font-size:14px; }
`;

// 1. A link to something folded opens what holds it. 2. During the festival the
// schedule opens on today (a night runs to 08:00). 3. "Find an act" unfolds the
// matching sets and puts the list back as it was when cleared.
export const FOLD_JS = `<script>(function(){
function reveal(){var id;try{id=decodeURIComponent(location.hash.slice(1));}catch(e){return;}var t=id&&document.getElementById(id);if(!t)return;var d=t.closest('details'),any=d&&!d.open;for(;d;d=d.parentElement.closest('details'))d.open=true;d=t.matches('li')&&t.querySelector('details');if(d){any=!d.open;d.open=true;}if(any)t.scrollIntoView();}
addEventListener('hashchange',reveal);
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(a&&a.getAttribute('href')===location.hash)reveal();});
var n=new Date(Date.now()-288e5),y=n.getFullYear()+'-'+('0'+(n.getMonth()+1)).slice(-2)+'-'+('0'+n.getDate()).slice(-2),now=document.querySelector('details.day[data-ymd="'+y+'"]');
if(now){document.querySelectorAll('details.day').forEach(function(d){d.open=d===now;});}
reveal();
var plain=function(s){return s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/\\s+/g,' ').trim();};
document.querySelectorAll('.find').forEach(function(box){
var sec=box.closest('section'),inp=box.querySelector('input'),out=box.querySelector('.found'),folds=[].slice.call(sec.querySelectorAll('details.fold')),rows=[].slice.call(sec.querySelectorAll('ul.sets li')),was=null;
rows.forEach(function(li){var st=li.closest('details.stage'),h=st&&st.querySelector('summary > :first-child');li._t=plain(li.lastElementChild.textContent+' '+(h?h.textContent:''));});
box.hidden=false;
inp.addEventListener('input',function(){var q=plain(inp.value);
if(q.length<2){if(was){folds.forEach(function(d,i){d.hidden=false;d.open=was[i];});rows.forEach(function(li){li.hidden=false;});was=null;}out.textContent='';return;}
if(!was)was=folds.map(function(d){return d.open;});
var hits=0;rows.forEach(function(li){li.hidden=li._t.indexOf(q)<0;if(!li.hidden)hits++;});
folds.forEach(function(d){d.hidden=!d.querySelector('ul.sets li:not([hidden])');d.open=!d.hidden;});
out.textContent=hits?hits+(hits===1?' set':' sets'):'No set by that name here.';});
});
})();</script>
`;
