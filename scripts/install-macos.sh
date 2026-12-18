#!/bin/sh
# Builds the VST3, signs it for this computer only and installs it for the current user.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$HOME/Library/Audio/Plug-Ins/VST3"

"$ROOT/scripts/fetch-juce.sh"
cmake -S "$ROOT" -B "$ROOT/build" -DCMAKE_BUILD_TYPE=Release
cmake --build "$ROOT/build" --target Bullfinch_VST3 -j "$(sysctl -n hw.ncpu)"

mkdir -p "$DEST"
rm -rf "$DEST/Bullfinch.vst3"
cp -R "$ROOT/build/Bullfinch_artefacts/Release/VST3/Bullfinch.vst3" "$DEST/"
codesign --force --deep --sign - "$DEST/Bullfinch.vst3"
codesign --verify "$DEST/Bullfinch.vst3"
echo "Installed $DEST/Bullfinch.vst3"
