// LocalASR Parakeet demo: batch recognition in a dedicated browser worker.
import {LoadingUi,describeError,decodeAudioFile,mountDevicePicker,openMicrophone} from './assets/moonshine-ui.js';
const $=id=>document.getElementById(id);
const loading=new LoadingUi({status:$('status'),progress:$('progress'),note:$('loadingNote'),detail:$('loadingDetail'),notes:[]});
const picker=mountDevicePicker($('device'));
let worker=null, workerBackend='', pending=null, busy=false, recording=false, media=null, context=null, source=null, capture=null, chunks=[], lines=[];
const status=(text,tone)=>loading.setStatus(text,tone);
function controls(){
  for(const id of ['backend','device','audioFile','transcribeFile','clear']) $(id).disabled=busy||recording;
  $('toggle').disabled=busy;
  $('toggle').classList.toggle('is-live',recording);
  $('micLabel').textContent=recording?'Stop recording and transcribe':'Start recording a clip';
  $('toggle').setAttribute('aria-label',$('micLabel').textContent);
}
function render(){
  const root=$('transcript');root.replaceChildren();
  for(const line of lines){
    const row=document.createElement('div');row.className='line';
    const span=document.createElement('span');span.className='line__text';span.dir='auto';span.textContent=line;
    row.append(span);root.append(row);
  }
  if(!lines.length)root.textContent='Your words will appear here.';
  root.scrollTop=root.scrollHeight;
}
function fail(error){loading.done();status(describeError(error),'error');}
function resetWorker(){
  worker?.terminate();worker=null;workerBackend='';
}
function request(type,payload={},transfer=[]){
  return new Promise((resolve,reject)=>{
    pending={resolve,reject};
    try{worker.postMessage({type,...payload},transfer);}catch(error){pending=null;reject(error);}
  });
}
async function load(){
  const backend=$('backend').value;
  if(worker&&workerBackend===backend)return;
  resetWorker();
  const workerUrl=new URL('./runtime/worker.js',location.href);
  const response=await fetch(workerUrl,{method:'HEAD',cache:'no-cache'});
  if(!response.ok)throw new Error('Parakeet runtime unavailable (HTTP '+response.status+'). Check the Vendor Parakeet runtime workflow.');
  const current=new Worker(workerUrl,{type:'module'});
  worker=current;
  current.onmessage=({data})=>{
    if(data.type==='progress'){
      loading.onProgress(data.total?data.loaded/data.total:0,data.file,{loaded:data.loaded,total:data.total});
      return;
    }
    if(data.type==='status'){status(data.message);return;}
    const task=pending;pending=null;
    if(data.type==='error')task?.reject(new Error(data.message));
    else task?.resolve(data);
  };
  current.onerror=e=>{const task=pending;pending=null;resetWorker();task?.reject(new Error(e.message||'Could not initialize Parakeet worker.'));};
  current.onmessageerror=()=>{const task=pending;pending=null;resetWorker();task?.reject(new Error('Invalid worker message.'));};
  status('Loading model…');
  try{await request('load',{backend,model:$('model').value});workerBackend=backend;}
  catch(error){resetWorker();throw error;}
  finally{loading.done();}
}
async function transcribe(audio){
  if(!audio.length)return;
  await load();
  status('Transcribing…');
  // Own the transferred buffer; audio may be a view into a decoded AudioBuffer.
  const pcm=new Float32Array(audio);
  const started=performance.now();
  const result=await request('transcribe',{pcm},[pcm.buffer]);
  if(result.text.trim())lines.push(result.text.trim());
  render();
  status('Done · '+((performance.now()-started)/1000).toFixed(2)+' s','ready');
}
async function cleanupCapture(){
  capture?.disconnect();source?.disconnect();
  media?.getTracks().forEach(track=>track.stop());
  if(context&&context.state!=='closed')await context.close();
  capture=null;source=null;media=null;context=null;
}
async function start(){
  // Load before requesting the microphone, so the first download is not recorded.
  await load();
  media=await openMicrophone();
  context=new AudioContext({sampleRate:16000});
  await context.audioWorklet.addModule('./capture.js');
  source=context.createMediaStreamSource(media);
  capture=new AudioWorkletNode(context,'pcm-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  chunks=[];
  capture.port.onmessage=e=>{if(recording)chunks.push(e.data);};
  recording=true;
  source.connect(capture);capture.connect(context.destination);
  await context.resume();
  status('Recording…','ready');void picker.refresh();
}
async function stop(){
  recording=false;
  const rate=context.sampleRate;
  await cleanupCapture();
  const length=chunks.reduce((n,a)=>n+a.length,0);
  const pcm=new Float32Array(length);let offset=0;
  for(const chunk of chunks){pcm.set(chunk,offset);offset+=chunk.length;}
  chunks=[];
  if(!length){status('No audio recorded');return;}
  if(rate===16000){await transcribe(pcm);return;}
  const offline=new OfflineAudioContext(1,Math.max(1,Math.round(length*16000/rate)),16000);
  const buffer=offline.createBuffer(1,length,rate);buffer.copyToChannel(pcm,0);
  const node=offline.createBufferSource();node.buffer=buffer;node.connect(offline.destination);node.start();
  await transcribe((await offline.startRendering()).getChannelData(0));
}
$('toggle').onclick=async()=>{
  busy=true;controls();
  try{if(recording)await stop();else await start();}
  catch(error){recording=false;chunks=[];await cleanupCapture().catch(()=>{});fail(error);}
  finally{busy=false;controls();}
};
$('transcribeFile').onclick=async()=>{
  const file=$('audioFile').files[0];if(!file)return;
  busy=true;controls();
  try{const {audio}=await decodeAudioFile(file);await transcribe(audio);}
  catch(error){fail(error);}finally{busy=false;controls();}
};
$('backend').onchange=()=>{
  resetWorker();
  $('modelInfo').textContent=$('backend').value==='wasm'?'First use downloads approximately 670 MB. Models are cached in the browser.':'First use downloads approximately 1.26 GB. Requires WebGPU and FP16 support.';
  status('Ready to load model');
};
$('clear').onclick=()=>{lines=[];render();};
$('copy').onclick=()=>navigator.clipboard.writeText(lines.join('\n')).catch(fail);
$('save').onclick=()=>{
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='transcript.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
if(!navigator.gpu)$('backend').querySelector('[value="webgpu"]').disabled=true;
controls();
