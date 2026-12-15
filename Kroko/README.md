# Kroko ASR browser experiment

Uses the official KrokoWorker SDK from the [upstream WASM demo](https://huggingface.co/spaces/Banafo/Kroko-Streaming-ASR-Wasm). Inference runs in a local worker; no audio is uploaded. HTTPS is required.

The runtime is included in `wasm/` and maintained by GitHub Actions; alternatively run `sh install-wasm.sh`.

The demo supports streaming microphone transcription, audio file transcription, language/model selection, microphone selection, clipboard copy and TXT export. The language and model catalog is fetched from Kroko.

Community models are CC BY-SA and cached locally. Italian is preferred by default.

## Experimental Pro mode

Select Pro in the right column and enter your own Kroko on-premise license key. The browser requests a licensed model URL directly from Kroko's public model API using the same model_id/license query parameters as the official WASM example. No key is saved by the application or sent to the hosting server. Kroko receives the key; its service and browser developer tools can see the licensing request. Pro assets are staged temporarily in the SDK cache and removed after recognizer initialization. The licensed browser payload must be compatible with the upstream WASM example's four-block model format. Encrypted/native-only payloads are not supported. No license checks are bypassed. A valid key and applicable browser-use rights are required; see [Kroko licensing](https://docs.kroko.ai/on-premise/). Pro mode requires actual browser testing with an authorized key.

Terminology biasing is not yet exposed.

## Licensing

LocalASR code: MIT. Kroko engine: Apache-2.0. Community models: CC BY-SA as specified by Kroko; Pro models: commercial terms. The exact bundled SDK's separate redistribution terms remain to be confirmed with the provider. See [third-party notices](../THIRD_PARTY_NOTICES.md) and [engine license](LICENSE.kroko-engine). The shared UI helpers retain the [Moonshine MIT notice](LICENSE).
