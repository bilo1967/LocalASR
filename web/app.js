// Adapted from Moonshine AI's web STT example (MIT).
import { LoadingUi, describeError, decodeAudioFile, mountDevicePicker, audioConstraints } from './assets/moonshine-ui.js';

const $ = id => document.getElementById(id);
const loading = new LoadingUi({status:$('status'),progress:$('progress'),note:$('loadingNote'),detail:$('loadingDetail'),notes:[]});

// Only catalogued architectures are exposed. Legacy models are file-only here.
const catalog = {
  en:['English','MediumStreaming','SmallStreaming','TinyStreaming'],
  de:['German','SmallStreaming','TinyStreaming'],
  es:['Spanish','SmallStreaming','TinyStreaming'],
  ja:['Japanese','SmallStreaming','TinyStreaming'],
  ar:['Arabic','TinyStreaming'],
  zh:['Mandarin','TinyStreaming'],
  vi:['Vietnamese','TinyStreaming'],
  tl:['Tagalog','TinyStreaming'],
  ko:['Korean (legacy)','Tiny'],
  uk:['Ukrainian (legacy)','Base']
};
let MicTranscriber, Transcriber, ModelArch;
let mic=null, modelKey='', busy=false, running=false, live='', lines=[];
const picker=mountDevicePicker($('device'));

for(const [code,[name]] of Object.entries(catalog)) $('language').add(new Option(name,code));

// Rebuild the architecture selector whenever the language changes.
function updateModels(){
  $('model').replaceChildren();
  for(const arch of catalog[$('language').value].slice(1)) $('model').add(new Option(arch.replace('Streaming',' Streaming'),arch));
  controls();
}
// Explicit CDN manifests from the upstream v0.1.6 model catalog.
// Avoid the published WASM catalog lookup for non-English languages.
function modelUrls(){
  const lang=$('language').value;
  const arch=$('model').value;
  const base='https://download.moonshine.ai/model/';
  let dir, names;
  if(arch.endsWith('Streaming')){
    const size=arch.replace('Streaming','').toLowerCase();
    const date=lang==='en'?'26_11_02':lang==='ja'?'26_08_23':'26_08_24';
    dir=size+'-streaming-'+lang+'/quantized_'+date;
    names=['adapter.ort','cross_kv.ort','decoder_kv.ort','encoder.ort','frontend.model.ort','frontend.weights.ort','streaming_config.json','tokenizer.bin'];
  }else{
    const name=arch.toLowerCase()+'-'+lang;
    dir=name+'/quantized/'+name;
    names=['encoder_model.ort','decoder_model_merged.ort','tokenizer.bin'];
  }
  return Object.fromEntries(names.map(name=>[name,base+dir+'/'+name]));
}
function streaming(){return $('model').value.endsWith('Streaming');}
function key(){return $('language').value+':'+$('model').value;}
function controls(){
  for(const id of ['language','model','device','audioFile','transcribeFile','clear']) $(id).disabled=busy||running;
  $('toggle').disabled=!MicTranscriber||busy||!streaming();
  $('transcribeFile').disabled=!Transcriber||busy||running;
  $('micLabel').textContent=running?'Stop listening':'Start listening';
  $('toggle').classList.toggle('is-live',running);
  $('toggle').setAttribute('aria-label', $('micLabel').textContent);
  $('modeNote').textContent=streaming()?'Streaming model: microphone or audio file.':'Legacy model: audio file only. Moonshine Community License applies.';
}

// Render final and provisional lines without interpreting recognized text as HTML.
function render(){
  const root=$('transcript'); root.replaceChildren();
  for(const item of [...lines,...(live?[{text:live,live:true}]:[])]){
    const row=document.createElement('div'); row.className='line'+(item.live?' line--live':'');
    const span=document.createElement('span'); span.className='line__text';span.dir='auto';span.textContent=item.text;row.append(span);
    if(item.latency>0){const badge=document.createElement('span');badge.className='line__latency';badge.textContent=Math.round(item.latency)+' ms';row.append(badge);}
    root.append(row);
  }
  if(!root.childNodes.length) root.textContent='Your words will appear here.';
}
function append(line){lines.push({text:line.text,latency:line.lastTranscriptionLatencyMs});live='';render();}
function progress(fraction,file,detail){loading.onProgress(fraction,file,detail);}
function fail(error){loading.done();loading.setStatus(describeError(error),'error');}

// Load only the selected model, on demand; release a previously selected model.
async function getMic(){
  if(mic&&modelKey===key()) return mic;
  mic?.close();mic=null;
  const instance=new MicTranscriber().language($('language').value).modelArch(ModelArch[$('model').value])
    .onProgress(progress).onText(text=>{live=text;render();}).onLine(append).onError(fail);
  if($('language').value!=='en') instance.modelsFrom(modelUrls());
  try {await instance.load();} catch(error){instance.close();throw error;}
  mic=instance;modelKey=key();return mic;
}

// Serialize start/stop and file operations to avoid simultaneous model loads.
$('toggle').addEventListener('click',async()=>{
  busy=true;controls();
  try{
    if(running){await mic.stop();running=false;live='';render();loading.setStatus('Stopped');}
    else{
      loading.setStatus('Loading model…');
      const instance=await getMic();
      loading.done();instance.audioConstraints(await audioConstraints());
      await instance.start();running=true;loading.setStatus('Listening','ready');void picker.refresh();
    }
  }catch(error){try{await mic?.stop();}catch{} mic?.close();mic=null;running=false;fail(error);}
  finally{busy=false;controls();}
});

$('transcribeFile').addEventListener('click',async()=>{
  const file=$('audioFile').files[0];if(!file){loading.setStatus('Choose an audio file','error');return;}
  busy=true;controls();let batch;
  try{
    mic?.close();mic=null;
    loading.setStatus('Loading model…');
    const options={modelArch:ModelArch[$('model').value],onProgress:(loaded,total,file)=>progress(total?loaded/total:0,file,{loaded,total})};
    batch=$('language').value==='en'
      ? await Transcriber.load({...options,language:'en'})
      : await Transcriber.loadFromUrls(modelUrls(),options);
    loading.done();loading.setStatus('Decoding audio…');
    const {audio,sampleRate}=await decodeAudioFile(file);
    loading.setStatus('Transcribing…');
    await new Promise(resolve=>setTimeout(resolve,50));
    const result=batch.transcribe(audio,{sampleRate});
    lines=result.lines.map(line=>({text:line.text}));live='';render();
    loading.setStatus('Done – '+lines.length+' lines','ready');
  }catch(error){fail(error);}finally{batch?.close();busy=false;controls();}
});
$('language').addEventListener('change',updateModels);
$('clear').addEventListener('click',()=>{lines=[];live='';render();});
const finalText=()=>lines.map(line=>line.text).join('\n');
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(finalText());}catch(error){fail(error);}});
$('save').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([finalText()],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='transcript.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
updateModels();
try{
  ({MicTranscriber,Transcriber,ModelArch}=await import(new URLSearchParams(location.search).get('wasm') === 'local' ? './wasm/dist/index.js' : 'https://cdn.jsdelivr.net/npm/@moonshine-ai/moonshine-wasm@0.1.6/dist/index.js'));
  loading.setStatus('Ready to load model','ready');
}catch(error){fail(error);}
controls();
