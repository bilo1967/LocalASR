# Third-party notices

The root MIT license applies to original LocalASR code only. It does not replace the licenses of upstream software, model weights, bundled dependencies or trademarks.

## Moonshine AI

- Provider: Useful Sensors, Inc. (dba Moonshine AI).
- Source: https://github.com/moonshine-ai/moonshine
- Runtime: official v0.1.6 WASM release, in `Moonshine/wasm/dist/`.
- Shared UI helpers and styling in the demos originate from the upstream web examples; the Moonshine application is adapted from its STT example.
- Software: MIT, with separate terms for upstream third-party components. See [Moonshine/LICENSE](Moonshine/LICENSE). Copies of the MIT notice accompany the shared helpers in Kroko and Parakeet.
- Streaming STT models: MIT. Korean and Ukrainian legacy file-only models: Moonshine Community License, including its commercial-use limits, registration and attribution requirements.
- See the [upstream release](https://github.com/moonshine-ai/moonshine/releases/tag/v0.1.6) and [upstream source](https://github.com/moonshine-ai/moonshine/tree/v0.1.6) for the runtime's dependency notices.

This Moonshine AI Model is licensed under the Moonshine AI Community License, Copyright © Moonshine AI Ltd. All Rights Reserved.

Powered by Moonshine AI.

## Kroko ASR

- Provider: Kroko / Banafo.
- Engine: [kroko-onnx](https://github.com/kroko-ai/kroko-onnx), Apache-2.0; see [upstream engine license](Kroko/LICENSE.kroko-engine). Built on Sherpa-ONNX.
- Bundled SDK: `Kroko/wasm/kroko-sdk.js`, from the [official WASM example at revision 4981d25](https://huggingface.co/spaces/Banafo/Kroko-Streaming-ASR-Wasm/tree/4981d25).
- The separate redistribution terms for this exact SDK bundle have not been independently verified. The engine's Apache-2.0 license alone does not establish the terms of every bundled component; confirm with Kroko before redistributing the SDK.
- Community models: CC BY-SA according to the provider's [model card](https://huggingface.co/Banafo/Kroko-ASR); check the terms of the specific model (the provider does not specify a CC version in that card).
- Pro models: commercial license, obtained directly from the provider with the user's own credentials. See [Kroko licensing documentation](https://docs.kroko.ai/on-premise/).
- The shared Moonshine UI helpers retain their [MIT notice](Kroko/LICENSE).

## Parakeet

- NVIDIA Parakeet TDT 0.6B v3: [model card](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3), CC BY 4.0.
- ONNX conversion by istupakov, with subsequent packaging and FP16 conversion by ysdede: [model card](https://huggingface.co/ysdede/parakeet-tdt-0.6b-v3-onnx), [attribution and provenance](https://huggingface.co/ysdede/parakeet-tdt-0.6b-v3-onnx/blob/main/ATTRIBUTION.md). CC BY 4.0.
- [parakeet.js](https://github.com/ysdede/parakeet.js), revision `13018bce783cc48e7ec717de6dd437b883040896`, MIT: [license](Parakeet/LICENSE.parakeet-js).
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime), v1.24.1, MIT: [license](Parakeet/LICENSE.onnxruntime), [third-party notices](Parakeet/ONNXRuntime-ThirdPartyNotices.txt).
- Generated worker: `Parakeet/runtime/worker.js`; see its [bundled legal comments](Parakeet/runtime/worker.js.LEGAL.txt).
- The shared Moonshine UI helpers retain their [MIT notice](Parakeet/LICENSE).
- Parakeet Web inspired the experiment; its AGPL code is not incorporated.

## Logos

Moonshine AI, Kroko and other third-party marks identify their respective projects. They are not relicensed under the LocalASR MIT license and do not imply endorsement.

## Model weights

Weights are downloaded directly from the upstream providers at runtime. LocalASR does not redistribute model weights in the Git repository or grant any additional rights to use them.
