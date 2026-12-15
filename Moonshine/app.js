// Adapted from Moonshine AI's web STT example (MIT).
import { LoadingUi, describeError, decodeAudioFile, mountDevicePicker, audioConstraints } from './assets/moonshine-ui.js';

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

// Runtime constructors and architecture enum, populated by the dynamic WASM import.
let MicTranscriber, Transcriber, ModelArch;

// Active microphone wrapper and its model; flags serialize operations, while live/lines hold provisional and final text.
let mic = null, micModel = null, modelKey = '';
let busy = false, running = false;
let live = '', lines = [];

// Microphone selector; remembers the preferred input device across pages.
const picker = mountDevicePicker($('device'));

// Populate the language selector from the supported architecture catalog.
for (const [code,[name]] of Object.entries(catalog)) $('language').add(new Option(name,code));

// Rebuild the architecture selector whenever the language changes.
function updateModels() {
  $('model').replaceChildren();
  for (const arch of catalog[$('language').value].slice(1)) $('model').add(new Option(arch.replace('Streaming',' Streaming'),arch));
  controls();
}

// Identify architectures that support live microphone recognition.
function streaming() {
  return $('model').value.endsWith('Streaming');
}

// Read the numerical keyterm bias strength from the slider.
function boost() {
  return $('keytermBoost').valueAsNumber;
}

// Identify the loaded model by language, architecture and bias strength.
function key() {
  return $('language').value + ':' + $('model').value + ':' + boost();
}

// Release both microphone wrapper and underlying model before loading a different configuration.
function releaseMic() {
  mic?.close();
  mic = null;
  micModel?.close();
  micModel = null;
  modelKey = '';
}

// Read one biasing mode at a time: Moonshine replaces, rather than merges, hints.
function biasSettings() {
  if (!streaming()||$('biasMode').value==='none') return {mode:'none'};
  if ($('biasMode').value==='terms'){

    // Normalize and deduplicate comma- or newline-separated terminology.
    const terms=[...new Set($('keyterms').value.split(/[\r\n,]+/).map(term=>term.trim()).filter(Boolean))];
    return {mode:terms.length?'terms':'none',terms};
  }

  // Validate the optional context and its maximum extracted-term limit.
  const context=$('context').value.trim();
  const maxTerms=$('maxTerms').valueAsNumber;
  if (context&&(!Number.isInteger(maxTerms)||maxTerms<1||maxTerms>200))
    throw new Error('Maximum extracted terms must be an integer from 1 to 200.');
  return {mode:context?'context':'none',context,maxTerms};
}

// Both MicTranscriber and Transcriber expose these methods after loading.
function applyBias(target) {
  if (!streaming()) return;

  // Read the hints once, then replace the recognizer's current hint list.
  const settings=biasSettings();
  try {
    if (settings.mode==='context') target.setContext(settings.context,settings.maxTerms);
    else if(settings.mode==='terms') target.setKeyterms(settings.terms);
    else target.setKeyterms([]);
  } catch(error) {

    // Native setKeyterms can leave a partially populated bias list on failure.
    // Clear it before continuing without hints; propagate a failed reset.
    target.setKeyterms([]);
    $('biasStatus').textContent='Recognition hints rejected by this model; continuing without hints. '+describeError(error);
    return;
  }
  $('biasStatus').textContent=settings.mode==='terms'
    ? settings.terms.length+' keyterms applied.'
    : settings.mode==='context'?'Context applied (up to '+settings.maxTerms+' terms).':'Recognition hints disabled.';
}

// Expose the selected hint editor and disable unsupported or unsafe changes.
function biasControls() {

  // Show the appropriate editor and guard live-only actions.
  const available=streaming();
  const mode=$('biasMode').value;
  $('termsField').hidden=mode!=='terms';
  $('contextField').hidden=mode!=='context';
  for (const id of ['biasMode','keyterms','context','maxTerms']) $(id).disabled=busy||!available;
  $('applyBias').disabled=busy||!running||!available;
  $('keytermBoost').disabled=busy||running||!available||mode==='none';
  if (!available) $('biasStatus').textContent='Recognition hints require a streaming model.';
  else if(!running && !busy && !$('biasStatus').textContent.startsWith('Recognition hints rejected')) $('biasStatus').textContent='';
}

// Synchronize buttons and selectors with the current operation and capture state.
function controls() {
  for (const id of ['language','model','device','audioFile','transcribeFile','clear']) $(id).disabled=busy||running;
  $('toggle').disabled=!MicTranscriber||busy||!streaming();
  $('transcribeFile').disabled=!Transcriber||busy||running;
  $('micLabel').textContent=running?'Stop listening':'Start listening';
  $('toggle').classList.toggle('is-live',running);
  $('toggle').setAttribute('aria-label', $('micLabel').textContent);
  biasControls();
  $('modeNote').textContent=streaming()?'':'Legacy model: audio file only. Moonshine Community License applies.';
}

// Render final and provisional lines without interpreting recognized text as HTML.
function render() {
  const root = $('transcript');
  root.replaceChildren();
  for (const item of [...lines,...(live?[{text:live,live:true}]:[])]){
    const row = document.createElement('div');
    row.className = 'line' + (item.live ? ' line--live' : '');
    const span = document.createElement('span');
    span.className = 'line__text';
    span.dir = 'auto';
    span.textContent = item.text;
    row.append(span);
    if (item.latency>0){const badge=document.createElement('span');badge.className='line__latency';badge.textContent=Math.round(item.latency)+' ms';row.append(badge);}
    root.append(row);
  }
  if (!root.childNodes.length) root.textContent='Your words will appear here.';

  // Follow the latest recognized phrase without scrolling the page itself.
  root.scrollTop=root.scrollHeight;
}

// Commit a completed recognition line, retaining the engine-reported latency.
function append(line) {
  lines.push({text: line.text, latency: line.lastTranscriptionLatencyMs});
  live = '';
  render();
}

// Forward SDK download callbacks to the shared progress presenter.
function progress(fraction, file, detail) {
  loading.onProgress(fraction, file, detail);
}

// End the loading indicator and present a readable error to the user.
function fail(error) {
  loading.done();
  loading.setStatus(describeError(error), 'error');
}

// Load only the selected model, on demand; release a previously selected model.
async function getMic() {
  if (mic&&modelKey===key()) return mic;
  releaseMic();

  // Load the selected architecture and report model download progress.
  const model=await Transcriber.load({language:$('language').value,modelArch:ModelArch[$('model').value],options:{keyterm_boost:String(boost())},onProgress:(loaded,total,file)=>progress(total?loaded/total:0,file,{loaded,total})});

  // Attach callbacks for partial text, final lines, progress and errors.
  const instance=new MicTranscriber().language($('language').value).modelArch(ModelArch[$('model').value])
    .onProgress(progress).onText(text=>{live=text;render();}).onLine(append).onError(fail);
  try {instance.useTranscriber(model);await instance.load();} catch(error){instance.close();model.close();throw error;}
  mic=instance;micModel=model;modelKey=key();return mic;
}

// Serialize start/stop and file operations to avoid simultaneous model loads.
$('toggle').addEventListener('click',async()=>{
  busy = true;
  controls();
  try {
    if (running){await mic.stop();running=false;live='';render();loading.setStatus('Stopped');}
    else {
      loading.setStatus('Loading model…');
      const instance=await getMic();
      loading.done();applyBias(instance);instance.audioConstraints(await audioConstraints());
      await instance.start();running=true;loading.setStatus('Listening','ready');void picker.refresh();
    }
  } catch (error){try{await mic?.stop();}catch{} releaseMic();running=false;fail(error);}
  finally{busy=false;controls();}
});

// Decode the selected audio file and run the local recognizer without microphone capture.
$('transcribeFile').addEventListener('click',async()=>{
  const file=$('audioFile').files[0];if(!file){loading.setStatus('Choose an audio file','error');return;}
  busy = true;
  controls();
  let batch;
  try {
    releaseMic();
    loading.setStatus('Loading model…');

    // Construct batch options; keyterm boost is only supported by streaming architectures.
    const options={modelArch:ModelArch[$('model').value],onProgress:(loaded,total,file)=>progress(total?loaded/total:0,file,{loaded,total})};
    batch=await Transcriber.load({...options,language:$('language').value,...(streaming()?{options:{keyterm_boost:String(boost())}}:{})});
    loading.done();applyBias(batch);loading.setStatus('Decoding audio…');
    const {audio,sampleRate}=await decodeAudioFile(file);
    loading.setStatus('Transcribing…');
    await new Promise(resolve=>setTimeout(resolve,50));

    // Run batch recognition and replace the visible transcript with its final lines.
    const result=batch.transcribe(audio,{sampleRate});
    lines=result.lines.map(line=>({text:line.text}));live='';render();
    loading.setStatus('Done – '+lines.length+' lines','ready');
  } catch (error){fail(error);}finally{batch?.close();busy=false;controls();}
});

// Reflect slider changes immediately in the displayed numerical boost.
$('keytermBoost').addEventListener('input',()=>{$('boostValue').textContent=boost().toFixed(1);});

// Switch hint editor; during capture, mark changes as pending until explicitly applied.
$('biasMode').addEventListener('change',()=>{
  biasControls();
  if (running) $('biasStatus').textContent='Changes pending. Apply while listening to update hints.';
});

// Mark edited terminology or context as pending while recognition is running.
for (const id of ['keyterms','context','maxTerms']) $(id).addEventListener('input',()=>{
  if (running) $('biasStatus').textContent='Changes pending. Apply while listening to update hints.';
});

// Apply the current hints to the active microphone recognizer without restarting it.
$('applyBias').addEventListener('click',()=>{
  if (!running||!mic||busy) return;
  try {applyBias(mic);}catch(error){
    $('biasStatus').textContent='Could not apply hints: '+describeError(error);
  }
});

// Refresh the controls when the selected architecture changes.
$('model').addEventListener('change',controls);

// Rebuild the architecture selector and remind the user to match hints to the language.
$('language').addEventListener('change',()=>{
  $('biasStatus').textContent='Check that the recognition hints match the selected language.';
  updateModels();
  if (streaming()) $('biasStatus').textContent='Check that the recognition hints match the selected language.';
});

// Clear the accumulated transcript and refresh its display.
$('clear').addEventListener('click', () => {
  lines = [];
  live = '';
  render();
});

// Join only committed recognition lines for copying or saving.
const finalText=()=>lines.map(line=>line.text).join('\n');

// Copy the finalized transcript to the system clipboard.
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(finalText());}catch(error){fail(error);}});

// Export the finalized transcript as a local UTF-8 text file.
$('save').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([finalText()],{type:'text/plain;charset=utf-8'}));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'transcript.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// Initialize the selectors before attempting to load the local runtime.
updateModels();

// Import the vendored SDK asynchronously; leave the page usable if initialization fails.
try {
  ({MicTranscriber,Transcriber,ModelArch}=await import('./wasm/dist/index.js'));
  loading.setStatus('Ready to load model','ready');
} catch (error){loading.done();loading.setStatus('Local WASM runtime unavailable: '+describeError(error)+'. Run install-wasm.sh and reload.','error');}
controls();
