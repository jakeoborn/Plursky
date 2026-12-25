#!/usr/bin/env python3
"""Every number a career film shows, worked out again by a second program.

film.js reads careers.json. This reads billings.json, the rows careers.json is
built from, in another language, and must reach the same sets, festivals,
years, busiest year and closing sets for every artist with a film.
"""
import json, subprocess, sys, os, collections
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
AS_OF = '2026-12-25'
js = r'''
const fs=require('fs');(0,eval)(fs.readFileSync('film/film.js','utf8'));const F=globalThis.PlurskyFilm,C=JSON.parse(fs.readFileSync('data/artists/careers.json'));const o={};
for(const k in C.artists){const a=C.artists[k],d=F.facts(k,a.n,a.b,C.festivals,process.argv[1]);if(d)o[k]={sets:d.sets,fests:d.fests,years:d.years,from:d.from,to:d.to,closes:d.closes,big:d.big&&[d.big.year,d.big.fests],ids:d.ids,stops:d.stops.map(s=>[s.id,s.year,s.fest,s.stage,s.start,s.date,s===d.firstClose])}}
fs.writeFileSync(1,JSON.stringify(o));'''
film = json.loads(subprocess.run(['node', '-e', js, AS_OF], cwd=ROOT, capture_output=True, check=True).stdout)
bills = json.load(open(os.path.join(ROOT, 'data/artists/billings.json')))
bills = bills if isinstance(bills, list) else list(bills.values())
names = {e['id']: e for e in json.load(open(os.path.join(ROOT, 'data/historical/index.json')))['editions']}
rows = {b['id']: b for b in bills}
by = collections.defaultdict(dict)
for b in bills:
    for p in b['performers']: by[p['key']][b['id']] = b
bad = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    if not c: bad.append(m)
for k, f in film.items():
    played = [b for b in by.get(k, {}).values() if (b['date'] < AS_OF if b.get('date') else str(b['year']) < AS_OF[:4])]
    ids = {b['id'] for b in played}
    # A live-app row and its archive row describe one set: careers keeps one.
    extra, gone = set(f['ids']) - ids, ids - set(f['ids'])
    ok(not extra, f'{k}: film counts sets the archive does not give this artist {sorted(extra)[:3]}')
    ok(len(set(f['ids'])) == f['sets'], f'{k}: a set is counted twice')
    mine = [b for b in played if b['id'] in set(f['ids'])]
    dup = {(b['festivalBrand'], b.get('date'), b.get('start')) for b in mine}
    for g in gone:
        b = rows[g]; ok((b['festivalBrand'], b.get('date'), b.get('start')) in dup or any(m['festivalBrand'].split('-')[0] == b['festivalBrand'].split('-')[0] and m.get('date') == b.get('date') for m in mine), f'{k}: a played set is missing from the film {g}')
    if extra or not mine: continue
    years = {b['year'] for b in mine}
    ok(f['years'] == len(years) and f['from'] == min(years) and f['to'] == max(years), f'{k}: years {f["years"]} {f["from"]}-{f["to"]} against {sorted(years)}')
    ok(f['closes'] == sum(b['closing'] is True for b in mine), f'{k}: closing sets {f["closes"]}')
    ok(f['fests'] == len({b['festivalBrand'] for b in mine}), f'{k}: festivals {f["fests"]} against {len({b["festivalBrand"] for b in mine})}')
    per = collections.defaultdict(set)
    for b in mine: per[b['year']].add(b['festivalId'])
    if f['big']: ok(len(per[f['big'][0]]) == f['big'][1] == max(map(len, per.values())), f'{k}: busiest year {f["big"]} against { {y: len(s) for y, s in per.items()} }')
    for sid, year, fest, stage, start, date, first in f['stops']:
        b = rows[sid]; ok(b['year'] == year and (b.get('start') or None) == start and (b.get('date') or '') == date and (b.get('stage') or '') == stage, f'{k}: stop {sid} shows {year} {stage} {start} {date}')
        if first: ok(b['closing'] and not any(m['closing'] and (m['date'] or '9') < (b['date'] or '') for m in mine), f'{k}: first closing set {sid}')
for m in bad[:20]: print('  ✗', m)
print(f"{'✗' if bad else '✓'} career films: {len(film)} artists, {checks} checks, {len(bad)} failed")
sys.exit(1 if bad else 0)
