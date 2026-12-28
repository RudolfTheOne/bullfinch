
## Install

**macOS** 11 or newer on Apple silicon: unzip and move `Bullfinch.vst3` to `~/Library/Audio/Plug-Ins/VST3`
(in Finder: **Go → Go to Folder**). macOS blocks plugins downloaded with a browser that Apple has not checked,
and Bullfinch is not registered with Apple. To allow this one plugin, run in Terminal:

```sh
xattr -dr com.apple.quarantine ~/Library/Audio/Plug-Ins/VST3/Bullfinch.vst3
```

**Windows** 10 or newer, 64-bit: unzip and move `Bullfinch.vst3` to `C:\Program Files\Common Files\VST3`.
This version is built and tested automatically, but has been used in few DAWs so far. Please
[report](https://github.com/RudolfTheOne/bullfinch/issues) how it goes.

Then rescan plugins in your DAW. In Live: **Settings → Plug-Ins → Rescan**.
