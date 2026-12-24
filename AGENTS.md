# Notes for coding agents

## With every change

- When a change adds, removes or changes something a user can see or do, update in the same commit:
  README.md (Features and Not there yet), the website (site/content/en: index.html, guide.md, start.md) and
  CHANGELOG.md, under `## Unreleased` (start that section if there is none).
- On the website, write a name that is on screen (a button, a menu, a tab) as `[[Name]]`, exactly as
  web/i18n/en.js has it. tests/docs.test.js checks that every such name still exists, and that the numbers in the
  README and on the website (styles, genres, patterns, scales, ways into a key, undo steps) are the program's own.
- Every text on screen goes into web/i18n/en.js, not into the code.
- The README's Install and First steps say the same as the website's Install & setup page (site/content/en/start.md):
  change both together.

## Building the plugin

- Never build the plugin on the user's computer (no `cmake --build`, no scripts/install-macos.sh): GitHub always
  builds it. The C++ tests run there too. `npm test`, the pictures and the website still run locally.
- A push to main, or a pull request, runs the Build workflow (.github/workflows/build.yml). Push only when the user
  has agreed to it. Watch the run to its end (`gh run watch <id> --exit-status`); if it fails, read
  `gh run view <id> --log-failed`.
- To try a build, take it from that run: `gh run download <id> -n Bullfinch-macOS-VST3`, unzip it with `ditto -x -k`
  and put Bullfinch.vst3 into ~/Library/Audio/Plug-Ins/VST3. Versions for everybody come from the Release workflow,
  below.

## Releasing a version

When asked to release Bullfinch or prepare a version, go through all of this before the Release workflow runs.
The workflow starts with `node scripts/release-check.mjs` and stops if the changelog, this list, the pictures or
the website are behind.

1. Raise the version in CMakeLists.txt. In CHANGELOG.md, rename `## Unreleased` to `## x.y.z` and read the section
   as a user would: what changed for them, in their words.
2. Compare README.md (Features, Not there yet) with everything that changed since the last release
   (`git log vA.B.C..HEAD`, `git diff --stat vA.B.C`): add what is new, remove what is gone.
3. Read the website (site/content/en: index.html, guide.md, start.md) against the same changes. The guide follows
   the window from top to bottom. Plain words for people who do not know music theory, and nothing the code does
   not do. Check every claim you add in the code.
4. Pictures: `node scripts/release-check.mjs` makes them again whenever the interface changed (about 20 seconds,
   needs Chrome; `python3 scripts/screenshots.py` alone does the same) and lists the ones that came out different.
   Look at each of those: the right state, nothing cut off. The others are byte for byte as before. A new feature
   that deserves a picture gets a step in the script's SESSIONS and a place on the website. The README shows
   site/img/app.png, so it stays current too.
5. `npm test`, and `node scripts/build-site.mjs`, which checks every link between the pages. Look at the built
   pages (`python3 -m http.server -d _site`), at least the ones that changed.
6. If ../chord-plugin/research/porownanie/konkurencja.md exists, add a snapshot for this version (its first section
   says how).
7. Write the version into .github/docs-checked-for. `node scripts/release-check.mjs` must say "Ready to release".
   Commit (`Version x.y.z`), push, run the Release workflow (`gh workflow run release.yml --ref main`).
8. The user signs the draft with `scripts/sign-release.sh`, which asks for the key's password (never enter it),
   and publishes it. The website deploys by itself on every push to main.
