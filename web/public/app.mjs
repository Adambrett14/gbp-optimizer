import {parseFeedback,mergeFeedback} from './intake.mjs';
import {aggregate,analyze,batchPlan} from './engine.mjs';
import {makeSample} from './sample.mjs';
import {demoReport} from './demo.mjs';
import {showReport,openReviews} from './report.mjs';

const $=id=>document.getElementById(id);
let key='',imports=[],draft,collection,plan,completed=[],controller,timer;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const providerName=()=>key?'OpenAI':'Ollama Cloud';
const message=s=>{ $('error').textContent=s; $('error').hidden=!s; };
const count=(n,word)=>n+' '+word+(n===1?'':'s');
const screen=id=>{
  for(const k of ['home','working','done']) $(k).hidden=id!==k;
  $('settings').disabled=id==='working';
  window.scrollTo(0,0);
};
for(const el of document.querySelectorAll('dialog')) {
  el.querySelector('.close').onclick=()=>el.close();
  el.addEventListener('click',e=>{if(e.target===el) el.close();});
}
$('guide').onclick=()=>$('help').showModal();
$('privacyBtn').onclick=()=>$('data').showModal();
$('settings').onclick=()=>{
  $('provider').elements.model.value=key?'openai':'ollama';
  $('key').value=key;
  $('keyRow').hidden=!key;
  $('model').showModal();
};
$('provider').onchange=()=>{ $('keyRow').hidden=$('provider').elements.model.value==='ollama'; };
$('model').onclose=()=>{ $('key').value=''; $('key').setCustomValidity(''); };
$('key').oninput=()=>$('key').setCustomValidity('');
$('provider').onsubmit=e=>{
  e.preventDefault();
  const personal=$('provider').elements.model.value==='openai';
  if(personal && !/^sk-[\w-]{12,500}$/.test($('key').value.trim())){
    $('key').setCustomValidity('Enter a valid OpenAI API key.');
    $('key').reportValidity();
    return;
  }
  const next=personal?$('key').value.trim():'';
  if(next!==key) completed=[];
  key=next;
  $('modelName').textContent=key?'GPT-5.4 mini':'Gemma 4 31B';
  $('model').close();
  update();
};

let attempts=[];
async function send(payload,signal) {
  const headers={'Content-Type':'application/json','X-Review-Provider':key?'openai':'ollama'};
  if(key) headers.Authorization='Bearer '+key;
  else {
    attempts=attempts.filter(t=>Date.now()-t<61000);
    if(attempts.length>=11) {
      $('status').textContent='Waiting for the next minute of shared capacity…';
      while(!signal.aborted && Date.now()-attempts[0]<61000) await pause(300);
    }
    signal.throwIfAborted();
    attempts.push(Date.now());
  }
  let res;
  try {
    res=await fetch('/api/review',{method:'POST',headers,body:JSON.stringify(payload),signal,cache:'no-store',redirect:'error'});
  } catch {
    signal.throwIfAborted();
    throw Error('Connection interrupted. Try again when you’re online.');
  }
  const body=await res.json().catch(()=>null);
  if(!res.ok || !body) throw Error(body?.error||'The request didn’t finish. Please try again.');
  return body;
}
function parseDraft() {
  clearTimeout(timer);
  return $('source').value.trim()?parseFeedback($('source').value,{source:$('channel').value}):null;
}
function update() {
  draft=parseDraft();
  const entries=draft?[...imports,draft]:imports;
  const merged=mergeFeedback(entries.flatMap(b=>b.rows));
  const skipped=entries.reduce((n,b)=>n+b.skipped,0);
  const warnings=[...new Set([...entries.flatMap(b=>b.warnings),...merged.warnings])];
  collection={rows:merged.rows,duplicates:merged.duplicates,skipped};
  plan=batchPlan(collection.rows);
  $('imports').hidden=!entries.length;
  $('add').hidden=!draft?.rows.length;
  $('hint').hidden=!!draft;
  $('preview').textContent='Preview '+count(merged.rows.length,'review')+' ↗';
  $('preview').disabled=!merged.rows.length;
  $('warnings').textContent=[merged.duplicates?count(merged.duplicates,'duplicate')+' removed.':'',...warnings].filter(Boolean).join(' ');
  $('batches').replaceChildren();
  imports.forEach((b,i)=>{
    const remove=document.createElement('button');
    remove.type='button';
    remove.textContent=b.name+' · '+b.rows.length+'  ×';
    remove.setAttribute('aria-label','Remove '+b.name);
    remove.onclick=()=>{imports.splice(i,1);changed();};
    $('batches').append(remove);
  });
  const n=plan.batches.length;
  const calls=n+1-completed.length;
  $('usage').textContent=n?(completed.length?completed.length+' of '+n+' batches done · ':'')+
    count(calls,'call')+' to '+providerName()+(key?' · Your account':' · Shared allowance'):
    merged.rows.length?'Add written reviews to go beyond ratings':'Get an Insider Report and a 30-day plan';
  $('goText').textContent=completed.length?'Resume analysis':'Analyze reviews';
  $('privacy').textContent='Sent to '+providerName()+' on Analyze. Remove private details first.';
}
function changed() { completed=[]; message(''); update(); }
$('source').oninput=()=>{
  completed=[]; message(''); clearTimeout(timer);
  timer=setTimeout(update,120);
};
$('channel').onchange=changed;
$('add').onclick=()=>{
  const entry=parseDraft();
  if(!entry?.rows.length) return update();
  imports.push({...entry,name:$('channel').value||'Paste '+(imports.length+1)});
  $('source').value='';
  $('channel').value='';
  changed(); $('source').focus();
};
$('preview').onclick=()=>{
  update();
  openReviews('Review preview',collection.rows.map((r,i)=>({...r,id:i+1})));
};
$('clear').onclick=()=>{
  imports=[]; $('source').value=''; $('channel').value='';
  changed();
};
async function files(list) {
  if(!$('working').hidden || list.length===0) return;
  const errors=[];
  $('go').disabled=$('upload').disabled=$('sample').disabled=true;
  try {
    for(const file of list) {
      if(!/\.(txt|tsv|csv|json|ndjson|jsonl)$/i.test(file.name) || file.size>8*1024*1024) {
        errors.push(file.name+' needs to be a text export up to 8 MB.'); continue;
      }
      try {
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
        const entry=parseFeedback(text,{fileName:file.name,source:$('channel').value});
        imports.push({...entry,name:file.name});
      } catch { errors.push('Couldn’t read '+file.name+'. Choose a UTF-8 export.'); }
    }
    changed(); message(errors.join(' '));
  } finally {
    $('go').disabled=$('upload').disabled=$('sample').disabled=false;
  }
}
$('upload').onclick=()=>$('file').click();
$('file').onchange=()=>{const list=[...$('file').files]; $('file').value=''; files(list);};
for(const event of ['dragover','dragleave','drop']) $('paper').addEventListener(event,e=>{
  if(!e.dataTransfer?.types.includes('Files')) return;
  e.preventDefault();
  $('paper').classList.toggle('drop',event==='dragover');
  if(event==='drop') files([...e.dataTransfer.files]);
});

function display(report) {
  screen('done');
  showReport(report,send,()=>{ screen('home'); update(); });
  $('title').focus({preventScroll:true});
}
$('sample').onclick=()=>{
  const sample=aggregate({...makeSample(),sample:true,duplicates:0,skipped:0});
  display({...sample,...demoReport(sample.rows)});
};
$('stop').onclick=()=>controller?.abort();
$('form').onsubmit=async e=>{
  e.preventDefault();
  if(controller || $('go').disabled) return;
  update(); message('');
  if(!plan.batches.length) {
    message('Paste written reviews or choose Try a sample business. Ratings alone don’t explain what happened.');
    return;
  }
  if(draft && !draft.rows.length || imports.some(b=>!b.rows.length)) {
    message('One or more batches couldn’t be read. Fix or remove them before analyzing.'); return;
  }
  if(!key && plan.batches.length+1-completed.length>100 && !confirm('This needs more than one day of shared calls. You can pause and resume in this tab, or cancel and select a personal key. Start now?')) return;
  controller=new AbortController();
  const {signal}=controller;
  screen('working');
  try {
    const data={...collection,name:$('name').value.trim()||'Your business',profile:$('profile').value.trim(),sample:false};
    const report=await analyze(data,plan,completed,payload=>send(payload,signal),(i,n)=>{
      $('status').textContent=i<n?'Analyzing batch '+(i+1)+' of '+n+' · Keep this tab open.':'Checking the evidence and writing your 30-day plan…';
    });
    signal.throwIfAborted();
    display(report);
  } catch(err) {
    screen('home'); update();
    message(signal.aborted?'Paused. Completed batches will be reused while your input and provider stay the same.':err.message);
    $('error').scrollIntoView({block:'nearest'});
  } finally { controller=null; }
};
window.addEventListener('pageshow',e=>{ if(e.persisted) location.reload(); });
update();
