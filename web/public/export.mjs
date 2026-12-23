// A single plain-text report for the download, browser printout and accessible views.
import {mask} from './engine.mjs';

const join = parts => parts.filter(Boolean).join('  ·  ');
const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');
const platform = row => mask(row.source?.trim() || 'Unknown source');

function excerpt(text) {
  const clean = mask(text.trim().replace(/\s+/gu, ' '));
  const chars = Array.from(clean);
  if (chars.length <= 310) return clean;
  const prefix = chars.slice(0, 310).join('');
  const space = prefix.lastIndexOf(' ');
  return (space >= 230 ? prefix.slice(0, space) : prefix) + '…';
}

export function reportSections(report) {
  const {rows = [], topics = [], duplicates = 0, skipped = 0, sample, profile, period} = report;
  const byId = new Map(rows.map(row => [row.id, row]));
  const sources = new Map();
  const sentiments = {positive:0, mixed:0, neutral:0, negative:0};
  const dates = [];
  let written = 0, ratings = 0, replies = 0;
  for (const row of rows) {
    const key = platform(row);
    if (!sources.has(key)) sources.set(key, {count:0, written:0});
    const source = sources.get(key);
    source.count++;
    if (row.text?.trim()) {
      source.written++;
      written++;
      if (Object.hasOwn(sentiments, row.sentiment)) sentiments[row.sentiment]++;
    }
    if (row.date) dates.push(row.date);
    if (row.rating != null && row.rating !== '') ratings++;
    if (row.reply?.trim()) replies++;
  }
  dates.sort();
  const range = dates.length && dates[0] !== dates.at(-1) ? dates[0] + ' to ' + dates.at(-1) : dates[0];
  const sections = [];
  const add = (title, items) => { if (items.length) sections.push({title, items}); };
  const cited = new Set();
  function refs(ids = []) {
    const valid = [...new Set(ids)].filter(id => byId.has(id));
    for (const id of valid) cited.add(id);
    return valid.map(id => '#' + id).join(', ');
  }
  function cards(title, entries = []) {
    add(title, entries.map(card => ({
      heading:card.title, text:card.detail, source:join([card.kind, refs(card.refs)]),
    })));
  }

  const breakdown = Object.entries(sentiments).map(([label, n]) => n + ' ' + label);
  const uncategorized = written - Object.values(sentiments).reduce((a,b) => a + b, 0);
  if (uncategorized) breakdown.push(uncategorized + ' unclassified');
  add(sample ? 'Fictional sample' : 'Review snapshot', [{
    heading:join([count(rows.length, 'review'), written + ' with text', rows.length - written + ' rating only']),
    text:written ? 'Written feedback  ·  ' + join(breakdown) : 'No written feedback to analyze.',
    source:sample
      ? 'All reviews and business details in this example are fictional.'
      : 'These findings describe the submitted reviews. They may differ from the full customer experience.',
  }]);
  cards('What customers are telling you', report.insights);
  cards('Your 30-day plan', report.actions);
  cards('Google Business Profile', report.listing);

  const topicItems = topics.map(topic => {
    // Include one example from each side of a mixed topic without duplicating the appendix.
    const ids = [topic.positive, topic.negative, topic.neutral].map(group =>
      group.find(id => cited.has(id)) ?? group[0]).filter(id => byId.has(id));
    if (!ids.length && topic.ids.length) ids.push(topic.ids[0]);
    return {
      heading:join([topic.topic, count(topic.ids.length, 'review')]),
      text:join([topic.positive.length + ' positive', topic.negative.length + ' negative',
        topic.neutral.length + ' neutral']),
      source:join([period && (topic.recent + ' in the latest 90 days vs. ' + topic.prior + ' in the prior 90'), refs(ids)]),
    };
  });
  if (topicItems.length) {
    const tagged = new Set(topics.flatMap(topic => topic.ids)).size;
    topicItems.unshift({
      text:tagged + ' of ' + written + ' written reviews mention a topic below. A review may cover several topics or express more than one sentiment about a topic.',
      source:period ? period + '. Counts can change with review volume.' : '',
    });
  }
  add('Topics in the feedback', topicItems);

  const sourceCounts = [...sources].sort((a,b) => b[1].count - a[1].count);
  add('What this report covers', [
    ...(sourceCounts.length ? [{
      heading:'Reviews by source',
      text:sourceCounts.map(([key, stats]) => join([key, count(stats.count, 'review'), stats.written + ' with text'])).join('\n'),
    }] : []),
    {
      heading:'Available details',
      text:join([ratings + ' with a rating', dates.length + ' with a date', replies + ' with an owner reply']),
      source:join([range, count(duplicates, 'duplicate') + ' removed', skipped + ' skipped']),
    },
    {
      heading:'How to read the findings',
      text:'Only written reviews contribute to sentiment and topic counts. ' +
        (!sample && report.excerptCount ? 'The analysis combines these counts with ' + count(report.excerptCount, 'selected excerpt') + '. ' : '') +
        'Missing dates and replies may reflect gaps in the input. Check the numbered excerpts before acting on an interpretation.' +
        (report.omitted ? ' Omitted '+report.omitted+' incomplete or unsupported report items.' : ''),
      source:profile?.trim()
        ? 'Profile suggestions use the supplied business details. Confirm the facts on the live listing before editing.'
        : 'No profile text was supplied. Treat profile suggestions as checks to make on the live listing.',
    },
  ]);
  add('Customer language', [...cited].sort((a,b) => a - b).map(id => {
    const row = byId.get(id);
    return {
      heading:join(['#' + id, platform(row), row.date, row.rating && row.rating + '/5']),
      text:row.text?.trim() ? '“' + excerpt(row.text) + '”' : 'Rating only',
    };
  }));
  return sections;
}
