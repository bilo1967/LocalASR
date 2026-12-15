import {fromHub} from 'parakeet.js';

// Loaded Parakeet model, retained across transcription requests in this worker.
let model;

// Handle model-loading and PCM-transcription commands; return progress, results or errors to the page.
self.onmessage=async({data})=>{
  try {
    if (data.type==='load'){

      // Use FP16 WebGPU only when the requested GPU path is supported.
      const gpu=data.backend==='webgpu';
      if (gpu){

        // Check the hardware feature required by the FP16 encoder before downloading weights.
        const adapter=await navigator.gpu?.requestAdapter();
        if (!adapter?.features.has('shader-f16'))throw new Error('WebGPU FP16 is unavailable; select WASM.');
      }

      // Download/cache the selected model and configure local inference; cap CPU threads at eight.
      model=await fromHub(data.model,{
        backend:gpu?'webgpu-strict':'wasm',
        encoderQuant:gpu?'fp16':'int8',decoderQuant:'int8',
        preprocessorBackend:'js',
        wasmPaths:new URL('./',self.location.href).href,
        cpuThreads:Math.min(8,navigator.hardwareConcurrency||4),

        // Forward per-file download progress to the UI without transferring model data to it.
        progress:({loaded,total,file})=>self.postMessage({type:'progress',loaded,total,file})
      });
      self.postMessage({type:'loaded'});
    }else if(data.type==='transcribe'){
      if (!model)throw new Error('Model not loaded');

      // Use the library's chunking path for recordings longer than 25 seconds; otherwise transcribe directly.
      const result=data.pcm.length>16000*25
        ?await model.transcribeLongAudio(data.pcm,16000,{chunkLengthS:25})
        :await model.transcribe(data.pcm,16000);

      // Normalize the two library result shapes to one text response.
      self.postMessage({type:'result',text:result.text??result.utterance_text??''});
    }
  } catch (error){self.postMessage({type:'error',message:error?.message||String(error)});}
};
