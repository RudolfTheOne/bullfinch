# Bullfinch

A chord progression plugin that suggests what could come next, tells you why, and plays it in time with
your DAW.

![Bullfinch with a verse in A minor and replacements for the selected chord](docs/screenshot.png)

> **Early development.** Bullfinch runs on Apple silicon Macs and is tried out in Ableton Live 12. There
> are no downloads yet, so you need to build it yourself. Windows is not supported yet.

## Features

- **Suggestions with reasons.** Every suggestion is a concrete voicing, rated against the chords around
  it, the key, the place in the phrase and the genre. Point at one to hear it.
- **A map of the progression.** Left to right is time, front to back is dark to bright, height is tension.
- **Songs made of sections.** Each section can have its own key, with ready paths between keys: pivot
  chord, common tone, mode mixture, chromatic mediant, dominant or ii–V.
- **In time with your DAW.** Loop one section or play the whole song. It keeps playing when the plugin
  window is closed.
- **MIDI clips.** Drag a section or the whole song onto a track, or route the notes live to another
  instrument.

## Install

You need macOS 11 or newer, Git, [CMake](https://cmake.org) 3.22 or newer and the Xcode command line tools
(`xcode-select --install`).

```sh
git clone https://github.com/RudolfTheOne/bullfinch.git
cd bullfinch
scripts/install-macos.sh
```

The script downloads [JUCE](https://juce.com) at a pinned commit, builds the VST3 and copies it to
`~/Library/Audio/Plug-Ins/VST3`. In Live, open **Settings → Plug-Ins** and click **Rescan**.

## First steps

1. Load Bullfinch on a MIDI track. It opens with an example song.
2. Click a chord to see what could replace it, or **+ chord** to continue the section.
3. Press play in your DAW. The section on the stage loops in time.
4. Drag the clip on a section's card onto a MIDI track to keep the chords.

To play another instrument live, set that track's **MIDI From** to the Bullfinch track, pick **Bullfinch**
in the menu below it and set **Monitor** to **In**. Then turn off **Piano** in Bullfinch, or you will hear
both.

## Development

The interface is plain HTML, CSS and JavaScript with no dependencies and no build step. It also runs in a
browser, with a WebAudio piano in place of the plugin:

```sh
python3 scripts/serve.py      # http://127.0.0.1:8765
```

### Code

| Folder | Contents |
| --- | --- |
| `web/engine` | Music theory: suggestions, example songs, tension, brightness, voice leading, modulation. No DOM, no audio. |
| `web/ui` | The interface, drawn as SVG. |
| `web/audio` | The connection to whatever plays the notes; `host.js` describes it. |
| `src` | The JUCE plugin: transport, MIDI, piano, saved state. It knows notes, not chords. |
| `tests` | Tests for the engine (Node) and the plugin (C++). |

All music theory lives in JavaScript. The plugin receives finished notes and stores them with the project,
so it keeps playing when its window is closed.

### Tests

```sh
npm test                                   # engine; needs Node 18 or newer, installs nothing
cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build && ctest --test-dir build
```

The `editor` test opens a window, so it needs a desktop session. Opening
`http://127.0.0.1:8765/?selftest=1&fresh=1` runs a smoke test of the interface in the browser.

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
