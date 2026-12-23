// All review indexing, deduplication and counting stay in the tab.
const day=86_400_000;
const dateText=d=>new Date(d).toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'});
const short=(s,n)=>s.length<=n?s:s.slice(0,n-1).toWellFormed()+'…';
export const mask = s => s
  .replace(/\b(?:sk-|gh[pousr]_|github_pat_)[\w-]{10,}|\bBearer[ \t]+[\w.~+/=-]{8,}|\b(?:api[_ -]?key|access[_ -]?token|password|secret)[ \t]*[:=][ \t]*\S+|[\w.+-]{1,64}@[\w.-]+\.[a-z]{2,}/gi,'[redacted]')
  .replace(/(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g,'[phone]');

// Keep IDs of fragments separate from stable source IDs used throughout the report.
export function batchPlan(rows) {
  const batches=[],owner=new Map();
  let serial=0,batch=[],size=0;
  rows.forEach(({text},index)=>{
    if(!text.trim()) return;
    const clean=mask(text);
    let i=0;
    while(i<clean.length) {
      let end=Math.min(clean.length,i+10000);
      while(JSON.stringify(clean.slice(i,end)).length>11000) end=i+Math.floor((end-i)/2);
      if(end<clean.length) {
        const space=clean.lastIndexOf(' ',end-1);
        if(space>i+(end-i)*.75) end=space+1;
        if(/[\uD800-\uDBFF]/.test(clean[end-1])) end--;
      }
      const chunk=clean.slice(i,end);
      i=end;
      if(!chunk.trim()) continue;
      const item={id:++serial,text:chunk}, bytes=JSON.stringify(item).length+1;
      owner.set(item.id,index);
      if(batch.length>=24 || size+bytes>11600) {
        batches.push(batch); batch=[]; size=0;
      }
      batch.push(item); size+=bytes;
    }
  });
  if(batch.length) batches.push(batch);
  return {batches,owner};
}

export function aggregate(data) {
  const map=new Map(), names=new Map();
  const rows=data.rows.map((row,i)=>{
    const tags=[],seen=new Set(), polarities=new Set();
    for (const tag of row.tags||[]) {
      const key=tag.topic.trim().replace(/\s+/gu,' ').toLowerCase();
      if(!names.has(key)) names.set(key,tag.topic.trim());
      const topic=names.get(key), sentiment=tag.sentiment;
      if(seen.has(key+':'+sentiment)) continue;
      seen.add(key+':'+sentiment);
      tags.push({topic,sentiment}); polarities.add(sentiment);
      if(!map.has(topic)) map.set(topic,{topic,ids:[],positive:[],negative:[],neutral:[],recent:0,prior:0});
      const record=map.get(topic);
      if(record.ids.at(-1)!==i+1) record.ids.push(i+1);
      record[sentiment].push(i+1);
    }
    if(row.text.trim() && !tags.length) throw Error('Review '+(i+1)+' is missing from the analysis. Retry this batch.');
    const p=polarities.has('positive'),n=polarities.has('negative');
    const sentiment=!tags.length?'unrated':p&&n?'mixed':p?'positive':n?'negative':'neutral';
    return {...row,id:i+1,tags,sentiment};
  });
  const written=rows.filter(r=>r.text.trim());
  const dated=written.filter(r=>r.date && Number.isFinite(Date.parse(r.date)));
  const end=dated.reduce((d,r)=>Math.max(d,Date.parse(r.date)),-Infinity);
  const recent=end-89*day, prior=end-179*day;
  let a=0,b=0;
  for(const row of dated) {
    const t=Date.parse(row.date);
    if(t<prior) continue;
    const field=t>=recent?'recent':'prior';
    t>=recent?b++:a++;
    for(const topic of new Set(row.tags.map(t=>t.topic))) map.get(topic)[field]++;
  }
  const period=a>=5&&b>=5 ? dateText(prior)+' – '+dateText(recent-day)+' ('+a+' written) vs '+dateText(recent)+' – '+dateText(end)+' ('+b+' written)' : null;
  const sources=new Map();
  for(const r of rows) sources.set(r.source,(sources.get(r.source)||0)+1);
  return {...data,rows,topics:[...map.values()].sort((x,y)=>y.ids.length-x.ids.length),period,sources:[...sources].sort((x,y)=>y[1]-x[1]),written:written.length,dated:dated.length};
}

function rankEvidence(report,question) {
  const {rows,topics}=report;
  const ids=new Set();
  const terms=question.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)?.filter(t=>!/^the$|^(what|why|how|are|was|for|about|which|were|there|and|with|can|review|reviews|they|customers|our|say|does|people|give|said|did|this|that|most|have)$/.test(t))||[];
  const positions=new Map();
  if(terms.length) {
    const scored=rows.filter(r=>r.text).map(r=>{
      let score=0;
      const text=mask(r.text).toLowerCase(), labels=r.tags.map(t=>t.topic.toLowerCase()).join(' ');
      for(const t of terms) {
        const i=text.indexOf(t);
        if(i>=0){score+=2; if(!positions.has(r.id)) positions.set(r.id,i);}
        if(labels.includes(t)) score++;
      }
      return [r.id,score];
    });
    for(const [id] of scored.filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,16)) ids.add(id);
  }
  // Give each theme a voice before adding additional examples of common themes.
  for(const topic of topics) ids.add(topic.ids[0]);
  for(const topic of topics) for(const group of [topic.negative,topic.positive,topic.neutral]) if(group.length) ids.add(group[0]);
  for(const row of rows) if(row.text) ids.add(row.id);
  return [...ids].map(id=>({id,start:Math.max(0,(positions.get(id)||0)-85)}));
}

export function synthesis(report,question='') {
  const {topics,period,rows,written}=report;
  const op=question?'ask':'report';
  const payload={op,profile:mask(report.profile),summary:'',evidence:[]};
  if(question) payload.question=mask(question);
  const size=()=>JSON.stringify(payload).length;
  if(payload.profile.length>3200 || size()>8500 || (question && payload.question.length>500)) throw Error('Shorten the profile or question before continuing.');
  payload.summary=written+' written reviews out of '+rows.length+'. '+(period||'Insufficient dated feedback for trend comparisons.')+
    '\nLeading topics by review count. Topic | mentions | positive | negative | neutral'+(period?' | earlier | recent':'');
  for(const t of topics) {
    const line='\n'+[mask(t.topic),t.ids.length,t.positive.length,t.negative.length,t.neutral.length,...(period?[t.prior,t.recent]:[])].join(' | ');
    if(payload.summary.length+line.length>4200 || size()+JSON.stringify(line).length>10100) break;
    payload.summary+=line;
  }
  for (const {id,start} of rankEvidence(report,question)) {
    const raw=rows[id-1].text;
    const text=(start?'…':'')+short(mask(raw).slice(start).toWellFormed(),written<=6?1080:320);
    if(!text.trim()) continue;
    payload.evidence.push({id,text});
    if(size()>15800) {payload.evidence.pop(); continue;}
    if(payload.evidence.length>=50 || size()>15680) break;
  }
  if(!payload.evidence.length) throw Error('Add written feedback to generate findings.');
  return payload;
}

export async function analyze(data,plan,completed,send,progress) {
  const rows=data.rows.map(r=>({...r,tags:[]}));
  const counts=new Map();
  for(let i=0;i<plan.batches.length;i++) {
    const evidence=plan.batches[i];
    if(!completed[i]) {
      progress(i,plan.batches.length);
      const topics=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)).slice(0,24)
        .map(mask).filter(t=>t.length<=70 && JSON.stringify(t).length<95);
      const {items}=await send({op:'classify',topics,evidence});
      if(items.length!==evidence.length || !evidence.every(e=>items.some(t=>t.id===e.id && t.tags?.length))) {
        throw Error('A batch was incomplete. Retry to finish it.');
      }
      completed[i]=items;
    }
    for(const {id,tags} of completed[i]) {
      rows[plan.owner.get(id)].tags.push(...tags);
      for(const {topic} of tags) counts.set(topic,(counts.get(topic)||0)+1);
    }
  }
  progress(plan.batches.length,plan.batches.length);
  const report=aggregate({...data,rows});
  const input=synthesis(report);
  const narrative=await send(input);
  return {...report,...narrative,excerptCount:input.evidence.length};
}

export function replyPayload(row,tone) {
  const payload={op:'reply',tone,evidence:[{id:row.id,text:mask(row.text)}]};
  if(payload.evidence[0].text.length>15000||JSON.stringify(payload).length>15900) throw Error('This review is too long for a single reply. Select a shorter review.');
  return payload;
}
