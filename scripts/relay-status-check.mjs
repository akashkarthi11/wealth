import { readFileSync } from 'node:fs';
const URL_ = 'https://app-dusky-kappa-29.vercel.app/api/relay';
const secret = readFileSync('/sec/secret.txt', 'utf8').trim();
const repos = ['akashkarthi11/wealth-bff', 'akashkarthi11/wealth-bss', 'akashkarthi11/wealth-common', 'akashkarthi11/matbyus'];
for (const repo of repos) {
  const r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + secret }, body: JSON.stringify({ action: 'status', branch: 'development', repo }) });
  const d = await r.json().catch(() => ({}));
  console.log(repo, r.status, JSON.stringify(d));
}
