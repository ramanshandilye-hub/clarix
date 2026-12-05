# ClariX data contracts (owner: Raman)

Do not change these without telling Raman first.

## Contract A: Browser -> Worker (API)

Request: POST /api/analyze with JSON body {"text": "..."}.
Text is trimmed and must be 1 to 3000 characters.
GET /api/health returns {"ok": true, "mode": "mock" or "live"}.

Success (HTTP 200):

    {
      "ok": true,
      "source": "gemini" or "mock",
      "items": [
        {
          "id": "i1",
          "field": "project_type | pages | features | content | budget | deadline | definition_of_done | other",
          "label": "short requirement or gap, in plain words",
          "category": "confirmed | unclear | missing",
          "quote": "exact words copied from the request, or empty string for missing",
          "reason": "one short sentence why this category",
          "question": "optional one-line question for the client"
        }
      ]
    }

Error: {"ok": false, "error": "bad_input | rate_limited | ai_failed | bad_json", "message": "..."}
HTTP 400 bad_input, 429 rate_limited (Gemini quota), 502 ai_failed or bad_json (after 1 retry).

The Worker drops invalid items (field or category not allowed, non-string values, quote over 200 chars).
The Worker never logs the request text.

## Contract B: Result object inside the browser (pipeline.js builds it, ui.js shows it)

    result = {
      originalText: "...",
      mode: "ai" | "fallback" | "sample",
      items: [ { id, field, label, reason, question,
                 suggestedCategory: "confirmed|unclear|missing",
                 status: "confirmed|unclear|missing|needs_review",
                 quote, quoteVerified: true|false,
                 start, end,
                 source: "ai" | "rule",
                 userEdited: false } ],
      vagueFlags: [ { word, sentence, quote, start, end, negationWarning } ],
      fieldStatus: { project_type: "confirmed|unclear|needs_review|missing|unchecked", ... },
      brief: { lines: [ { field, text, state: "confirmed|to_be_confirmed" } ] },
      checklist: [ { text, state: "confirmed|to_be_confirmed" } ],
      questions: [ { field, text } ]
    }

"unchecked" is used ONLY in fallback mode: we did not check, so we do not say missing.

## Contract B addition: apiSource (added 6 Dec)

result.apiSource is "gemini" or "mock". It is copied from the Worker's `source` field.
It is set only when result.mode is "ai". UI badge rule:
- mode "ai" + apiSource "gemini" = "Live AI"
- mode "ai" + apiSource "mock" = "Mock data"
- mode "fallback" or "sample" = their own badges
The UI must never read /api/health to decide the badge.

## Worker model chain (added 6 Dec)

Free Gemini quota is per model (gemini-3.6-flash is only 20 requests per day).
The Worker tries GEMINI_MODEL first, then gemini-3.5-flash-lite, gemini-3.1-flash-lite and
gemini-3.8-flash. One attempt per model, 8 second timeout each. No new attempt starts after 20 seconds.
Only if every model fails does the browser show fallback mode.
