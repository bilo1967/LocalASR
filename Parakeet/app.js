// LocalASR Parakeet demo: batch recognition in a dedicated browser worker.
import {LoadingUi,describeError,decodeAudioFile,mountDevicePicker,openMicrophone} from './assets/moonshine-ui.js';

// Shortcut for retrieving a page element by its HTML id.
const $ = id => document.getElementById(id);

// Shared presenter for status messages and model-download progress.
const loading = new LoadingUi({
  status: $('status'),
  progress: $('progress'),
  note: $('loadingNote'),
  detail: $('loadingDetail'),
  notes: []
});

// Microphone selector; remembers the preferred input device across pages.
const picker = mountDevicePicker($('device'));

// Worker lifecycle and pending request; capture state holds microphone resources, PCM chunks and committed lines.
let worker = null, workerBackend = '', pending = null;
let busy = false, recording = false;
let media = null, context = null, source = null, capture = null;
let chunks = [], lines = [];

// Convenience wrapper for the shared status presenter.
const status = (text, tone) => loading.setStatus(text, tone);

// Synchronize buttons and selectors with the current operation and capture state.
function controls() {
  for (const id of ['backend','device','audioFile','transcribeFile','clear']) $(id).disabled=busy||recording;
  $('toggle').disabled=busy;
  $('toggle').classList.toggle('is-live',recording);
  $('micLabel').textContent=recording?'Stop recording and transcribe':'Start recording a clip';
  $('toggle').setAttribute('aria-label',$('micLabel').textContent);
}

// Rebuild the transcript using text nodes (never HTML) and scroll to the latest result.
function render() {
  const root = $('transcript');
  root.replaceChildren();
  for (const line of lines){
    const row = document.createElement('div');
    row.className = 'line';
    const span = document.createElement('span');
    span.className = 'line__text';
    span.dir = 'auto';
    span.textContent = line;
    row.append(span);
    root.append(row);
  }
  if (!lines.length)root.textContent='Your words will appear here.';
  root.scrollTop=root.scrollHeight;
}

// End the loading indicator and present a readable error to the user.
function fail(error) {
  loading.done();
  status(describeError(error), 'error');
}

// Terminate the current worker and invalidate its loaded backend/model state.
function resetWorker() {
  worker?.terminate();
  worker = null;
  workerBackend = '';
}

// Send one request to the worker and return a promise resolved by its response; callers serialize requests.
function request(type, payload={}, transfer=[]) {
  return new Promise((resolve,reject)=>{
    pending={resolve,reject};
    try {worker.postMessage({type,...payload},transfer);}catch(error){pending=null;reject(error);}
  });
}

// Verify the static runtime exists and initialize a worker for the selected backend, reusing it on later clips.
async function load() {
  const backend=$('backend').value;
  if (worker&&workerBackend===backend)return;
  resetWorker();

  // Check the generated worker exists before constructing it, so a missing deployment produces a clear HTTP error.
  const workerUrl=new URL('./runtime/worker.js',location.href);
  const response=await fetch(workerUrl,{method:'HEAD',cache:'no-cache'});
  if (!response.ok)throw new Error('Parakeet runtime unavailable (HTTP '+response.status+'). Check the Vendor Parakeet runtime workflow.');
  const current=new Worker(workerUrl,{type:'module'});
  worker=current;

  // Dispatch progress and status messages; settle the pending promise only for a terminal reply.
  current.onmessage=({data})=>{
    if (data.type==='progress'){
      loading.onProgress(data.total?data.loaded/data.total:0,data.file,{loaded:data.loaded,total:data.total});
      return;
    }
    if (data.type==='status'){status(data.message);return;}
    const task = pending;
    pending = null;
    if (data.type==='error')task?.reject(new Error(data.message));
    else task?.resolve(data);
  };

  // Reject the pending request and discard a worker that fails to initialize or execute.
  current.onerror=e=>{const task=pending;pending=null;resetWorker();task?.reject(new Error(e.message||'Could not initialize Parakeet worker.'));};

  // Handle malformed or unserializable worker messages.
  current.onmessageerror=()=>{const task=pending;pending=null;resetWorker();task?.reject(new Error('Invalid worker message.'));};
  status('Loading model…');
  try {await request('load',{backend,model:$('model').value});workerBackend=backend;}
  catch (error){resetWorker();throw error;}
  finally{loading.done();}
}

// Transfer a copy of PCM to the worker, append recognized text and display elapsed inference time.
async function transcribe(audio) {
  if (!audio.length)return;
  await load();
  status('Transcribing…');

  // Own the transferred buffer; audio may be a view into a decoded AudioBuffer.
  const pcm=new Float32Array(audio);

  // Measure only the recognition request, excluding model download.
  const started=performance.now();
  const result=await request('transcribe',{pcm},[pcm.buffer]);
  if (result.text.trim())lines.push(result.text.trim());
  render();
  status('Done · '+((performance.now()-started)/1000).toFixed(2)+' s','ready');
}

// Disconnect audio nodes, release microphone tracks and close the audio context.
async function cleanupCapture() {
  capture?.disconnect();
  source?.disconnect();
  media?.getTracks().forEach(track=>track.stop());
  if (context&&context.state!=='closed')await context.close();
  capture = null;
  source = null;
  media = null;
  context = null;
}

// Load the model and start collecting microphone PCM through the AudioWorklet.
async function start() {

  // Load before requesting the microphone, so the first download is not recorded.
  await load();
  media=await openMicrophone();
  context=new AudioContext({sampleRate:16000});
  await context.audioWorklet.addModule('./capture.js');
  source=context.createMediaStreamSource(media);
  capture=new AudioWorkletNode(context,'pcm-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  chunks=[];

  // Keep incoming PCM blocks only while the current recording is active.
  capture.port.onmessage=e=>{if(recording)chunks.push(e.data);};
  recording=true;
  source.connect(capture);
  capture.connect(context.destination);
  await context.resume();
  status('Recording…','ready');void picker.refresh();
}

// Stop capture, concatenate recorded blocks, resample to 16 kHz if necessary and transcribe the clip.
async function stop() {
  recording=false;

  // Preserve the actual capture rate before the audio context is closed.
  const rate=context.sampleRate;
  await cleanupCapture();

  // Compute the total sample count and allocate a contiguous PCM buffer.
  const length=chunks.reduce((n,a)=>n+a.length,0);
  const pcm = new Float32Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    pcm.set(chunk, offset);
    offset += chunk.length;
  }
  chunks=[];
  if (!length){status('No audio recorded');return;}
  if (rate===16000){await transcribe(pcm);return;}

  // Resample devices that did not honor the requested 16 kHz capture rate.
  const offline=new OfflineAudioContext(1,Math.max(1,Math.round(length*16000/rate)),16000);
  const buffer = offline.createBuffer(1, length, rate);
  buffer.copyToChannel(pcm, 0);
  const node = offline.createBufferSource();
  node.buffer = buffer;
  node.connect(offline.destination);
  node.start();
  await transcribe((await offline.startRendering()).getChannelData(0));
}

// Start or stop microphone capture; lock conflicting controls until the operation completes.
$('toggle').onclick = async () => {
  busy = true;
  controls();
  try {if(recording)await stop();else await start();}
  catch (error){recording=false;chunks=[];await cleanupCapture().catch(()=>{});fail(error);}
  finally{busy=false;controls();}
};

// Decode the selected audio file and run the local recognizer without microphone capture.
$('transcribeFile').onclick = async () => {
  const file=$('audioFile').files[0];if(!file)return;
  busy = true;
  controls();
  try {const {audio}=await decodeAudioFile(file);await transcribe(audio);}
  catch (error){fail(error);}finally{busy=false;controls();}
};

// Discard the previous worker on backend changes and update the estimated model download size.
$('backend').onchange = () => {
  resetWorker();
  $('modelInfo').textContent=$('backend').value==='wasm'?'First use downloads approximately 670 MB. Models are cached in the browser.':'First use downloads approximately 1.26 GB. Requires WebGPU and FP16 support.';
  status('Ready to load model');
};

// Clear the accumulated transcript and refresh its display.
$('clear').onclick = () => {
  lines = [];
  render();
};

// Copy the finalized transcript to the system clipboard.
$('copy').onclick=()=>navigator.clipboard.writeText(lines.join('\n')).catch(fail);

// Export the finalized transcript as a local UTF-8 text file.
$('save').onclick = () => {
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'transcript.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Disable the GPU option when the browser does not expose WebGPU.
if (!navigator.gpu)$('backend').querySelector('[value="webgpu"]').disabled=true;

// Set the initial button and selector states.
controls();
