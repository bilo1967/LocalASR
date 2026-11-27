# MoonshineTest Web

Adapted from the [official STT example](https://github.com/moonshine-ai/moonshine/tree/main/examples/web/stt).

## Installation

From this directory, run:

```sh
sh install-wasm.sh
```

Publish this directory on an HTTPS virtual host. No build, npm or backend is required. The installer downloads the official GitHub release v0.1.6 runtime; the generated wasm directory is ignored by Git. If already installed from that release, no reinstall is needed. Open index.html normally, without query parameters.

The npm runtime is no longer used because its catalog and loader rejected current multilingual models. The GitHub runtime successfully loaded German and Spanish using direct URLs in browser testing; this revision restores the built-in catalog for all languages to recover model size metadata and integrity checks where available. The restored catalog still needs browser validation.

Model weights download on demand from the upstream CDN; audio inference stays local. Korean and Ukrainian are file-only legacy Community License models. Other listed models are streaming MIT models.

Microphone access requires HTTPS or localhost. The included .htaccess sets COOP and COEP, required for threaded WASM (Apache mod_headers and AllowOverride FileInfo required). File transcription is synchronous and may temporarily block the UI for long files.
