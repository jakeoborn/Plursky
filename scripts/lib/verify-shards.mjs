// Runs scripts/verify.mjs in parallel parts without losing a check.
//
// verify.mjs is one long list of gates, and one after another they took 73 to
// 100 minutes on CI (2026-12-24). With VERIFY_SHARD="k/n" it still walks the
// whole list, but starts only the child gates that belong to part k. The quick
// checks written inside verify.mjs itself run in every part.
//
// Nobody lists which gate runs where. Every gate verify.mjs starts goes through
// shardedExec, which hands each one to exactly one part, so a new gate is
// covered the moment it is added to verify.mjs. verify-weights.json only
// balances the parts: a gate missing from it still runs, on the lightest part.
//
// Each part that passes writes a receipt (VERIFY_RECEIPT) of the gates it saw
// and the gates it ran. checkReceipts, run by sanity.yml's last job, fails
// unless every gate every part saw was run by exactly one part.

// Heaviest first onto the lightest part. Returns one array of items per part.
export function partition(items, n, weight = () => 1) {
  const parts = Array.from({ length: n }, () => ({ load: 0, items: [] }));
  const order = items.map((item, i) => ({ item, i, w: weight(item) })).sort((a, b) => b.w - a.w || a.i - b.i);
  for (const { item, w } of order) {
    const p = parts.reduce((a, b) => (b.load < a.load ? b : a));
    p.items.push(item); p.load += w;
  }
  return parts.map(p => p.items);
}

// "3/10" → { k: 3, n: 10 }. Anything malformed throws: a typo must not run nothing.
export function parsePart(s) {
  const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(s);
  if (!m || +m[1] > +m[2]) throw new Error(`"${s}" is not a part like 3/10`);
  return { k: +m[1], n: +m[2] };
}

// A gate is a Node child process running one of our scripts. Everything else
// (git, the python probe) is plumbing for an inline check and always runs.
const gateKey = (cmd, args) =>
  (cmd === process.execPath || cmd === "node") && /^scripts\//.test(args?.[0] || "") ? args.join(" ") : null;

const DEFAULT_WEIGHT = 3;

export function shardedExec(exec, { shard, weights = {}, log = console.log, now = Date.now } = {}) {
  const part = shard ? parsePart(shard) : null;
  const seen = [], ran = [];
  const owner = new Map(), load = Array(part ? part.n : 1).fill(0);
  if (part) {
    partition(Object.keys(weights), part.n, k => weights[k]).forEach((keys, i) => {
      for (const k of keys) { owner.set(k, i + 1); load[i] += weights[k]; }
    });
  }
  const run = (cmd, args, opts) => {
    const key = gateKey(cmd, args);
    if (!key) return exec(cmd, args, opts);
    seen.push(key);
    if (part) {
      // Not weighed yet: the lightest part. Every part walks the same list in
      // the same order, so they all reach the same answer.
      if (!owner.has(key)) {
        const i = load.indexOf(Math.min(...load));
        owner.set(key, i + 1); load[i] += DEFAULT_WEIGHT;
      }
      if (owner.get(key) !== part.k) {
        log(`  – ${key}: runs in part ${owner.get(key)} of ${part.n}`);
        return "";
      }
    }
    const t = now();
    const out = exec(cmd, args, opts);
    ran.push({ key, seconds: Math.round((now() - t) / 1000) });
    return out;
  };
  run.receipt = () => ({ shard: part ? `${part.k}/${part.n}` : "1/1", seen, ran });
  return run;
}

// Problems with a set of receipts; empty means every gate ran exactly once.
export function checkReceipts(receipts, n) {
  const problems = [];
  const want = Array.from({ length: n }, (_, i) => `${i + 1}/${n}`);
  for (const s of want) {
    const c = receipts.filter(r => r.shard === s).length;
    if (c !== 1) problems.push(`part ${s} left ${c} receipts (want 1)`);
  }
  for (const r of receipts) if (!want.includes(r.shard)) problems.push(`unexpected receipt from part ${r.shard}`);
  if (problems.length) return problems;
  const list = receipts[0].seen;
  if (!list.length) problems.push("no gates were seen at all");
  for (const r of receipts) {
    if (JSON.stringify(r.seen) !== JSON.stringify(list)) problems.push(`part ${r.shard} walked a different list of gates than part ${receipts[0].shard}`);
  }
  const count = (keys) => keys.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());
  const seen = count(list), ran = count(receipts.flatMap(r => r.ran.map(x => x.key)));
  for (const [k, c] of seen) if ((ran.get(k) || 0) !== c) problems.push(`${k} ran ${ran.get(k) || 0} time(s), want ${c}`);
  for (const k of ran.keys()) if (!seen.has(k)) problems.push(`${k} ran but is not on the list`);
  return problems;
}
