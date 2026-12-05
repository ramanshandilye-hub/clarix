import { EXAMPLE_REQUEST_TEXT, getFixtureResult } from "./fixtures.js";

const MAX_LENGTH = 3000;
const MAX_QUESTIONS = 5;
const COPY_FEEDBACK_MS = 2000;
const COOLDOWN_SECONDS = 10;
const MOCK_ANALYZE_DELAY_MS = 400;

let currentResult = null;
let selectedItem = null;
let isAnalyzing = false;
let cooldownTimerId = null;
const copyTimers = new WeakMap();

const FIELD_LABELS = {
  project_type: "Project type",
  pages: "Pages",
  features: "Features",
  content: "Content",
  budget: "Budget",
  deadline: "Deadline",
  definition_of_done: "Definition of done",
  other: "Other",
};

const STATUS_META = {
  confirmed: { icon: "\u2713", label: "Confirmed" },
  unclear: { icon: "?", label: "Unclear" },
  missing: { icon: "!", label: "Missing" },
  needs_review: { icon: "\u2691", label: "Needs review" },
  unchecked: { icon: "\u2014", label: "Needs your review" },
};

const SOURCE_BADGES = {
  live: { className: "source-badge--live", icon: "\u2726", label: "Live AI" },
  mock: { className: "source-badge--mock", icon: "\u2697", label: "Mock data" },
  sample: { className: "source-badge--sample", icon: "\u2605", label: "Sample (saved)" },
  fallback: { className: "source-badge--fallback", icon: "\u2692", label: "Fallback (rules only)" },
};

const dom = {
  form: document.getElementById("analyze-form"),
  input: document.getElementById("request-input"),
  charCounter: document.getElementById("char-counter"),
  analyzeBtn: document.getElementById("analyze-btn"),
  exampleBtn: document.getElementById("example-btn"),
  statusBanner: document.getElementById("status-banner"),
  modeBanner: document.getElementById("mode-banner"),
  sourceBadgeWrap: document.getElementById("source-badge-wrap"),
  sourceBadge: document.getElementById("source-badge"),
  previewTag: document.getElementById("preview-tag"),
  highlightedSection: document.getElementById("highlighted-section"),
  highlightedText: document.getElementById("highlighted-text"),
  emptyState: document.getElementById("empty-state"),
  resultsContainer: document.getElementById("results-container"),
  fieldStatusList: document.getElementById("field-status-list"),
  fieldStatusNote: document.getElementById("field-status-note"),
  listConfirmed: document.getElementById("list-confirmed"),
  listUnclear: document.getElementById("list-unclear"),
  listMissing: document.getElementById("list-missing"),
  listNeedsReview: document.getElementById("list-needs-review"),
  listVague: document.getElementById("list-vague"),
  listBrief: document.getElementById("list-brief"),
  listChecklist: document.getElementById("list-checklist"),
  listQuestions: document.getElementById("list-questions"),
  countConfirmed: document.getElementById("count-confirmed"),
  countUnclear: document.getElementById("count-unclear"),
  countMissing: document.getElementById("count-missing"),
  countNeedsReview: document.getElementById("count-needs-review"),
  countVague: document.getElementById("count-vague"),
  countQuestions: document.getElementById("count-questions"),
  copyAllBtn: document.getElementById("copy-all-btn"),
  copyBriefBtn: document.getElementById("copy-brief-btn"),
  copyChecklistBtn: document.getElementById("copy-checklist-btn"),
  copyQuestionsBtn: document.getElementById("copy-questions-btn"),
};

// Parse query flags once on startup.
function getQueryOptions() {
  const params = new URLSearchParams(window.location.search);
  const isMock = params.get("mock") === "1";
  const rawMode = params.get("mode");
  const allowedModes = ["ai", "sample", "fallback"];
  const hasModeParam = params.has("mode") && rawMode !== "";
  const previewMode = isMock && allowedModes.includes(rawMode) ? rawMode : null;
  return { isMock, previewMode, hasModeParam };
}

function clearElement(element) {
  while (element.firstChild) {
    element.removeChild(element.firstChild);
  }
}

function formatFieldName(field) {
  return FIELD_LABELS[field] || field || "Other";
}

function updateCharCounter() {
  const length = dom.input.value.length;
  dom.charCounter.textContent = length + " / " + MAX_LENGTH;
  dom.charCounter.classList.toggle("char-counter--limit", length >= MAX_LENGTH);
}

function showStatus(message, tone = "info") {
  dom.statusBanner.textContent = message;
  dom.statusBanner.className = "status-banner";
  if (tone === "warning") {
    dom.statusBanner.classList.add("status-banner--warning");
  } else if (tone === "error") {
    dom.statusBanner.classList.add("status-banner--error");
  }
  dom.statusBanner.hidden = false;
}

function hideStatus() {
  dom.statusBanner.textContent = "";
  dom.statusBanner.hidden = true;
}

// Show a banner above results for fallback or sample mode; hide it for ai mode.
function renderModeBanner(mode) {
  if (mode === "fallback") {
    dom.modeBanner.textContent = "AI is busy, showing rule-based check. Try again in a minute.";
    dom.modeBanner.className = "mode-banner mode-banner--fallback";
    dom.modeBanner.hidden = false;
    return;
  }
  if (mode === "sample") {
    dom.modeBanner.textContent = "Sample result (saved example), not live AI output";
    dom.modeBanner.className = "mode-banner mode-banner--sample";
    dom.modeBanner.hidden = false;
    return;
  }
  dom.modeBanner.textContent = "";
  dom.modeBanner.className = "mode-banner";
  dom.modeBanner.hidden = true;
}

// Render one of the four distinct source badges; never show "Live AI" for fixture data.
function renderSourceBadge(badgeKey, isPreview) {
  const spec = SOURCE_BADGES[badgeKey] || SOURCE_BADGES.mock;
  clearElement(dom.sourceBadge);

  dom.sourceBadge.className = "source-badge " + spec.className;

  const iconEl = document.createElement("span");
  iconEl.className = "source-badge-icon";
  iconEl.setAttribute("aria-hidden", "true");
  iconEl.textContent = spec.icon;

  const textEl = document.createElement("span");
  textEl.textContent = spec.label;

  dom.sourceBadge.appendChild(iconEl);
  dom.sourceBadge.appendChild(textEl);

  dom.previewTag.hidden = !isPreview;
  dom.sourceBadgeWrap.hidden = false;
}

// Merge overlapping [start, end) ranges so <mark> tags never nest or split awkwardly.
function mergeHighlightSpans(spans, maxLength) {
  const valid = [];
  for (const span of spans) {
    if (
      typeof span.start === "number" &&
      typeof span.end === "number" &&
      span.start >= 0 &&
      span.end > span.start &&
      span.end <= maxLength
    ) {
      valid.push({ start: span.start, end: span.end });
    }
  }

  valid.sort((a, b) => a.start - b.start || a.end - b.end);

  const merged = [];
  for (const current of valid) {
    if (merged.length === 0) {
      merged.push(current);
      continue;
    }
    const previous = merged[merged.length - 1];
    if (current.start <= previous.end) {
      previous.end = Math.max(previous.end, current.end);
    } else {
      merged.push(current);
    }
  }
  return merged;
}

// Render original text safely using TextNodes and <mark> elements only.
function renderHighlightedOriginal(originalText, items, vagueFlags) {
  clearElement(dom.highlightedText);

  if (typeof originalText !== "string" || originalText.length === 0) {
    dom.highlightedSection.hidden = true;
    return;
  }

  const spans = [];
  for (const item of items) {
    if (item.quoteVerified && typeof item.start === "number" && typeof item.end === "number") {
      spans.push({ start: item.start, end: item.end });
    }
  }
  for (const flag of vagueFlags) {
    if (typeof flag.start === "number" && typeof flag.end === "number") {
      spans.push({ start: flag.start, end: flag.end });
    }
  }

  const merged = mergeHighlightSpans(spans, originalText.length);
  let cursor = 0;

  for (const span of merged) {
    if (span.start > cursor) {
      dom.highlightedText.appendChild(
        document.createTextNode(originalText.slice(cursor, span.start))
      );
    }
    const markEl = document.createElement("mark");
    markEl.textContent = originalText.slice(span.start, span.end);
    dom.highlightedText.appendChild(markEl);
    cursor = span.end;
  }

  if (cursor < originalText.length) {
    dom.highlightedText.appendChild(
      document.createTextNode(originalText.slice(cursor))
    );
  }

  dom.highlightedSection.hidden = false;
}

// Check that quoteVerified is true and start/end are valid bounds inside originalText.
function isValidHighlightSpan(item, textLength) {
  if (!item || item.quoteVerified !== true) {
    return false;
  }
  if (!Number.isInteger(item.start) || !Number.isInteger(item.end)) {
    return false;
  }
  return item.start >= 0 && item.end > item.start && item.end <= textLength;
}

// Highlight only the clicked item's quote, or render plain text with nothing highlighted.
function renderHighlightedItemQuote(originalText, item) {
  clearElement(dom.highlightedText);

  if (typeof originalText !== "string" || originalText.length === 0) {
    dom.highlightedSection.hidden = true;
    return;
  }

  if (!isValidHighlightSpan(item, originalText.length)) {
    dom.highlightedText.appendChild(document.createTextNode(originalText));
    dom.highlightedSection.hidden = false;
    return;
  }

  if (item.start > 0) {
    dom.highlightedText.appendChild(
      document.createTextNode(originalText.slice(0, item.start))
    );
  }

  const markEl = document.createElement("mark");
  markEl.textContent = originalText.slice(item.start, item.end);
  dom.highlightedText.appendChild(markEl);

  if (item.end < originalText.length) {
    dom.highlightedText.appendChild(
      document.createTextNode(originalText.slice(item.end))
    );
  }

  dom.highlightedSection.hidden = false;
  markEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function createStatusStamp(status) {
  const meta = STATUS_META[status] || STATUS_META.needs_review;
  const stamp = document.createElement("span");
  stamp.className = "status-stamp status-stamp--" + status;

  const icon = document.createElement("span");
  icon.className = "stamp-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = meta.icon;

  const text = document.createElement("span");
  text.textContent = meta.label;

  stamp.appendChild(icon);
  stamp.appendChild(text);
  return stamp;
}

function renderFieldStatus(fieldStatus, mode) {
  clearElement(dom.fieldStatusList);
  dom.fieldStatusNote.textContent =
    mode === "fallback" ? "Rule-based check only: all fields need your review" : "";

  const entries = Object.entries(fieldStatus || {});
  if (entries.length === 0) {
    const empty = document.createElement("li");
    empty.className = "section-empty";
    empty.textContent = "No coverage fields available.";
    dom.fieldStatusList.appendChild(empty);
    return;
  }

  for (const [field, status] of entries) {
    const li = document.createElement("li");
    li.className = "field-status-item";

    const nameEl = document.createElement("span");
    nameEl.className = "field-name";
    nameEl.textContent = formatFieldName(field);

    li.appendChild(nameEl);
    li.appendChild(createStatusStamp(status));
    dom.fieldStatusList.appendChild(li);
  }
}

// Add the "user-edited" tag once to a card's badge row.
function ensureUserEditedTag(badgesEl) {
  if (badgesEl.querySelector(".user-edited-tag")) {
    return;
  }
  const editedTag = document.createElement("span");
  editedTag.className = "user-edited-tag";
  editedTag.textContent = "user-edited";
  badgesEl.appendChild(editedTag);
}

// Highlight the selected card in the list and its quote in the left pane.
function selectItemCard(item, cardEl) {
  const previousSelected = dom.resultsContainer.querySelectorAll(".item-card--selected");
  for (const el of previousSelected) {
    el.classList.remove("item-card--selected");
  }
  cardEl.classList.add("item-card--selected");
  selectedItem = item;
  const text = currentResult ? currentResult.originalText : "";
  renderHighlightedItemQuote(text, item);
}

// Remove only the card from results without modifying originalText.
function removeItemFromResult(targetItem) {
  if (!currentResult || !Array.isArray(currentResult.items)) {
    return;
  }
  const index = currentResult.items.indexOf(targetItem);
  if (index === -1) {
    return;
  }
  currentResult.items.splice(index, 1);

  if (selectedItem === targetItem) {
    selectedItem = null;
    renderHighlightedOriginal(
      currentResult.originalText,
      currentResult.items,
      currentResult.vagueFlags
    );
  }

  renderItemBuckets(currentResult.items);
}

function buildItemCard(item) {
  const card = document.createElement("article");
  card.className = "item-card item-card--" + item.status;
  if (item === selectedItem) {
    card.classList.add("item-card--selected");
  }

  const topRow = document.createElement("div");
  topRow.className = "card-top";

  const badges = document.createElement("div");
  badges.className = "card-badges";
  badges.appendChild(createStatusStamp(item.status));

  // Only show "AI-suggested" on items whose source is "ai".
  if (item.source === "ai") {
    const aiTag = document.createElement("span");
    aiTag.className = "ai-tag";
    aiTag.textContent = "AI-suggested";
    badges.appendChild(aiTag);
  }

  if (item.userEdited === true) {
    ensureUserEditedTag(badges);
  }

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const fieldTag = document.createElement("span");
  fieldTag.className = "field-tag";
  fieldTag.textContent = formatFieldName(item.field);

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "btn-card-remove";
  removeBtn.textContent = "Remove";
  removeBtn.setAttribute(
    "aria-label",
    "Remove " + (item.label || formatFieldName(item.field))
  );
  removeBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    removeItemFromResult(item);
  });

  actions.appendChild(fieldTag);
  actions.appendChild(removeBtn);

  topRow.appendChild(badges);
  topRow.appendChild(actions);

  const labelInput = document.createElement("input");
  labelInput.type = "text";
  labelInput.className = "card-label-input";
  labelInput.value = item.label || "";
  labelInput.setAttribute("aria-label", "Item label for " + formatFieldName(item.field));
  // Editing sets userEdited = true and never changes status, category, or suggestedCategory.
  labelInput.addEventListener("input", () => {
    item.label = labelInput.value;
    item.userEdited = true;
    ensureUserEditedTag(badges);
  });

  card.appendChild(topRow);
  card.appendChild(labelInput);

  if (item.quote && item.quote.length > 0) {
    const quoteRow = document.createElement("p");
    quoteRow.className = "card-quote-row";

    const prefix = document.createTextNode("Quote: ");
    const markEl = document.createElement("mark");
    markEl.textContent = item.quote;

    quoteRow.appendChild(prefix);
    quoteRow.appendChild(markEl);

    if (item.quoteVerified === false) {
      const warn = document.createElement("span");
      warn.className = "card-quote-note";
      warn.textContent = "(quote not verified in original text)";
      quoteRow.appendChild(warn);
    }

    card.appendChild(quoteRow);
  } else {
    const noQuote = document.createElement("p");
    noQuote.className = "card-quote-empty";
    noQuote.textContent = "No direct quote in client request.";
    card.appendChild(noQuote);
  }

  if (item.reason) {
    const reasonEl = document.createElement("p");
    reasonEl.className = "card-reason";
    reasonEl.textContent = item.reason;
    card.appendChild(reasonEl);
  }

  card.addEventListener("click", () => {
    selectItemCard(item, card);
  });

  return card;
}

function renderItemBucket(container, countEl, items, emptyMessage) {
  clearElement(container);
  countEl.textContent = String(items.length);

  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "section-empty";
    empty.textContent = emptyMessage;
    container.appendChild(empty);
    return;
  }

  for (const item of items) {
    container.appendChild(buildItemCard(item));
  }
}

// Highlight the flagged quote inside its sentence without using innerHTML.
function buildMarkedSentence(sentence, quote) {
  const paragraph = document.createElement("p");
  paragraph.className = "card-quote-row";

  if (!sentence) {
    return paragraph;
  }
  if (!quote) {
    paragraph.textContent = sentence;
    return paragraph;
  }

  const index = sentence.toLowerCase().indexOf(quote.toLowerCase());
  if (index === -1) {
    paragraph.textContent = sentence;
    return paragraph;
  }

  if (index > 0) {
    paragraph.appendChild(document.createTextNode(sentence.slice(0, index)));
  }
  const markEl = document.createElement("mark");
  markEl.textContent = sentence.slice(index, index + quote.length);
  paragraph.appendChild(markEl);
  if (index + quote.length < sentence.length) {
    paragraph.appendChild(document.createTextNode(sentence.slice(index + quote.length)));
  }

  return paragraph;
}

function renderVagueFlags(vagueFlags) {
  clearElement(dom.listVague);
  const flags = Array.isArray(vagueFlags) ? vagueFlags : [];
  dom.countVague.textContent = String(flags.length);

  if (flags.length === 0) {
    const empty = document.createElement("p");
    empty.className = "section-empty";
    empty.textContent = "No vague-word flags found.";
    dom.listVague.appendChild(empty);
    return;
  }

  for (const flag of flags) {
    const card = document.createElement("article");
    card.className = "item-card item-card--vague";

    const topRow = document.createElement("div");
    topRow.className = "card-top";

    const badges = document.createElement("div");
    badges.className = "card-badges";
    badges.appendChild(createStatusStamp("unclear"));

    if (flag.negationWarning) {
      const negTag = document.createElement("span");
      negTag.className = "negation-note";
      negTag.textContent = "Check negation";
      badges.appendChild(negTag);
    }

    const wordEl = document.createElement("span");
    wordEl.className = "field-tag";
    wordEl.textContent = "Word: " + (flag.word || "");

    topRow.appendChild(badges);
    topRow.appendChild(wordEl);

    card.appendChild(topRow);
    card.appendChild(buildMarkedSentence(flag.sentence, flag.quote || flag.word));
    dom.listVague.appendChild(card);
  }
}

function createStatePill(state) {
  const pill = document.createElement("span");
  const isConfirmed = state === "confirmed";
  pill.className = "editor-state " + (isConfirmed ? "editor-state--confirmed" : "editor-state--to_be_confirmed");
  pill.textContent = isConfirmed ? "\u2713 Confirmed" : "? To be confirmed";
  return pill;
}

function renderBrief(brief) {
  clearElement(dom.listBrief);
  const lines = brief && Array.isArray(brief.lines) ? brief.lines : [];

  if (lines.length === 0) {
    const empty = document.createElement("p");
    empty.className = "section-empty";
    empty.textContent = "No brief lines available.";
    dom.listBrief.appendChild(empty);
    return;
  }

  for (const line of lines) {
    const row = document.createElement("div");
    row.className = "editor-row";

    const fieldLabel = document.createElement("label");
    fieldLabel.className = "editor-field";
    fieldLabel.textContent = formatFieldName(line.field);

    const input = document.createElement("input");
    input.type = "text";
    input.className = "editor-input";
    input.value = line.text || "";
    input.setAttribute("aria-label", formatFieldName(line.field) + " brief line");
    // User edits change wording only and never alter state or item status.
    input.addEventListener("input", () => {
      line.text = input.value;
    });

    row.appendChild(fieldLabel);
    row.appendChild(input);
    row.appendChild(createStatePill(line.state));
    dom.listBrief.appendChild(row);
  }
}

function renderChecklist(checklist) {
  clearElement(dom.listChecklist);
  const rows = Array.isArray(checklist) ? checklist : [];

  if (rows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "section-empty";
    empty.textContent = "No deliverables checklist items available.";
    dom.listChecklist.appendChild(empty);
    return;
  }

  for (let i = 0; i < rows.length; i += 1) {
    const item = rows[i];
    const row = document.createElement("div");
    row.className = "editor-row editor-row--checklist";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "editor-input";
    input.value = item.text || "";
    input.setAttribute("aria-label", "Deliverable " + (i + 1));
    // User edits change wording only and never alter state.
    input.addEventListener("input", () => {
      item.text = input.value;
    });

    row.appendChild(input);
    row.appendChild(createStatePill(item.state));
    dom.listChecklist.appendChild(row);
  }
}

function renderQuestions(questions) {
  clearElement(dom.listQuestions);
  const limited = (Array.isArray(questions) ? questions : []).slice(0, MAX_QUESTIONS);
  dom.countQuestions.textContent = String(limited.length);

  if (limited.length === 0) {
    const li = document.createElement("li");
    li.className = "section-empty";
    li.textContent = "No questions yet.";
    dom.listQuestions.appendChild(li);
    return;
  }

  for (let i = 0; i < limited.length; i += 1) {
    const question = limited[i];
    const li = document.createElement("li");
    li.className = "question-item";

    const row = document.createElement("div");
    row.className = "question-row";

    if (question.field) {
      const fieldEl = document.createElement("span");
      fieldEl.className = "question-field";
      fieldEl.textContent = formatFieldName(question.field);
      row.appendChild(fieldEl);
    }

    const input = document.createElement("input");
    input.type = "text";
    input.className = "editor-input";
    input.value = question.text || "";
    input.setAttribute("aria-label", "Question " + (i + 1));
    // Keep question text editable without changing field or item status.
    input.addEventListener("input", () => {
      question.text = input.value;
    });

    row.appendChild(input);
    li.appendChild(row);
    dom.listQuestions.appendChild(li);
  }
}

// Build plain-text brief; use edited text only for confirmed lines.
function formatBriefText(brief) {
  const lines = brief && Array.isArray(brief.lines) ? brief.lines : [];
  if (lines.length === 0) {
    return "";
  }
  return lines
    .map((line) => {
      const label = formatFieldName(line.field);
      const value = line.state === "confirmed" ? (line.text || "").trim() : "To be confirmed";
      return label + ": " + (value || "To be confirmed");
    })
    .join("\n");
}

// Build plain-text deliverables checklist from current edited values.
function formatChecklistText(checklist) {
  const rows = Array.isArray(checklist) ? checklist : [];
  if (rows.length === 0) {
    return "";
  }
  return rows
    .map((item) => {
      const stateLabel = item.state === "confirmed" ? "Confirmed" : "To be confirmed";
      const text = (item.text || "").trim();
      return "- [" + stateLabel + "] " + text;
    })
    .join("\n");
}

// Build plain-text questions list (max 5) from current edited values.
function formatQuestionsText(questions) {
  const limited = (Array.isArray(questions) ? questions : []).slice(0, MAX_QUESTIONS);
  if (limited.length === 0) {
    return "";
  }
  return limited
    .map((question, index) => {
      const fieldPrefix = question.field ? "[" + formatFieldName(question.field) + "] " : "";
      return (index + 1) + ". " + fieldPrefix + (question.text || "").trim();
    })
    .join("\n");
}

// Combine brief, checklist, and questions into one plain-text summary.
function formatAllText(result) {
  if (!result) {
    return "";
  }
  const sections = [];
  const briefText = formatBriefText(result.brief);
  const checklistText = formatChecklistText(result.checklist);
  const questionsText = formatQuestionsText(result.questions);

  if (briefText) {
    sections.push("BRIEF\n" + briefText);
  }
  if (checklistText) {
    sections.push("DELIVERABLES CHECKLIST\n" + checklistText);
  }
  if (questionsText) {
    sections.push("QUESTIONS\n" + questionsText);
  }
  return sections.join("\n\n");
}

// Copy plain text to the clipboard using Clipboard API with a safe textarea fallback.
async function writeClipboardText(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    await navigator.clipboard.writeText(text);
    return;
  }
  const helper = document.createElement("textarea");
  helper.value = text;
  helper.setAttribute("readonly", "");
  helper.style.position = "fixed";
  helper.style.opacity = "0";
  document.body.appendChild(helper);
  helper.select();
  document.execCommand("copy");
  document.body.removeChild(helper);
}

// Show "Copied" on the button for 2 seconds, then restore its original label.
function showCopiedFeedback(button, originalLabel) {
  const existingTimer = copyTimers.get(button);
  if (existingTimer) {
    clearTimeout(existingTimer);
  }
  button.textContent = "Copied";
  button.classList.add("btn-copy--copied");

  const timerId = setTimeout(() => {
    button.textContent = originalLabel;
    button.classList.remove("btn-copy--copied");
    copyTimers.delete(button);
  }, COPY_FEEDBACK_MS);

  copyTimers.set(button, timerId);
}

async function handleCopyClick(button, originalLabel, buildTextFn) {
  if (!currentResult) {
    return;
  }
  const text = buildTextFn(currentResult);
  try {
    await writeClipboardText(text);
    showCopiedFeedback(button, originalLabel);
  } catch (err) {
    showStatus("Could not copy to clipboard.", "warning");
  }
}

// Group and render the four item buckets and their counters.
function renderItemBuckets(items) {
  const list = Array.isArray(items) ? items : [];
  const grouped = {
    confirmed: [],
    unclear: [],
    missing: [],
    needs_review: [],
  };

  for (const item of list) {
    if (grouped[item.status]) {
      grouped[item.status].push(item);
    } else {
      grouped.needs_review.push(item);
    }
  }

  renderItemBucket(dom.listConfirmed, dom.countConfirmed, grouped.confirmed, "No confirmed items yet.");
  renderItemBucket(dom.listUnclear, dom.countUnclear, grouped.unclear, "No unclear items.");
  renderItemBucket(dom.listMissing, dom.countMissing, grouped.missing, "No missing items.");
  renderItemBucket(dom.listNeedsReview, dom.countNeedsReview, grouped.needs_review, "Nothing waiting for review.");
}

// Verify Contract B shape before rendering so raw API items are never shown directly.
function isValidContractB(result) {
  return (
    Boolean(result) &&
    typeof result.originalText === "string" &&
    Array.isArray(result.items) &&
    Array.isArray(result.vagueFlags) &&
    Boolean(result.fieldStatus) &&
    Boolean(result.brief) &&
    Array.isArray(result.brief.lines) &&
    Array.isArray(result.checklist) &&
    Array.isArray(result.questions)
  );
}

function renderResult(result, badgeKey, isPreview) {
  currentResult = result;
  selectedItem = null;

  renderSourceBadge(badgeKey, isPreview);
  renderModeBanner(result.mode);
  renderHighlightedOriginal(result.originalText, result.items, result.vagueFlags);
  renderFieldStatus(result.fieldStatus, result.mode);
  renderItemBuckets(result.items);
  renderVagueFlags(result.vagueFlags);
  renderBrief(result.brief);
  renderChecklist(result.checklist);
  renderQuestions(result.questions);

  dom.copyAllBtn.hidden = false;
  dom.emptyState.hidden = true;
  dom.resultsContainer.hidden = false;
}

// Resolve the source badge key from mode and apiSource; never default to Live AI.
function resolveSourceBadgeKey(result) {
  if (!result) {
    return "mock";
  }
  if (result.mode === "fallback") {
    return "fallback";
  }
  if (result.mode === "sample") {
    return "sample";
  }
  if (result.mode === "ai" && result.apiSource === "gemini") {
    return "live";
  }
  return "mock";
}

// Clear any active cooldown timer so duplicate timers never run.
function clearCooldownTimer() {
  if (cooldownTimerId !== null) {
    clearInterval(cooldownTimerId);
    cooldownTimerId = null;
  }
}

// Toggle the loading state on the action buttons and results container.
function setLoadingState(loading) {
  isAnalyzing = loading;
  if (loading) {
    dom.analyzeBtn.disabled = true;
    dom.exampleBtn.disabled = true;
    dom.analyzeBtn.textContent = "Analyzing...";
    dom.resultsContainer.setAttribute("aria-busy", "true");
    return;
  }
  dom.exampleBtn.disabled = cooldownTimerId !== null;
  dom.resultsContainer.removeAttribute("aria-busy");
}

// Keep Analyze and Try an example disabled for COOLDOWN_SECONDS with a live countdown.
function startCooldown() {
  clearCooldownTimer();
  let remaining = COOLDOWN_SECONDS;
  dom.analyzeBtn.disabled = true;
  dom.exampleBtn.disabled = true;
  dom.analyzeBtn.textContent = "Wait " + remaining + "s";

  cooldownTimerId = setInterval(() => {
    remaining -= 1;
    if (remaining > 0) {
      dom.analyzeBtn.textContent = "Wait " + remaining + "s";
      return;
    }
    clearCooldownTimer();
    dom.analyzeBtn.textContent = "Analyze";
    dom.analyzeBtn.disabled = false;
    dom.exampleBtn.disabled = false;
  }, 1000);
}

// Small pause helper used only to preview loading state in ?mock=1 mode.
function pauseForMock(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function runAnalyze(options) {
  if (isAnalyzing || cooldownTimerId !== null) {
    return;
  }

  hideStatus();
  const rawValue = dom.input.value;
  const trimmed = rawValue.trim();

  if (trimmed.length === 0) {
    showStatus("Please paste a client request first.", "warning");
    dom.input.focus();
    return;
  }

  if (rawValue.length > MAX_LENGTH) {
    showStatus("Request is longer than 3000 characters. Please shorten it.", "error");
    dom.input.focus();
    return;
  }

  setLoadingState(true);

  try {
    if (options.isMock) {
      await pauseForMock(MOCK_ANALYZE_DELAY_MS);
      const fixture = getFixtureResult(options.previewMode);
      const badgeKey = resolveSourceBadgeKey(fixture);
      const isPreview = options.hasModeParam;
      renderResult(fixture, badgeKey, isPreview);
      return;
    }

    // Non-mock path: dynamically load ./pipeline.js without calling fetch('/api/analyze') directly.
    try {
      const pipeline = await import("./pipeline.js");
      if (typeof pipeline.analyze !== "function") {
        showStatus("Pipeline not ready yet", "info");
        return;
      }
      const result = await pipeline.analyze(trimmed);
      if (!isValidContractB(result)) {
        showStatus("Pipeline not ready yet", "info");
        return;
      }
      const badgeKey = resolveSourceBadgeKey(result);
      renderResult(result, badgeKey, false);
    } catch (err) {
      showStatus("Pipeline not ready yet", "info");
    }
  } finally {
    setLoadingState(false);
    startCooldown();
  }
}

// Fill the textarea with the example request and run the standard analysis flow.
function handleTryExample(options) {
  if (isAnalyzing || cooldownTimerId !== null) {
    return;
  }
  dom.input.value = EXAMPLE_REQUEST_TEXT;
  updateCharCounter();
  runAnalyze(options);
}

function init() {
  const options = getQueryOptions();
  updateCharCounter();

  dom.input.addEventListener("input", () => {
    updateCharCounter();
    if (dom.input.value.length > MAX_LENGTH) {
      showStatus("Request is longer than 3000 characters. Please shorten it.", "error");
    } else {
      hideStatus();
    }
  });

  dom.exampleBtn.addEventListener("click", () => {
    handleTryExample(options);
  });

  dom.form.addEventListener("submit", (event) => {
    event.preventDefault();
    runAnalyze(options);
  });

  dom.copyBriefBtn.addEventListener("click", () => {
    handleCopyClick(dom.copyBriefBtn, "Copy brief", (res) => formatBriefText(res.brief));
  });

  dom.copyChecklistBtn.addEventListener("click", () => {
    handleCopyClick(dom.copyChecklistBtn, "Copy checklist", (res) => formatChecklistText(res.checklist));
  });

  dom.copyQuestionsBtn.addEventListener("click", () => {
    handleCopyClick(dom.copyQuestionsBtn, "Copy questions", (res) => formatQuestionsText(res.questions));
  });

  dom.copyAllBtn.addEventListener("click", () => {
    handleCopyClick(dom.copyAllBtn, "Copy all", (res) => formatAllText(res));
  });

  window.addEventListener("pagehide", clearCooldownTimer);

  // In ?mock=1, prefill the example and render immediately for quick visual verification.
  if (options.isMock) {
    dom.input.value = EXAMPLE_REQUEST_TEXT;
    updateCharCounter();
    const fixture = getFixtureResult(options.previewMode);
    const badgeKey = resolveSourceBadgeKey(fixture);
    const isPreview = options.hasModeParam;
    renderResult(fixture, badgeKey, isPreview);
  }
}

init();
