import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSample} from '../public/sample.mjs';

test('demo is reproducible, clearly fictional, and isolated across openings', () => {
  const a = makeSample(), b = makeSample();
  assert.deepEqual(a,b);
  assert.equal(a.name,'Juniper Row Apartments');
  assert.match(a.profile,/Fictional/);
  assert.match(a.profile,/Saturday 10 am–4 pm/);
  assert.match(a.profile,/Saturday by appointment only/);
  assert.match(a.profile,/juniper-row\.example/);
  a.rows[0].tags[0].topic = 'changed';
  a.rows.pop();
  assert.deepEqual(makeSample(),b);
});

test('360 reviews with distinct writing, ratings without prose and prose without stars', () => {
  const {rows,name} = makeSample();
  const written = rows.filter(r=>r.text);
  assert.equal(rows.length,360);
  assert.equal(new Set(rows.map(r=>r.externalId)).size,360);
  assert.equal(written.length,343);
  assert.equal(new Set(written.map(r=>r.text.toLowerCase().replace(/\W/g,''))).size,343);
  assert.equal(rows.filter(r=>r.rating !== null).length,317);
  assert.equal(rows.filter(r=>r.reply).length,191);
  assert.deepEqual(new Set(rows.map(r=>r.source)),new Set(['Google','Yelp','Apartments.com','Facebook']));
  for (const row of rows) {
    assert.equal(row.location,name);
    assert.ok(row.source === 'Facebook' ? row.rating === null : [1,2,3,4,5].includes(row.rating));
    assert.ok(row.text ? [1,2].includes(row.tags.length) : row.rating && !row.tags.length);
    assert.doesNotMatch(row.text,/undefined|\[object|\n/);
    assert.ok(row.tags.every(t=>t.topic && ['positive','negative','neutral'].includes(t.sentiment)));
    for (const key of ['text','source','date','author','reply','externalId','location']) {
      assert.equal(typeof row[key],'string');
    }
  }
});

test('linked themes change across two exact UTC windows and Saturday posts fit the calendar', () => {
  const {rows} = makeSample();
  assert.equal(rows[0].date,'2026-12-20');
  assert.equal(rows.at(-1).date,'2026-06-24');
  const has = (r,topic,sentiment)=>r.tags.some(t=>t.topic===topic&&t.sentiment===sentiment);
  const visits = rows.filter(r=>has(r,'Saturday hours','negative'));
  assert.ok(visits.every(r=>[0,6].includes(new Date(r.date).getUTCDay())));
  const count = group=>[group.filter(r=>r.date<'2026-09-22').length,group.filter(r=>r.date>='2026-09-22').length];
  assert.deepEqual(count(rows.filter(r=>r.text)),[154,189]);
  assert.deepEqual(count(visits),[4,20]);
  const updates = rows.filter(r=>has(r,'Maintenance updates','negative'));
  assert.deepEqual(count(updates),[26,41]);
  assert.equal(updates.filter(r=>has(r,'Maintenance work','positive')).length,43);
});
