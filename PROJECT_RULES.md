# ClariX project rules (read before every task)

Product: ClariX turns one pasted vague client request into a draft brief. It separates Confirmed, Unclear, Missing and Needs-review items, quotes the original wording, builds an editable brief and deliverables checklist using ONLY Confirmed items (everything else 'To be confirmed'), and suggests at most 5 prioritised client questions.

Stack (do not add anything else): plain HTML, CSS, JavaScript (ES modules, no framework, no build step); one Cloudflare Worker (worker/index.js) that also serves ./public as static assets; Gemini API called ONLY from the Worker. No React, no Express, no database, no login, no extra npm packages (only wrangler as a dev dependency).

Security: the Gemini API key lives only in .dev.vars (local) and a Cloudflare secret. Never put keys in code, logs or chat. Never log the user's pasted text. Show AI output as text (textContent), never as HTML.

Core rules: (1) AI only SUGGESTS. Our JavaScript decides the final status. (2) An item is Confirmed or Unclear only if its quote is verified to exist in the original text (verify.js). Otherwise status = needs_review. (3) The brief and checklist use ONLY status = confirmed items. (4) If the AI fails: fallback mode = vague-word flags + 7-field checklist (fieldStatus 'unchecked'), no claim of AI extraction. (5) User edits change text only; they never make an item Confirmed. (6) Quote boundary check uses Unicode letters/digits, never the regex \b.

File ownership: Raman = worker/*, public/js/pipeline.js, public/debug.html, package.json, wrangler.jsonc, docs/*, PROJECT_RULES.md. Sachin = public/js/verify.js, rules.js, brief.js, questions.js, tests/*. Pratik = public/index.html, css/style.css, js/ui.js, js/fixtures.js, README.md. Only edit files you own. Data contracts are in docs/contract.md. Do not change them without asking.

Style: small functions with simple English comments, no clever one-liners, clear names, handle empty or odd input. Workflow: show a short plan first, then make the change, then tell me exactly how to test it (commands). One task at a time.

Dev machine: Chromebook (Debian 13 container), low RAM and about 2 GB free disk. Do not install anything or run destructive commands without asking.
