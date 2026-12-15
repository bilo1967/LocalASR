# Parakeet browser experiment

A static browser demo using [parakeet.js](https://github.com/ysdede/parakeet.js) (MIT) and ONNX Runtime Web. The default model is [NVIDIA Parakeet TDT 0.6B v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3), with [ONNX files from ysdede](https://huggingface.co/ysdede/parakeet-tdt-0.6b-v3-onnx) (CC BY 4.0, derived from istupakov's export).

- Record, stop and transcribe; each recording is appended.
- Audio file transcription, copy and TXT export.
- Automatic language recognition; no language forcing.
- WASM INT8 (default) or WebGPU FP16 encoder / WASM INT8 decoder.
- All inference in a local browser worker; no backend, API key or audio upload.
- Model downloads on first use (approximately 670 MB CPU or 1.26 GB GPU); cached by the library in IndexedDB.

Serve over HTTPS with COOP/COEP headers. GitHub Actions builds and commits the runtime; no Node.js is needed on the web server. To build manually: `npm install && npm run build` in this directory.

This first version uses the upstream-supported v3 export. Ultra/Redux, live pseudo-streaming, phrase boosting and remote microphone are not included. The separate [Parakeet Web](https://github.com/thiswillbeyourgithub/parakeet_web) app inspired the experiment but its AGPL code is not incorporated.

Browser validation pending.
