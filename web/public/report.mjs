import {synthesis,replyPayload} from './engine.mjs';
import {demoAsk,demoReply} from './demo.mjs';
import {makePDF} from './pdf.mjs';
import {reportSections} from './export.mjs';

const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!==undefined) node.textContent=text;
  if(cls) node.className=cls;
  return node;
};
const button=(text,fn,cls='link')=>{
  const b=el('button',text,cls); b.type='button'; b.onclick=fn; return b;
};
const note=text=>el('p',text,'note');
const label=r=>['#'+r.id,r.source,r.location,r.date,r.rating?r.rating+'/5':''].filter(Boolean).join('  ·  ');
const copy=text=>button('Copy',async e=>{
  const b=e.currentTarget;
  try {
    await navigator.clipboard.writeText(typeof text==='function'?text():text);
    b.textContent='Copied';
  } catch { b.textContent='Select the text to copy'; }
  setTimeout(()=>{b.textContent='Copy';},2400);
});
export function openReviews(title,rows,choose) {
  const dialog=$('sources'), input=$('search'), results=$('results'), more=$('more');
  $('sourceTitle').textContent=title+' · '+rows.length;
  input.value='';
  let limit=20;
  function refresh() {
    const q=input.value.toLowerCase().trim();
    const matching=q?rows.filter(r=>[label(r),r.text,r.reply,...(r.tags||[]).map(t=>t.topic)].join(' ').toLowerCase().includes(q)):rows;
    results.replaceChildren();
    if(!matching.length) results.append(note('No matching reviews.'));
    for(const row of matching.slice(0,limit)) {
      const article=el('article');
      article.append(el('div',label(row),'eyebrow'),el('p',row.text||'Rating only'));
      if(row.reply) article.append(el('small','Owner reply · '+row.reply));
      if(choose && row.text) article.append(button('Reply to #'+row.id+' →',()=>{dialog.close();choose(row);}));
      results.append(article);
    }
    more.hidden=limit>=matching.length;
    more.textContent='Show more · '+(matching.length-limit)+' left';
  }
  input.oninput=()=>{ limit=20; refresh(); };
  more.onclick=()=>{limit+=30;refresh();};
  dialog.onclose=()=>{
    input.value=''; results.replaceChildren(); input.oninput=more.onclick=dialog.onclose=null;
  };
  refresh(); dialog.showModal(); dialog.scrollTop=0;
}

function preparePrint(report) {
  const out=$('printout');
  out.replaceChildren(el('h1','Insider Report'),el('h2',report.name));
  for(const section of reportSections(report)) {
    out.append(el('h2',section.title));
    for(const {heading,text,source} of section.items) {
      const entry=el('article');
      if(heading) entry.append(el('h3',heading));
      if(text) entry.append(el('p',text));
      if(source) entry.append(el('small',source));
      out.append(entry);
    }
  }
}

export function showReport(report,send,back) {
  const {name,rows,topics,sample,written,period}=report;
  const view=$('view'), tabs=$('tabs'), metrics=$('metrics');
  let controller, selected=rows.find(r=>!r.reply && r.tags.some(t=>t.sentiment==='negative')) || rows.find(r=>r.text);
  const choose=row=>{selected=row;tab('Reply');};
  const see=(title,ids)=>openReviews(title,ids.map(id=>rows[id-1]),choose);
  const sources=refs=>button('See '+(refs.length===1?'review #'+refs[0]:refs.length+' reviews')+' ↗',()=>see('Supporting reviews',refs),'ref');
  const history=[];
  let draft='',tone='Warm';
  $('back').onclick=()=>{
    controller?.abort();
    window.onbeforeprint=null;
    for(const k of ['view','tabs','metrics','printout','business','scope']) $(k).replaceChildren();
    $('download').onclick=$('back').onclick=$('print').onclick=null;
    back();
  };
  $('mode').textContent=sample?'Fictional sample  /  No credits used':'Your feedback  /  '+(report.model==='gemma4:31b'?'Gemma 4 31B':'GPT-5.4 mini');
  $('business').textContent=name;
  const replies=rows.filter(r=>r.reply);
  const counts=[
    [rows.length+' reviews',rows],
    [written+' with text',rows.filter(r=>r.text)],
    [replies.length+' owner replies',replies],
    ['Search reviews ↗',rows]
  ];
  metrics.replaceChildren(...counts.map(([label,group])=>button(label,()=>openReviews('Customer reviews',group,choose))));
  $('scope').textContent=sample?'This walkthrough uses prepared findings, topic-based answers and draft templates for a fictional business. Your own reviews use the selected AI provider.':
    'All '+written+' written reviews were analyzed. The report uses topic totals and '+report.excerptCount+' selected excerpts. '+report.duplicates+' duplicates removed · '+report.skipped+' entries skipped. Check the evidence before acting. A reference can point to a real review and still misinterpret it.';
  if(report.omitted) $('scope').textContent+=' Omitted '+report.omitted+' incomplete or unsupported report items.';
  const print=()=>preparePrint(report);
  window.onbeforeprint=print;
  $('print').onclick=()=>{print(); window.print();};
  $('download').onclick=()=>{
    try {
      const pdf=makePDF({name,subtitle:'Review analysis and 30-day plan',sections:reportSections(report)});
      const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));
      const a=el('a'); a.href=url; a.download='Insider-Report.pdf'; document.body.append(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    } catch { $('download').textContent='Use Print to save a PDF'; $('download').onclick=$('print').onclick; }
  };

  function cards(list,editable=false) {
    const group=el('div',undefined,'cards');
    for(const c of list) {
      const article=el('article',undefined,'panel');
      const controls=el('div',undefined,'actions');
      controls.append(sources(c.refs));
      if(editable) controls.append(copy(c.detail));
      article.append(el('div',c.kind,'eyebrow'),el('h3',c.title),el('p',c.detail),controls);
      group.append(article);
    }
    view.append(group);
  }
  function patterns() {
    view.append(el('h2','How customers feel'));
    const pills=el('div',undefined,'pills');
    const groups=['positive','mixed','negative','neutral','unrated'];
    for(const sentiment of groups) {
      const ids=rows.filter(r=>r.sentiment===sentiment).map(r=>r.id);
      const title=sentiment==='unrated'?'rating only':sentiment;
      if(ids.length) pills.append(button(ids.length+' '+title,()=>see(title,ids)));
    }
    view.append(pills,el('h2','What comes up most'));
    view.append(note('One review can cover several topics. Click a topic to read the original feedback. '+(period?'Earlier → recent counts cover '+period+'. Review volume can change.':'A trend needs at least five dated written reviews in each of two consecutive 90-day windows.')));
    const list=el('div',undefined,'topic-list');
    for(const t of topics) {
      const item=button('',()=>see(t.topic,t.ids),'topic');
      const mix=['positive','negative','neutral'].filter(k=>t[k].length).map(k=>t[k].length+' '+k).join(' · ');
      item.append(el('strong',t.topic+' ('+t.ids.length+')'),el('span',mix),el('span',period?t.prior+' → '+t.recent:'View ↗'));
      list.append(item);
    }
    view.append(list,el('h2','Where the feedback came from'));
    const bySource=el('div',undefined,'pills');
    for(const [name,n] of report.sources) {
      bySource.append(button(name+' · '+n,()=>openReviews(name,rows.filter(r=>r.source===name),choose)));
    }
    view.append(bySource,note(report.dated+' written reviews include a date. '+(rows.length-replies.length)+' entries have no recorded owner reply. Missing details may reflect the export.'));
    const unresolved=rows.filter(r=>!r.reply && r.tags.some(t=>t.sentiment==='negative'));
    if(unresolved.length) view.append(button('Review '+unresolved.length+' complaints without a recorded reply ↗',()=>openReviews('No recorded reply',unresolved,choose),'outline'));
  }

  function profile() {
    view.append(el('h2','Google Business Profile'));
    if(report.profile) {
      view.append(note('Compare the feedback with your supplied details. Verify current hours, services, categories and claims before using any draft.'));
      const d=el('details'); d.append(el('summary','See supplied profile text'),el('p',report.profile)); view.append(d);
    } else view.append(note('No listing was supplied. Use these as checks and draft ideas. Add your profile text on the intake screen for a comparison.'));
    cards(report.listing,true);
    const check=el('details');
    check.append(el('summary','Before updating your listing'));
    for(const text of ['Does the primary category describe what people actually come for?','Does the description name the area served and specific services?','Do hours and appointment rules match your website?','Can customers see recent photos of the features they mention?','Are service names and availability accurate?']) {
      check.append(el('p','• '+text));
    }
    view.append(check);
  }

  async function run(b,notice,work) {
    if(controller) return;
    const current=controller=new AbortController();
    const original=b.textContent;
    b.disabled=true; b.textContent='Working…'; notice.textContent='';
    try { await work(current.signal); }
    catch(err) {if(!current.signal.aborted) notice.textContent=err.message;}
    finally {
      b.disabled=false; b.textContent=original;
      if(controller===current) controller=null;
    }
  }

  function ask() {
    view.append(el('h2','Ask the reviews'));
    view.append(note(sample?'Explore the fictional reviews with prepared answers by topic.':'Each question uses one call. We search the full set and send matching excerpts with topic counts and your profile text. Check the cited reviews.'));
    const form=el('form',undefined,'askbox');
    const input=el('input');input.required=true;input.maxLength=500;input.autocomplete='off';input.placeholder='What keeps coming up?';input.setAttribute('aria-label','Question about reviews');
    const b=el('button','Ask →','primary');
    const notice=note(''); notice.setAttribute('role','alert');
    const answers=el('div');answers.setAttribute('aria-live','polite');
    const suggestions=el('div',undefined,'pills');
    for(const q of ['What should we fix first?','What do people praise?',sample?'What changed on Saturdays?':'What surprised customers?']) {
      suggestions.append(button(q,()=>{input.value=q;input.focus();}));
    }
    const show=({q,answer,refs})=>{
      const article=el('article',undefined,'panel answer'); article.append(el('strong',q),el('p',answer));
      const tools=el('div',undefined,'actions');
      if(refs.length) tools.append(sources(refs));
      tools.append(copy(answer)); article.append(tools); answers.prepend(article);
    };
    history.forEach(show);
    form.append(input,b); view.append(form,suggestions,notice,answers);
    form.onsubmit=e=>{
      e.preventDefault(); const q=input.value.trim(); if(!q) return;
      run(b,notice,async signal=>{
        const result=sample?demoAsk(q,rows):await send(synthesis(report,q),signal);
        signal.throwIfAborted();
        const entry={q,...result};
        history.push(entry);show(entry); input.value='';
      });
    };
  }
  function reply() {
    const row=selected;
    const heading=el('div',undefined,'row');
    heading.append(el('h2','Draft a reply'),button('Choose review ↗',()=>openReviews('Choose a review',rows.filter(r=>r.text),choose),'outline'));
    const excerpt=el('div',undefined,'reviewText');excerpt.append(el('span',label(row),'eyebrow'),document.createTextNode(row.text));
    if(row.reply) excerpt.append(el('small','Recorded reply · '+row.reply));
    const tools=el('div',undefined,'row'),select=el('select'); select.setAttribute('aria-label','Tone');
    for(const t of ['Warm','Apologetic','Firm']) select.append(el('option',t));
    select.value=tone;
    const output=el('div',undefined,'copyArea');
    const render=()=>{
      output.replaceChildren();
      if(!draft) return;
      const text=el('textarea');text.value=draft;text.setAttribute('aria-label','Edit reply');
      text.oninput=()=>{draft=text.value;};
      output.append(text,copy(()=>text.value));
    };
    select.onchange=()=>{tone=select.value;draft='';render();};
    const notice=note(''); notice.setAttribute('role','alert');
    const b=button('Draft reply →',()=>run(b,notice,async signal=>{
      const prev=tone;
      const result=sample?demoReply(row,tone):(await send(replyPayload(row,tone),signal)).draft;
      signal.throwIfAborted();
      if(prev===tone) {draft=result;render();}
    }),'primary');
    tools.append(select,b);render();
    view.append(heading,excerpt,note((sample?'This example uses a template.':'Each draft sends this review and tone for one call.')+' Edit before sharing. Nothing is posted automatically.'),tools,notice,output);
  }
  function tab(name) {
    controller?.abort();controller=null;
    if(name==='Reply' && view.dataset.id!==String(selected.id)) draft='';
    view.dataset.id=String(selected.id);
    for(const b of tabs.children) b.setAttribute('aria-pressed',String(b.textContent===name));
    view.replaceChildren();
    if(name==='Findings') {
      if(written<10) view.append(note('Small sample · Treat these as leads to investigate. More reviews will help separate isolated experiences from patterns.'));
      cards(report.insights);
    }
    if(name==='Patterns') patterns();
    if(name==='30-day plan') { view.append(el('h2','What to tackle first'),note('Impact and effort are estimates. Check the evidence and choose an owner for each step.'));cards(report.actions,true); }
    if(name==='Google profile') profile();
    if(name==='Ask') ask();
    if(name==='Reply') reply();
    if(tabs.getBoundingClientRect().top<0) tabs.scrollIntoView({block:'start'});
  }
  tabs.replaceChildren(...['Findings','Patterns','30-day plan','Google profile','Ask','Reply'].map(name=>button(name,()=>tab(name),'tab')));
  tab('Findings');
}
