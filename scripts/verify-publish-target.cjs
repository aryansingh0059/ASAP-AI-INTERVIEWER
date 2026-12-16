const { execFileSync } = require('child_process');

const ALLOWED_MAIN_REFS = new Set([
  'main',
  'origin/main',
  'refs/heads/main',
  'refs/remotes/origin/main',
]);
const EXPECTED_REPO = 'https://github.com/aryansingh0059/asap-ai-interviewer';

const fail = (msg) => {
  console.error(`[publish-guard] BLOCKED: ${msg}`);
  process.exit(1);
};

const normalizeRepoUrl = (url) =>
  String(url || '').trim().replace(/\.git$/i, '').replace(/\/+$/, '').toLowerCase();

const prVars = ['CHANGE_ID', 'CHANGE_BRANCH', 'CHANGE_TARGET']
  .map((k) => [k, String(process.env[k] || '').trim()])
  .filter(([, v]) => v.length > 0);
if (prVars.length > 0) {
  fail(`Pull request builds are not eligible for publishing (${prVars.map(([k, v]) => `${k}=${v}`).join(', ')}).`);
}

const branchEntries = [
  ['SCM_GIT_BRANCH', process.env.SCM_GIT_BRANCH],
  ['GIT_BRANCH', process.env.GIT_BRANCH],
  ['BRANCH_NAME', process.env.BRANCH_NAME],
]
  .map(([k, v]) => [k, String(v || '').trim()])
  .filter(([, v]) => v.length > 0);

if (branchEntries.length === 0) {
  fail('Missing SCM branch metadata (SCM_GIT_BRANCH, GIT_BRANCH, and BRANCH_NAME are all empty).');
}

const invalidBranch = branchEntries.find(([, v]) => !ALLOWED_MAIN_REFS.has(v));
if (invalidBranch) {
  fail(`Image publishing is restricted to verified main branch refs (rejected ${invalidBranch[0]}=${invalidBranch[1]}).`);
}

const uniqueRefs = [...new Set(branchEntries.map(([, v]) => v))];
const primaryBranch = uniqueRefs[0];

const originUrl = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
if (normalizeRepoUrl(originUrl) !== EXPECTED_REPO) {
  fail(`Unexpected origin remote URL: ${originUrl}`);
}

const scmUrl = String(process.env.SCM_GIT_URL || '').trim();
if (scmUrl && normalizeRepoUrl(scmUrl) !== EXPECTED_REPO) {
  fail(`Conflicting SCM_GIT_URL metadata: ${scmUrl}`);
}

const headSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim().toLowerCase();
if (!/^[0-9a-f]{40}$/.test(headSha)) {
  fail(`Invalid workspace HEAD revision: ${headSha}`);
}

for (const [k, raw] of [['GIT_SHA', process.env.GIT_SHA], ['SCM_GIT_COMMIT', process.env.SCM_GIT_COMMIT]]) {
  const val = String(raw || '').trim().toLowerCase();
  if (val && val !== headSha) {
    fail(`Conflicting commit metadata: ${k}=${val} does not match HEAD=${headSha}`);
  }
}

const lsOut = execFileSync('git', ['ls-remote', '--heads', 'origin', 'refs/heads/main'], { encoding: 'utf8' }).trim();
const match = lsOut.match(/^([0-9a-f]{40})\s+refs\/heads\/main$/i);
if (!match) {
  fail(`Unable to resolve unique refs/heads/main on origin (output: ${lsOut || 'empty'})`);
}
const remoteMainSha = match[1].toLowerCase();
if (headSha !== remoteMainSha) {
  fail(`Checked-out revision ${headSha} does not match trusted origin/main revision ${remoteMainSha}`);
}

console.log(`[publish-guard] Verified main publish target: branch=${primaryBranch} refs=${uniqueRefs.join(',')} commit=${headSha} remoteMain=${remoteMainSha} repo=${originUrl}`);
