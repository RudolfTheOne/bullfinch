<img src="assets/icon-128.png" alt="" width="96" align="right">

# Bullfinch

A chord progression plugin that suggests what could come next, tells you why, and plays it in time with
your DAW.

![Bullfinch with a verse in A minor and replacements for the selected chord](docs/screenshot.png)

> **Early development.** Bullfinch is a VST3 for macOS and Windows, tried out so far in Ableton Live 12 on a
> Mac. The Windows version is built and tested automatically but has not been used in a DAW yet, so
> [reports](https://github.com/RudolfTheOne/bullfinch/issues) are welcome.

## Features

- **Suggestions with reasons.** Every suggestion is a concrete voicing, rated against the chords around
  it, the key, the place in the phrase and the typical progressions of 69 styles. Point at one to hear it.
- **A map of the progression.** Left to right is time, front to back is dark to bright, height is tension.
- **Six scales.** Major, minor, Lydian, Mixolydian, Dorian and Phrygian. Point at one to hear the move it is known
  by; choose it, and only the chords that do not fit change.
- **Songs made of sections.** Each section can have its own key, with ready paths between keys: pivot
  chord, common tone, mode mixture, chromatic mediant, dominant or ii–V.
- **Playing patterns.** Held chords, rhythms, arpeggios and two-handed patterns, sorted from calm to busy
  and played on your own chords with their voice leading intact. A chord can have a pattern of its own.
- **In time with your DAW.** Loop one section or play the whole song. It keeps playing when the plugin
  window is closed.
- **MIDI clips.** Drag a section or the whole song onto a track, or route the notes live to another
  instrument.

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

1. Load Bullfinch on a MIDI track. The first time it opens with an example song, later with the
   song you worked on last. It joins in with your DAW after your first change.
2. Click a chord to see what could replace it, or **+ chord** to continue the section.
3. Press play in your DAW. The section on the stage loops in time.
4. Switch from **Chord progression** to **Playing patterns** and choose how the section, or one of its chords,
   is played. The same choice for a selected chord is under the stage.
5. Drag the clip in the top right corner onto a MIDI track to keep the result.
6. Open the **Song map** when one section is not enough. The clip of the whole song is there too.

To play another instrument live, set that track's **MIDI From** to the Bullfinch track, pick **Bullfinch**
(not Post FX) in the menu below it and set **Monitor** to **In**. Then switch Bullfinch from **Piano + MIDI**
to **MIDI only**, or you will hear both.

A MIDI keyboard on the Bullfinch track plays chords for you: the left hand, below middle C, chooses the chord by its
root, and the seven white keys from middle C up change how it sounds. **🎹 MIDI** at the bottom right shows what each
key plays; switch it to **Plain keyboard** to play a melody over the chords instead. Either way the keyboard plays
wherever the chords play: on the built-in piano, or with **MIDI only** on the other track. Chords from the keyboard
are sent as MIDI too, so the other track can record them.

The last chord you play is offered first among the suggestions, marked 🎹; nothing goes into the song by itself.
With a chord selected, the played one stands in its place on the stage: **Enter** or a click on it keeps it,
**Esc** or a click elsewhere leaves the selected chord as it was. While it waits, the right hand alone changes it.

## Development

The interface is plain HTML, CSS and JavaScript with no dependencies and no build step. It also runs in a
browser, with a WebAudio piano in place of the plugin:

```sh
python3 scripts/serve.py      # http://127.0.0.1:8765
```

### Code

| Folder | Contents |
| --- | --- |
| `web/engine` | Music theory: suggestions, example songs, playing patterns, tension, brightness, voice leading, modulation. No DOM, no audio. |
| `web/ui` | The interface, drawn as SVG. |
| `web/audio` | The connection to whatever plays the notes; `host.js` describes it. |
| `src` | The JUCE plugin: transport, MIDI, piano, saved state. It knows notes, not chords. |
| `tests` | Tests for the engine (Node) and the plugin (C++). |

New playing patterns are easy to add: `web/engine/data/patterns-library.js` describes both ways to write them,
as a grid of text or as notes with free timing and loudness. Please add only patterns you made yourself or took
from a source whose license allows it, and name that source.
Patterns for your own use need no change here: under **Playing patterns → My patterns**, open the folder and put
JSON files in the same format there. They stay on your computer.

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

1. Raise the version in `CMakeLists.txt` and describe it in `CHANGELOG.md`.
2. Run the **Release** workflow on GitHub. It builds and tests both platforms and leaves a draft release.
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

## License

[GNU AGPL v3](LICENSE). Bullfinch uses [JUCE](https://juce.com) under the same license.

Some playing patterns come from other open projects:

- Piano figures from nineteenth-century songs: [OpenScore Lieder Corpus](https://github.com/OpenScore/Lieder),
  CC0.
- Jazz, Latin and rock chord rhythms: [Impro-Visor](https://github.com/Impro-Visor/Impro-Visor), copyright
  Robert Keller and Harvey Mudd College, GNU GPL version 2 or later.
