# Review Whisperer

[Open Review Whisperer](https://review-whisperer.vercel.app)

Turn messy customer feedback into an Insider Report with numbered sources, a Google Business Profile review and a 30-day action plan. Built by Brett Levy.

## Try it

Choose **Try a sample business** to explore Juniper Row Apartments. The 360 fictional reviews include praise for repairs, reports of poor communication and a Saturday-hours discrepancy. All sample findings, answers and reply templates run in the browser and use no model credits.

For your own business, paste one or more batches or import UTF-8 TXT, CSV, TSV, JSON or JSONL exports. Separate plain reviews with a blank line. For tables, use headings such as review, source, date, rating, reply and reviewId. Check the preview and import warnings before analysis. Optionally paste your profile and website wording to compare customer experience with your claims.

## How it works

- The browser parses records and conservatively merges duplicates. It preserves rating-only entries for coverage and separates recorded replies from review text. It never crawls platforms or follows pasted links.
- Each written review is classified in a bounded batch. Oversized entries are split and recombined by source ID. The server rejects missing IDs and malformed output. Completed batches remain in tab memory for retry.
- The browser counts sentiment, overlapping topics and sources. Date comparisons cover two 90-day windows ending on the latest dated written review, with at least five dated comments in each window. Changes in review volume affect counts.
- The narrative uses leading topic totals and a selection of numbered excerpts. The server checks citations against the supplied evidence. Read the originals to verify that the interpretation is fair. Ask searches locally for relevant examples and sends a bounded selection. Reply creates an editable draft. Nothing posts automatically.
- Save a PDF with cited excerpts or use Print for scripts beyond the built-in PDF font.

## Data and model calls

Use feedback you have permission to analyze. Remove sensitive details first. Common email, phone and credential patterns are masked on a best-effort basis. Imports stay in the tab until you choose Analyze. The app has no saved review history. Downloads can contain customer wording.

Hosted requests go through the server to the shared MetaForge gateway for Gemma 4 31B on Ollama Cloud. The allowance is shared across projects, with a maximum of 100 calls per UTC day. Each analysis needs one call per batch plus one for the report. Each live question or draft uses another call. A personal OpenAI key can be selected for GPT-5.4 mini. The key stays in tab memory and is forwarded through the app server only to OpenAI. Select Gemma or reload to clear it.

## Development

The current web application lives in [web](web). With Node 22, run `cd web`, then `npm test` or `npm start`. Open http://127.0.0.1:4387 for local use. Tests use synthetic data and substitute model transports. Deploy the web directory as the Vercel project root. Forks should configure their own gateway and usage controls before publishing.

The original Streamlit GBP Optimizer remains at the repository root as a separate legacy application.
