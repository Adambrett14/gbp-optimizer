import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSample} from '../public/sample.mjs';
import {demoReport,demoAsk,demoReply} from '../public/demo.mjs';

const {rows} = makeSample();
function valid(refs, data=rows) {
  assert.ok(refs.length > 0 && refs.length <= 10);
  assert.equal(new Set(refs).size, refs.length);
  assert.ok(refs.every(id=>Number.isInteger(id) && data[id-1]?.text));
}

test('guided report ties every section to written evidence and includes four listing drafts', () => {
  const {insights,actions,listing} = demoReport(rows);
  assert.match(insights[0].detail,/67.*43/);
  assert.match(insights[1].detail,/4 of 154.*20 of 189/);
  assert.deepEqual(listing.map(c=>c.kind),['Profile check','Description','Category','Google post','FAQ']);
  assert.ok(actions.every(c=>/impact.*effort/.test(c.kind)));
  for (const card of [...insights,...actions,...listing]) {
    assert.ok(card.title && card.kind && card.detail.split(/\s+/).length < 55);
    valid(card.refs);
  }
});

test('evidence follows the requested row ordering, never old indices', () => {
  const reordered = rows.toReversed();
  const {insights} = demoReport(reordered);
  const byRef = i=>reordered[i-1];
  assert.ok(insights[0].refs.map(byRef).every(r=>r.tags.length===2 && r.tags[0].sentiment==='negative'));
  assert.ok(insights[1].refs.map(byRef).every(r=>r.tags[0].topic==='Saturday hours'));
  assert.ok(insights[1].refs.map(byRef).some(r=>r.date<'2026-09-22'));
  const parking = demoAsk('Do visitors have parking issues?',reordered);
  valid(parking.refs,reordered);
  assert.ok(parking.refs.map(byRef).every(r=>r.tags[0].topic==='Parking'));
});

test('offline questions use the sample counts and refuse unsupported conclusions', () => {
  const cases = [
    ['What needs fixing first?',/Saturday/],
    ['What got worse recently?',/4 of 154.*20 of 189/],
    ['What do customers love?',/89/],
    ['Why is maintenance mixed?',/67.*43/],
    ['Where is leasing falling short?',/21.*31/],
    ['How many ratings are included?',/317.*3\.53/],
    ['What is the Facebook star rating?',/None has a star/],
    ['What is our response rate?',/191 of 360/],
    ['What about noise?',/12 negative/],
    ['What amenities are mentioned?',/19 are positive/],
  ];
  for (const [question,expected] of cases) {
    const {answer,refs} = demoAsk(question,rows);
    assert.match(answer,expected);
    valid(refs);
  }
  for (const q of ['Who owns it?', 'What is the rent price?', '', 'How much revenue did we lose?']) {
    assert.deepEqual(demoAsk(q,rows).refs,[]);
  }
});

test('reply drafts stay private, address mixed feedback and avoid guessing at empty ratings', () => {
  const mixed = rows.find(r=>r.tags.length===2 && r.tags[0].sentiment==='negative');
  const answers = ['Warm','Apologetic','Firm'].map(tone=>demoReply(mixed,tone));
  assert.equal(new Set(answers).size,3);
  assert.ok(answers.every(text=>text.includes('privately')&&text.includes('repair work')));
  for (const row of rows) {
    const reply = demoReply(row,'Warm');
    assert.ok(reply.length>20 && reply.length<420);
    assert.ok(!reply.includes(row.author));
    assert.doesNotMatch(reply,/undefined|https?:/);
    if (!row.text) assert.doesNotMatch(reply,/maintenance|repair|parking|office hours/);
  }
});
