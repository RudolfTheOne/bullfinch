#!/bin/sh
# Prints the version from CMakeLists.txt, or with --notes what CHANGELOG.md says about it.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="$(sed -n 's/^project(Bullfinch VERSION \([0-9.]*\).*/\1/p' "$ROOT/CMakeLists.txt")"
[ -n "$VERSION" ]

if [ "${1:-}" = --notes ]; then
  awk -v heading="## $VERSION" '$0 == heading { found = 1; next } /^## / { found = 0 } found' "$ROOT/CHANGELOG.md" | sed '/./,$!d'
else
  echo "$VERSION"
fi
