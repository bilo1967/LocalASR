# LocalASR

Browser-based experiments in local automatic speech recognition (ASR), developed for teaching, research and evaluation at the University of Bologna, Department of Interpretation and Translation.

**[Live demos](https://demo.ditlab.it/)**

## Purpose

LocalASR brings different speech recognition engines into a common environment. The demos use comparable interfaces and workflows wherever possible, while retaining the specific capabilities and limitations of each engine. This makes it easier to try models, compare recognition quality and responsiveness, and assess their suitability for dictation, captioning and transcription.

Recording, audio decoding and inference take place on the user's device, entirely within the browser. Audio and transcripts are not uploaded. Models are downloaded on demand and cached locally. Kroko Pro additionally requires direct communication with the provider for license validation.

## Demos

| Engine | Demo | Documentation |
|---|---|---|
| Moonshine AI | [Open](https://demo.ditlab.it/Moonshine/) | [README](Moonshine/README.md) |
| Kroko ASR | [Open](https://demo.ditlab.it/Kroko/) | [README](Kroko/README.md) |
| Parakeet | [Open](https://demo.ditlab.it/Parakeet/) | [README](Parakeet/README.md) |

| Feature | Moonshine AI | Kroko ASR | Parakeet |
|---|---|---|---|
| Live streaming transcription | Yes (streaming models) | Yes | No |
| Record a clip, then transcribe | — | — | Yes |
| Audio file transcription | Yes | Yes | Yes |
| Language selection | Manual | Manual | Automatic |
| Terminology and context hints | Streaming models | Not exposed | Not exposed |
| WASM (CPU) | Yes | Yes | Yes |
| WebGPU | No | No | Yes (FP16 encoder) |

All demos provide microphone selection, transcript display, clipboard copy, TXT export and a shared light/dark theme. Available languages and model sizes depend on the engine.

## Deployment

Serve the repository root over HTTPS (or localhost for development). The browser demos are static HTML, CSS and JavaScript; no inference server is needed.

The runtimes are included in the repository and maintained through GitHub Actions. Apache deployments can use the included .htaccess files, which enable the cross-origin isolation required for threaded WASM. Equivalent COOP and COEP headers must be configured on other web servers. See the individual READMEs for rebuilding or updating runtimes.

Native Go experiments are maintained separately on the `go` branch.

## Licensing

The original LocalASR application code is released under the [MIT License](LICENSE). Third-party software, bundled runtimes, models and logos retain their respective terms. The model weights are not included in this repository.

See [Third-party notices](THIRD_PARTY_NOTICES.md) for attribution, component licenses and outstanding licensing questions.

## Credits

Gabriele Carioli — University of Bologna, Department of Interpretation and Translation.

Thanks to the Moonshine AI, Kroko, NVIDIA, parakeet.js and ONNX Runtime projects.
