// Browser-only PDF writer. Text is encoded as data, never interpolated as PDF operators.
// Built-in Helvetica metrics in thousandths of an em, WinAnsi byte codes 32–255.
const regular = [
  278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,
  556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
  1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,
  667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
  333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,
  556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,
  556,761,222,556,333,1000,556,556,333,1000,667,333,1000,761,611,761,
  761,222,222,333,333,350,556,1000,333,1000,500,333,944,761,500,667,
  278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,
  400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,
  667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,
  722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,
  556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,
  556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500,
];
const bold = [
  278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,
  556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,
  975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,
  667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,
  333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,
  611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,
  556,761,278,556,500,1000,556,556,333,1000,667,333,1000,761,611,761,
  761,278,278,500,500,350,556,1000,333,1000,556,333,944,761,500,667,
  278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,
  400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,
  722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,
  722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,
  556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,
  611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556,
];

const high = '€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ';
const substitutions = new Map([
  ['→', '->'], ['←', '<-'], ['−', '-'], ['‑', '-'], ['✓', 'yes'],
  ['≤', '<='], ['≥', '>='], ['ﬁ', 'fi'], ['ﬂ', 'fl'], ['★', '*'],
]);
const hex = (n, pad = 2) => n.toString(16).padStart(pad, '0');

function encodeChar(ch) {
  const byte = ch.codePointAt(0);
  if ((byte >= 32 && byte <= 126) || (byte >= 160 && byte <= 255)) return ch;
  const i = high.indexOf(ch);
  if (i >= 0) return String.fromCharCode(i + 128);
  const base = ch.normalize('NFKD').replace(/\p{Mark}/gu, '');
  return substitutions.get(ch) ?? (/^[ -~]+$/.test(base) ? base : '?');
}

function clean(value) {
  return String(value ?? '').normalize('NFC')
    .replace(/\r\n?|\u2028|\u2029/g, '\n')
    .replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .trim();
}

const fontWidth = (bytes, size, heavy) => {
  const widths = heavy ? bold : regular;
  let total = 0;
  for (let i = 0; i < bytes.length; i++) total += widths[bytes.charCodeAt(i) - 32];
  return total * size / 1000;
};

// Keep the original Unicode in the accessible text layer even when the built-in
// font only has a fallback glyph. Print from the browser for other scripts.
function textOp(text, x, top, size, heavy, gray) {
  const bytes = Array.from(text, encodeChar).join('');
  const encoded = Array.from(bytes, ch => hex(ch.charCodeAt(0))).join('');
  const op = 'BT /' + (heavy ? 'B' : 'R') + ' ' + size + ' Tf ' + gray + ' g ' +
    x + ' ' + (792 - top) + ' Td <' + encoded + '> Tj ET';
  if (bytes === text) return op;
  let actual = 'feff';
  for (let i = 0; i < text.length; i++) actual += hex(text.charCodeAt(i), 4);
  return '/Span << /ActualText <' + actual + '> >> BDC ' + op + ' EMC';
}

const left = 52, inset = 90, right = 560, start = 84, end = 720;
const styles = {
  name:     { x:left,  size:28,   step:35, bold:true,  ink:0.06 },
  subtitle: { x:left,  size:11,   step:16, bold:false, ink:0.32 },
  title:    { x:inset, size:18,   step:24, bold:true,  ink:0.06 },
  heading:  { x:inset, size:12,   step:17, bold:true,  ink:0.08 },
  text:     { x:inset, size:11,   step:16, bold:false, ink:0.16 },
  source:   { x:inset, size:9.5,  step:14, bold:false, ink:0.35 },
};

function lines(value, style) {
  const input = clean(value);
  if (!input) return [];
  const max = right - style.x - 2;
  const measure = bytes => fontWidth(bytes, style.size, style.bold);
  const result = [];
  for (const paragraph of input.split(/\n+/)) {
    if (!paragraph.trim()) continue;
    let line = '', used = 0;
    for (const word of paragraph.trim().split(/\s+/u)) {
      const width = measure(Array.from(word, encodeChar).join(''));
      if (line && used + measure(' ') + width > max) {
        result.push(line);
        line = '';
        used = 0;
      }
      if (line) {
        line += ' ';
        used += measure(' ');
      }
      if (width <= max) {
        line += word;
        used += width;
      } else {
        // Split an unusually long URL or other unbroken token by code point.
        for (const ch of word) {
          const w = measure(encodeChar(ch));
          if (used + w > max && line) {
            result.push(line);
            line = '';
            used = 0;
          }
          line += ch;
          used += w;
        }
      }
    }
    if (line) result.push(line);
  }
  return result;
}

function rule(top, gray) {
  const y = 792 - top;
  return gray + ' G 0.65 w ' + left + ' ' + y + ' m ' + right + ' ' + y + ' l S';
}

function paginate({ name, subtitle, sections }) {
  const pages = [[]];
  let y = start;
  function next() { pages.push([]); y = start; }
  function put(line) { pages.at(-1).push(line); }
  function keep(height) {
    if (y !== start && y + Math.min(height, end - start) > end) next();
  }
  function block(value, kind, gap) {
    const style = styles[kind];
    const content = lines(value, style);
    return { style, content, gap, height: content.length ? style.step * content.length + gap : 0 };
  }
  function draw({style, content, gap}) {
    if (!content.length) return;
    if (y !== start) y += gap;
    for (let j = 0; j < content.length; j++) {
      // Avoid leaving a single trailing line of a multi-line block on a new page.
      if (y + style.step * (content.length - j === 2 ? 2 : 1) > end) next();
      put(textOp(content[j], style.x, y + style.size, style.size, style.bold, style.ink));
      y += style.step;
    }
  }
  draw(block(clean(name) || 'Insider Report', 'name', 0));
  draw(block(subtitle, 'subtitle', 6));
  let serial = 0;
  for (const section of sections ?? []) {
    if (!section) continue;
    const title = block(section.title, 'title', 0);
    const items = (section.items ?? []).filter(Boolean).map(item => {
      const pieces = [
        block(item.heading, 'heading', 0),
        block(typeof item === 'string' ? item : item.text, 'text', 3),
        block(item.source, 'source', 5),
      ].filter(part => part.height);
      return {pieces, height:pieces.reduce((sum, part) => sum + part.height, 0)};
    }).filter(item => item.height);
    if (!title.height && !items.length) continue;
    // Fit the section heading and its first short item together.
    keep(45 + title.height + Math.min(items[0]?.height ?? 0, 204));
    if (y !== start) {
      y += 19;
      put(rule(y, 0.82));
      y += 14;
    }
    if (title.height) {
      serial++;
      put(textOp(String(serial).padStart(2, '0'), left, y + 17, 10, true, 0.36));
      draw(title);
    }
    for (const item of items) {
      keep(12 + (item.height <= 204 ? item.height : Math.min(item.pieces[0].height + 36, 99)));
      if (y !== start) y += 12;
      for (const piece of item.pieces) draw(piece);
    }
  }
  const context = clean(name).replace(/\s+/g, ' ');
  let short = '';
  for (const ch of context) {
    if (fontWidth(Array.from(short + ch, encodeChar).join(''), 9, false) > 372) {
      short += '…';
      break;
    }
    short += ch;
  }
  return pages.map((ops, i) => {
    const counter = (i + 1) + ' / ' + pages.length;
    return [
      // Draw the roundel with a solid circle and knockout.
      '0.07 G 1 J 16 w 60 745 m 60 745 l S 1 G 5 w 60 745 m 60 745 l S 0 J',
      textOp('Review Whisperer', 75, 51, 12, true, 0.07),
      textOp('INSIDER REPORT', right - fontWidth('INSIDER REPORT', 9, true), 50, 9, true, 0.2),
      rule(66, 0.19),
      ...ops,
      rule(739, 0.81),
      textOp(short || 'Review Whisperer', left, 759, 9, false, 0.34),
      textOp(counter, right - fontWidth(counter, 9, true), 759, 9, true, 0.2),
    ].join('\n') + '\n';
  });
}

/** Render a report locally. Every stream and offset is ASCII by construction. */
export function makePDF(report = {}) {
  const pages = paginate(report);
  const refs = pages.map((_, i) => (5 + i * 2) + ' 0 R').join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + refs + '] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  for (const stream of pages) {
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ' +
      '/Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ' +
      (objects.length + 2) + ' 0 R >>');
    objects.push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream');
  }
  const file = ['%PDF-1.7\n'];
  let offset = file[0].length;
  const table = ['xref', '0 ' + (objects.length + 1), '0000000000 65535 f '];
  objects.forEach((object, i) => {
    table.push(String(offset).padStart(10, '0') + ' 00000 n ');
    const body = (i + 1) + ' 0 obj\n' + object + '\nendobj\n';
    file.push(body);
    offset += body.length;
  });
  file.push(table.join('\n') + '\ntrailer\n<< /Size ' + (objects.length + 1) +
    ' /Root 1 0 R >>\nstartxref\n' + offset + '\n%%EOF\n');
  return new TextEncoder().encode(file.join(''));
}
