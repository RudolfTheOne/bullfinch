#!/bin/sh
# Fetches JUCE at the exact commit that CMakeLists.txt expects.
set -eu
COMMIT=ae9ad0d7bc5f7a96d11c69b23c1560132aadb99a # 9.0.7
DIR="$(cd "$(dirname "$0")/.." && pwd)/third_party/JUCE"

if [ -d "$DIR/.git" ] && [ "$(git -C "$DIR" rev-parse HEAD)" = "$COMMIT" ]; then
  echo "JUCE is already at $COMMIT"
  exit 0
fi

mkdir -p "$DIR"
git -C "$DIR" init -q
git -C "$DIR" remote add origin https://github.com/juce-framework/JUCE.git 2>/dev/null || true
git -C "$DIR" fetch -q --depth 1 origin "$COMMIT"
git -C "$DIR" checkout -q FETCH_HEAD
echo "JUCE is at $(git -C "$DIR" rev-parse HEAD)"
