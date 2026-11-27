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

## Recognition hints

Expand Terminology and context to select None, Keyterms (one per line or comma-separated), or Context (background text, with a configurable extraction limit, default 50). The two modes are mutually exclusive because the native API replaces the previous bias list. Hints are applied after model load for microphone and file transcription. During microphone capture, edit the hints and click Apply while listening; None clears them. Hints are not persisted or uploaded. Legacy non-streaming models do not support biasing. The implementation uses the official v0.1.6 WASM methods setKeyterms and setContext; actual recognition improvements and multilingual tokenizer behavior need browser testing.

The keyterm boost slider ranges from 0 to 10 in steps of 0.5 (default 2). It applies to both hint modes and both microphone and file recognition. Changing it requires stopping capture and reconstructing the transcriber; model assets can be reused from the browser cache. The microphone wrapper borrows the explicitly configured Transcriber, which the application releases separately.
