// "Climbing now" on /f/<id>/: the newer acts on this lineup whose slots have
// been getting later, from `next` in first/data.json (the rule is climbing() in
// saw-first.mjs, printed on /first/). It describes past set times; it never
// says who will be big.
//
// Added to the finished page from the emit step, like the insider's guide, so
// it re-dates only the pages that have such an act.
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const place = (pos, of) => pos === 1 ? 'First set' : pos === of ? 'Last set' : pos === of - 1 ? 'Next to last set' : `${nth(pos)} of ${of} sets`;

// The acts a page shows. `playing` holds the performer key of everyone on the
// lineup now, so an act that dropped off it is left out.
export function climbersFor(next, id, playing, status) {
  if (status === 'past') return [];
  return next.filter(p => p[7].some(f => f[0] === id) && playing.has(p[0])).map(([key, name, page, , , then, latest]) => ({ key, name, page, then, latest }));
}

const CSS = `  /* climbing now: an earlier slot, then a later one */
  ul.climb { list-style:none; margin:10px 0 0; padding:0; }
  ul.climb li { padding:10px 0; border-bottom:1px solid var(--line); font-size:17px; font-weight:600; }
  ul.climb span { display:grid; grid-template-columns:3.6em minmax(0,1fr); color:var(--text-2); font-size:14px; font-weight:400; overflow-wrap:anywhere; }
  ul.climb b { font-variant-numeric:tabular-nums; } ul.climb .later b { color:var(--flare); }
`;
const slot = ([fest, stage, start, pos, of], cls) => `<span${cls}><b>${esc(start)}</b> ${place(pos, of)} on ${esc(stage)}, ${esc(fest)}</span>`;

export function climbingSection(acts) {
  return `
  <section class="climbing" aria-labelledby="climbing-h">
    <h2 id="climbing-h">Climbing now</h2>
    <p class="note">Newer artists on this lineup whose slots have been getting later. A pattern in past set times, not a prediction. <a href="/first/#next">See everyone climbing</a></p>
    <ul class="climb">
${acts.map(a => `      <li>${a.page ? `<a href="/artists/${encodeURIComponent(a.key)}/">${esc(a.name)}</a>` : esc(a.name)}${slot(a.then, '')}${slot(a.latest, ' class="later"')}</li>`).join('\n')}
    </ul>
  </section>`;
}

// Right after the bill, or before the lineup on a page without one. Throws if
// there is no place, so a template change cannot silently drop it.
export function withClimbing(html, id, acts) {
  if (!acts.length) return html;
  const style = html.indexOf('</style>'), bill = html.indexOf('<section class="bill"');
  const end = bill < 0 ? -1 : html.indexOf('</section>', bill) + '</section>'.length;
  const at = bill < 0 ? html.lastIndexOf('\n', html.indexOf('<section aria-labelledby="lineup-h"')) : end;
  if (style < 0 || at < style) throw new Error(`climbing now: no place for it on /f/${id}/`);
  return html.slice(0, style) + CSS + html.slice(style, at) + climbingSection(acts) + html.slice(at);
}
