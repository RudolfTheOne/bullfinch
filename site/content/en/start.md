# Install & setup

Bullfinch is a VST3 plugin. It works in DAWs that load VST3 plugins, such as Ableton Live, Bitwig Studio,
Cubase, Studio One, Reaper, FL Studio and Cakewalk. Logic Pro and GarageBand load only Audio Units, which
Bullfinch does not have yet.

> Want to look around first? [The browser demo]({{base}}app/) is Bullfinch with one section and its two sounds in
> place of your DAW.

## Install on macOS

You need macOS 11 or newer on a Mac with Apple silicon (M1 or later).

1. [Download Bullfinch for macOS](https://github.com/RudolfTheOne/bullfinch/releases/latest) and unzip it.
2. In Finder choose **Go → Go to Folder**, type `~/Library/Audio/Plug-Ins/VST3` and move `Bullfinch.vst3` there.
3. macOS blocks plugins from the internet that Apple has not checked, and Bullfinch is not registered with Apple
   yet. To allow this one plugin, open **Terminal** and run:

```sh
xattr -dr com.apple.quarantine ~/Library/Audio/Plug-Ins/VST3/Bullfinch.vst3
```

4. Rescan plugins in your DAW. In Live: **Settings → Plug-Ins → Rescan**.

## Install on Windows

You need Windows 10 or newer, 64-bit.

1. [Download Bullfinch for Windows](https://github.com/RudolfTheOne/bullfinch/releases/latest) and unzip it.
2. Move `Bullfinch.vst3` to `C:\Program Files\Common Files\VST3`.
3. Rescan plugins in your DAW.

## Your first progression

1. **Load Bullfinch on a MIDI track** (in Live: drag it from **Plug-Ins** onto an empty MIDI track). The first time,
   it opens with an example song.
2. **Click + chord** to continue the section, or **click a chord** to see what could replace it. Point at a
   suggestion to hear it; click to use it.
3. **Press play in your DAW.** The section on the stage loops in time with it. Bullfinch joins in after your first
   change.
4. **Choose a style** at the top. The suggestions and the playing patterns follow it, and [[Example in this genre]]
   writes a whole song in it to start from.
5. **Switch to Playing patterns** and choose how the section is played.
6. **Drag the clip** at the top right onto a MIDI track to keep the result. The [[Song map]] has the clip of the
   whole song.

Then read [how Bullfinch works](guide.html) for everything else.

## Playing another instrument

Bullfinch plays its own [[Piano]] or [[Warm keys]], and sends the same notes as MIDI. To hear them on a synth or a sampler of
your own in Live:

1. On the instrument's track, set **MIDI From** to the Bullfinch track.
2. In the menu below it, choose **Bullfinch** (not *Post FX*).
3. Set **Monitor** to **In**.
4. In Bullfinch, switch [[🔊 Piano]] to [[🔇 MIDI only]], or you will hear both.

Other DAWs do the same by routing the MIDI output of the Bullfinch track to another track.

## A MIDI keyboard

Arm the Bullfinch track (or let your DAW send it your keyboard) and play: the keys open at the bottom of the window.
Below middle C, one key plays a whole chord; the white keys above change how it sounds. See
[Playing with a MIDI keyboard](guide.html#playing-with-a-midi-keyboard).

## Updates

[[More]] → [[Check for updates]] looks for a newer version. On macOS a second click installs it, and it is in use after
you restart your DAW; on Windows it opens the download page. Bullfinch never goes online on its own, and it
installs only versions signed with the project's key.

## Something wrong?

Bullfinch is young, and every report helps. [Open an issue](https://github.com/RudolfTheOne/bullfinch/issues) and
say which DAW and system you use.
