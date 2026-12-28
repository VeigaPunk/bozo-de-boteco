#!/usr/bin/env bash
# Copies the game into ios/Web/, which the app bundles and serves: the git-tracked files the Android app bundles
# (android/app/build.gradle.kts, webPaths), source maps left out. Also writes ios/build/web-files.txt, the git blob id of
# each file, for tools/check-ipa.py. ios/Web/ is generated and not tracked: the game is only ever edited at the root.
set -euo pipefail
cd "$(dirname "$0")/../.."
rm -rf ios/Web; mkdir -p ios/Web ios/build
echo "[Web]" > ios/build/web-files.txt
git ls-files -z --cached -- index.html style.css src vendor assets |
  while IFS= read -r -d '' f; do
    case "$f" in *.map) continue ;; esac
    mkdir -p "ios/Web/$(dirname "$f")"
    cp "$f" "ios/Web/$f"
    echo "$(git hash-object --no-filters "$f") $f" >> ios/build/web-files.txt
  done
[ -f ios/Web/index.html ] || { echo "index.html is not tracked" >&2; exit 1; }
echo "bundled $(($(wc -l < ios/build/web-files.txt) - 1)) game files"
