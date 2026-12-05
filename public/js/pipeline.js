// ClariX pipeline: glue between the Worker API and our own checks.
// Flow: API call -> verify every quote -> add vague-word flags -> resolve fields
//       -> fieldStatus -> brief -> questions. The AI only SUGGESTS; this code decides status.
// (?mock=1 is handled by ui.js with fixtures, so it is not handled here.)

import { verifyQuote } from "./verify.js";
import { scanVagueWords, FIELDS } from "./rules.js";
import { buildBrief } from "./brief.js";
import { pickQuestions } from "./questions.js";

const API_URL = "/api/analyze";
// The Worker can take about 30 seconds (15 s timeout + 1 retry), so wait a bit longer.
const REQUEST_TIMEOUT_MS = 40000;

const FIELD_NAMES = FIELDS.map((entry) => entry.field);
const ALLOWED_CATEGORIES = ["confirmed", "unclear", "missing"];
const TIME_WORDS = new Set(["quick", "quickly", "fast", "asap", "soon", "urgent", "jaldi"]);
// Strongest status first. Used to decide the status of a whole field.
const STATUS_PRIORITY = ["confirmed", "unclear", "needs_review", "missing"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asString(value) {
  return typeof value === "string" ? value : "";
}

// Step 1: turn one raw AI item into our item. Our code decides the status.
function makeAiItem(text, raw) {
  const quote = asString(raw.quote);
  const category = raw.category;
  const check = verifyQuote(text, quote);

  let status;
  if (category === "missing") {
    // Missing with a quote is suspicious, so a person must review it.
    status = quote.trim() === "" ? "missing" : "needs_review";
  } else {
    // Confirmed or unclear only when the quote really exists in the text.
    status = check.verified ? category : "needs_review";
  }

  return {
    id: "",
    field: asString(raw.field),
    label: asString(raw.label) || quote || asString(raw.field),
    reason: asString(raw.reason),
    question: asString(raw.question),
    suggestedCategory: category,
    status,
    quote,
    quoteVerified: check.verified,
    start: check.verified ? check.start : -1,
    end: check.verified ? check.end : -1,
    source: "ai",
    userEdited: false,
  };
}

// Step 2: if two items point to the exact same words, keep one (confirmed beats unclear).
// If the dropped item belongs to a different field, keep a needs_review copy for that field,
// so the field is never silently turned into "missing".
function removeSameRange(items) {
  const kept = [];
  const indexByRange = new Map();
  const dropped = [];

  for (const item of items) {
    const hasRange = (item.status === "confirmed" || item.status === "unclear") && item.start >= 0;
    if (!hasRange) {
      kept.push(item);
      continue;
    }
    const key = item.start + ":" + item.end;
    const oldIndex = indexByRange.get(key);
    if (oldIndex === undefined) {
      indexByRange.set(key, kept.length);
      kept.push(item);
    } else if (kept[oldIndex].status === "unclear" && item.status === "confirmed") {
      dropped.push(kept[oldIndex]);
      kept[oldIndex] = item;
    } else {
      dropped.push(item);
    }
  }

  for (const lost of dropped) {
    const fieldStillHasItem = kept.some((k) => k.field === lost.field && k.status !== "missing");
    if (!fieldStillHasItem) {
      kept.push({
        ...lost,
        status: "needs_review",
        reason: "Same words were used for another field, please review. " + lost.reason,
      });
    }
  }
  return kept;
}

// Find where the vague word itself sits inside the flag's wider quote.
function findWordRange(text, flag) {
  const word = asString(flag.word).toLowerCase();
  const slice = text.slice(flag.start, flag.end).toLowerCase();
  const index = word.length > 0 ? slice.indexOf(word) : -1;
  if (index < 0) {
    return null;
  }
  return { start: flag.start + index, end: flag.start + index + word.length };
}

// True when an AI item already marks this vague word as unclear.
function isCoveredByUnclearAiItem(items, range) {
  if (!range) {
    return false;
  }
  return items.some(
    (item) =>
      item.source === "ai" &&
      item.status === "unclear" &&
      item.start >= 0 &&
      item.start <= range.start &&
      item.end >= range.end
  );
}

// Step 3: vague-word flags become unclear items (flags are never deduped against each other).
function makeRuleFlagItems(text, flags, aiItems) {
  const result = [];
  for (const flag of flags) {
    if (isCoveredByUnclearAiItem(aiItems, findWordRange(text, flag))) {
      continue;
    }
    const word = asString(flag.word);
    result.push({
      id: "",
      field: TIME_WORDS.has(word.toLowerCase()) ? "deadline" : "other",
      label: 'Vague wording: "' + word + '"',
      reason: flag.negationWarning
        ? "Vague word near a negation. The client may have rejected it, please check."
        : "Vague word. The result is not measurable, so ask the client what they mean.",
      question: "",
      suggestedCategory: "unclear",
      status: "unclear",
      quote: asString(flag.quote),
      quoteVerified: true,
      start: flag.start,
      end: flag.end,
      source: "rule",
      userEdited: false,
    });
  }
  return result;
}

// Step 4: a field that has a real item must not also show an AI "missing" item.
function resolveFields(items) {
  const fieldsWithRealItem = new Set();
  for (const item of items) {
    if (item.status !== "missing") {
      fieldsWithRealItem.add(item.field);
    }
  }

  const seenMissing = new Set();
  return items.filter((item) => {
    if (item.status !== "missing") {
      return true;
    }
    if (item.field === "other") {
      return false;
    }
    if (fieldsWithRealItem.has(item.field) || seenMissing.has(item.field)) {
      return false;
    }
    seenMissing.add(item.field);
    return true;
  });
}

// Step 5: every one of the 7 fields must appear. Add a rule "missing" item where nothing exists.
function addMissingFields(items) {
  const covered = new Set(items.map((item) => item.field));
  for (const entry of FIELDS) {
    if (covered.has(entry.field)) {
      continue;
    }
    items.push({
      id: "",
      field: entry.field,
      label: entry.label + " not mentioned",
      reason: "Not mentioned in the request.",
      question: "",
      suggestedCategory: "missing",
      status: "missing",
      quote: "",
      quoteVerified: false,
      start: -1,
      end: -1,
      source: "rule",
      userEdited: false,
    });
  }
}

// Step 6: status of each field = strongest status among its items.
function buildFieldStatus(items) {
  const fieldStatus = {};
  for (const name of FIELD_NAMES) {
    const statuses = items.filter((item) => item.field === name).map((item) => item.status);
    fieldStatus[name] = STATUS_PRIORITY.find((status) => statuses.includes(status)) || "missing";
  }
  return fieldStatus;
}

// A confirmed item whose own quote contains a vague word (like "professional") is not really
// confirmed. Our code downgrades it to unclear. suggestedCategory still shows what the AI said.
function downgradeVagueConfirmed(text, aiItems, flags) {
  for (const item of aiItems) {
    if (item.status !== "confirmed") {
      continue;
    }
    const hasVagueWord = flags.some((flag) => {
      const range = findWordRange(text, flag);
      return range && range.start >= item.start && range.end <= item.end;
    });
    if (hasVagueWord) {
      item.status = "unclear";
      item.reason = "The quote contains vague wording, so it is not fully confirmed. " + item.reason;
    }
  }
}

// Build the full result (Contract B) from the raw AI items. Pure function, easy to test.
export function buildResultFromAi(text, rawItems, apiSource) {
  const aiItems = [];
  const safeRawItems = Array.isArray(rawItems) ? rawItems : [];
  for (const raw of safeRawItems) {
    const validField = FIELD_NAMES.includes(raw && raw.field) || (raw && raw.field === "other");
    if (!isObject(raw) || !validField || !ALLOWED_CATEGORIES.includes(raw.category)) {
      continue;
    }
    aiItems.push(makeAiItem(text, raw));
  }

  const vagueFlags = scanVagueWords(text);
  downgradeVagueConfirmed(text, aiItems, vagueFlags);
  const uniqueAiItems = removeSameRange(aiItems);
  const ruleItems = makeRuleFlagItems(text, vagueFlags, uniqueAiItems);
  const items = resolveFields([...uniqueAiItems, ...ruleItems]);
  addMissingFields(items);
  items.forEach((item, index) => {
    item.id = "i" + (index + 1);
  });

  const fieldStatus = buildFieldStatus(items);
  const brief = buildBrief(items, fieldStatus);
  return {
    originalText: text,
    mode: "ai",
    apiSource: apiSource === "gemini" ? "gemini" : "mock",
    items,
    vagueFlags,
    fieldStatus,
    brief: { lines: brief.lines },
    checklist: brief.checklist,
    questions: pickQuestions(items, fieldStatus),
  };
}

// Fallback: no AI claim. Only vague-word flags; the 7 fields are "unchecked".
export function buildFallbackResult(text) {
  const fieldStatus = {};
  for (const name of FIELD_NAMES) {
    fieldStatus[name] = "unchecked";
  }
  const brief = buildBrief([], fieldStatus);
  return {
    originalText: text,
    mode: "fallback",
    items: [],
    vagueFlags: scanVagueWords(text),
    fieldStatus,
    brief: { lines: brief.lines },
    checklist: brief.checklist,
    questions: [],
  };
}

// Main entry used by ui.js. Never throws: any problem gives the fallback result.
export async function analyze(text) {
  const clean = typeof text === "string" ? text.trim() : "";
  if (clean === "") {
    return buildFallbackResult("");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean }),
      signal: controller.signal,
    });
    const data = await response.json();
    if (!response.ok || !isObject(data) || data.ok !== true || !Array.isArray(data.items)) {
      return buildFallbackResult(clean);
    }
    return buildResultFromAi(clean, data.items, data.source);
  } catch (error) {
    return buildFallbackResult(clean);
  } finally {
    clearTimeout(timer);
  }
}
