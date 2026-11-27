// Kroko local ASR; SDK contract follows the upstream browser example.
import {LoadingUi,describeError,decodeAudioFile,mountDevicePicker,audioConstraints} from './assets/moonshine-ui.js';
const $=id=>document.getElementById(id);
const loading=new LoadingUi({status:$('status'),progress:$('progress'),note:$('loadingNote'),detail:$('loadingDetail'),notes:[]});
const picker=mountDevicePicker($('device'));
let credentialRevision=0, loadedRevision=-1;
let WorkerClass, models=[], worker, recognizer, modelId, stream, ctx, input, processor, media, queue=Promise.resolve(), running=false,busy=false,ready=false,lines=[],partial='';
function render(){
  const el=$('transcript');el.replaceChildren();
  for(const [text,live] of [...lines.map(t=>[t,false]),...(partial?[[partial,true]]:[])]){
    const row=document.createElement('div');row.className='line'+(live?' line--live':'');const span=document.createElement('span');span.className='line__text';span.dir='auto';span.textContent=text;row.append(span);el.append(row);
  }
  if(!el.childNodes.length)el.textContent='Your words will appear here.';
  el.scrollTop=el.scrollHeight;
}
function controls(){
  for(const id of ['language','model','device','audioFile','transcribeFile','clear'])$(id).disabled=busy||running||!ready;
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
function selected(){return models.find(m=>String(m.model_id)===$('model').value);}
function modelInfo(){const m=selected();$('modelInfo').textContent=m?m.name+' · '+Math.round(m.file_size/1e6)+' MB':'';}
function updateModels(){
  $('model').replaceChildren();
  for(const m of models.filter(m=>m.language_iso===$('language').value&&m.type===$('modelType').value))$('model').add(new Option(m.name,String(m.model_id)));
  modelInfo();controls();
  if(!$('model').value) $('modelInfo').textContent='No streaming models of this type for the selected language.';
}
async function json(url){const r=await fetch(url);if(!r.ok)throw Error('Catalog HTTP '+r.status);return r.json();}
async function unpack(m){
  const cache=await caches.open('localasr-kroko-community-v1');
  const names=['encoder','decoder','joiner','tokens'];
  const urls=names.map(n=>m.url+'/'+n);
  if((await Promise.all(urls.map(u=>cache.match(u)))).every(Boolean)){
    // The upstream worker uses its own named cache; keep entries there too.
    const sdkCache=await caches.open('kroko-sdk');
    for(const u of urls)await sdkCache.put(u,await cache.match(u));
    return urls;
  }
  const r=await fetch(m.url);if(!r.ok)throw Error('Model download HTTP '+r.status);
  const data=new Uint8Array(await r.arrayBuffer()),v=new DataView(data.buffer);
  if(data.length<4)throw Error('Invalid model header');
  let offset=4+v.getUint32(0,true);
  if(offset>data.length)throw Error('Invalid model header length');
  const sdkCache=await caches.open('kroko-sdk');
  for(const u of urls){
    if(offset+4>data.length)throw Error('Invalid model block');
    const n=v.getUint32(offset,true);offset+=4;
    if(!n||offset+n>data.length)throw Error('Invalid model block size');
    const bytes=data.slice(offset,offset+n);offset+=n;
    await cache.put(u,new Response(bytes));await sdkCache.put(u,new Response(bytes));
  }
  return urls;
}
// Obtain a licensed download URL directly from the provider, as in its WASM example.
async function authorizedUrl(m){
  const url=new URL('https://license.kroko.ai/api/public/v1/models');
  url.searchParams.set('model_id',m.model_id);
  url.searchParams.set('license',$('licenseKey').value.trim());
  let response;
  try{response=await fetch(url,{cache:'no-store',referrerPolicy:'no-referrer'});}
  catch{throw Error('Could not contact Kroko licensing server.');}
  if(!response.ok)throw Error('Kroko license validation failed (HTTP '+response.status+').');
  const result=await response.json();
  const model=result.find(item=>String(item.model_id)===String(m.model_id));
  if(!model?.url)throw Error('Invalid license or model not authorized.');
  const download=new URL(model.url);
  if(download.protocol!=='https:')throw Error('Invalid licensed download URL.');
  return download.href;
}

// Pro assets are staged only while the worker initializes, never in the
// persistent Community cache. Require the provider's authorized browser payload.
async function loadPro(m){
  loading.setStatus('Validating Kroko license…');
  const url=await authorizedUrl(m);
  loading.setStatus('Downloading licensed model…');
  let response;
  try{response=await fetch(url,{cache:'no-store',referrerPolicy:'no-referrer'});}
  catch{throw Error('Could not download licensed model.');}
  if(!response.ok)throw Error('Licensed model download failed (HTTP '+response.status+').');
  const data=new Uint8Array(await response.arrayBuffer()),v=new DataView(data.buffer);
  if(data.length<4)throw Error('Invalid licensed model header.');
  let offset=4+v.getUint32(0,true);
  if(offset>data.length)throw Error('Invalid licensed model header length.');
  const blocks=[];
  for(let i=0;i<4;i++){
    if(offset+4>data.length)throw Error('Licensed payload is not in the supported browser model format.');
    const n=v.getUint32(offset,true);offset+=4;
    if(!n||offset+n>data.length)throw Error('Licensed payload is not in the supported browser model format.');
    blocks.push(data.slice(offset,offset+n));offset+=n;
  }
  const names=['encoder','decoder','joiner','tokens'];
  const base=new URL('./wasm/pro-session/'+crypto.randomUUID()+'/',location.href);
  const urls=names.map(n=>new URL(n,base).href);
  const cache=await caches.open('kroko-sdk');
  try{
    for(let i=0;i<4;i++)await cache.put(urls[i],new Response(blocks[i]));
    const [encoder,decoder,joiner,tokens]=urls;
    return await worker.createOnlineRecognizer({modelConfig:{transducer:{encoder,decoder,joiner},tokens}});
  }finally{
    await Promise.all(urls.map(u=>cache.delete(u)));
  }
}
async function load(){
  const m=selected();if(!m)throw Error('Select a model');
  if(recognizer&&modelId===m.model_id&&loadedRevision===credentialRevision)return;
  if(recognizer){await recognizer.free?.();recognizer=null;}
  loading.setStatus('Downloading and loading model…');
  worker??=new WorkerClass();
  if(m.type==='pro'){
    recognizer=await loadPro(m);
  }else{
    const [encoder,decoder,joiner,tokens]=await unpack(m);
    recognizer=await worker.createOnlineRecognizer({modelConfig:{transducer:{encoder,decoder,joiner},tokens}});
  }
  modelId=m.model_id;loadedRevision=credentialRevision;
}
async function feed(samples,rate){
  await stream.acceptWaveform(rate,samples);
  while(await recognizer.isReady(stream))await recognizer.decode(stream);
  partial=(await recognizer.getResult(stream)).text||'';
  if(await recognizer.isEndpoint(stream)){if(partial)lines.push(partial);partial='';await recognizer.reset(stream);}
  render();
}
async function finish(){
  if(!stream)return;
  await feed(new Float32Array(16000),16000);
  if(partial)lines.push(partial);partial='';render();
  await stream.free?.();stream=null;
}
async function stop(){
  running=false;
  if(processor){processor.onaudioprocess=null;processor.disconnect();processor=null;}
  input?.disconnect();input=null;
  media?.getTracks().forEach(t=>t.stop());media=null;
  if(ctx){await ctx.close();ctx=null;}
  await queue;await finish();loading.setStatus('Stopped');
}
function fail(e){loading.done();loading.setStatus(describeError(e),'error');}
$('toggle').onclick=async()=>{
  busy=true;controls();
  try{
    if(running)await stop();
    else{
      await load();stream=await recognizer.createStream();
      media=await navigator.mediaDevices.getUserMedia({audio:await audioConstraints()});
      ctx=new AudioContext({sampleRate:16000});await ctx.resume();
      input=ctx.createMediaStreamSource(media);processor=ctx.createScriptProcessor(4096,1,1);
      const rate=ctx.sampleRate;
      queue=Promise.resolve();running=true;
      processor.onaudioprocess=e=>{
        if(!running)return;
        const samples=new Float32Array(e.inputBuffer.getChannelData(0));
        queue=queue.then(()=>feed(samples,rate)).catch(err=>{fail(err);});
      };
      input.connect(processor);processor.connect(ctx.destination);
      loading.done();loading.setStatus('Listening','ready');void picker.refresh();
    }
  }catch(e){try{await stop();}catch{}fail(e);}finally{busy=false;controls();}
};
$('transcribeFile').onclick=async()=>{
  const file=$('audioFile').files[0];if(!file)return;
  busy=true;controls();
  try{
    await load();const {audio,sampleRate}=await decodeAudioFile(file);stream=await recognizer.createStream();lines=[];partial='';
    loading.setStatus('Transcribing…');
    for(let i=0;i<audio.length;i+=Math.round(sampleRate*.25))await feed(audio.slice(i,i+Math.round(sampleRate*.25)),sampleRate);
    await finish();loading.done();loading.setStatus('Done','ready');
  }catch(e){await stream?.free?.();stream=null;fail(e);}finally{busy=false;controls();}
};
$('language').onchange=updateModels;
$('model').onchange=()=>{modelInfo();controls();};
$('modelType').onchange=()=>{credentialRevision++;updateModels();};
$('licenseKey').oninput=()=>{credentialRevision++;controls();};
$('clear').onclick=()=>{lines=[];partial='';render();};
const text=()=>lines.join('\n');
$('copy').onclick=()=>navigator.clipboard.writeText(text()).catch(fail);
$('save').onclick=()=>{const u=URL.createObjectURL(new Blob([text()],{type:'text/plain'}));const a=document.createElement('a');a.href=u;a.download='transcript.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
controls();
try{
  ({KrokoWorker:WorkerClass}=await import('./wasm/kroko-sdk.js'));
  const [languages,list]=await Promise.all(['languages','models'].map(p=>json('https://license.kroko.ai/api/public/v1/'+p)));
  models=list.filter(m=>m.streaming&&((m.type==='free'&&m.url)||m.type==='pro')).sort((a,b)=>a.name.localeCompare(b.name));
  for(const l of languages.filter(l=>models.some(m=>m.language_iso===l.iso)).sort((a,b)=>a.name.localeCompare(b.name)))$('language').add(new Option(l.name,l.iso));
  // Prefer Italian regardless of the catalog's ISO code convention.
  const italian=[...$('language').options].find(o=>/^(it|ita)([-_].*)?$/i.test(o.value)||/^(Italian|Italiano)$/i.test(o.text.trim()));
  if(italian) italian.selected=true;
  ready=true;updateModels();loading.setStatus('Ready to load model','ready');
}catch(e){fail(e);}controls();
