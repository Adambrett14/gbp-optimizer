// Parse imports locally. No platform lookups, invented stars or relative-date estimates.
const fields = {
  text: 'reviewtext text comment comments review body feedback reviewbody reviewcontent content description message reviewcomment reviewdescription reviewmessage reviewtxt reviewdetail texttext recommendationtext',
  rating: 'rating starrating stars score ratingvalue reviewrating reviewstars starratingvalue overallrating reviewscore star ratings rating15 ratingoutof5 rating5 stars15',
  author: 'author reviewer reviewername authorname user username displayname customer customername authorattribution reviewerdisplayname authorattributiondisplayname reviewauthor name',
  source: 'source platform channel reviewsource site website provider network reviewplatform',
  date: 'date reviewdate createtime createdat datepublished publishedat publishtime publisheddate postedat posteddate timestamp time created reviewedat datecreated reviewtimestamp postedon submittedat',
  reply: 'reply reviewreply ownerreply ownerresponse response businessresponse businessreply responsefromowner ownersresponse responsefromtheowner managementresponse replytext responsetext ownerresponsetext responsereviewtext replycomment responsecomment reviewreplycomment reviewreplytext',
  externalId: 'externalid reviewid reviewidentifier sourcereviewid id',
  location: 'location locationname locationid businesslocation branch businessname property propertyname placename placeid address locationaddress storename'
};
const key = name => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const aliases = new Map(Object.entries(fields).flatMap(([field, names]) =>
  names.split(' ').map((name, index) => [name, {field, index}])));
const scalar = v => typeof v === 'string' ? v.trim() :
  typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
function asString(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return scalar(value);
  const names = {
    text: ['text','comment','body','content'], reply: ['comment','text','body','message','content','responseText','replyText'],
    rating: ['ratingValue','value','rating','score'], author: ['displayName','name','username'],
    location: ['title','displayName','name','address','id']
  };
  for (const name of names[field] || []) {
    const part = scalar(value[name]);
    if (part) return part;
  }
  return '';
}
function platform(s) {
  const canonical = {google:'Google',googlemaps:'Google',googlebusinessprofile:'Google',
    googlemybusiness:'Google',gbp:'Google',gmb:'Google',googlereviews:'Google',facebook:'Facebook',
    fb:'Facebook',yelp:'Yelp',tripadvisor:'Tripadvisor',trustpilot:'Trustpilot',unknown:'Unknown'};
  return Object.hasOwn(canonical, key(s)) ? canonical[key(s)] : (s || 'Unknown');
}

const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const monthName = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t|tember)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?$/i;
function isoDate(raw) {
  // Retain the stated calendar date of ISO timestamps, regardless of browser timezone.
  let match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?)?$/i.exec(raw);
  let y, m, d;
  if (match) [, y, m, d] = match.map(Number);
  else {
    match = /^(?:([a-z.]+) (\d{1,2})|(\d{1,2}) ([a-z.]+)),? (\d{4})$/i.exec(raw);
    if (!match || !monthName.test(match[1] || match[4])) return '';
    m = months.indexOf((match[1] || match[4]).slice(0, 3).toLowerCase()) + 1;
    d = Number(match[2] || match[3]);
    y = Number(match[5]);
  }
  if (y < 1000 || m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y,m,0)).getUTCDate()) return '';
  return [y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
}
const filled = /[★⭐🌟]/gu;
function stars(raw) {
  const v = raw.replace(/[\uFE0F\s]/gu,'');
  if (/^[★⭐🌟]{1,5}☆*$/u.test(v) && Array.from(v).length <= 5) return v.match(filled).length;
  const word = ['ONE','TWO','THREE','FOUR','FIVE'].indexOf(v.toUpperCase());
  if (word !== -1) return word + 1;
  const m = /^([1-5](?:\.\d+)?)(?:\/5|outof5(?:stars?)?|stars?)?$/i.exec(v);
  return m && Number(m[1]) <= 5 ? Number(m[1]) : null;
}

function accumulator(source) {
  const rows = [], warnings = new Set();
  let skipped = 0, invalidDates = 0, invalidStars = 0;
  const warn = s => warnings.add(s);
  const skip = () => { skipped++; };
  function add(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return skip();
    const row = {text:'',source:'',date:'',rating:'',author:'',reply:'',externalId:'',location:''};
    const priorities = {};
    for (const [name,value] of Object.entries(record)) {
      const alias = aliases.get(key(name));
      if (!alias) continue;
      const {field,index} = alias;
      const s = asString(value,field);
      if (s && (!(field in priorities) || priorities[field] > index)) {
        row[field] = s;
        priorities[field] = index;
      }
    }
    // A resource path in Google exports is an identifier, never a person's name.
    const path = /^(?:accounts\/[^/]+\/)?(locations|places)\/([^/]+)\/reviews\/([^/]+)$/.exec(scalar(record.name));
    if (path) {
      if (row.author === record.name) row.author = '';
      row.location ||= path[2];
      row.externalId ||= path[3];
    }
    const google = Boolean(path || record.authorAttribution || (record.starRating && (record.reviewer || record.reviewId)));
    row.source = platform(row.source || source || (google ? 'Google' : ''));
    const rating = row.rating ? stars(row.rating) : null;
    const date = row.date ? isoDate(row.date) : '';
    if (row.rating && rating === null) invalidStars++;
    if (row.date && !date) invalidDates++;
    if (!row.text && rating === null) return skip();
    rows.push({...row,date,rating});
  }
  function finish() {
    if (invalidDates) warn('Relative, ambiguous or invalid dates were left blank (' + invalidDates + ').');
    if (invalidStars) warn('Ratings outside the 1–5 scale or unreadable values were excluded (' + invalidStars + ').');
    if (skipped) warn('Skipped entries without usable text or ratings, or with malformed fields (' + skipped + ').');
    if (!rows.length) warn('No usable reviews found. Check the format and column names.');
    return {rows,warnings:[...warnings],skipped};
  }
  return {add,skip,warn,finish};
}

function jsonRows(value, out, context = {}, depth = 0) {
  if (depth > 6) return out.skip();
  if (Array.isArray(value)) {
    for (const item of value) jsonRows(item,out,context,depth+1);
    return;
  }
  if (typeof value === 'string') return out.add({...context,text:value});
  if (!value || typeof value !== 'object') return out.skip();
  const group = value.reviews ?? value.results ?? value.locations ?? value.data ?? value.result ?? value.items;
  if (group && typeof group === 'object') {
    const location = asString(value.location,'location') || scalar(value.locationId || value.placeId || value.businessName || value.title || value.name);
    const source = scalar(value.source || value.platform) || (value.userRatingCount != null || value.user_ratings_total != null ? 'Google' : '');
    if (value.nextPageToken || value.next_page_token) out.warn('This file points to another page. Its review history may be incomplete.');
    return jsonRows(group,out,{location:location || context.location,source:source || context.source},depth+1);
  }
  // Business-level summaries are not individual reviews.
  if (['userRatingCount','user_ratings_total','totalReviewCount','aggregateRating','review_count'].some(k=>Object.hasOwn(value,k))) {
    out.warn('Business totals were excluded from the individual reviews.');
    return out.skip();
  }
  const row = {...value};
  for (const [field,defaultValue] of Object.entries(context)) {
    if (defaultValue && !Object.keys(row).some(k=>aliases.get(key(k))?.field === field)) row[field] = defaultValue;
  }
  out.add(row);
}

// A quoted field may contain separators, doubled quotes and paragraph breaks.
function* records(raw, sep) {
  let fields = [], value = '', quoting = false, closed = false, invalid = false;
  for (let i = 0; i <= raw.length; i++) {
    const ch = raw[i];
    if (quoting && ch !== undefined) {
      if (ch !== '"') value += ch;
      else if (raw[i+1] === '"') { value += '"'; i++; }
      else { quoting = false; closed = true; }
    } else if (ch === sep || ch === '\n' || ch === undefined) {
      fields.push(value.trim());
      if (ch !== sep) {
        if (fields.some(Boolean) || invalid || quoting) yield {fields, invalid:invalid || quoting};
        fields = [];
        invalid = false;
      }
      value = '';
      closed = false;
    } else if (closed) {
      if (!/\s/.test(ch)) invalid = true;
    } else if (ch === '"' && !value.trim()) {
      value = '';
      quoting = true;
    } else value += ch;
  }
}
function table(raw, ext, out) {
  const first = raw.split('\n',1)[0];
  const forced = ['csv','tsv'].includes(ext);
  for (const sep of ['\t',',',';']) {
    if (!first.includes(sep) && (!forced || /[,;\t]/.test(first))) continue;
    const iter = records(raw,sep);
    const head = iter.next().value;
    if (!head || head.invalid) continue;
    const names = head.fields;
    const tags = names.map(n=>aliases.get(key(n))?.field);
    if (!tags.includes('text') && !tags.includes('rating')) continue;
    if (!forced && tags.filter(Boolean).length < 2) continue;
    const headings = names.filter(Boolean);
    if (new Set(headings).size !== headings.length) {
      out.warn('Duplicate column names. Give each column a distinct heading before importing.');
      return true;
    }
    if (tags.filter(Boolean).length !== new Set(tags.filter(Boolean)).size) out.warn('Some headings refer to the same field. Check the selected values.');
    for (const rec of iter) {
      if (rec.invalid || names.length !== rec.fields.length) {out.skip();continue;}
      out.add(Object.fromEntries(names.map((n,i)=>[n,rec.fields[i]])));
    }
    return true;
  }
  if (forced) out.warn('Include a header row with a review text or rating column.');
  return forced;
}

const relative = /^(?:edited\s+)?(?:today|yesterday|(?:a|an|one|\d+)\s+(?:second|minute|hour|day|week|month|year)s?\s+ago)(?:\s*·?\s*new)?$/i;
const profile = /^(?:local guide(?:\s*[·•|‧-]\s*|\s+))?\d[\d,]*\s+reviews?(?:\s*[·•|‧-]\s*\d[\d,]*\s+photos?)?$|^local guide$/i;
const ui = /^(?:more|read more|see more|share|like|helpful|report|see original|translate|new|sort by|most relevant|newest|highest rating|lowest rating|reviews|all|\d+ photos?|(?:👍|❤️|🙏|👏|😍)\s*\d*)$/iu;
const replyMarker = /^(?:response from (?:the )?(?:owner|business|management)|(?:owner|business|management)(?:'s|’s)? (?:response|reply)|(?:.{1,120}\s+)?\(owner\)|owner)(?:\s+(?:today|yesterday|(?:an?|\d+) (?:day|week|month|year)s? ago))?(?:\s*[:\-–]\s*(.*))?$/i;
const starPrefix = /^(?:rated\s+)?((?:[★☆⭐🌟]\uFE0F?\s*){1,6}|\d(?:\.\d+)?\s*(?:\/\s*\d+|out of \d+(?: stars?)?|stars?\b))\s*(.*)$/iu;
function stamp(line) {
  const s = line.replace(/^[·•|\s]+|[·•|\s]+$/g,'');
  return relative.test(s) || isoDate(s) ? s : '';
}
function metadata(line) {
  if (line.length > 140 && !/^[★☆⭐🌟]/u.test(line)) return null;
  const match = starPrefix.exec(line);
  if (match) {
    const date = stamp(match[2]);
    return {rating:match[1],date,text:date ? '' : match[2].replace(/^[·•|\s-]+/,'')};
  }
  const parts = line.split(/\s*[·•|]\s*/);
  if (parts.length === 2 && stamp(parts[0]) && starPrefix.test(parts[1])) {
    return {date:stamp(parts[0]),rating:parts[1]};
  }
  const date = stamp(line);
  return date ? {date} : null;
}
function labeled(lines, out) {
  lines = lines.flatMap(line=>line.split(/\s*[|•]\s*(?=[\w ]{1,25}:)/u));
  function label(line) {
    const match = /^([^:]{1,32}):\s*(.*)$/.exec(line);
    const field = match && aliases.get(key(match[1]))?.field;
    return field ? {field,value:match[2]} : null;
  }
  const tags = lines.map(label);
  if (!tags.some(t=>t?.field === 'text' || t?.field === 'rating')) return false;
  if (tags.filter(Boolean).length < 2) return false;
  let row = {}, current = '';
  for (let i = 0; i < lines.length; i++) {
    const tag = tags[i];
    if (!tag) {
      if (current === 'text' || current === 'reply') row[current] += '\n' + lines[i];
      continue;
    }
    if (Object.hasOwn(row,tag.field) && ('rating' in row || 'text' in row)) {
      out.add(row);
      row = {};
    }
    current = tag.field;
    row[current] = tag.value;
  }
  if (current) out.add(row);
  return true;
}
function pasted(lines, out, source) {
  const entries = lines.map((line,i)=>({line,i,profile:profile.test(line),reply:replyMarker.exec(line),info:metadata(line)}))
    .filter(e=>e.line && !ui.test(e.line));
  const next = (i) => entries[i+1];
  const names = e => !!e && !e.profile && !e.info && !e.reply && e.line.length <= 70 &&
    e.line.split(/\s+/).length <= 5 && !/[!?]$/.test(e.line) && /\p{L}/u.test(e.line);
  const isGoogle = entries.some(e=>e.profile || /\(owner\)/i.test(e.line));
  const hasProfiles = entries.some(e=>e.profile);
  const markers = [];
  let afterReply = false;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i], prev = entries[i-1];
    if (e.reply) {afterReply = true;continue;}
    if (e.profile) {
      if (prev?.profile) continue;
      if (!next(i)?.info && !names(prev) && !/^local guide/i.test(e.line)) continue;
    } else {
      if (!e.info || prev?.profile || prev?.reply) continue;
      if (prev?.info && !prev.info.text && (prev.info.rating && !e.info.rating ||
          !prev.info.rating && e.info.rating && !e.info.date)) continue;
      if (!e.info.rating && (hasProfiles || afterReply && !names(prev) || prev?.info)) continue;
    }
    const withName = names(prev) && (e.profile || !markers.length || !e.info?.text ||
      lines[prev.i-1] === '') && (!entries[i-2]?.info || !!entries[i-2].info.text);
    const start = withName ? i-1 : i;
    markers.push({start,at:i,author:withName ? prev.line : ''});
    afterReply = false;
  }
  if (!markers.length) return false;
  out.warn('Review boundaries from pasted text are estimates. Check names, dates and replies before using the results.');
  for (let n = 0; n < markers.length; n++) {
    const marker = markers[n];
    const end = markers[n+1]?.start ?? entries.length;
    const row = {author:marker.author,source:source || (isGoogle ? 'Google' : ''),text:'',reply:''};
    let part = 'text', started = false;
    for (let j = marker.at; j < end; j++) {
      const e = entries[j];
      if (e.reply) {part = 'reply';started = false;row.reply = e.reply[1] || '';continue;}
      let line = e.line;
      if (e.profile) continue;
      if (!started && e.info) {
        if (part === 'text') {
          row.rating ||= e.info.rating;
          row.date ||= e.info.date;
        }
        line = e.info.text || '';
      }
      if (!line) continue;
      if (/(?:…|\.{3})\s*more$/i.test(line)) {
        out.warn('Some pasted reviews may be cut off. Expand them in the original before copying.');
        line = line.replace(/\s*more$/i,'');
      }
      row[part] += (row[part] ? '\n' : '') + line;
      started = true;
    }
    out.add(row);
  }
  return true;
}

export function parseFeedback(raw,{fileName='',source=''}={}) {
  source = scalar(source);
  if (source.toLowerCase() === 'unknown') source = '';
  const out = accumulator(source);
  const ext = fileName.toLowerCase().split('.').pop();
  // Trimming tabs would discard the final empty field of a spreadsheet paste.
  const text = typeof raw === 'string' ? raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^\n+/,'') : '';
  if (!text.trim() || text.includes('\0')) {
    out.warn('Choose a readable, nonempty text export.');
  } else if (ext === 'jsonl' || ext === 'ndjson') {
    for (const line of text.split('\n')) if (line.trim()) {
      try { jsonRows(JSON.parse(line),out); } catch { out.skip(); }
    }
  } else if (ext === 'json' || /^\s*(?:\{|\[\s*(?:\{|"|\]))/.test(text)) {
    try { jsonRows(JSON.parse(text),out); }
    catch { out.warn('Could not read JSON. Check that the export is complete.'); }
  } else if (!table(text,ext,out)) {
    const lines = text.trim().split('\n').map(line=>line.trim());
    const channel=/^(Google(?: Maps)?|Facebook|Yelp|Tripadvisor|Trustpilot|Apartments\.com)(?: reviews?)?(?:\s*[:|–—-]\s*(.*))?$/i;
    // A single paste can contain feedback from multiple platforms.
    let block=[],fallback=source;
    function flush() {
      const part=block.join('\n').trim();
      if (!part) return;
      const lines=part.split('\n');
      const target={...out,add:record=>out.add({...record,source:record.source||fallback})};
      if (labeled(lines,target) || pasted(lines,target,fallback)) return;
      const blocks = part.split(/\n[ \t]*\n+/);
      const byLine = blocks.length === 1;
      if (lines.length > 1) out.warn(byLine ? 'Each line was treated as one review. Check the split.' : 'Blank lines were treated as review boundaries. Check the split.');
      for (const body of byLine ? lines : blocks) if (body.trim()) target.add({text:body});
    }
    for(const line of lines) {
      const header=channel.exec(line);
      if (!header) {block.push(line);continue;}
      flush();
      fallback=header[1];
      block=header[2]?[header[2]]:[];
    }
    flush();
  }
  return out.finish();
}

const norm = s => scalar(s).normalize('NFC').replace(/\s+/gu,' ').toLowerCase();
export function mergeFeedback(rows) {
  const result = [], idIndex = new Map(), matches = new Map(), warnings = new Set();
  let duplicates = 0;
  for (const input of rows) {
    const row = {...input};
    const scope = [norm(row.source),norm(row.location)];
    const id = row.externalId ? JSON.stringify([...scope, row.externalId]) : '';
    const text = norm(row.text);
    const signature = JSON.stringify([...scope,text,norm(row.author),row.date,row.rating]);
    let previous = id && idIndex.get(id);
    if (!previous && matches.has(signature)) {
      const candidate = matches.get(signature);
      const anchored = Boolean(row.author && row.date);
      const enough = text.length >= 50 || (text.length >= 18 && !!row.author) || (text && anchored);
      if (enough && !(row.externalId && candidate.externalId)) previous = candidate;
      else if (!enough && !(row.externalId && candidate.externalId)) {
        warnings.add('Kept possible repeats with too little identifying information to merge safely.');
      }
    }
    if (!previous) {
      result.push(row);
      if (id) idIndex.set(id,row);
      matches.set(signature,row);
      continue;
    }
    duplicates++;
    for (const field of ['text','author','date','rating','reply','externalId']) {
      if (!row[field]) continue;
      if (!previous[field]) previous[field] = row[field];
      else if (norm(previous[field]) !== norm(row[field])) {
        warnings.add('Duplicate records disagree. The first available values were kept.');
      }
    }
    if (id) idIndex.set(id,previous);
  }
  return {rows:result,duplicates,warnings:[...warnings]};
}
