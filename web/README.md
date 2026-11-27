# MoonshineTest Web

Adapted from the [official STT example](https://github.com/moonshine-ai/moonshine/tree/main/examples/web/stt). Copy this directory to an HTTPS virtual host; no build or backend is required. The WASM binding is pinned to npm version 0.1.6 and models download on demand from the upstream CDN. Audio inference is local. Korean and Ukrainian are file-only legacy Community License models. Other listed models are streaming MIT models. Browser microphone access requires HTTPS or localhost. Cross-origin isolation is required by the threaded WASM runtime. The included .htaccess sets COOP: same-origin and COEP: require-corp (Apache mod_headers and AllowOverride FileInfo required). Non-English models use explicit CDN file URLs from the upstream v0.1.6 catalog, bypassing the failing WASM catalog lookup. This workaround still needs browser validation. File transcription is synchronous and may temporarily block the UI for long files. Browser inference has not been tested in this environment.

## Testing the GitHub release runtime

From the web directory:

```sh
mkdir -p wasm
curl -fL https://github.com/moonshine-ai/moonshine/releases/download/v0.1.6/moonshine-voice-wasm.tar.gz | tar -xz -C wasm
```

Open `index.html?wasm=local` to use `wasm/dist/index.js` and its matching runtime instead of npm. This is a diagnostic option: the GitHub release binary has not yet been verified against the split frontend model files. The default npm path is unchanged.
