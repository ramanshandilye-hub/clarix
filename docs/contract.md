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
