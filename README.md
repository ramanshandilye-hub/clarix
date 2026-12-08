# ClariX

Live link: https://clarix.raman-studentflow.workers.dev

## 1. What ClariX is

ClariX turns one pasted vague client request into a structured draft brief, a deliverables checklist, and a short list of client questions.

Core idea:

- **AI only suggests.** Our JavaScript code decides the final status of every item.
- **Quote verification comes first.** An item is marked `Confirmed` or `Unclear` only if its quote is verified to exist in the original client text (`public/js/verify.js`). Otherwise, its status becomes `Needs review`.
- **Confirmed facts only.** The generated brief and deliverables checklist use only `Confirmed` items. Unconfirmed items stay `To be confirmed`.

## 2. Features

- **Paste and analyze:** Paste a client request up to 3000 characters and click `Analyze`, or click `Try an example` to fill the sample request and run the real analysis. This uses live AI quota.
- **Four item statuses and 7-field coverage:** Separates items into `Confirmed`, `Unclear`, `Missing`, and `Needs review`, and tracks 7 brief fields (`Project type`, `Pages`, `Features`, `Content`, `Budget`, `Deadline`, `Definition of done`).
- **Verified quotes and highlights:** Each `Confirmed` or `Unclear` item includes a quote verified against the original text. Verified quotes and vague words are highlighted in the original text view, and clicking a card highlights that item's quote.
- **Vague-word flags with negation warning:** Rule-based scanning (`public/js/rules.js`) flags vague words and shows a `Check negation` warning when an English negation (`not`, `no`, `don't`, `never`, `without`) appears in the 3 words before a match, or a Hinglish/Hindi negation (`nahi`, `nahin`, `mat`, `नहीं`) appears in the 3 words before or after it, in the same sentence. It is only a warning; the status never changes.
- **Editable brief and deliverables checklist:** Built only from `Confirmed` items; all other fields stay `To be confirmed`. Text edits change wording only and never change item status.
- **Up to 5 prioritized questions:** Picks at most 5 client questions from missing fields and unclear items (`public/js/questions.js`).
- **Card editing and removal:** Item labels can be edited inline (adds a `user-edited` tag; edits change text only and never change status), and cards can be removed from the results view.
- **Copy buttons:** `Copy brief`, `Copy checklist`, `Copy questions`, and `Copy all` copy plain-text summaries to the clipboard.
- **Loading state with 10 second cooldown:** Shows `Analyzing...` while running, followed by a 10 second cooldown (`Wait 10s`) before the next run.
- **Fallback mode:** When the AI fails, ClariX shows the banner `AI is busy, showing rule-based check. Try again in a minute.`, runs rule-based vague-word flags and shows the 7-field checklist with all fields marked `Needs your review`, without claiming AI extraction.
- **Mock mode:** Setting `MOCK_MODE=true` in the Worker returns a fixed mock response from `/api/analyze` without calling Gemini.

## 3. Tech stack

- Plain HTML, CSS, and JavaScript ES modules (no framework, no build step).
- One Cloudflare Worker (`worker/index.js`) that serves `./public` as static files and handles `/api/*`.
- Gemini API called only from the Worker (`worker/gemini.js`). The Worker tries gemini-3.6-flash first, then gemini-3.5-flash-lite, gemini-3.1-flash-lite and gemini-3.8-flash, because free quota is per model.
- Only `wrangler` (`4.86.0`) as a dev dependency (`package.json`).

## 4. Run locally

From a fresh clone, install dependencies:

```bash
npm install
```

Create a `.dev.vars` file in the project root (listed in `.gitignore`, never commit it). To run without any API key using the Worker's fixed mock response:

```text
MOCK_MODE=true
```

Important: `wrangler.jsonc` sets `"MOCK_MODE": "false"` for the deployed Worker. Without `.dev.vars` and a Gemini key, `/api/analyze` fails and the app shows Fallback mode.

Start the local server:

```bash
npm run dev
```

Open `http://localhost:8787` in your browser.

To run with real AI, put your own free Gemini key in `.dev.vars` with `MOCK_MODE=false` (never put the key in code or chat):

```text
MOCK_MODE=false
GEMINI_API_KEY=your_free_gemini_key_here
```

Restart `wrangler dev` (`npm run dev`) after every change to `.dev.vars`.

### Preview modes (developer only, demo data, not live AI)

These URL flags render local fixture data in the browser for UI testing without calling `/api/analyze`:

- `http://localhost:8787/?mock=1` — default mock AI preview
- `http://localhost:8787/?mock=1&mode=ai` — mock AI preview (`Preview only`)
- `http://localhost:8787/?mock=1&mode=fallback` — fallback mode preview
- `http://localhost:8787/?mock=1&mode=sample` — saved sample preview

Sample mode (`?mock=1&mode=sample`) is a developer preview only, not a live feature. There is no saved sample result in live use.

## 5. Run tests

Run the unit and pipeline test suite with Node.js:

```bash
node tests/run.js
```

## 6. Project structure and file ownership

- `worker/` — Cloudflare Worker API (`index.js`) and Gemini client (`gemini.js`)
- `public/` — static frontend (`index.html`, `debug.html`, `css/style.css`, `js/*.js`)
- `tests/` — automated test runner (`run.js`), test cases (`cases.json`), and recorded sample evaluations (`samples.json`)
- `docs/` — API and browser data contracts (`contract.md`)

File ownership (`PROJECT_RULES.md`):

- **Raman:** `worker/*`, `public/js/pipeline.js`, `public/debug.html`, `package.json`, `wrangler.jsonc`, `docs/*`, `PROJECT_RULES.md`
- **Sachin:** `public/js/verify.js`, `public/js/rules.js`, `public/js/brief.js`, `public/js/questions.js`, `tests/*`
- **Pratik:** `public/index.html`, `public/css/style.css`, `public/js/ui.js`, `public/js/fixtures.js`, `README.md`

## 7. Debug page

`public/debug.html` is a developer-only tool for testing `/api/health` and `POST /api/analyze` and viewing the raw HTTP status and JSON response.

When running locally, open:

`http://localhost:8787/debug.html`

## 8. Test results

Recorded against 10 short synthetic samples on 6 Dec 2026 in `Live AI` mode (one run per sample, except S2 which has two runs). Full details are in `tests/samples.json`.

- **Matched fields:** 67 of 70 fields matched the hand-written expectations.
- **Per-sample breakdown:** 7 samples matched 7/7 fields; 3 samples matched 6/7 fields: S7 project_type (expected confirmed, got unclear), S9 features (expected missing, got unclear), S10 content (expected unclear, got missing).

The expected values were written by hand before any AI output was seen.

This is a single-run observation on short samples, not an accuracy benchmark. The Worker used its model fallback chain, and the exact model used per run was not recorded.

## 9. AI tools disclosure

- Raman: Claude only.
- Sachin: Google Antigravity (code and tests) and Claude (planning, review, edge cases).
- Pratik: Google Antigravity (code) and Claude (review).
- Gemini: runs inside the product at runtime for requirement extraction.

No other AI tool was used in Round 2. (Round 1 plan was drafted with ChatGPT, Gemini and Claude, as disclosed in Round 1.)

All code was reviewed and tested by the team.

## 10. Privacy note

The free Gemini tier may use submitted content to improve Google products. Do not paste confidential client text. The app displays this notice in the UI (`Do not paste confidential client information`), and the Worker does not log the pasted request text.

## 11. Limitations

1. Vague-word list has English, Roman Hinglish and 5 Devanagari words. `"अच्छा"` used as an interjection can be flagged wrongly.
2. Negation warnings are hints only. A negation word in another clause (for example `"No budget, modern design"`) can show a wrong warning, and `isn't`, `won't`, `na` and `bina` are not detected.
3. Quality words like `"slow"` are not in the vague-word list.
4. A quote must not touch a letter or digit on either side (for example `"site"` does not match inside `"website"`). This is deliberate so partial words are never verified; such an item goes to Needs review.
5. If a phrase repeats, the highlight shows the first match.
6. Sentence splitting can break on abbreviations (`etc.`, `e.g.`).
7. A vague-word flag is not proof, only a `"possible Unclear"`. The freelancer decides.
8. A verified quote only proves the words exist in the request. The AI sometimes gives a very short quote (for example `"photography work"` for features) which is not full proof.
9. The AI can misunderstand meaning, and sometimes marks the business type as `"Other"` Confirmed.
10. Brief line text comes from the AI label. If the label has no amount, the brief shows only the field name, for example `"Budget"`.
11. AI answers vary between runs. Our test results are one run each on 10 short samples (67 of 70 fields matched).
12. Prompt injection: in one test run a hidden instruction was not followed, but this is no guarantee. The quote check cannot stop an AI that follows a hidden instruction and gives a real quote with a wrong meaning. Our safeguards are the AI-suggested label and the freelancer review.
13. There is no rate limiting on the server; the browser has only a 10 second cooldown, which can be bypassed by calling the API directly. The free Gemini quota is small. When the AI fails (including quota), the app shows fallback mode.
14. Only pasted text works (no file or URL), up to 3000 characters, no login, no saving.
15. Unclear questions come in text order, not by importance. Rule-based 'other' items can produce a question with a long quote (for example: Can you clarify what you need for "We want a simple online store with all the"?).
16. In one long e-commerce test, one card mixed certainty: a features card was Confirmed although the payment provider was only being considered. Sub-requirements do not have their own status yet.
17. Repeated vague words are listed as separate flags, and a word's context label can be wrong (for example, 'fast' under Deadline). Seen in one test.
18. If a field already has a Confirmed item, ClariX no longer asks the generic question for it. A conflict-aware question (for example, 'is the date fixed or do you want it earlier?') appears only if the AI writes one.
