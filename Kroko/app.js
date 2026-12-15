// Kroko local ASR; SDK contract follows the upstream browser example.
import {LoadingUi,describeError,decodeAudioFile,mountDevicePicker,audioConstraints} from './assets/moonshine-ui.js';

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

// Track changes to model edition or license so an old recognizer cannot be reused with new credentials.
let credentialRevision = 0, loadedRevision = -1;

// SDK constructor, catalog, active recognizer/stream, microphone graph, serialized audio queue and transcript state.
let WorkerClass, models = [];
let worker, recognizer, modelId, stream;
let ctx, input, processor, media;
let queue = Promise.resolve();
let running = false, busy = false, ready = false;
let lines = [], partial = '';

// Rebuild the transcript using text nodes (never HTML) and scroll to the latest result.
function render() {
  const el = $('transcript');
  el.replaceChildren();
  for (const [text,live] of [...lines.map(t=>[t,false]),...(partial?[[partial,true]]:[])]){
    const row = document.createElement('div');
    row.className = 'line' + (live ? ' line--live' : '');
    const span = document.createElement('span');
    span.className = 'line__text';
    span.dir = 'auto';
    span.textContent = text;
    row.append(span);
    el.append(row);
  }
  if (!el.childNodes.length)el.textContent='Your words will appear here.';
  el.scrollTop=el.scrollHeight;
}

// Synchronize buttons and selectors with the current operation and capture state.
function controls() {
  for (const id of ['language','model','device','audioFile','transcribeFile','clear'])$(id).disabled=busy||running||!ready;
  const pro=$('modelType').value==='pro';
  $('licenseField').hidden=!pro;
  $('modelType').disabled=busy||running||!ready;
  $('licenseKey').disabled=busy||running||!ready;
  const unavailable=!$('model').value||(pro&&!$('licenseKey').value.trim());
  $('toggle').disabled=busy||!ready||(!running&&unavailable);
  $('transcribeFile').disabled=busy||running||!ready||unavailable;
  $('micLabel').textContent=running?'Stop listening':'Start listening';
  $('toggle').classList.toggle('is-live',running);$('toggle').setAttribute('aria-label',$('micLabel').textContent);
}

// Find the catalog entry corresponding to the selected model id.
function selected() {
  return models.find(m => String(m.model_id) === $('model').value);
}

// Display the selected model name and approximate download size in decimal megabytes.
function modelInfo() {
  const m = selected();
  $('modelInfo').textContent = m ? m.name + ' · ' + Math.round(m.file_size / 1e6) + ' MB' : '';
}

// Filter available models by language and Community/Pro edition, then refresh controls.
function updateModels() {
  $('model').replaceChildren();
  for (const m of models.filter(m=>m.language_iso===$('language').value&&m.type===$('modelType').value))$('model').add(new Option(m.name,String(m.model_id)));
  modelInfo();controls();
  if (!$('model').value) $('modelInfo').textContent='No streaming models of this type for the selected language.';
}

// Retrieve a public catalog endpoint and reject unsuccessful HTTP responses.
async function json(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error('Catalog HTTP ' + r.status);
  return r.json();
}

// Download and unpack the Community model container, caching its four blocks for the SDK.
async function unpack(m) {

  // Persistent cache for the Community model blocks.
  const cache=await caches.open('localasr-kroko-community-v1');

  // The container stores the encoder, decoder, joiner and vocabulary in this order.
  const names=['encoder','decoder','joiner','tokens'];

  // Synthetic URLs used as cache keys and passed to the SDK.
  const urls=names.map(n=>m.url+'/'+n);
  if ((await Promise.all(urls.map(u=>cache.match(u)))).every(Boolean)){

    // The upstream worker uses its own named cache; keep entries there too.
    const sdkCache=await caches.open('kroko-sdk');
    for (const u of urls)await sdkCache.put(u,await cache.match(u));
    return urls;
  }
  const r=await fetch(m.url);if(!r.ok)throw Error('Model download HTTP '+r.status);

  // Interpret the binary container with a little-endian length-prefixed header and blocks.
  const data=new Uint8Array(await r.arrayBuffer()),v=new DataView(data.buffer);
  if (data.length<4)throw Error('Invalid model header');

  // Skip the four-byte header length and the header itself.
  let offset=4+v.getUint32(0,true);
  if (offset>data.length)throw Error('Invalid model header length');

  // The SDK resolves its input model URLs through this named cache.
  const sdkCache=await caches.open('kroko-sdk');

  // Validate each block's length before extracting and caching it.
  for (const u of urls){
    if (offset+4>data.length)throw Error('Invalid model block');
    const n=v.getUint32(offset,true);offset+=4;
    if (!n||offset+n>data.length)throw Error('Invalid model block size');
    const bytes=data.slice(offset,offset+n);offset+=n;
    await cache.put(u,new Response(bytes));await sdkCache.put(u,new Response(bytes));
  }
  return urls;
}

// Obtain a licensed download URL directly from the provider, as in its WASM example.
async function authorizedUrl(m) {

  // Provider endpoint; the personal license is sent directly to Kroko, not to this web server.
  const url=new URL('https://license.kroko.ai/api/public/v1/models');
  url.searchParams.set('model_id',m.model_id);
  url.searchParams.set('license',$('licenseKey').value.trim());
  let response;
  try {response=await fetch(url,{cache:'no-store',referrerPolicy:'no-referrer'});}
  catch{throw Error('Could not contact Kroko licensing server.');}
  if (!response.ok)throw Error('Kroko license validation failed (HTTP '+response.status+').');
  const result=await response.json();
  const model=result.find(item=>String(item.model_id)===String(m.model_id));
  if (!model?.url)throw Error('Invalid license or model not authorized.');
  const download=new URL(model.url);
  if (download.protocol!=='https:')throw Error('Invalid licensed download URL.');
  return download.href;
}

// Pro assets are staged only while the worker initializes, never in the
// persistent Community cache. Require the provider's authorized browser payload.
async function loadPro(m) {
  loading.setStatus('Validating Kroko license…');
  const url=await authorizedUrl(m);
  loading.setStatus('Downloading licensed model…');
  let response;
  try {response=await fetch(url,{cache:'no-store',referrerPolicy:'no-referrer'});}
  catch{throw Error('Could not download licensed model.');}
  if (!response.ok)throw Error('Licensed model download failed (HTTP '+response.status+').');

  // Interpret the binary container with a little-endian length-prefixed header and blocks.
  const data=new Uint8Array(await response.arrayBuffer()),v=new DataView(data.buffer);
  if (data.length<4)throw Error('Invalid licensed model header.');

  // Skip the four-byte header length and the header itself.
  let offset=4+v.getUint32(0,true);
  if (offset>data.length)throw Error('Invalid licensed model header length.');

  // Collect the four validated model blocks before initializing the licensed recognizer.
  const blocks=[];
  for (let i=0;i<4;i++){
    if (offset+4>data.length)throw Error('Licensed payload is not in the supported browser model format.');
    const n=v.getUint32(offset,true);offset+=4;
    if (!n||offset+n>data.length)throw Error('Licensed payload is not in the supported browser model format.');
    blocks.push(data.slice(offset,offset+n));offset+=n;
  }

  // The container stores the encoder, decoder, joiner and vocabulary in this order.
  const names=['encoder','decoder','joiner','tokens'];

  // Use unique temporary URLs so licensed assets are isolated from Community assets and other sessions.
  const base=new URL('./wasm/pro-session/'+crypto.randomUUID()+'/',location.href);
  const urls=names.map(n=>new URL(n,base).href);

  // Stage licensed blocks temporarily in the SDK cache.
  const cache=await caches.open('kroko-sdk');
  try {
    for (let i=0;i<4;i++)await cache.put(urls[i],new Response(blocks[i]));
    const [encoder,decoder,joiner,tokens]=urls;
    return await worker.createOnlineRecognizer({modelConfig:{transducer:{encoder,decoder,joiner},tokens}});
  } finally {

    // Remove staged licensed model data even if recognizer initialization fails.
    await Promise.all(urls.map(u=>cache.delete(u)));
  }
}

// Reuse the current recognizer when its model and credentials match; otherwise initialize the requested edition.
async function load() {
  const m=selected();if(!m)throw Error('Select a model');
  if (recognizer&&modelId===m.model_id&&loadedRevision===credentialRevision)return;
  if (recognizer){await recognizer.free?.();recognizer=null;}
  loading.setStatus('Downloading and loading model…');
  worker??=new WorkerClass();
  if (m.type==='pro'){
    recognizer=await loadPro(m);
  } else {
    const [encoder,decoder,joiner,tokens]=await unpack(m);
    recognizer=await worker.createOnlineRecognizer({modelConfig:{transducer:{encoder,decoder,joiner},tokens}});
  }
  modelId=m.model_id;loadedRevision=credentialRevision;
}

// Submit PCM to the streaming decoder, commit complete utterances at endpoints and display provisional text.
async function feed(samples, rate) {

  // Pass the incoming audio at its actual sample rate to the SDK.
  await stream.acceptWaveform(rate,samples);

  // Decode every frame that is currently available.
  while (await recognizer.isReady(stream))await recognizer.decode(stream);

  // Read the current hypothesis; the endpoint check below determines when it becomes final.
  partial=(await recognizer.getResult(stream)).text||'';
  if (await recognizer.isEndpoint(stream)){if(partial)lines.push(partial);partial='';await recognizer.reset(stream);}
  render();
}

// Feed a final second of silence to flush pending recognition, commit remaining text and free the stream.
async function finish() {
  if (!stream)return;

  // Flush the final phrase with one second of silence at 16 kHz.
  await feed(new Float32Array(16000),16000);
  if (partial)lines.push(partial);partial='';render();
  await stream.free?.();stream=null;
}

// Stop the microphone graph and tracks, drain queued recognition work, then finalize the transcript.
async function stop() {
  running=false;
  if (processor){processor.onaudioprocess=null;processor.disconnect();processor=null;}
  input?.disconnect();input=null;
  media?.getTracks().forEach(t=>t.stop());media=null;
  if (ctx){await ctx.close();ctx=null;}
  await queue;await finish();loading.setStatus('Stopped');
}

// End the loading indicator and present a readable error to the user.
function fail(e) {
  loading.done();
  loading.setStatus(describeError(e), 'error');
}

// Start or stop microphone capture; lock conflicting controls until the operation completes.
$('toggle').onclick = async () => {
  busy = true;
  controls();
  try {
    if (running)await stop();
    else {
      await load();stream=await recognizer.createStream();
      media=await navigator.mediaDevices.getUserMedia({audio:await audioConstraints()});
      ctx=new AudioContext({sampleRate:16000});await ctx.resume();

      // Connect the microphone to a 4096-frame mono capture processor.
      input=ctx.createMediaStreamSource(media);processor=ctx.createScriptProcessor(4096,1,1);

      // Use the actual AudioContext sample rate rather than assuming the requested rate.
      const rate=ctx.sampleRate;

      // Reset the serialized inference queue before accepting live samples.
      queue=Promise.resolve();running=true;

      // Copy incoming PCM and enqueue it so asynchronous decoding never overlaps.
      processor.onaudioprocess=e=>{
        if (!running)return;
        const samples=new Float32Array(e.inputBuffer.getChannelData(0));
        queue=queue.then(()=>feed(samples,rate)).catch(err=>{fail(err);});
      };
      input.connect(processor);processor.connect(ctx.destination);
      loading.done();loading.setStatus('Listening','ready');void picker.refresh();
    }
  } catch (e){try{await stop();}catch{}fail(e);}finally{busy=false;controls();}
};

// Decode the selected audio file and run the local recognizer without microphone capture.
$('transcribeFile').onclick = async () => {
  const file=$('audioFile').files[0];if(!file)return;
  busy = true;
  controls();
  try {
    await load();const {audio,sampleRate}=await decodeAudioFile(file);stream=await recognizer.createStream();lines=[];partial='';
    loading.setStatus('Transcribing…');

    // Feed file audio in quarter-second chunks through the same streaming decoder.
    for (let i=0;i<audio.length;i+=Math.round(sampleRate*.25))await feed(audio.slice(i,i+Math.round(sampleRate*.25)),sampleRate);
    await finish();loading.done();loading.setStatus('Done','ready');
  } catch (e){await stream?.free?.();stream=null;fail(e);}finally{busy=false;controls();}
};

// Refresh model choices when the language changes.
$('language').onchange=updateModels;

// Refresh the model description and available actions.
$('model').onchange = () => {
  modelInfo();
  controls();
};

// Invalidate the previous credential revision and rebuild the model list for the new edition.
$('modelType').onchange = () => {
  credentialRevision++;
  updateModels();
};

// Invalidate reuse of a recognizer initialized with an earlier license; never persist the key.
$('licenseKey').oninput = () => {
  credentialRevision++;
  controls();
};

// Clear the accumulated transcript and refresh its display.
$('clear').onclick = () => {
  lines = [];
  partial = '';
  render();
};

// Join committed utterances for clipboard and text export.
const text=()=>lines.join('\n');

// Copy the finalized transcript to the system clipboard.
$('copy').onclick=()=>navigator.clipboard.writeText(text()).catch(fail);

// Export the finalized transcript as a local UTF-8 text file.
$('save').onclick = () => {
  const u = URL.createObjectURL(new Blob([text()], {type: 'text/plain'}));
  const a = document.createElement('a');
  a.href = u;
  a.download = 'transcript.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
};

// Disable unavailable actions before the SDK and model catalog are initialized.
controls();

// Load the local SDK and fetch the public language/model catalogs in parallel.
try {
  ({KrokoWorker:WorkerClass}=await import('./wasm/kroko-sdk.js'));
  const [languages,list]=await Promise.all(['languages','models'].map(p=>json('https://license.kroko.ai/api/public/v1/'+p)));
  models=list.filter(m=>m.streaming&&((m.type==='free'&&m.url)||m.type==='pro')).sort((a,b)=>a.name.localeCompare(b.name));
  for (const l of languages.filter(l=>models.some(m=>m.language_iso===l.iso)).sort((a,b)=>a.name.localeCompare(b.name)))$('language').add(new Option(l.name,l.iso));

  // Prefer Italian regardless of the catalog's ISO code convention.
  const italian=[...$('language').options].find(o=>/^(it|ita)([-_].*)?$/i.test(o.value)||/^(Italian|Italiano)$/i.test(o.text.trim()));
  if (italian) italian.selected=true;
  ready=true;updateModels();loading.setStatus('Ready to load model','ready');
} catch (e){fail(e);}controls();
