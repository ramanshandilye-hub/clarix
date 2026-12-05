import { EXAMPLE_REQUEST_TEXT, getFixtureResult } from "./fixtures.js";

const MAX_LENGTH = 3000;
const MAX_QUESTIONS = 5;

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
  unchecked: { icon: "\u2014", label: "Unchecked" },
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
  exampleBtn: document.getElementById("example-btn"),
  statusBanner: document.getElementById("status-banner"),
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
};

// Parse query flags once on startup.
function getQueryOptions() {
  const params = new URLSearchParams(window.location.search);
  const isMock = params.get("mock") === "1";
  const rawMode = params.get("mode");
  const allowedModes = ["ai", "sample", "fallback"];
  const previewMode = isMock && allowedModes.includes(rawMode) ? rawMode : null;
  return { isMock, previewMode };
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
    mode === "fallback" ? "Fallback mode: fields marked Unchecked" : "";

  const entries = Object.entries(fieldStatus || {});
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

function buildItemCard(item) {
  const card = document.createElement("article");
  card.className = "item-card item-card--" + item.status;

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

  const fieldTag = document.createElement("span");
  fieldTag.className = "field-tag";
  fieldTag.textContent = formatFieldName(item.field);

  topRow.appendChild(badges);
  topRow.appendChild(fieldTag);

  const labelEl = document.createElement("p");
  labelEl.className = "card-label";
  labelEl.textContent = item.label || "";

  card.appendChild(topRow);
  card.appendChild(labelEl);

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
  dom.countVague.textContent = String(vagueFlags.length);

  if (vagueFlags.length === 0) {
    const empty = document.createElement("p");
    empty.className = "section-empty";
    empty.textContent = "No vague-word flags found.";
    dom.listVague.appendChild(empty);
    return;
  }

  for (const flag of vagueFlags) {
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
    li.textContent = "No follow-up questions suggested.";
    dom.listQuestions.appendChild(li);
    return;
  }

  for (const question of limited) {
    const li = document.createElement("li");
    li.className = "question-item";

    if (question.field) {
      const fieldEl = document.createElement("span");
      fieldEl.className = "question-field";
      fieldEl.textContent = formatFieldName(question.field);
      li.appendChild(fieldEl);
    }

    const textNode = document.createTextNode(question.text || "");
    li.appendChild(textNode);
    dom.listQuestions.appendChild(li);
  }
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
  renderSourceBadge(badgeKey, isPreview);
  renderHighlightedOriginal(result.originalText, result.items, result.vagueFlags);

  const grouped = {
    confirmed: [],
    unclear: [],
    missing: [],
    needs_review: [],
  };

  for (const item of result.items) {
    if (grouped[item.status]) {
      grouped[item.status].push(item);
    } else {
      grouped.needs_review.push(item);
    }
  }

  renderFieldStatus(result.fieldStatus, result.mode);
  renderItemBucket(dom.listConfirmed, dom.countConfirmed, grouped.confirmed, "No confirmed items yet.");
  renderItemBucket(dom.listUnclear, dom.countUnclear, grouped.unclear, "No unclear items.");
  renderItemBucket(dom.listMissing, dom.countMissing, grouped.missing, "No missing items.");
  renderItemBucket(dom.listNeedsReview, dom.countNeedsReview, grouped.needs_review, "Nothing waiting for review.");
  renderVagueFlags(result.vagueFlags);
  renderBrief(result.brief);
  renderChecklist(result.checklist);
  renderQuestions(result.questions);

  dom.emptyState.hidden = true;
  dom.resultsContainer.hidden = false;
}

function resolveBadgeForMock(previewMode) {
  if (previewMode === "sample") {
    return { badgeKey: "sample", isPreview: true };
  }
  if (previewMode === "fallback") {
    return { badgeKey: "fallback", isPreview: true };
  }
  if (previewMode === "ai") {
    // Never show "Live AI" for fixture data.
    return { badgeKey: "mock", isPreview: true };
  }
  return { badgeKey: "mock", isPreview: false };
}

function resolveBadgeForPipeline(result) {
  if (result.mode === "fallback") {
    return { badgeKey: "fallback", isPreview: false };
  }
  if (result.mode === "sample") {
    return { badgeKey: "sample", isPreview: false };
  }
  if (result.apiSource === "mock") {
    return { badgeKey: "mock", isPreview: false };
  }
  return { badgeKey: "live", isPreview: false };
}

async function runAnalyze(options) {
  hideStatus();
  const trimmed = dom.input.value.trim();

  if (trimmed.length === 0) {
    showStatus("Please paste a client request first.", "warning");
    dom.input.focus();
    return;
  }

  if (trimmed.length > MAX_LENGTH) {
    showStatus("Request must be 3000 characters or fewer.", "error");
    dom.input.focus();
    return;
  }

  if (options.isMock) {
    const fixture = getFixtureResult(options.previewMode);
    const { badgeKey, isPreview } = resolveBadgeForMock(options.previewMode);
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
    const { badgeKey, isPreview } = resolveBadgeForPipeline(result);
    renderResult(result, badgeKey, isPreview);
  } catch (err) {
    showStatus("Pipeline not ready yet", "info");
  }
}

function init() {
  const options = getQueryOptions();
  updateCharCounter();

  dom.input.addEventListener("input", () => {
    updateCharCounter();
    hideStatus();
  });

  dom.exampleBtn.addEventListener("click", () => {
    dom.input.value = EXAMPLE_REQUEST_TEXT;
    updateCharCounter();
    hideStatus();
    dom.input.focus();
  });

  dom.form.addEventListener("submit", (event) => {
    event.preventDefault();
    runAnalyze(options);
  });

  // In ?mock=1, prefill the example and render immediately for quick visual verification.
  if (options.isMock) {
    dom.input.value = EXAMPLE_REQUEST_TEXT;
    updateCharCounter();
    const fixture = getFixtureResult(options.previewMode);
    const { badgeKey, isPreview } = resolveBadgeForMock(options.previewMode);
    renderResult(fixture, badgeKey, isPreview);
  }
}

init();
