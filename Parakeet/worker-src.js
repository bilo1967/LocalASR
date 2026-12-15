import {fromHub} from 'parakeet.js';
let model;
self.onmessage=async({data})=>{
  try{
    if(data.type==='load'){
      const gpu=data.backend==='webgpu';
      if(gpu){
        const adapter=await navigator.gpu?.requestAdapter();
        if(!adapter?.features.has('shader-f16'))throw new Error('WebGPU FP16 is unavailable; select WASM.');
      }
      model=await fromHub(data.model,{
        backend:gpu?'webgpu-strict':'wasm',
        encoderQuant:gpu?'fp16':'int8',decoderQuant:'int8',
        preprocessorBackend:'js',
        wasmPaths:new URL('./',self.location.href).href,
        cpuThreads:Math.min(8,navigator.hardwareConcurrency||4),
        progress:({loaded,total,file})=>self.postMessage({type:'progress',loaded,total,file})
      });
      self.postMessage({type:'loaded'});
    }else if(data.type==='transcribe'){
      if(!model)throw new Error('Model not loaded');
      const result=data.pcm.length>16000*25
        ?await model.transcribeLongAudio(data.pcm,16000,{chunkLengthS:25})
        :await model.transcribe(data.pcm,16000);
      self.postMessage({type:'result',text:result.text??result.utterance_text??''});
    }
  }catch(error){self.postMessage({type:'error',message:error?.message||String(error)});}
};
