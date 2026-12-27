#!/usr/bin/env node
// Refresh the festival pages on main when nothing but the date moved: a
// festival starts or ends and its page should say so. Run daily by
// .github/workflows/page-freshness.yml after --check-strict fails.
//
//   node scripts/refresh-calendar-pages.mjs          regenerate and check, commit nothing
//   node scripts/refresh-calendar-pages.mjs --push   also commit and push to main
//
// It works only while the calendar-tolerant --check passes, meaning every page
// already matches the reviewed content and only the date-driven parts differ.
// Any refusal exits 1 with main untouched, and the workflow opens a pull
// request for a person instead.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUSH = process.argv.includes('--push');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
const node = (...a) => execFileSync(process.execPath, a, { cwd: root, stdio: 'inherit' });
const refuse = m => { console.error(`[refresh] ✗ ${m}; main is untouched`); process.exit(1); };

// The only files a change of date may touch.
const DATED = /^(f\/[a-z0-9-]+\/(index\.html|schedule\.ics)|sitemap\.xml|sitemap-lastmod\.json)$/;
const CHECKS = ['test-festival-pages', 'test-festival-faq', 'test-past-pages', 'test-safety-links', 'test-registry-text', 'test-sitemap-fingerprint'];

if (git('status', '--porcelain').trim()) refuse('the working tree has changes');

// main can move while the checks run; start over from the new main, twice.
for (let attempt = 1; attempt <= 3; attempt++) {
  if (PUSH) { git('fetch', '-q', 'origin', 'main'); git('reset', '-q', '--hard', 'origin/main'); }
  const step = (what, ...a) => { try { node(...a); } catch { refuse(what); } };
  step('the pages differ from the registry by more than the date', 'scripts/gen-festival-pages.mjs', '--check');
  step('the generator failed', 'scripts/gen-festival-pages.mjs');
  step('regenerating did not make the pages current', 'scripts/gen-festival-pages.mjs', '--check-strict');

  // --no-renames and -z: one status and one exact path per file.
  const changed = git('status', '--porcelain', '--no-renames', '-uall', '-z').split('\0').filter(Boolean);
  if (!changed.length) { console.log('[refresh] ✓ already current'); process.exit(0); }
  const odd = changed.filter(l => l.slice(0, 2) !== ' M' || !DATED.test(l.slice(3)));
  if (odd.length) refuse(`the date moved files it should not: ${odd.slice(0, 5).join(', ')}`);
  for (const c of CHECKS) step(`${c} failed on the refreshed pages`, `scripts/${c}.mjs`);
  console.log(`[refresh] ✓ ${changed.length} files, checks passed`);
  if (!PUSH) process.exit(0);

  const day = new Date().toISOString().slice(0, 10);
  git('add', '-u');
  git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
    'commit', '-q', '-m', `fix(pages): festival pages for ${day}`, '-m', 'Only the date moved: scripts/refresh-calendar-pages.mjs, run by the page-freshness workflow.');
  try { git('push', '-q', 'origin', 'HEAD:main'); console.log('[refresh] ✓ pushed to main'); process.exit(0); }
  catch (e) { console.error(`[refresh] push ${attempt} of 3 refused: ${String(e.stderr || e.message).trim()}`); }
}
refuse('main kept moving, or the push is not allowed');
