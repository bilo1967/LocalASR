#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p wasm
curl -fL 'https://huggingface.co/spaces/Banafo/Kroko-Streaming-ASR-Wasm/resolve/4981d25/kroko-sdk.js' -o wasm/kroko-sdk.js.tmp
mv wasm/kroko-sdk.js.tmp wasm/kroko-sdk.js
