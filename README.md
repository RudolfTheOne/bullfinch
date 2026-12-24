<img src="assets/icon-128.png" alt="" width="96" align="right">

# Bullfinch

A free chord progression plugin that suggests what could come next, tells you why, and voices every chord
smoothly, in time with your DAW. No music theory needed: point at a chord and listen.

**[Website](https://rudolftheone.github.io/bullfinch/)** ·
**[Try it in your browser](https://rudolftheone.github.io/bullfinch/app/)** ·
[How it works](https://rudolftheone.github.io/bullfinch/guide.html) ·
[Download](https://github.com/RudolfTheOne/bullfinch/releases/latest)

![Bullfinch with a verse in A minor and replacements for the selected chord](site/img/app.png)

> **Early development.** Bullfinch is a VST3 for macOS and Windows, tried out mostly in Ableton Live on a Mac.
> The Windows version is built and tested automatically but has seen fewer DAWs, so
> [reports](https://github.com/RudolfTheOne/bullfinch/issues) are welcome.

## Features

This list is the reference for what Bullfinch does: the website and comparisons with other tools point here.
Keep it true with every release (see [Making a release](#making-a-release)).

- **Suggestions with reasons.** Every suggestion is a concrete voicing, rated against the chords around
  it, the key, the place in the phrase and the typical progressions of 69 styles in 14 genres. Each says in one
  sentence why it fits. Point at one to hear it in place; ▶ plays it between its neighbours.
- **A twist.** Besides the natural ways on, one chord from outside the key, marked ✨, also in cautious styles.
- **More than the best few.** Every chord of the key in a palette (grid or circle of fifths), more suggestions
  grouped by kind (in the key, suspended, borrowed, secondary dominants, chromatic), or any chord typed by name.
- **A map of the progression.** Left to right is time, front to back is dark to bright, height is tension. Marks
  show dramatic tension, suspended and diminished chords, notes outside the key, the bass note and the common
  tones between chords; a label says how the section ends. A piano roll under it shows the voice leading;
  adding or changing a chord never changes the notes of the chords before it, and **Smooth the voices** chooses the
  notes of a whole section again.
- **Six scales.** Major, minor, Lydian, Mixolydian, Dorian and Phrygian. Point at one to hear the move it is known
  by; choose it, and only the chords that do not fit change.
- **Songs made of sections.** Intro, verse, pre-chorus, chorus, bridge, breakdown and outro, each looping on its
  own, with repeats and a song map. Each section can have its own key, chosen by what it
  should do (lift, brighten, darken, surprise) and led into by chords that Bullfinch picks, or by one of seven ways:
  direct, pivot chord, common tone, mode mixture, chromatic mediant, dominant or ii–V.
- **Editing by hand.** Drag chords to reorder or copy them, set lengths from a quarter note to four bars, choose a
  texture (simple, warm with sevenths and ninths, or ethereal) for a section or a chord. Drag a note in the piano
  roll to rearrange a chord: it goes only where it fits the chord, and your arrangement stays when the chords around
  it change. 120 steps of undo.
- **Playing patterns.** Held chords, rhythms, arpeggios and two-handed patterns, sorted from calm to busy
  and played on your own chords with their voice leading intact. A chord can have a pattern of its own, and
  patterns of your own can be added from a folder.
- **A MIDI keyboard as a chord assistant.** The left hand chooses the chord, the right hand how it sounds (simple,
  rich, sus, darker or brighter, tension, bass), with **Stay in key** for no wrong notes, or a plain keyboard.
  Every chord played is offered as a suggestion, and can be tried in place of the selected one.
- **In time with your DAW.** Loop one section or play the whole song. It keeps playing when the plugin
  window is closed, and the song is saved with the project.
- **MIDI clips.** Drag a section or the whole song onto a track, or route the notes live to another
  instrument.
- **Two built-in sounds.** A recorded grand piano, and warm keys: a soft synthesizer that lasts as long as a chord
  does. Or MIDI only, for your own instruments.
- **A demo in the browser**, on [the website](https://rudolftheone.github.io/bullfinch/): one section, with both
  sounds.

Not there yet: Audio Unit, CLAP and AAX versions (so no Logic Pro), Intel Macs, other scales (Locrian, harmonic or
melodic minor, pentatonic, your own), time signatures other than 4/4, sections longer than 16 bars, rests,
moving the bass by hand, adding notes from outside a chord, recognising chords from audio or MIDI,
melody and lyrics, drums and bass lines, and hosting other plugins.

## Install

Download the newest version from [Releases](https://github.com/RudolfTheOne/bullfinch/releases/latest) and unzip
it.

**macOS** 11 or newer on Apple silicon: move `Bullfinch.vst3` to `~/Library/Audio/Plug-Ins/VST3` (in Finder:
**Go → Go to Folder**). macOS blocks plugins downloaded with a browser that Apple has not checked, and Bullfinch
is not registered with Apple. To allow this one plugin, run in Terminal:

```sh
xattr -dr com.apple.quarantine ~/Library/Audio/Plug-Ins/VST3/Bullfinch.vst3
```

**Windows** 10 or newer, 64-bit: move `Bullfinch.vst3` to `C:\Program Files\Common Files\VST3`.

Then rescan plugins in your DAW. In Live: **Settings → Plug-Ins → Rescan**.

### Updates

**More → Check for updates** looks for a newer release. On macOS a second click installs it, and it is in use
after you restart the DAW; on Windows it opens the download page. Bullfinch never goes online on its own, and
it installs only releases signed with the project's key.

## First steps

1. Load Bullfinch on a MIDI track. The first time it opens with an example song, later with the song you worked on
   last. It joins in with your DAW after your first change.
2. Click **+ chord** to continue the section, or click a chord to see what could replace it. Point at a suggestion
   to hear it; click to use it.
3. Press play in your DAW. The section on the stage loops in time.
4. Choose a style at the top: the suggestions and the playing patterns follow it, and **🎲 Example in this genre**
   writes a whole song in it to start from.
5. Switch from **Chord progression** to **Playing patterns** and choose how the section, or one of its chords, is
   played.
6. Drag the clip in the top right corner onto a MIDI track to keep the result. The **Song map** has the clip of the
   whole song.

To play another instrument live, set that track's **MIDI From** to the Bullfinch track, pick **Bullfinch**
(not Post FX) in the menu below it and set **Monitor** to **In**. Then switch Bullfinch from **Piano** or
**Warm keys** to **MIDI only**, or you will hear both.

A MIDI keyboard on the Bullfinch track plays chords for you: the left hand, below middle C, chooses the chord, and
the seven white keys from middle C up change how it sounds. **🎹 MIDI** at the bottom right shows what each key
plays. Every chord you play is offered as a suggestion; nothing goes into the song by itself.

Everything else, from the stage to key changes, is in [How it works](https://rudolftheone.github.io/bullfinch/guide.html)
on the website, with pictures.

## Development

The interface is plain HTML, CSS and JavaScript with no dependencies and no build step. It also runs in a
browser, with WebAudio in place of the plugin:

```sh
python3 scripts/serve.py      # http://127.0.0.1:8765
```

### Code

| Folder | Contents |
| --- | --- |
| `web/engine` | Music theory: suggestions, example songs, playing patterns, tension, brightness, voice leading, modulation. No DOM, no audio. |
| `web/ui` | The interface, drawn as SVG. |
| `web/audio` | The connection to whatever plays the notes; `host.js` describes it. |
| `web/sounds` | The recordings behind the two built-in sounds, for the plugin and the browser alike. Made by `scripts/make-sounds.mjs`. |
| `web/i18n` | Every word on screen, one file per language. `en.js` is the reference. |
| `site` | The website: pages in `site/content/<language>/`, built by `node scripts/build-site.mjs` into `_site/`, with Bullfinch itself under `app/`. |
| `src` | The JUCE plugin: transport, MIDI, the built-in sounds, saved state. It knows notes, not chords. |
| `tests` | Tests for the engine (Node) and the plugin (C++). |

New playing patterns are easy to add: `web/engine/data/patterns-library.js` describes both ways to write them,
as a grid of text or as notes with free timing and loudness. Please add only patterns you made yourself or took
from a source whose license allows it, and name that source.
Patterns for your own use need no change here: under **Playing patterns → My patterns**, open the folder and put
JSON files in the same format there. They stay on your computer.

Translations are welcome too. Copy `web/i18n/en.js` to a file named after the language (`pl.js`, `de.js`…),
translate the texts and add the file to `LANGUAGES` in `web/i18n/strings.js`; the language menu appears under
**More** by itself. A text you leave out stays in English, so a translation can grow bit by bit. The names of
styles, patterns and themes can be translated under `style.<id>`, `pattern.<id>`, `patternGroup.<id>`,
`family.<id>` and `theme.<id>`. `strings.js` explains how a language with more number forms writes them, and
`npm test` checks that a translation keeps each text's `{params}`. The website translates the same way: copy
`site/content/en` to a folder named after the language.

All music theory lives in JavaScript. The plugin receives finished notes and stores them with the project,
so it keeps playing when its window is closed.

### Build

You need Git, [CMake](https://cmake.org) 3.22 or newer and a C++ compiler. The scripts fetch
[JUCE](https://juce.com) and the other dependencies at pinned versions, build the VST3 and install it.

**macOS**, with the Xcode command line tools (`xcode-select --install`):

```sh
git clone https://github.com/RudolfTheOne/bullfinch.git
cd bullfinch
scripts/install-macos.sh
```

**Windows**, with Visual Studio 2022 (Desktop development with C++), in PowerShell run as administrator:

```powershell
git clone https://github.com/RudolfTheOne/bullfinch.git
cd bullfinch
powershell -ExecutionPolicy Bypass -File scripts/install-windows.ps1
```

### Tests

```sh
npm test                                   # engine; needs Node 18 or newer, installs nothing
cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build && ctest --test-dir build
```

The `updater` test runs a small web server on your computer. The `editor` test opens a window, so it needs a desktop session. Opening
`http://127.0.0.1:8765/?selftest=1&fresh=1` runs a smoke test of the interface in the browser.

### Making a release

"Releasing a version" in [AGENTS.md](AGENTS.md) is the whole list, for people and coding agents alike: the
changelog, [Features](#features) and what is not there yet, the website and its pictures
(`python3 scripts/screenshots.py`). In short:

1. Raise the version in `CMakeLists.txt`, describe it in `CHANGELOG.md`, bring the README and the website up to date,
   make the pictures again and write the version into `.github/docs-checked-for`.
   `node scripts/release-check.mjs` says what is still missing.
2. Run the **Release** workflow on GitHub. It runs that check, builds and tests both platforms and leaves a draft
   release.
3. Run `scripts/sign-release.sh` on the computer that has the private key. The key is never in this repository
   or on GitHub.
4. Publish the draft.

## Models behind the engine

- Chord distance and attraction: Lerdahl, *Tonal Pitch Space* (2001); Lerdahl & Krumhansl, *Music
  Perception* 24(4), 2007.
- Roughness: Sethares, *JASA* 94(3), 1993.
- Tonal stability: the Krumhansl–Kessler key profiles.
- Brightness is checked against listener ratings from Lahdelma & Eerola, *i-Perception* 7(3), 2016.

## Contributing

Bug reports and ideas are welcome in the [issues](https://github.com/RudolfTheOne/bullfinch/issues). For a
code change, please run the tests first and add one for what you changed. The engine tests describe musical
cases in plain chord names, so they are a good place to show a suggestion that sounds wrong.

## Buy the author a coffee

Bullfinch is free and will stay free. If it helps you write music, you can
[buy the author a coffee on Ko-fi](https://ko-fi.com/rudolftheone). Telling a friend, or reporting a problem, helps
just as much.

## License

[GNU AGPL v3](LICENSE). Bullfinch uses [JUCE](https://juce.com) under the same license.

Some playing patterns come from other open projects:

- Piano figures from nineteenth-century songs: [OpenScore Lieder Corpus](https://github.com/OpenScore/Lieder),
  CC0.
- Jazz, Latin and rock chord rhythms: [Impro-Visor](https://github.com/Impro-Visor/Impro-Visor), copyright
  Robert Keller and Harvey Mudd College, GNU GPL version 2 or later.

The piano sound is made from the [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano) by
Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The recordings were changed: two velocity
layers chosen, trimmed, shortened, matched in timing and loudness, and compressed. The warm keys are Bullfinch's own
(`scripts/make-sounds.mjs`).
