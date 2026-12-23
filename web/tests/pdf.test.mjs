import test from 'node:test';
import assert from 'node:assert/strict';
import { makePDF } from '../public/pdf.mjs';
import { reportSections } from '../public/export.mjs';

function inspect(report) {
  const bytes = makePDF(report);
  assert.ok(bytes instanceof Uint8Array);
  const file = new TextDecoder().decode(bytes);
  assert.match(file, /^%PDF-1\.7\n/);
  const offset = Number(file.match(/startxref\n(\d+)\n%%EOF\n$/)[1]);
  const [xref, spec, free, ...entries] = file.slice(offset).split('\n');
  assert.equal(xref, 'xref');
  assert.equal(free, '0000000000 65535 f ');
  const count = Number(spec.split(' ')[1]) - 1;
  assert.equal(entries[count], 'trailer');
  for (let i = 0; i < count; i++) {
    const position = Number(entries[i].slice(0, 10));
    assert.ok(file.startsWith((i + 1) + ' 0 obj\n', position));
  }
  const pages = Array.from(file.matchAll(/\/Length (\d+) >>\nstream\n(.*?)endstream/gs), match => {
    assert.equal(Number(match[1]), Buffer.byteLength(match[2]));
    return Array.from(match[2].matchAll(/(\S+) (\S+) Td <([a-f0-9]+)> Tj/g), line => ({
      x: Number(line[1]), y: Number(line[2]), text: Buffer.from(line[3], 'hex').toString('latin1'),
    }));
  });
  assert.equal(pages.length, Number(file.match(/\/Count (\d+)/)[1]));
  for (const [i, page] of pages.entries()) {
    assert.equal(page[0].text, 'Review Whisperer');
    assert.equal(page.at(-1).text, (i + 1) + ' / ' + pages.length);
    for (const line of page.slice(2, -2)) {
      assert.ok(line.y >= 72 && line.y <= 708, 'content must clear running headers and footers');
    }
  }
  return {file, pages};
}

test('PDF supports optional fields and skips blank sections', () => {
  const {pages} = inspect({sections:[{}, {items:[null, {}, {text:'Keep me'}]}]});
  assert.equal(pages.length, 1);
  assert.deepEqual(pages[0].slice(2,-2).map(line => line.text), ['Insider Report','Keep me']);
});

test('PDF keeps text out of the object syntax and preserves original Unicode text', () => {
  const {file,pages} = inspect({
    name:'Café',
    subtitle:'“Coffee” — €3',
    sections:[{title:'Notes',items:[{
      text:') Tj ET endstream endobj /OpenAction /JavaScript (',
      source:'東京',
    }]}],
  });
  assert.doesNotMatch(file, /\/OpenAction|\/JavaScript/);
  assert.ok(pages[0].some(line => line.text === 'Café'));
  assert.ok(pages[0].some(line => line.text === '\x93Coffee\x94 \x97 \x803'));
  assert.match(file, /\/ActualText <feff67714eac>/);
});

test('PDF wraps an unbroken token across pages without dropping letters', () => {
  const token = 'W'.repeat(17000);
  const {pages} = inspect({name:'A',sections:[{title:'B',items:[{heading:'C',text:token,source:'D'}]}]});
  assert.ok(pages.length > 5);
  const lines = pages.flat().filter(line => /^W+$/.test(line.text));
  assert.equal(lines.map(line => line.text).join(''), token);
  for (const line of lines) assert.ok(line.x + line.text.length * 11 * .944 <= 560);
  assert.ok(pages.at(-1).some(line => line.text === 'D'));
});

test('PDF keeps a short section with its evidence on the same page', () => {
  const {pages} = inspect({
    name:'Example',
    sections:Array.from({length:29}, (_, i) => ({
      title:'Finding ' + i,
      items:[{heading:'Detail ' + i, text:'Context ' + i, source:'Evidence ' + i}],
    })),
  });
  for (let i = 0; i < 29; i++) {
    const page = pages.find(lines => lines.some(line => line.text === 'Finding ' + i));
    assert.ok(page.some(line => line.text === 'Evidence ' + i));
  }
});

test('report links cards and topic examples back to unique, one-based review excerpts', () => {
  const rows = [
    {id:1, source:'Google', text:'Quick visit private@example.com', date:'2026-01-20', sentiment:'positive', rating:5, author:'private author'},
    {id:2, source:'Google', text:'Long wait', date:'2026-04-02', sentiment:'negative', reply:'private reply'},
    {id:3, source:'Yelp', text:'', date:'', sentiment:'unrated', rating:3},
  ];
  const sections = reportSections({
    rows, sample:true, profile:'private profile', duplicates:2, skipped:1,
    period:'January to March vs. April to June',
    topics:[{topic:'Wait time', ids:[1,2], positive:[1], negative:[2], neutral:[], recent:1, prior:1}],
    insights:[{kind:'Finding', title:'Inconsistent wait', detail:'Consider peak periods.', refs:[2,2,0,9000]}],
    actions:[{kind:'Week 1', title:'Time each visit', detail:'Track the wait.', refs:[2]}],
    listing:[{kind:'Profile check', title:'Verify hours', detail:'Confirm opening times.', refs:[1]}],
  });
  const raw = JSON.stringify(sections);
  assert.match(raw, /Fictional sample/);
  assert.match(raw, /2 with text.+1 rating only/);
  assert.match(raw, /1 positive.+0 mixed.+0 neutral.+1 negative/);
  assert.match(raw, /2 duplicates removed.+1 skipped/);
  assert.match(raw, /January to March vs. April to June/);
  assert.match(raw, /1 with an owner reply/);
  assert.doesNotMatch(raw, /private|#9000|#0|#2, #2/);
  assert.equal(sections[2].items[0].heading, 'Time each visit');
  assert.equal(sections[3].items[0].heading, 'Verify hours');
  assert.deepEqual(sections.at(-1).items.map(item => item.text), ['“Quick visit [redacted]”','“Long wait”']);
  assert.match(sections.at(-1).items[1].heading, /^#2 .+Google.+2026-04-02/);
  inspect({name:'Example',sections});
});

test('report handles sparse inputs and distinguishes missing profile data', () => {
  const sections = reportSections({rows:[{id:1, text:'',rating:4, source:'', sentiment:'unrated'}]});
  const raw = JSON.stringify(sections);
  assert.match(raw, /Unknown source/);
  assert.match(raw, /No written feedback/);
  assert.match(raw, /No profile text/);
  assert.doesNotMatch(raw, /undefined|NaN|Customer language|Fictional sample/);
});
