# Parakeet browser demo

A static browser demo using [parakeet.js](https://github.com/ysdede/parakeet.js) and ONNX Runtime Web. The default model is [NVIDIA Parakeet TDT 0.6B v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3), using [ONNX files packaged by ysdede](https://huggingface.co/ysdede/parakeet-tdt-0.6b-v3-onnx) from istupakov's export.

## Features

- Record a clip, then stop and transcribe; each result is appended.
- Audio file transcription, microphone selection, clipboard copy and TXT export.
- Automatic recognition of 25 European languages.
- WASM INT8 (default) or WebGPU FP16 encoder / WASM INT8 decoder.
- Local inference in a browser worker; no backend, API key or audio upload.

Long recordings are processed using the library's chunking path. Live streaming and terminology hints are not implemented. WebGPU requires FP16 support. Model downloads on first use are approximately 670 MB for CPU or 1.26 GB for GPU, cached in IndexedDB.

## Deployment

Serve over HTTPS or localhost with COOP/COEP headers. The runtime is included in the repository and built by GitHub Actions. Node.js is not needed on the web server.

To rebuild manually from this directory:

```sh
npm ci
npm run build
```

## Licensing

LocalASR code, parakeet.js and ONNX Runtime: MIT. NVIDIA model and ONNX derivatives: CC BY 4.0.

See [third-party notices](../THIRD_PARTY_NOTICES.md) for attribution, upstream licenses and bundled dependency notices.
