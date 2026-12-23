import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregate, analyze, batchPlan, mask, replyPayload, synthesis,
} from '../public/engine.mjs';

const tag = (topic, sentiment='positive') => ({topic,sentiment});
const row = (text, extra={}) => ({
  text, source:'Google', rating:null, date:'', reply:'', author:'', location:'', externalId:'',
  tags:text ? [tag('Service')] : [], ...extra,
});
const reportFor = (rows, profile='') => aggregate({rows,profile});
const classified = evidence => ({items:evidence.map(({id})=>({id,tags:[tag('Helpfulness')]}))});
const fakeKey = 'sk-unit-test-only-not-an-actual-credential';
const contact = 'private@example.test +1 (555) 555-0100';
const privateText = contact+' '+fakeKey+' password=examplePassword Bearer test_bearer_value';
const privatePattern = /private@example|555[- )]|sk-unit-test|examplePassword|test_bearer_value|hidden-metadata/;

test('all outbound operations mask common contact details and omit private row metadata',()=>{
  const text = 'The queue was short. '+privateText;
  const input = row(text,{
    author:'hidden-metadata-author',reply:'hidden-metadata-reply',
    externalId:'hidden-metadata-id',location:'hidden-metadata-address',source:'hidden-metadata-source'
  });
  const report = reportFor([input],privateText);
  const payloads = [
    batchPlan([input]).batches, synthesis(report), synthesis(report,'Was it quick? '+privateText),
    replyPayload(report.rows[0],'Warm'),
  ];
  assert.match(mask(text),/The queue was short/);
  assert.match(mask(text),/\[redacted\]/);
  assert.match(mask(text),/\[phone\]/);
  for (const payload of payloads) assert.doesNotMatch(JSON.stringify(payload),privatePattern);
  assert.equal(input.text,text);
  assert.equal(report.rows[0].author,'hidden-metadata-author');
});

test('fragmentation respects JSON escaping and Unicode, preserving every written review',()=>{
  const long = 'x'.repeat(9999)+'🌙'+'a'.repeat(20001)+'\n\\\t"'.repeat(4300)+'End.';
  const rows = [row(''),row(long),row('   '),row('Hi'),...Array.from({length:52},()=>row('Great 🌿'))];
  const {batches,owner} = batchPlan(rows);
  assert.ok(batches.length>3);
  const assembled = rows.map(()=>'');
  let id=0;
  for (const batch of batches) {
    assert.ok(batch.length>0 && batch.length<=24);
    assert.ok(JSON.stringify(batch).length<=11602);
    for (const item of batch) {
      assert.deepEqual(Object.keys(item).sort(),['id','text']);
      assert.equal(item.id,++id);
      assert.ok(item.text.isWellFormed());
      assembled[owner.get(item.id)]+=item.text;
    }
  }
  assert.equal(owner.size,id);
  assert.deepEqual(assembled,rows.map(r=>r.text.trim()?r.text:''));
  assert.deepEqual(batchPlan([row('',{rating:4})]).batches,[]);
});

test('counts are per review, with mixed sentiment, grouped topics, and separate rating-only rows',()=>{
  const rows = [
    row('Great service, slow queue.',{tags:[tag('Customer service'),tag('CUSTOMER   SERVICE'),tag('Wait','negative')]}),
    row('',{rating:2,source:'Yelp'}),
    row('Mixed experience.',{tags:[tag('wait'),tag('Wait','negative'),tag('Wait','negative')]}),
    row('Only a comment.',{tags:[tag('Wait','neutral')],source:'Other'}),
  ];
  const report=reportFor(rows);
  assert.equal(report.written,3);
  assert.equal(report.dated,0);
  assert.equal(report.period,null);
  assert.deepEqual(report.sources,[['Google',2],['Yelp',1],['Other',1]]);
  assert.deepEqual(report.rows.map(r=>r.sentiment),['mixed','unrated','mixed','neutral']);
  assert.deepEqual(report.topics[0],{topic:'Wait',ids:[1,3,4],positive:[3],negative:[1,3],neutral:[4],recent:0,prior:0});
  assert.deepEqual(report.topics[1].positive,[1]);
  assert.match(synthesis(report).summary,/3 written reviews out of 4/);
  assert.deepEqual(synthesis(report).evidence.map(e=>e.id).sort(),[1,3,4]);
  assert.equal(rows[0].tags.length,3);
  assert.equal(rows[0].id,undefined);
});

test('trend comparisons require five written reviews in each adjacent 90-day period',()=>{
  const end = Date.UTC(2025,6,1);
  const ago = days => new Date(end-days*86400000).toISOString().slice(0,10);
  const written = [0,1,2,3,89,90,91,92,93,179,180].map(days=>row('Test '+days,{
    date:ago(days),tags:[tag('Hours'),tag('Hours','negative')],
  }));
  const extra = [row('Undated'),row('Broken date',{date:'invalid'}),row('',{rating:4,date:ago(-365)})];
  const report = reportFor([...written,...extra]);
  assert.equal(report.dated,11);
  assert.equal(report.topics[0].recent,5);
  assert.equal(report.topics[0].prior,5);
  assert.match(report.period,/5 written.*5 written/);
  assert.match(synthesis(report).summary,/earlier \| recent/);
  const sparse=reportFor([...written.slice(0,9),...extra]);
  assert.equal(sparse.period,null);
  assert.match(synthesis(sparse).summary,/Insufficient dated/);
});

test('synthesis ranks rare issues, limits excerpts and never substitutes sample size for coverage',()=>{
  const rows = Array.from({length:350},(_,i)=>row('Ordinary experience '+i+' '+'a'.repeat(400)));
  rows.push(row('b'.repeat(950)+' leak at the elevator.',{tags:[tag('Lift','negative')]}));
  const report=reportFor(rows);
  const payload=synthesis(report,'What about the elevator?');
  assert.equal(payload.op,'ask');
  assert.equal(payload.evidence[0].id,351);
  assert.match(payload.evidence[0].text,/elevator/);
  assert.ok(payload.evidence.length<=50);
  assert.ok(JSON.stringify(payload).length<=15800);
  assert.equal(new Set(payload.evidence.map(e=>e.id)).size,payload.evidence.length);
  assert.match(payload.summary,/351 written reviews out of 351/);
  assert.match(payload.summary,/Service \| 350/);
  assert.ok(synthesis(report).evidence.some(e=>e.id===351));
});

test('invalid coverage and oversized questions, profiles or replies fail before submission',()=>{
  assert.throws(()=>reportFor([row('Covered'),row('Missed',{tags:[]})]),/missing/i);
  assert.throws(()=>synthesis(reportFor([row('',{rating:4})])),/written/i);
  assert.throws(()=>synthesis(reportFor([row('Fine')],'a'.repeat(3201))),/shorten/i);
  assert.throws(()=>synthesis(reportFor([row('Fine')]),'a'.repeat(501)),/shorten/i);
  assert.throws(()=>replyPayload({id:1,text:'x'.repeat(15001)},'Firm'),/long/i);
  assert.throws(()=>replyPayload({id:1,text:'"'.repeat(8100)},'Firm'),/long/i);
});

test('keyword offsets are evaluated after masking, including long runs of redacted data',()=>{
  const input = row('example@long.example.test '.repeat(65)+'The saffron tasted fresh.');
  const request = synthesis(reportFor([input]),'Saffron?');
  assert.match(request.evidence[0].text,/saffron/);
  assert.doesNotMatch(request.evidence[0].text,/@/);
});

test('partial classification cannot become a report or a reusable batch',async()=>{
  const data={rows:[row('One'),row('Two')],profile:''};
  const plan=batchPlan(data.rows);
  const broken=[
    [{id:1,tags:[tag('Food')]}],
    [{id:1,tags:[tag('Food')]},{id:1,tags:[tag('Food')]}],
    [{id:1,tags:[]},{id:2,tags:[tag('Food')]}],
  ];
  for (const items of broken) {
    const completed=[];
    await assert.rejects(analyze(data,plan,completed,async ({op})=>{
      assert.equal(op,'classify');
      return {items};
    },()=>{}),/incomplete/i);
    assert.deepEqual(completed,[]);
  }
});

test('retries reuse completed batches, including after a failed narrative request',async()=>{
  const data={rows:Array.from({length:55},(_,i)=>row('Note '+i)),profile:''};
  const plan=batchPlan(data.rows), completed=[], attempts=[], progress=[];
  let failedBatch=false, failedReport=false;
  const send = async payload=>{
    if (payload.op==='report') {
      attempts.push('report');
      if (!failedReport) {failedReport=true;throw Error('interrupted');}
      return {model:'offline-test',insights:[]};
    }
    const first=payload.evidence[0].id;
    attempts.push(first);
    if (first>1) assert.deepEqual(payload.topics,['Helpfulness']);
    if (first===25 && !failedBatch) {failedBatch=true;throw Error('rate limit');}
    return classified(payload.evidence);
  };
  const run=()=>analyze(data,plan,completed,send,(i,n)=>progress.push([i,n]));
  await assert.rejects(run(),/rate limit/);
  assert.equal(completed.length,1);
  await assert.rejects(run(),/interrupted/);
  assert.equal(completed.length,3);
  const report=await run();
  assert.deepEqual(attempts,[1,25,25,49,'report','report']);
  assert.equal(report.written,55);
  assert.equal(report.topics[0].ids.length,55);
  assert.equal(report.excerptCount,50);
  assert.deepEqual(progress.at(-1),[3,3]);
  assert.deepEqual(data.rows[0].tags,[tag('Service')]);
});
