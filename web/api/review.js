import { ReviewError, generateReview } from '../server/review.mjs';

const maxBytes = 128 * 1024;
const reject = (status, message) => { throw new ReviewError(status, message); };
const tooLarge = () => reject(413, 'This request is too large. Try a shorter excerpt.');

// Vercel can supply parsed JSON. Local Node requests arrive as streams.
async function readSource(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
    reject(415, 'Send JSON.');
  }
  if (Number(req.headers['content-length']) > maxBytes) tooLarge();
  try {
    let body = req.body;
    if (body === undefined) {
      const chunks = [];
      let size = 0;
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length;
        if (size > maxBytes) {
          req.resume();
          tooLarge();
        }
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }
    if (Buffer.isBuffer(body)) {
      if (body.length > maxBytes) tooLarge();
      body = new TextDecoder('utf-8', { fatal: true }).decode(body);
    }
    if (typeof body === 'string') {
      if (Buffer.byteLength(body) > maxBytes) tooLarge();
      body = JSON.parse(body);
    } else if (Buffer.byteLength(JSON.stringify(body)) > maxBytes) tooLarge();
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch (err) {
    if (err instanceof ReviewError) throw err;
  }
  reject(400, 'Send a review request.');
}

export async function handleReview(req, res, { local = false, generate = generateReview } = {}) {
  const controller = new AbortController();
  res.once('close', () => { if (!res.writableEnded) controller.abort(); });
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      reject(405, 'Use POST.');
    }
    const h = req.headers;
    const origin = local ? 'http://' + h.host : 'https://' + (h['x-forwarded-host'] || h.host);
    if ((h.origin && h.origin !== origin) ||
        (h['sec-fetch-site'] && h['sec-fetch-site'] !== 'same-origin')) {
      reject(403, 'Open Review Whisperer to analyze feedback.');
    }
    const provider = h['x-review-provider'] ?? 'ollama';
    const auth = h.authorization;
    if (provider === 'openai') {
      if (!/^Bearer sk-[\w-]{12,500}$/.test(auth ?? '')) reject(401, 'Check your OpenAI key.');
    } else if (provider !== 'ollama' || auth !== undefined) {
      reject(400, 'Choose hosted Gemma or use a personal OpenAI key.');
    }
    const source = await readSource(req);
    if (controller.signal.aborted) return;
    const review = await generate(source, { provider, apiKey: auth?.slice(7) ?? '', signal: controller.signal });
    if (!controller.signal.aborted) res.end(JSON.stringify(review));
  } catch (err) {
    if (controller.signal.aborted || res.writableEnded) return;
    const known = err instanceof ReviewError;
    res.statusCode = known ? err.status : 500;
    res.end(JSON.stringify({ error: known ? err.message : 'Could not process this request. Try again.' }));
  }
}

export default function handler(req, res) {
  return handleReview(req, res);
}
