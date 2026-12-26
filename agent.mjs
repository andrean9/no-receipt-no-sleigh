// NO RECEIPT, NO SLEIGH — deterministic receipt auditor.
// Runs inside a Fly Sprite; GitHub access goes through the Sprites
// connector gateway, so no token ever lives in the sprite.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

export const GATEWAY = process.env.GITHUB_GATEWAY ||
  'http://sprite.internal/v1/gateway/github/IDeg9l81tBAXKVODAUW3dw';

export function verdict(receipt) {
  const missing = [];
  if (!receipt.commit_openable) missing.push('commit not openable');
  if (!receipt.ci_green) missing.push('CI not green');
  if (!receipt.demo_live) missing.push('demo not live');
  return missing.length
    ? { verdict: 'COAL', reason: 'Missing receipt: ' + missing.join(', ') }
    : { verdict: 'PATCH_KNITTED', reason: 'Commit openable, CI green, demo live.' };
}

export function hashEntry(entry) {
  const { entry_hash, ...rest } = entry;
  return createHash('sha256').update(JSON.stringify(rest)).digest('hex');
}

export async function appendEntry(logPath, fields) {
  let log;
  try { log = JSON.parse(await readFile(logPath, 'utf8')); }
  catch { log = { project: 'NO RECEIPT, NO SLEIGH', entries: [] }; }
  const prev = log.entries.at(-1);
  const entry = {
    entry_id: 'd1-e' + String(log.entries.length + 1).padStart(3, '0'),
    timestamp_utc: new Date().toISOString(),
    ...fields,
    prev_hash: prev ? prev.entry_hash : 'GENESIS',
  };
  entry.entry_hash = hashEntry(entry);
  log.entries.push(entry);
  const checks = log.entries.filter(e => e.kind === 'claim_check');
  log.cover_numbers = {
    claims_checked: checks.length,
    patches_knitted: checks.filter(e => e.claim_check.verdict === 'PATCH_KNITTED').length,
    coal: checks.filter(e => e.claim_check.verdict === 'COAL').length,
    unverified_claims: 0,
  };
  await writeFile(logPath, JSON.stringify(log, null, 2) + '\n');
  return entry;
}

async function gh(path) {
  const r = await fetch(GATEWAY + path, { headers: { accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error('gateway ' + r.status + ' ' + path);
  return r.json();
}

// Check one claim: a repo whose latest commit is said to be "done".
export async function checkClaim({ owner, repo, demoUrl }) {
  const commits = await gh(`/repos/${owner}/${repo}/commits?per_page=1`);
  const sha = commits[0]?.sha;
  let ciGreen = false, ciUrl = null;
  if (sha) {
    const runs = await gh(`/repos/${owner}/${repo}/actions/runs?head_sha=${sha}&per_page=5`);
    const done = (runs.workflow_runs || []).filter(r => r.status === 'completed');
    ciGreen = done.length > 0 && done.every(r => r.conclusion === 'success');
    ciUrl = done[0]?.html_url || null;
  }
  let demoLive = false;
  if (demoUrl) {
    try { demoLive = (await fetch(demoUrl, { method: 'GET' })).ok; } catch { demoLive = false; }
  }
  const receipt = {
    commit_openable: Boolean(sha),
    commit_url: sha ? `https://github.com/${owner}/${repo}/commit/${sha}` : null,
    ci_green: ciGreen, ci_url: ciUrl,
    demo_live: demoLive, demo_url: demoUrl || null,
  };
  return { claim_source: `https://github.com/${owner}/${repo}`, receipt, ...verdict(receipt) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [owner, repo, demoUrl] = process.argv.slice(2);
  const result = await checkClaim({ owner, repo, demoUrl });
  const entry = await appendEntry(new URL('./public/log.json', import.meta.url).pathname,
    { kind: 'claim_check', claim_check: result });
  console.log(JSON.stringify(entry, null, 2));
}
