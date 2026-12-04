// Runs inside Docker from scripts/relay-clone.sh. A full, read-only first pull of a repository OTHER than GITHUB_REPO
// through the karthi-github-relay - e.g. akashkarthi11/wealth-bff or akashkarthi11/wealth-bss, which are not branches
// of the wealth repo and need their own clone, not relay-pull.sh's base/compare diff.
//
// Requires GITHUB_RELAY_REPOS on the relay's Vercel project to list the target repo - otherwise the relay answers 403
// "That repository cannot be reached through the relay." (owner's request 2026-11-25: "change it i need all").
//
// Writes every file on the branch to /out/files, plus /out/meta.json (sha, message, file count). Never prints the secret.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

const URL_ = process.env.RELAY_URL || 'https://app-dusky-kappa-29.vercel.app/api/relay';
const REPO = process.env.REPO, BRANCH = process.env.BRANCH || 'main';
const secret = readFileSync('/sec/secret.txt', 'utf8').trim();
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

if (!REPO) { console.error('REPO env var is required, e.g. akashkarthi11/wealth-bff'); process.exit(1); }

const head = await post({ action: 'status', branch: BRANCH });
console.log(REPO + '@' + BRANCH + ' is at ' + head.sha.slice(0, 7) + ' — ' + head.message + ' (' + head.date + ')');

const t = await post({ action: 'tree', branch: BRANCH });
if (t.truncated) console.log('WARNING: this is a very large tree; the relay only listed the first batch.');
console.log('tree has', t.files.length, 'file(s)');

for (let i = 0; i < t.files.length; i += 10) {
  const batch = t.files.slice(i, i + 10);
  const { files } = await post({ action: 'get', files: batch.map(f => ({ path: f.path, sha: f.sha })) });
  for (const f of files) { mkdirSync(dirname('/out/files/' + f.path), { recursive: true }); writeFileSync('/out/files/' + f.path, Buffer.from(f.content, 'base64')); }
  console.log('files', Math.min(i + 10, t.files.length) + '/' + t.files.length);
}
writeFileSync('/out/meta.json', JSON.stringify({ repo: REPO, branch: BRANCH, sha: head.sha, message: head.message, files: t.files.length }));
console.log('CLONED', t.files.length, 'files from', REPO + '@' + BRANCH, 'at', head.sha.slice(0, 7));
