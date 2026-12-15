# Moonshine AI browser demo

Adapted from the [official STT example](https://github.com/moonshine-ai/moonshine/tree/main/examples/web/stt). Inference runs locally using the Moonshine WASM runtime.

## Features

- Live microphone transcription with partial and finalized text, and reported line latency.
- Audio file transcription.
- Language and architecture selection.
- Terminology and context hints for streaming models.
- Microphone selection, clipboard copy and TXT export.

Streaming languages: Arabic, English, German, Japanese, Mandarin, Spanish, Tagalog and Vietnamese. Korean and Ukrainian use legacy file-only models.

## Deployment

The official v0.1.6 runtime is included in `wasm/dist/` and maintained by GitHub Actions. To reinstall it manually:

```sh
sh install-wasm.sh
```

Serve over HTTPS or localhost. The included .htaccess sets COOP and COEP for threaded WASM (Apache mod_headers and AllowOverride FileInfo required). Model weights download from the upstream provider and are cached locally. File transcription is synchronous and may temporarily block the interface.

## Recognition hints

Choose None, Keyterms (comma- or newline-separated), or Context (background text, with an extraction limit of 1–200 terms, default 50). Keyterms and Context are mutually exclusive because the native API replaces the previous bias list.

Hints apply to microphone and file transcription. While listening, edit the hints and click Apply to update them; None clears them. Hints are not persisted or uploaded. Legacy models do not support biasing.

The keyterm boost ranges from 0 to 10 in steps of 0.5 (default 2). Changing it requires stopping capture and recreating the transcriber. The recognition effect may vary by model and language.

## Licensing

LocalASR code: MIT. Moonshine software and streaming STT models: MIT. Korean and Ukrainian legacy models: Moonshine Community License.

See [LICENSE](LICENSE) and [third-party notices](../THIRD_PARTY_NOTICES.md).

Powered by Moonshine AI.
