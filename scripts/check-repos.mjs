// Checks that the 100 repositories listed in docs/build.md still exist on GitHub, and writes
// docs/repositories.json: each repository with its tier, install command and how this app uses it.
// Uses `git ls-remote`, which needs no GitHub token. Run: npm run check:repos
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = new URL('..', import.meta.url);
const build = readFileSync(new URL('docs/build.md', root), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const installed = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]);

// How the deployed app relates to each repository it does not install as a package.
const NOTES = {
  'honojs/hono': 'Replaced by the AppDeploy router (backend/index.ts); same routes and rules.',
  'cloudflare/workers-sdk': 'Replaced by AppDeploy hosting; the Cloudflare version is kept in git history (v0.5.0).',
  'honojs/middleware': 'Not needed: Zod validates every write route directly.',
  'twentyhq/twenty': 'Used through its REST API from backend/crm.ts when CRM_BASE_URL and CRM_API_KEY are set.',
  'anthropics/anthropic-sdk-typescript': 'Replaced by AppDeploy ai.generate (backend/ai.ts), so no API key is held by the app.',
  'mebjas/html5-qrcode': 'Used on the Scan page.',
  'zpao/qrcode.react': 'Used for the event QR stand.',
  'enesser/vCards-js': 'Hand-rolled vCard 3.0 builder in shared/connect.ts instead, as build.md allows.',
  'gitleaks/gitleaks': 'Run before every push (see docs/test-results.md).',
};

const rows = [];
for (const line of build.split('\n')) {
  const m = /^\| (\d+) \| \[([^\]]+)\]\([^)]+\) \| (Core|Add|Option) \| (.*?) \| (.*?) \| (.*?) \|$/.exec(line);
  if (m) rows.push({ n: Number(m[1]), repo: m[2], tier: m[3], what: m[4], fit: m[5], install: m[6] });
}

async function reachable(repo) {
  try {
    await run('git', ['ls-remote', '--exit-code', `https://github.com/${repo}.git`, 'HEAD'], {
      timeout: 30000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return true;
  } catch {
    return false;
  }
}

const results = [];
for (let i = 0; i < rows.length; i += 10) {
  const batch = rows.slice(i, i + 10);
  const ok = await Promise.all(batch.map((r) => reachable(r.repo)));
  batch.forEach((r, j) => {
    const packages = [...r.install.matchAll(/`npm i (?:-D )?([^`]+)`/g)].flatMap((x) => x[1].split(/\s+/));
    const inApp = packages.filter((p) => installed.has(p));
    results.push({
      ...r,
      reachable: ok[j],
      inThisApp: inApp.length ? `installed: ${inApp.join(', ')}` : NOTES[r.repo] ?? 'Not installed: optional or a later step (see tier).',
    });
  });
}

writeFileSync(new URL('docs/repositories.json', root), JSON.stringify(results, null, 2) + '\n');
const missing = results.filter((r) => !r.reachable);
for (const r of missing) console.log(`missing or unreachable: ${r.repo}`);
console.log(`${results.length - missing.length} of ${results.length} repositories reachable.`);
console.log(`${results.filter((r) => r.inThisApp.startsWith('installed')).length} are installed as packages in this app.`);
process.exit(missing.length || results.length !== 100 ? 1 : 0);
