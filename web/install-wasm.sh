#!/bin/sh
# Install the matching official GitHub release runtime locally.
set -eu
cd "$(dirname "$0")"
version=0.1.6
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT HUP INT TERM
curl -fL "https://github.com/moonshine-ai/moonshine/releases/download/v${version}/moonshine-voice-wasm.tar.gz" -o "$tmp/runtime.tar.gz"
mkdir "$tmp/runtime"
tar -xzf "$tmp/runtime.tar.gz" -C "$tmp/runtime"
for file in index.js moonshine.mjs moonshine.wasm; do
    test -s "$tmp/runtime/dist/$file"
done
mkdir -p wasm
rm -rf wasm/dist
mv "$tmp/runtime/dist" wasm/dist
echo "Installed Moonshine WASM v$version in wasm/dist"
