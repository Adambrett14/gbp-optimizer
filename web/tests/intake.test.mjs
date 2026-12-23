import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFeedback,mergeFeedback} from '../public/intake.mjs';

test('a combined paste can switch sources without changing the active batch',()=>{
  const {rows}=parseFeedback('Google: I saw flowers.\nFacebook: Amazing flowers!\n\nYelp reviews\nEasy parking.');
  assert.deepEqual(rows.map(r=>r.source),['Google','Facebook','Yelp']);
  assert.equal(rows[2].text,'Easy parking.');
});

test('CSV honors quoted paragraphs, escaped delimiters, aliases, BOM and rating-only entries',()=>{
  const csv = '\uFEFFReviewer Name,Review Text,Stars,Review Date,Owner Reply,Platform,Review ID,Location\r\n' +
    'A,"Good, ""fast""\r\n\r\nand clear.",4.5,2024-02-29,"Thank you,\r\nA!",Google Maps,009,River\r\n' +
    'B,,2,2024-03-01,,Yelp,010,River\r\n';
  const parsed = parseFeedback(csv,{fileName:'my.CSV'});
  assert.deepEqual(parsed,{rows:[
    {author:'A',text:'Good, "fast"\n\nand clear.',rating:4.5,date:'2024-02-29',reply:'Thank you,\nA!',source:'Google',externalId:'009',location:'River'},
    {author:'B',text:'',rating:2,date:'2024-03-01',reply:'',source:'Yelp',externalId:'010',location:'River'}
  ],skipped:0,warnings:[]});
});

test('CSV does not shift misaligned columns or hide invalid values',()=>{
  const raw = 'Text,Rating,Date\nFirst,5/5,2025-04-01\nBad,missing\nSecond,8/10,05/06/24\nThird,0,2025-02-29\n,0,\n"Open quote';
  const {rows,warnings,skipped} = parseFeedback(raw);
  assert.equal(skipped,3);
  assert.deepEqual(rows.map(r=>[r.text,r.rating,r.date]),[['First',5,'2025-04-01'],['Second',null,''],['Third',null,'']]);
  assert.equal(warnings.length,3);
  assert.equal(parseFeedback('Review,Review\none,two').rows.length,0);
  assert.equal(parseFeedback('Email,Name\nabc,def',{fileName:'x.csv'}).rows.length,0);
});

test('recognizes semicolons, TSV, rating-only CSV and a single text column',()=>{
  assert.equal(parseFeedback('Body;Rating\n"Quick; clear";3 stars').rows[0].text,'Quick; clear');
  const {rows} = parseFeedback('review_text\tscore\tchannel\nHi\t1\tFB\nGood\t5\t',{fileName:'a.tsv',source:'Test'});
  assert.deepEqual(rows.map(r=>r.source),['Facebook','Test']);
  assert.equal(parseFeedback('rating\n4\n3',{fileName:'x.csv'}).rows.length,2);
  assert.equal(parseFeedback('reviews_text\nbad',{fileName:'x.csv'}).rows.length,0);
  assert.equal(parseFeedback('text\n"Hello, there"',{fileName:'x.csv'}).rows[0].text,'Hello, there');
});

test('Google reviews JSON keeps IDs, dates, nested author and business replies',()=>{
  const data = {reviews:[
    {name:'accounts/111/locations/abcd/reviews/xyz',reviewId:'xyz',reviewer:{displayName:'A'},comment:'Liked it.',starRating:'FIVE',createTime:'2024-02-29T23:59:59.123-05:00',reviewReply:{comment:'Thanks!'}},
    {name:'accounts/111/locations/abcd/reviews/only-stars',starRating:'TWO'}
  ],nextPageToken:'test'};
  const {rows,warnings} = parseFeedback(JSON.stringify(data));
  assert.deepEqual(rows,[
    {text:'Liked it.',rating:5,author:'A',reply:'Thanks!',date:'2024-02-29',source:'Google',location:'abcd',externalId:'xyz'},
    {text:'',rating:2,author:'',reply:'',date:'',source:'Google',location:'abcd',externalId:'only-stars'}
  ]);
  assert.equal(warnings.length,1);
});

test('nested collections retain locations and client overrides, not parent summary ratings',()=>{
  const data = {locations:[
    {name:'East',platform:'Yelp',rating:1,reviews:[{author:{name:'Sam'},text:'Nice',rating:4}]},
    {name:'West',source:'Google',reviews:[{text:{text:'Fast'},authorAttribution:{displayName:'J'},publishTime:'2023-10-02T17:00:00Z',rating:5}]}
  ]};
  const {rows} = parseFeedback(JSON.stringify(data));
  assert.deepEqual(rows.map(r=>[r.source,r.location,r.author,r.rating]),[['Yelp','East','Sam',4],['Google','West','J',5]]);
  const schema = {reviewBody:'Helpful.',author:{name:'Jim'},reviewRating:{ratingValue:'4'},datePublished:'2025-04-30'};
  const row = parseFeedback(JSON.stringify(schema),{source:'TrustPilot'}).rows[0];
  assert.deepEqual([row.text,row.author,row.rating,row.date,row.source],['Helpful.','Jim',4,'2025-04-30','Trustpilot']);
});

test('pasted Google profiles keep multiline text, separate owner replies, and preserve missing data',()=>{
  const raw = [
    'Demo branch','4.5','105 reviews','Sort by','Most relevant','Alex W.',
    'Local Guide · 14 reviews · 9 photos','★★★★★  2 months ago','New','Came here Tuesday.',
    'Would come back.','Helpful','Demo branch (Owner)','a month ago','We appreciate it!','See you again.',
    'Jess C.','1 review','Mar 20, 2025','Nice!','Share','Kim','2 reviews • 1 photo','★★★☆☆','yesterday'
  ].join('\n');
  const {rows,warnings} = parseFeedback(raw);
  assert.equal(rows.length,3);
  assert.deepEqual(rows[0],{text:'Came here Tuesday.\nWould come back.',source:'Google',author:'Alex W.',rating:5,date:'',reply:'We appreciate it!\nSee you again.',externalId:'',location:''});
  assert.deepEqual(rows.map(r=>[r.author,r.text,r.rating,r.date]).slice(1),[['Jess C.','Nice!',null,'2025-03-20'],['Kim','',3,'']]);
  assert.match(warnings.join(' '),/Relative/);
});

test('structured blocks accept fields, missing ratings, owner replies, and missing timestamps',()=>{
  const raw = 'Reviewer: Al\nStars: ★★★☆☆\nDate: Apr 2, 2024\nReview: Fast.\nLine two\nOwner reply: Thanks.\nWe will improve.\n\nReviewer: Jo\nRating: 5 out of 5\nReview: Excellent';
  const {rows} = parseFeedback(raw,{source:'Yelp'});
  assert.deepEqual(rows.map(r=>[r.author,r.rating,r.date,r.text,r.reply,r.source]),[
    ['Al',3,'2024-04-02','Fast.\nLine two','Thanks.\nWe will improve.','Yelp'],
    ['Jo',5,'','Excellent','','Yelp']]);
});

test('standalone star lines and dates can delimit review blocks',()=>{
  const {rows} = parseFeedback('Ana\n⭐⭐⭐⭐⭐\n2 days ago\nWarm welcome.\n\nBea\n★★★☆☆\n2025-01-03\nOkay… More');
  assert.deepEqual(rows.map(r=>[r.author,r.rating,r.date,r.text]),[['Ana',5,'','Warm welcome.'],['Bea',3,'2025-01-03','Okay…']]);
  const inline = parseFeedback('★★★★★ Excellent\n★★☆☆☆ Slow');
  assert.deepEqual(inline.rows.map(r=>r.text),['Excellent','Slow']);
});

test('plain text keeps paragraphs where available, otherwise each line is one entry',()=>{
  const txt = parseFeedback('Speedy service,\r\ndelivered on time.\r\n\r\nSlow on Friday.');
  assert.deepEqual(txt.rows.map(r=>r.text),['Speedy service,\ndelivered on time.','Slow on Friday.']);
  assert.ok(txt.warnings.length);
  const single = parseFeedback('Loved it\n5 kids attended\nTerrible coffee',{source:'Local survey'});
  assert.equal(single.rows.length,3);
  assert.ok(single.rows.every(r=>r.source === 'Local survey' && r.rating === null && !r.date));
  assert.equal(parseFeedback('10 out of 10 would go back.').rows[0].rating,null);
});

test('invalid JSON or binary is not recycled as customer testimony',()=>{
  for (const raw of ['','\0bad','[{"rating":5},','{invalid','[]','{"reviews":[]}']) {
    const {rows,warnings} = parseFeedback(raw);
    assert.ok(!rows.length && warnings.length);
  }
  const lines = parseFeedback('{"review":"A"}\nbad\n{"review":"B"}',{fileName:'batch.jsonl'});
  assert.equal(lines.rows.length,2);
  assert.equal(lines.skipped,1);
});

test('dedup is stable and constrained to platform, branch and ID, and merges missing replies',()=>{
  const item = parseFeedback('Good',{source:'Google'}).rows[0];
  Object.assign(item,{externalId:'x',location:'East',rating:4});
  const raw = [item,{...item,reply:'Thanks'},{...item,text:'Edited'},{...item,location:'West'},
    {...item,externalId:'different'},{...item,source:'Yelp'}];
  const {rows,warnings,duplicates} = mergeFeedback(raw);
  assert.equal(rows.length,4);
  assert.equal(duplicates,2);
  assert.equal(rows[0].reply,'Thanks');
  assert.equal(item.reply,'');
  assert.equal(rows[0].text,'Good');
  assert.ok(warnings.length);
});

test('unidentified short or rating-only reviews are retained, lengthy exact imports deduplicate',()=>{
  const repeated = 'The museum was open late and we saw the tram exhibit with my cousin.';
  const items = parseFeedback(JSON.stringify([{rating:4},{text:'Good'},{text:repeated}])).rows;
  const {rows,warnings,duplicates} = mergeFeedback([...items,...items,{...items[2],author:'Someone else'}]);
  assert.equal(duplicates,1);
  assert.equal(rows.length,6);
  assert.ok(warnings.length);
});

test('Google paste handles date before star line, attached reply date and blank source',()=>{
  const raw = 'Alex\nLocal Guide\n2 reviews · 1 photo\n2 days ago\n★★★★☆\nFast service\nResponse from the owner a day ago\nThanks!\n\nSam\n1 review\nSep 2, 2025 · ★★★☆☆\nFine.';
  const result = parseFeedback(raw,{source:'Unknown'});
  assert.deepEqual(result.rows.map(r=>[r.source,r.author,r.text,r.rating,r.date,r.reply]),[
    ['Google','Alex','Fast service',4,'','Thanks!'],
    ['Google','Sam','Fine.',3,'2025-09-02','']
  ]);
});

test('business average is not interpreted as one customer rating',()=>{
  const item = {name:'West',rating:4.7,userRatingCount:200};
  const summary = parseFeedback(JSON.stringify(item));
  assert.equal(summary.rows.length,0);
  assert.equal(summary.skipped,1);
  const detailed = parseFeedback(JSON.stringify({...item,reviews:[{rating:1},{rating:2}]}));
  assert.deepEqual(detailed.rows.map(r=>[r.source,r.location,r.rating]),[['Google','West',1],['Google','West',2]]);
});

test('flattened Google fields, pipe-separated labels, and missing dates',()=>{
  const sheet = 'reviewId,reviewer.displayName,starRating,comment,reviewReply.comment,createTime\nx,K,FOUR,"Long wait","Sorry",2024-05-08T10:30:00Z';
  const record = parseFeedback(sheet).rows[0];
  assert.deepEqual([record.externalId,record.author,record.rating,record.text,record.reply,record.date],['x','K',4,'Long wait','Sorry','2024-05-08']);
  const raw = 'Author: Bo | Rating: 3 | Date: yesterday | Review: Nice enough\nAuthor: Lee | Rating: 4 | Review: Neat';
  assert.deepEqual(parseFeedback(raw).rows.map(r=>[r.author,r.rating,r.date,r.text]),[['Bo',3,'','Nice enough'],['Lee',4,'','Neat']]);
});
