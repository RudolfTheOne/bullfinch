#!/bin/sh
# Signs the draft release of the current version, so that installed plugins accept it as an update.
# Usage: scripts/sign-release.sh [private key]. Needs the GitHub CLI; asks for the key's password.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KEY="${1:-$HOME/.config/bullfinch/update-key.pem}"
OPENSSL=/usr/bin/openssl
VERSION="$("$ROOT/scripts/version.sh")"
ZIP="Bullfinch-$VERSION-macOS.zip"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cd "$ROOT"

[ "$(gh release view "v$VERSION" --json isDraft --jq .isDraft)" = true ] || { echo "v$VERSION is not a draft release"; exit 1; }
gh release download "v$VERSION" --pattern "$ZIP" --dir "$WORK"
ditto -x -k "$WORK/$ZIP" "$WORK/unpacked"
codesign --verify --strict "$WORK/unpacked/Bullfinch.vst3"

URL="https://github.com/RudolfTheOne/bullfinch/releases/download/v$VERSION/$ZIP" VERSION="$VERSION" \
NOTES="$(scripts/version.sh --notes)" HASH="$(shasum -a 256 "$WORK/$ZIP" | cut -d ' ' -f 1)" \
python3 -c 'import json, os; e = os.environ
print(json.dumps({"version": e["VERSION"], "notes": e["NOTES"], "macos": {"url": e["URL"], "sha256": e["HASH"]}}, indent=2))' > "$WORK/update.json"

"$OPENSSL" dgst -sha256 -sign "$KEY" -out "$WORK/update.json.sig" "$WORK/update.json"

# The plugin knows one public key. Check against that one, not the one that belongs to the file used here.
PUBLIC="$(tr -d '" \n' < src/Updater.cpp | sed -n 's/.*constexprautoreleaseKey=\([0-9a-f]*\);.*/\1/p')"
printf '3059301306072a8648ce3d020106082a8648ce3d030107034200%s' "$PUBLIC" | xxd -r -p > "$WORK/public.der"
"$OPENSSL" ec -pubin -inform DER -in "$WORK/public.der" -out "$WORK/public.pem" 2>/dev/null
"$OPENSSL" dgst -sha256 -verify "$WORK/public.pem" -signature "$WORK/update.json.sig" "$WORK/update.json"

gh release upload "v$VERSION" "$WORK/update.json" "$WORK/update.json.sig" --clobber
cat "$WORK/update.json"
echo "v$VERSION is signed. Publish it on GitHub when it is ready."
