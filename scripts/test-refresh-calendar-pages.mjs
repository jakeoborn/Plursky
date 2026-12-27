#!/usr/bin/env node
// refresh-calendar-pages.mjs pushes to main with nobody watching, so this holds
// what it may push. It runs the real script in small scratch repos, each with a
// stand-in generator and page checks, against a local "origin". The generator's
// own date rules are held by the freshness gate and test-sitemap-commit-rows.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const SCRIPT = readFileSync(path.join(ROOT, 'scripts/refresh-calendar-pages.mjs'), 'utf8');
const CHECKS = SCRIPT.match(/const CHECKS = \[([^\]]+)\]/)[1].match(/[\w-]+/g);
const fails = []; let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); };

// Stands in for gen-festival-pages.mjs: the page is current when it says
// "today", stale only by date when it says "yesterday", and wrong otherwise.
const gen = extra => `import fs from 'node:fs';
const P = 'f/a-2026/index.html', t = fs.readFileSync(P, 'utf8'), a = process.argv.slice(2);
if (a.includes('--check')) process.exit(/^(today|yesterday)$/.test(t) ? 0 : 1);
if (a.includes('--check-strict')) process.exit(t === 'today' ? 0 : 1);
fs.writeFileSync(P, 'today'); fs.writeFileSync('sitemap.xml', 'today');
${extra}`;

function run({ page = 'yesterday', extra = '', failing = '', race = false, args = ['--push'] }) {
  const top = mkdtempSync(path.join(tmpdir(), 'plursky-refresh-'));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    const work = path.join(top, 'work'), other = path.join(top, 'other'), origin = path.join(top, 'origin.git');
    git(top, 'init', '-q', '--bare', '-b', 'main', origin); git(top, 'init', '-q', '-b', 'main', work); git(work, 'remote', 'add', 'origin', origin);
    for (const d of ['scripts', 'f/a-2026']) mkdirSync(path.join(work, d), { recursive: true });
    const put = (f, t) => writeFileSync(path.join(work, f), t);
    copyFileSync(path.join(ROOT, 'scripts/refresh-calendar-pages.mjs'), path.join(work, 'scripts/refresh-calendar-pages.mjs'));
    put('scripts/gen-festival-pages.mjs', gen(extra)); put('f/a-2026/index.html', page); put('sitemap.xml', page); put('index.html', 'home');
    for (const c of CHECKS) put(`scripts/${c}.mjs`, c === failing ? 'process.exit(1)' : '');
    git(work, 'add', '-A'); git(work, 'commit', '-qm', 'start'); git(work, 'push', '-q', 'origin', 'main');
    if (race) {
      // Someone else's merge lands between the checks and the first push.
      git(top, 'clone', '-q', origin, other);
      writeFileSync(path.join(other, 'theirs.txt'), 'theirs'); git(other, 'add', '-A'); git(other, 'commit', '-qm', 'theirs');
      const hook = path.join(work, '.git/hooks/pre-push');
      mkdirSync(path.dirname(hook), { recursive: true });
      writeFileSync(hook, `#!/bin/sh\n[ -e "${top}/raced" ] && exit 0\ntouch "${top}/raced"\nenv -u GIT_DIR git -C "${other}" push -q origin main\n`); chmodSync(hook, 0o755);
    }
    const before = git(origin, 'rev-parse', 'main');
    const r = spawnSync(process.execPath, ['scripts/refresh-calendar-pages.mjs', ...args], { cwd: work, env, encoding: 'utf8' });
    const show = f => { try { return git(origin, 'show', `main:${f}`); } catch { return null; } };
    return { code: r.status, out: r.stdout + r.stderr, moved: git(origin, 'rev-parse', 'main') !== before, page: show('f/a-2026/index.html'), theirs: show('theirs.txt'), files: git(origin, 'diff', '--name-only', before, 'main').split('\n').filter(Boolean) };
  } finally { rmSync(top, { recursive: true, force: true }); }
}

let r = run({});
ok(r.code === 0 && r.page === 'today' && r.files.join() === 'f/a-2026/index.html,sitemap.xml', `a date-only change should reach main with only its files: ${JSON.stringify(r)}`);
r = run({ args: [] });
ok(r.code === 0 && !r.moved, `without --push main must not move: ${JSON.stringify(r)}`);
r = run({ page: 'today' });
ok(r.code === 0 && !r.moved, `current pages need no commit: ${JSON.stringify(r)}`);
r = run({ race: true });
ok(r.code === 0 && r.page === 'today' && r.theirs === 'theirs', `a merge during the run must be kept and the refresh still land: ${JSON.stringify(r)}`);
for (const [why, opts] of [
  ['a page that differs by more than the date', { page: 'hand edited' }],
  ['a change outside f/ and the sitemap', { extra: "fs.writeFileSync('index.html', 'changed');" }],
  ['a new file, even under f/', { extra: "fs.mkdirSync('f/b-2026'); fs.writeFileSync('f/b-2026/index.html', 'new');" }],
  ['a deleted page', { extra: "fs.rmSync('sitemap.xml');" }],
  ...CHECKS.map(c => [`${c} failing`, { failing: c }]),
]) {
  r = run(opts);
  ok(r.code === 1 && !r.moved && /main is untouched/.test(r.out), `${why} must be refused: ${JSON.stringify(r)}`);
}

const yml = readFileSync(path.join(ROOT, '.github/workflows/page-freshness.yml'), 'utf8');
ok(/gh workflow run pages\.yml --ref main -f run_checks=true/.test(yml), 'the refresh must start the deploy, with the fast checks on');
ok(/event_name == 'push' \|\| inputs\.run_checks/.test(readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8')), 'pages.yml must run the fast checks when run_checks is set');

if (fails.length) { for (const f of fails) console.error(`  ✗ ${f}`); process.exit(1); }
console.log(`  ✓ calendar refresh: ${checks} checks (date-only changes land, a merge during the run is kept, everything else is refused)`);
