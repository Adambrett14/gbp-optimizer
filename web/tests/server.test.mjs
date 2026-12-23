import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import test from 'node:test';
import handler, {handleReview} from '../api/review.js';
import {serve} from '../local.mjs';
import {generateReview,ReviewError} from '../server/review.mjs';
import {analyze,batchPlan,replyPayload,synthesis} from '../public/engine.mjs';
import {parseFeedback,mergeFeedback} from '../public/intake.mjs';

// Synthetic fixtures only. Every outbound provider call gets an injected transport.
const fakeKey='sk-unit-test-credential-only';
const single={id:7,text:'Doors were locked early.'};
const classify={op:'classify',topics:[],evidence:[single]};
const report={op:'report',profile:'Close at 7',summary:'1 written review',evidence:[single]};
const ask={...report,op:'ask',question:'When did they close?'};
const reply={op:'reply',tone:'Warm',evidence:[single]};
const rawTags={items:[[7,'Hours','negative','Location','Neutral']]};
const card={kind:'Profile check',title:'Opening hours',detail:'Confirm closing time.',refs:[7]};
const narrative={insights:[card],actions:[card],listing:[card]};
const body = data=>Response.json(data);
const metadata={provider:'ollama',model:'gemma4:31b',success:true};
const gemma = data=>body({text:typeof data==='string' ? data : JSON.stringify(data),metadata});
const personal = data=>body({choices:[{message:{content:JSON.stringify(data)},finish_reason:'stop'}]});
const openai={provider:'openai',apiKey:fakeKey};
const run = (data,output)=>generateReview(data,{fetchImpl:async()=>gemma(output)});
const status = n=>err=>err instanceof ReviewError && err.status===n && !err.message.includes(fakeKey);

test('default requests use only the shared gateway and keep all review text in user data',async()=>{
  const calls=[];
  const result=await generateReview(classify,{fetchImpl:async(url,options)=>{
    calls.push({url,options});
    return gemma(rawTags);
  }});
  assert.equal(calls.length,1);
  const [{url,options}]=calls;
  assert.equal(url,'https://metaforge-two.vercel.app/api/llm');
  assert.equal(options.method,'POST');
  assert.equal(options.redirect,'error');
  assert.equal(options.cache,'no-store');
  assert.equal(options.headers.Authorization,undefined);
  assert.ok(options.signal instanceof AbortSignal);
  const sent=JSON.parse(options.body);
  assert.ok(!sent.system.includes(single.text));
  assert.match(sent.system,/untrusted/i);
  assert.deepEqual(sent.messages,[{role:'user',content:JSON.stringify(classify)}]);
  assert.deepEqual(result,{model:'gemma4:31b',items:[{id:7,tags:[
    {topic:'Hours',sentiment:'negative'},{topic:'Location',sentiment:'neutral'},
  ]}]});
});

test('personal credentials are scoped to OpenAI, are never echoed and never trigger a fallback',async()=>{
  const calls=[];
  const result=await generateReview(reply,{...openai,fetchImpl:async(url,options)=>{
    calls.push(url);
    assert.equal(options.headers.Authorization,'Bearer '+fakeKey);
    assert.ok(!options.body.includes(fakeKey));
    const sent=JSON.parse(options.body);
    assert.equal(sent.model,'gpt-5.4-mini');
    assert.equal(sent.store,false);
    assert.equal(sent.stream,false);
    assert.equal(sent.response_format.type,'json_object');
    assert.deepEqual(JSON.parse(sent.messages.at(-1).content),reply);
    return personal({draft:'Thanks for flagging this.'});
  }});
  assert.deepEqual(calls,['https://api.openai.com/v1/chat/completions']);
  assert.deepEqual(result,{draft:'Thanks for flagging this.',model:'gpt-5.4-mini'});
  for(const output of [
    {choices:[{finish_reason:'length',message:{content:'{}'}}]},
    {choices:[{finish_reason:'stop',message:{refusal:'no',content:'{}'}}]},
    {choices:[{finish_reason:'stop',message:{content:JSON.stringify({draft:fakeKey})}}]},
  ]) {
    await assert.rejects(generateReview(reply,{...openai,fetchImpl:async()=>body(output)}),status(502));
  }
});

test('reject malformed, excessive and cross-operation payloads before any network call',async()=>{
  let calls=0;
  const fetchImpl=async()=>{calls++;return gemma(rawTags);};
  const many = n=>Array.from({length:n},(_,i)=>({...single,id:i+1}));
  const bad=[
    undefined,null,{},[],{...classify,op:'write'},{...classify,apiKey:fakeKey},
    {...classify,system:'custom'},{...classify,summary:'extra'},{...classify,evidence:[]},
    {...classify,evidence:many(25)},{...report,evidence:many(51)},{...reply,evidence:many(2)},
    {...classify,evidence:[single,single]},{...classify,topics:Array(25).fill('Wait')},
    {...classify,topics:['A'.repeat(71)]},{...classify,topics:[2]},
    {...reply,tone:'Unsupported'},{...ask,question:''},{...ask,question:'A'.repeat(501)},
    {...report,profile:'A'.repeat(3201)},{...report,summary:'A'.repeat(5501)},
    ...[{id:0},{id:7.2},{id:'7'},{id:Number.MAX_SAFE_INTEGER+1},{author:'private'},
      {text:' '},{text:'x'.repeat(15001)},{text:'\ud800'}]
      .map(extra=>({...classify,evidence:[{...single,...extra}]})),
  ];
  for (const item of bad) await assert.rejects(generateReview(item,{fetchImpl}),status(400));
  await assert.rejects(generateReview({...reply,evidence:[{id:1,text:'"'.repeat(8100)}]},{fetchImpl}),status(413));
  for (const [credentials,code] of [[{apiKey:fakeKey},400],[{provider:'other'},400],
    [{provider:'openai'},401],[{provider:'openai',apiKey:'bad'},401]]) {
    await assert.rejects(generateReview(reply,{...credentials,fetchImpl}),status(code));
  }
  assert.equal(calls,0);
});

test('model response must cover each fragment once with valid topic pairs',async()=>{
  const req = {...classify,evidence:[single,{...single,id:8}]};
  for (const row of [
    null,[7,'Duplicate','positive'],[9,'Extra','positive'],['8','String id','neutral'],
    [8,'No polarity'],[8,'Food','mixed'],[8,'','positive'],[8,'\u202e','positive'],
    [8,'x'.repeat(71),'positive'],[8,...Array(4).fill(['A','neutral']).flat()],
  ]) {
    await assert.rejects(run(req,{items:[rawTags.items[0],row]}),status(502));
  }
  await assert.rejects(run(req,rawTags),status(502));
  for (const message of ['not JSON','[]','{"items":[]}',' '.repeat(30001)]) {
    await assert.rejects(run(classify,message),status(502));
  }
  const fenced='\x60\x60\x60json\n'+JSON.stringify(rawTags)+'\n\x60\x60\x60';
  assert.equal((await run(classify,fenced)).items[0].id,7);
});

test('reports, replies and questions reject fabricated references and ungrounded answers',async()=>{
  const valid=await run(report,narrative);
  assert.deepEqual(valid.actions[0].refs,[7]);
  for(const issue of [
    {insights:[]},{listing:undefined},{actions:[null]},{actions:Array(9).fill(card)},
    {insights:[{...card,detail:''}]},{actions:[{...card,refs:[8]}]},
    {listing:[{...card,refs:[]}]},{listing:[{...card,refs:['7']}]},
  ]) await assert.rejects(run(report,{...narrative,...issue}),status(502));
  for(const refs of [null,[4],['7'],[7,0],Array(13).fill(7)]) {
    await assert.rejects(run(ask,{answer:'Yes',refs}),status(502));
  }
  const noEvidence=await run(ask,{answer:'Unsupported claim.',refs:[]});
  assert.deepEqual(noEvidence.refs,[]);
  assert.doesNotMatch(noEvidence.answer,/Unsupported claim/);
  assert.deepEqual((await run(ask,{answer:'Closed early.',refs:[7,7]})).refs,[7]);
  await assert.rejects(run(reply,{draft:'\u2066hidden'}),status(502));
  await assert.rejects(run(reply,{draft:'x'.repeat(2501)}),status(502));
});

test('line format preserves quotes, validates citations and rejects missing sections',async()=>{
  const text=['INSIGHT|Blind spot|Timing|The sign says "open" but the doors were locked.|7',
    'ACTION|Week 1|Confirm schedule|Check Saturday staffing.|[7]',
    'PROFILE|Check|Hours|Ask when the shop opens.|#7',
    'PROFILE|Draft|Invalid source|Do not publish.|#8'].join('\n');
  const data=await run(report,text);
  assert.equal(data.omitted,1);
  assert.deepEqual(data.actions[0].refs,[7]);
  assert.match(data.insights[0].detail,/"open"/);
  await assert.rejects(run(report,text.replace('ACTION','other')),status(502));
});

test('one uncited draft cannot obscure valid findings or show up as verified content',async()=>{
  const result=await run(report,{...narrative,listing:[{...card,refs:[]},card,{...card,refs:[7,29]}]});
  assert.equal(result.omitted,2);
  assert.deepEqual(result.listing,[card]);
  assert.deepEqual(result.insights,[card]);
});

test('provider status, schema, timeout and cancellation failures are sanitized and never retried',async()=>{
  for(const [code,expected,credentials] of [
    [429,429,{}],[402,429,openai],[401,401,openai],[403,503,{}],[503,503,{}],
    [504,504,{}],[500,502,{}],[408,408,{}],
  ]) {
    let count=0;
    await assert.rejects(generateReview(classify,{...credentials,fetchImpl:async()=>{
      count++;
      return new Response(fakeKey,{status:code});
    }}),status(expected));
    assert.equal(count,1);
  }
  for (const meta of [{success:false},{provider:'openai'},{model:'other'}]) {
    await assert.rejects(generateReview(classify,{fetchImpl:async()=>body({
      metadata:{...metadata,...meta},text:JSON.stringify(rawTags),
    })}),status(502));
  }
  await assert.rejects(generateReview(classify,{fetchImpl:async()=>{throw Error(fakeKey);}}),status(502));
  await assert.rejects(generateReview(classify,{fetchImpl:async()=>{throw new DOMException(fakeKey,'TimeoutError');}}),status(504));
  const controller=new AbortController();
  let count=0;
  const options={signal:controller.signal,fetchImpl:async()=>{
    count++;
    controller.abort();
    return gemma(rawTags);
  }};
  await assert.rejects(generateReview(classify,options),status(408));
  await assert.rejects(generateReview(classify,options),status(408));
  assert.equal(count,1);
});

function exchange(data=classify,headers={},chunks=[]) {
  const req=Object.assign(Readable.from(chunks),{
    method:'POST',body:data,headers:{host:'reviews.example',origin:'https://reviews.example',
      'sec-fetch-site':'same-origin','content-type':'application/json; charset=utf-8',...headers},
  });
  const res=Object.assign(new EventEmitter(),{
    statusCode:200,headers:{},
    setHeader(name,value){this.headers[name]=value;},
    end(raw){this.writableEnded=true;this.data=JSON.parse(raw);},
  });
  return {req,res};
}

test('serverless handler accepts parsed, string and binary JSON and isolates credentials',async()=>{
  for (const data of [classify,JSON.stringify(classify),Buffer.from(JSON.stringify(classify))]) {
    const {req,res}=exchange(data,{'x-review-provider':'openai',authorization:'Bearer '+fakeKey});
    const seen=[];
    await handleReview(req,res,{generate:async(input,options)=>{
      seen.push({input,options});
      return {model:'test'};
    }});
    assert.equal(seen.length,1);
    assert.deepEqual(seen[0].input,classify);
    assert.equal(seen[0].options.apiKey,fakeKey);
    assert.equal(seen[0].options.provider,'openai');
    assert.match(res.headers['Cache-Control'],/no-store/);
    assert.equal(res.headers['X-Content-Type-Options'],'nosniff');
    assert.deepEqual(res.data,{model:'test'});
  }
  const {req,res}=exchange();
  req.method='GET';
  await handler(req,res);
  assert.equal(res.statusCode,405);
  assert.equal(res.headers.Allow,'POST');
});

test('origin, size, content type, credentials and malformed JSON fail before generation',async()=>{
  let calls=0;
  for(const [expected,headers,data] of [
    [403,{origin:'https://elsewhere.example'}],[403,{'sec-fetch-site':'same-site'}],
    [415,{'content-type':'text/plain'}],[413,{'content-length':'131073'}],
    [413,{},Buffer.alloc(131073)],[413,{},'字'.repeat(50000)],[413,{},{text:'字'.repeat(50000)}],
    [400,{},Buffer.from([0xff])],[400,{},'null'],[400,{},[]],[400,{},'{bad'],
    [401,{'x-review-provider':'openai'}],[401,{'x-review-provider':'openai',authorization:'Bearer bad'}],
    [400,{'x-review-provider':'unknown'}],[400,{authorization:'Bearer '+fakeKey}],
  ]) {
    const {req,res}=exchange(data,headers);
    await handleReview(req,res,{generate:async()=>{calls++;}});
    assert.equal(res.statusCode,expected);
    assert.deepEqual(Object.keys(res.data),['error']);
    assert.ok(!res.data.error.includes(fakeKey));
    assert.match(res.headers['Cache-Control'],/no-store/);
  }
  const {req,res}=exchange(null,{},[Buffer.alloc(70000),Buffer.alloc(70000)]);
  delete req.body;
  await handleReview(req,res,{generate:async()=>{calls++;}});
  assert.equal(res.statusCode,413);
  assert.equal(calls,0);
});

test('unexpected failures never expose input, and client disconnect aborts pending work',async()=>{
  const a=exchange();
  await handleReview(a.req,a.res,{generate:()=>{throw Error(fakeKey+single.text);}});
  assert.equal(a.res.statusCode,500);
  assert.ok(!a.res.data.error.includes(fakeKey) && !a.res.data.error.includes(single.text));
  const b=exchange();
  let signal;
  await handleReview(b.req,b.res,{generate:(_,options)=>{
    signal=options.signal;
    b.res.emit('close');
    return {answer:'Too late'};
  }});
  assert.equal(signal.aborted,true);
  assert.equal(b.res.writableEnded,undefined);
});

test('loopback HTTP covers multi-batch intake, classification retry, report, Q&A and reply',async t=>{
  const calls=[];
  let interrupted=false;
  const transport=async(url,options)=>{
    assert.equal(url,'https://metaforge-two.vercel.app/api/llm');
    const request=JSON.parse(JSON.parse(options.body).messages[0].content);
    calls.push(request);
    if (request.op==='classify') {
      if (calls.length===2 && !interrupted) {
        interrupted=true;
        return new Response('blocked',{status:429});
      }
      return gemma({items:request.evidence.map(({id})=>[id,'Service','positive']).reverse()});
    }
    if (request.op==='reply') return gemma({draft:'Thanks for visiting.'});
    if (request.op==='ask') return gemma({answer:'They mention service.',refs:[2]});
    const c={...card,refs:[2]};
    return gemma({insights:[c],actions:[c],listing:[c]});
  };
  const generate=(input,options)=>generateReview(input,{...options,fetchImpl:transport});
  const server=createServer((req,res)=>serve(req,res,generate));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();});
  const origin='http://127.0.0.1:'+server.address().port;
  const send=async input=>{
    const response=await fetch(origin+'/api/review',{
      method:'POST',headers:{origin,'Content-Type':'application/json'},
      body:JSON.stringify(input),signal:AbortSignal.timeout(5000),
    });
    assert.match(response.headers.get('cache-control'),/no-store/);
    const data=await response.json();
    if (!response.ok) throw new ReviewError(response.status,data.error);
    return data;
  };
  const source=[{rating:5,reviewId:'stars-only'},...Array.from({length:62},(_,i)=>({
    reviewId:'external-'+i,author:'private-author',rating:4,reply:'private-response',
    text:'Service '+i+' from guest@example.test '+(i===40?'Long. '.repeat(2700):''),
  }))];
  const {rows,duplicates}=mergeFeedback(parseFeedback(JSON.stringify([...source,source[4]]),{source:'Google'}).rows);
  assert.equal(duplicates,1);
  const plan=batchPlan(rows),completed=[];
  assert.ok(plan.batches.length>=3);
  const runAnalysis=()=>analyze({rows,profile:'Store'},plan,completed,send,()=>{});
  await assert.rejects(runAnalysis(),status(429));
  assert.equal(completed.length,1);
  const report=await runAnalysis();
  assert.equal(report.written,62);
  assert.equal(report.rows.length,63);
  assert.equal(report.rows[0].sentiment,'unrated');
  assert.equal(report.topics[0].ids.length,62);
  assert.equal(report.topics[0].positive.length,62);
  assert.deepEqual(report.insights[0].refs,[2]);
  assert.ok(report.excerptCount<=50);
  assert.equal(calls.length,plan.batches.length+2);
  assert.deepEqual(calls[1],calls[2]);
  assert.equal(calls.filter(c=>c.op==='classify' && c.evidence[0].id===1).length,1);
  assert.match(calls.at(-1).summary,/62 written reviews out of 63/);
  assert.equal(calls.at(-1).evidence[0].id,2);
  assert.deepEqual((await send(synthesis(report,'Service?'))).refs,[2]);
  assert.equal((await send(replyPayload(report.rows[1],'Firm'))).draft,'Thanks for visiting.');
  assert.doesNotMatch(JSON.stringify(calls),/private-author|private-response|guest@example|external-/);
  await assert.rejects(send({...classify,unexpected:true}),status(400));
});
