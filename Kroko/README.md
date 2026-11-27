# Kroko ASR browser experiment

Uses the official KrokoWorker SDK from [the upstream WASM demo](https://huggingface.co/spaces/Banafo/Kroko-Streaming-ASR-Wasm), Community models only. The public model catalog is fetched at startup; inference runs in a local worker. Model assets are cached in Cache Storage. No audio is uploaded. HTTPS is required.

Run `sh install-wasm.sh` in this directory, then open index.html through your HTTPS server. The SDK is downloaded rather than committed. Community models are CC BY-SA; see [model repository](https://huggingface.co/Banafo/Kroko-ASR) and [engine](https://github.com/kroko-ai/kroko-onnx). Pro models and terminology biasing are not enabled. Browser testing is required.
