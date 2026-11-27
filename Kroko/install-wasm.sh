#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p wasm
tmp=$(mktemp wasm/kroko-sdk.XXXXXX)
trap 'rm -f "$tmp"' EXIT HUP INT TERM
curl -fL --retry 3 'https://huggingface.co/spaces/Banafo/Kroko-Streaming-ASR-Wasm/resolve/4981d25/kroko-sdk.js' -o "$tmp"
test "$(wc -c < "$tmp")" -gt 1000000
mv "$tmp" wasm/kroko-sdk.js
echo 'Installed Kroko SDK'
