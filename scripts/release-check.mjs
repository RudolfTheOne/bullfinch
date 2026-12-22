// Before a release: node scripts/release-check.mjs
//
// Checks that everything a user reads about the version in CMakeLists.txt has been brought up to date with it,
// and says what to do where it has not. The Release workflow runs it first, so a release cannot be built
// without it. What it checks:
//   - CHANGELOG.md has a section for this version, and no "Unreleased" one;
//   - .github/docs-checked-for names this version: someone went through AGENTS.md's release list for it;
//   - the website's pictures were made from the interface as it is (site/img/made-from.txt); if not, they are made
//     again here, and it lists the pictures that changed, to be looked at (on GitHub it only checks);
//   - the website builds, with every link between its pages leading somewhere.
// The tests (npm test) check the rest: names of buttons in the documentation, and its numbers.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), WEB = join(ROOT, 'web');
const read = p => readFileSync(join(ROOT, p), 'utf8');
const version = read('CMakeLists.txt').match(/project\(Bullfinch VERSION ([\d.]+)/)[1];
const problems = [];

// CHANGELOG
const log = read('CHANGELOG.md');
if (!new RegExp(`^## ${version.replace(/\./g, '\\.')}\\s*$`, 'm').test(log)) problems.push(`CHANGELOG.md has no "## ${version}" section: describe the version there (rename "## Unreleased").`);
if (/^## Unreleased/m.test(log)) problems.push('CHANGELOG.md still has an "## Unreleased" section: it becomes the version\'s section.');

// The release list of AGENTS.md
const checked = existsSync(join(ROOT, '.github/docs-checked-for')) ? read('.github/docs-checked-for').trim() : '';
if (checked !== version) problems.push(`.github/docs-checked-for says ${checked || 'nothing'}, not ${version}: go through "Releasing a version" in AGENTS.md, then write ${version} there.`);

// The pictures: the same fingerprint as scripts/screenshots.py
const files = [];
const walk = d => { for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
  const p = join(d, e.name);
  if (e.isDirectory()) { if (p !== join(WEB, 'test')) walk(p); } else if (!e.name.startsWith('.')) files.push(p);
} };
walk(WEB);
files.sort((a, b) => { const x = relative(WEB, a).split(sep).join('/'), y = relative(WEB, b).split(sep).join('/'); return x < y ? -1 : x > y ? 1 : 0; });
const h = createHash('sha256');
for (const p of files) { h.update(relative(WEB, p).split(sep).join('/') + '\0'); h.update(readFileSync(p)); h.update('\0'); }
// The interface changed since the pictures were made. Most changes do not show in them, so here, on a computer, they
// are simply made again: the same interface gives the same pictures, so git lists only those that really changed,
// and only those need a look. On GitHub (CI) nothing is made: the pictures must have come with the commit.
const notes = [];
const made = existsSync(join(ROOT, 'site/img/made-from.txt')) ? read('site/img/made-from.txt').split('\n')[0].trim() : '';
if (made !== h.digest('hex')) {
  if (process.env.CI) problems.push('The website\'s pictures were made from another version of the interface: run node scripts/release-check.mjs on a computer with Chrome, which makes them again, and commit site/img.');
  else {
    try {
      execFileSync('python3', [join(ROOT, 'scripts/screenshots.py')], { stdio: 'pipe' });
      const changed = execFileSync('git', ['status', '--porcelain', '--', 'site/img'], { cwd: ROOT, encoding: 'utf8' })
        .split('\n').map(l => l.slice(3)).filter(f => f.endsWith('.png'));
      notes.push(changed.length ? `The pictures were made again, and these changed; look at each before committing: ${changed.join(', ')}.`
        : 'The pictures were made again; none of them changed. Commit site/img/made-from.txt.');
    } catch (e) { problems.push('The pictures could not be made again (python3 scripts/screenshots.py, needs Chrome): ' + String(e.stderr || e.message).trim()); }
  }
}

// The website
const out = mkdtempSync(join(tmpdir(), 'bullfinch-site-'));
try { execFileSync(process.execPath, [join(ROOT, 'scripts/build-site.mjs'), out], { stdio: 'pipe' }); }
catch (e) { problems.push('The website does not build: ' + String(e.stderr || e.message).trim()); }
finally { rmSync(out, { recursive: true, force: true }); }

for (const n of notes) console.log(n);
if (problems.length) {
  console.error(`Not ready to release ${version}:\n` + problems.map(p => '  - ' + p).join('\n'));
  process.exit(1);
}
console.log(`Ready to release ${version}.`);
