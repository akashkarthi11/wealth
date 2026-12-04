// Runs inside Docker (node:20-alpine) from scripts/relay-publish.sh. First-time publish of a local directory
// that has no prior relay push history (e.g. a brand-new repo) through the karthi-github-relay Vercel project.
// Calls prepare (safe to call even if the repo already has commits), then uploads every file under /repo as ONE
// commit on BRANCH. Never prints the secret.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const URL_ = process.env.RELAY_URL || 'https://app-dusky-kappa-29.vercel.app/api/relay';
const REPO = process.env.REPO; // owner/name
const BRANCH = process.env.BRANCH || 'claude-dev';
const secret = readFileSync('/sec/secret.txt', 'utf8').trim();
const message = readFileSync('/work/message.txt', 'utf8').trim();
const dry = process.argv[2] === 'dry';

const post = async (body, tries = 3) => {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + secret }, body: JSON.stringify({ repo: REPO, ...body }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error('relay ' + r.status + ': ' + (d.error || '')), { final: r.status < 500 });
      return d;
    } catch (e) { if (e.final || i >= tries) throw e; await new Promise(res => setTimeout(res, 1500 * i)); }
  }
};

function walk(dir, base = dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'target' || name === 'node_modules') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, base, out);
    else out.push(relative(base, p).split(sep).join('/'));
  }
  return out;
}

console.log('prepare', REPO);
const p = await post({ action: 'prepare' });
console.log('prepare result', JSON.stringify(p));

const files = walk('/repo');
console.log('branch', BRANCH, '| files to send:', files.length);
if (dry) { console.log(files.join('\n')); process.exit(0); }

const tree = [];
for (let i = 0; i < files.length; i += 8) {
  const batch = files.slice(i, i + 8);
  const { blobs } = await post({ action: 'blobs', files: batch.map(p => ({ path: p, content: readFileSync('/repo/' + p).toString('base64') })) });
  for (const p of batch) tree.push({ path: p, sha: blobs[p] });
  console.log('blobs', Math.min(i + 8, files.length) + '/' + files.length);
}
const r = await post({ action: 'commit', branch: BRANCH, message, tree });
console.log('COMMIT', r.commit, r.url);
