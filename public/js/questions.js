import { FIELDS } from "./rules.js";

const MAX_QUESTIONS = 5;

const MISSING_PRIORITY = [
  "budget",
  "deadline",
  "pages",
  "features",
  "content",
  "definition_of_done",
  "project_type",
];

const DEFAULT_QUESTION_BY_FIELD = new Map(
  FIELDS.map((entry) => [entry.field, entry.question])
);

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getNonEmptyString(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim();
}

function buildOtherQuestion(item) {
  const quote = getNonEmptyString(item.quote);
  const label = getNonEmptyString(item.label);
  const detail = quote || label;
  if (detail.length > 0) {
    return `Can you clarify what you need for "${detail}"?`;
  }
  return "Can you clarify this requirement?";
}

function getMissingItemQuestion(items, field) {
  for (const item of items) {
    if (!isPlainObject(item)) {
      continue;
    }
    if (item.field === field && item.status === "missing") {
      const customQuestion = getNonEmptyString(item.question);
      if (customQuestion.length > 0) {
        return customQuestion;
      }
    }
  }
  return DEFAULT_QUESTION_BY_FIELD.get(field) || "Can you clarify this requirement?";
}

function getUnclearItemQuestion(item, confirmedFields) {
  const customQuestion = getNonEmptyString(item.question);
  if (customQuestion.length > 0) {
    return customQuestion;
  }

  const field = getNonEmptyString(item.field);
  if (field === "other") {
    return buildOtherQuestion(item);
  }

  // Do not fall back to the generic template if this field already has a confirmed item.
  if (confirmedFields.has(field)) {
    return "";
  }

  return (
    DEFAULT_QUESTION_BY_FIELD.get(field) ||
    buildOtherQuestion(item)
  );
}

// Pick up to 5 prioritised client questions from missing fields, then unclear items by start position.
export function pickQuestions(items, fieldStatus) {
  const safeItems = Array.isArray(items) ? items : [];
  const safeFieldStatus = isPlainObject(fieldStatus) ? fieldStatus : {};

  const questions = [];
  const usedFields = new Set();
  const confirmedFields = new Set(
    safeItems
      .filter((item) => isPlainObject(item) && item.status === "confirmed")
      .map((item) => getNonEmptyString(item.field))
      .filter((field) => field.length > 0)
  );

  // 1. Missing fields in priority order. Ignore needs_review, confirmed, and unchecked.
  for (const field of MISSING_PRIORITY) {
    if (questions.length >= MAX_QUESTIONS) {
      break;
    }
    if (safeFieldStatus[field] !== "missing") {
      continue;
    }

    questions.push({
      field,
      text: getMissingItemQuestion(safeItems, field),
    });
    usedFields.add(field);
  }

  // 2. Unclear items ordered by original start position, at most one question per field.
  const unclearItems = safeItems
    .filter((item) => isPlainObject(item) && item.status === "unclear")
    .sort((a, b) => {
      const aStart = Number.isFinite(a.start) ? a.start : Number.MAX_SAFE_INTEGER;
      const bStart = Number.isFinite(b.start) ? b.start : Number.MAX_SAFE_INTEGER;
      return aStart - bStart;
    });

  for (const item of unclearItems) {
    if (questions.length >= MAX_QUESTIONS) {
      break;
    }

    const field = getNonEmptyString(item.field);
    if (field.length === 0 || usedFields.has(field)) {
      continue;
    }

    const text = getUnclearItemQuestion(item, confirmedFields);
    if (text.length === 0) {
      continue;
    }

    questions.push({
      field,
      text,
    });
    usedFields.add(field);
  }

  return questions;
}
