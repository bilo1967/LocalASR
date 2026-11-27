// Kroko Community local ASR; SDK contract follows the upstream browser example.
import {LoadingUi,describeError,decodeAudioFile,mountDevicePicker,audioConstraints} from './assets/moonshine-ui.js';
const $=id=>document.getElementById(id);
const loading=new LoadingUi({status:$('status'),progress:$('progress'),note:$('loadingNote'),detail:$('loadingDetail'),notes:[]});
const picker=mountDevicePicker($('device'));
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
  $('toggle').disabled=busy||!ready||!$('model').value;
  $('micLabel').textContent=running?'Stop listening':'Start listening';
  $('toggle').classList.toggle('is-live',running);$('toggle').setAttribute('aria-label',$('micLabel').textContent);
}
function selected(){return models.find(m=>String(m.model_id)===$('model').value);}
function modelInfo(){const m=selected();$('modelInfo').textContent=m?m.name+' · '+Math.round(m.file_size/1e6)+' MB':'';}
function updateModels(){
  $('model').replaceChildren();
  for(const m of models.filter(m=>m.language_iso===$('language').value))$('model').add(new Option(m.name,String(m.model_id)));
  modelInfo();controls();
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
async function load(){
  const m=selected();if(!m)throw Error('Select a model');
  if(recognizer&&modelId===m.model_id)return;
  if(recognizer){await recognizer.free?.();recognizer=null;}
  loading.setStatus('Downloading and loading model…');
  const [encoder,decoder,joiner,tokens]=await unpack(m);
  worker??=new WorkerClass();
  recognizer=await worker.createOnlineRecognizer({modelConfig:{transducer:{encoder,decoder,joiner},tokens}});
  modelId=m.model_id;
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
$('language').onchange=updateModels;$('model').onchange=modelInfo;
$('clear').onclick=()=>{lines=[];partial='';render();};
const text=()=>lines.join('\n');
$('copy').onclick=()=>navigator.clipboard.writeText(text()).catch(fail);
$('save').onclick=()=>{const u=URL.createObjectURL(new Blob([text()],{type:'text/plain'}));const a=document.createElement('a');a.href=u;a.download='transcript.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
controls();
try{
  ({KrokoWorker:WorkerClass}=await import('./wasm/kroko-sdk.js'));
  const [languages,list]=await Promise.all(['languages','models'].map(p=>json('https://license.kroko.ai/api/public/v1/'+p)));
  models=list.filter(m=>m.streaming&&m.type==='free'&&m.url).sort((a,b)=>a.name.localeCompare(b.name));
  for(const l of languages.filter(l=>models.some(m=>m.language_iso===l.iso)).sort((a,b)=>a.name.localeCompare(b.name)))$('language').add(new Option(l.name,l.iso));
  // Prefer Italian regardless of the catalog's ISO code convention.
  const italian=[...$('language').options].find(o=>/^(it|ita)([-_].*)?$/i.test(o.value)||/^(Italian|Italiano)$/i.test(o.text.trim()));
  if(italian) italian.selected=true;
  ready=true;updateModels();loading.setStatus('Ready to load model','ready');
}catch(e){fail(e);}controls();
