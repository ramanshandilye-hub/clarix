// Contract B mock fixtures for offline UI work (?mock=1).
// Field names match docs/contract.md exactly.

export const EXAMPLE_REQUEST_TEXT =
  "Hi, I need a modern website for my clothing business quickly. " +
  "We want it to look clean and professional, and maybe add extra features later if it is not too expensive.";

// Helper to compute verified start/end offsets in EXAMPLE_REQUEST_TEXT.
function spanOf(text, snippet) {
  const start = text.indexOf(snippet);
  if (start === -1) {
    return { start: -1, end: -1 };
  }
  return { start, end: start + snippet.length };
}

function buildStandardItems() {
  const sWebsite = spanOf(EXAMPLE_REQUEST_TEXT, "website");
  const sBusiness = spanOf(EXAMPLE_REQUEST_TEXT, "my clothing business");
  const sModern = spanOf(EXAMPLE_REQUEST_TEXT, "modern");
  const sQuickly = spanOf(EXAMPLE_REQUEST_TEXT, "quickly");

  return [
    {
      id: "i1",
      field: "project_type",
      label: "A website",
      reason: "The client clearly asks for a website.",
      question: "",
      suggestedCategory: "confirmed",
      status: "confirmed",
      quote: "website",
      quoteVerified: true,
      start: sWebsite.start,
      end: sWebsite.end,
      source: "ai",
      userEdited: false,
    },
    {
      id: "i2",
      field: "other",
      label: "Business is a clothing business",
      reason: "The client names their business type.",
      question: "",
      suggestedCategory: "confirmed",
      status: "confirmed",
      quote: "my clothing business",
      quoteVerified: true,
      start: sBusiness.start,
      end: sBusiness.end,
      source: "ai",
      userEdited: false,
    },
    {
      id: "i3",
      field: "other",
      label: "Design style is 'modern'",
      reason: "Modern means different things to different people.",
      question: "Can you share 2 or 3 websites whose look you like?",
      suggestedCategory: "unclear",
      status: "unclear",
      quote: "modern",
      quoteVerified: true,
      start: sModern.start,
      end: sModern.end,
      source: "ai",
      userEdited: false,
    },
    {
      id: "i4",
      field: "deadline",
      label: "Wants it quickly",
      reason: "No concrete launch date is stated.",
      question: "By which date do you need the website live?",
      suggestedCategory: "unclear",
      status: "unclear",
      quote: "quickly",
      quoteVerified: true,
      start: sQuickly.start,
      end: sQuickly.end,
      source: "ai",
      userEdited: false,
    },
    {
      id: "i5",
      field: "pages",
      label: "Which pages are needed",
      reason: "Pages are not mentioned in the request.",
      question: "Which pages do you need (for example Home, Shop, Contact)?",
      suggestedCategory: "missing",
      status: "missing",
      quote: "",
      quoteVerified: true,
      start: -1,
      end: -1,
      source: "rule",
      userEdited: false,
    },
    {
      id: "i6",
      field: "features",
      label: "Which features are needed",
      reason: "Specific features are not confirmed yet.",
      question: "Do you need online payments, a contact form, or login?",
      suggestedCategory: "missing",
      status: "missing",
      quote: "",
      quoteVerified: true,
      start: -1,
      end: -1,
      source: "ai",
      userEdited: false,
    },
    {
      id: "i7",
      field: "budget",
      label: "Budget range",
      reason: "No budget amount or range is provided.",
      question: "What is your budget range?",
      suggestedCategory: "missing",
      status: "missing",
      quote: "",
      quoteVerified: true,
      start: -1,
      end: -1,
      source: "rule",
      userEdited: false,
    },
    {
      id: "i8",
      field: "content",
      label: "Claims copy and photos are ready",
      reason: "Quote could not be verified verbatim in the pasted text.",
      question: "Will you provide the text and product photos?",
      suggestedCategory: "confirmed",
      status: "needs_review",
      quote: "all product photos are ready",
      quoteVerified: false,
      start: -1,
      end: -1,
      source: "ai",
      userEdited: false,
    },
  ];
}

function buildStandardVagueFlags() {
  const sentence1 = "Hi, I need a modern website for my clothing business quickly.";
  const sentence2 = "We want it to look clean and professional, and maybe add extra features later if it is not too expensive.";
  const sModern = spanOf(EXAMPLE_REQUEST_TEXT, "modern");
  const sQuickly = spanOf(EXAMPLE_REQUEST_TEXT, "quickly");
  const sProfessional = spanOf(EXAMPLE_REQUEST_TEXT, "professional");

  return [
    {
      word: "modern",
      sentence: sentence1,
      quote: "modern",
      start: sModern.start,
      end: sModern.end,
      negationWarning: false,
    },
    {
      word: "quickly",
      sentence: sentence1,
      quote: "quickly",
      start: sQuickly.start,
      end: sQuickly.end,
      negationWarning: false,
    },
    {
      word: "professional",
      sentence: sentence2,
      quote: "professional",
      start: sProfessional.start,
      end: sProfessional.end,
      negationWarning: false,
    },
  ];
}

function buildStandardBrief() {
  return {
    lines: [
      { field: "project_type", text: "A website for my clothing business", state: "confirmed" },
      { field: "pages", text: "To be confirmed", state: "to_be_confirmed" },
      { field: "features", text: "To be confirmed", state: "to_be_confirmed" },
      { field: "content", text: "To be confirmed", state: "to_be_confirmed" },
      { field: "budget", text: "To be confirmed", state: "to_be_confirmed" },
      { field: "deadline", text: "To be confirmed", state: "to_be_confirmed" },
      { field: "definition_of_done", text: "To be confirmed", state: "to_be_confirmed" },
    ],
  };
}

function buildStandardChecklist() {
  return [
    { text: "Website build for clothing business", state: "confirmed" },
    { text: "Page list (to be confirmed)", state: "to_be_confirmed" },
    { text: "Feature scope (to be confirmed)", state: "to_be_confirmed" },
    { text: "Text and product photos ownership (to be confirmed)", state: "to_be_confirmed" },
    { text: "Launch deadline (to be confirmed)", state: "to_be_confirmed" },
  ];
}

const MAX_QUESTIONS = 5;

const MISSING_FIELD_ORDER = [
  "budget",
  "deadline",
  "pages",
  "features",
  "content",
  "definition_of_done",
  "project_type",
];

const DEFAULT_FIELD_QUESTIONS = {
  budget: "What is your budget range?",
  deadline: "By which date do you need the website live?",
  pages: "Which pages do you need (for example Home, Shop, Contact)?",
  features: "Do you need online payments, a contact form, or login?",
  content: "Will you provide the text and product photos?",
  definition_of_done: "How will you decide the website is finished and ready to launch?",
  project_type: "What type of project do you need built?",
};

// Collect fields marked needs_review so we never ask questions for them.
function collectNeedsReviewFields(items, fieldStatus) {
  const blocked = new Set();
  for (const [field, status] of Object.entries(fieldStatus || {})) {
    if (status === "needs_review") {
      blocked.add(field);
    }
  }
  for (const item of items || []) {
    if (item.status === "needs_review" && item.field) {
      blocked.add(item.field);
    }
  }
  return blocked;
}

// Pick the item's question for a field, or fall back to a default question.
function getQuestionTextForMissingField(items, field) {
  for (const item of items || []) {
    if (item.field === field && item.status !== "needs_review" && item.question) {
      return item.question;
    }
  }
  return DEFAULT_FIELD_QUESTIONS[field] || "";
}

// Build max 5 questions (one per field): missing fields first, then unclear items in text order.
function buildStandardQuestions(items, fieldStatus) {
  const questions = [];
  const usedFields = new Set();
  const reviewFields = collectNeedsReviewFields(items, fieldStatus);

  for (const field of MISSING_FIELD_ORDER) {
    if (questions.length >= MAX_QUESTIONS) {
      break;
    }
    if (fieldStatus[field] !== "missing" || reviewFields.has(field) || usedFields.has(field)) {
      continue;
    }
    const text = getQuestionTextForMissingField(items, field);
    if (text) {
      questions.push({ field, text });
      usedFields.add(field);
    }
  }

  const unclearItems = (items || [])
    .filter((item) => item.status === "unclear" && item.field && item.question)
    .sort((a, b) => {
      const posA = typeof a.start === "number" && a.start >= 0 ? a.start : Infinity;
      const posB = typeof b.start === "number" && b.start >= 0 ? b.start : Infinity;
      return posA - posB;
    });

  for (const item of unclearItems) {
    if (questions.length >= MAX_QUESTIONS) {
      break;
    }
    if (reviewFields.has(item.field) || usedFields.has(item.field)) {
      continue;
    }
    questions.push({ field: item.field, text: item.question });
    usedFields.add(item.field);
  }

  return questions;
}

function buildStandardFieldStatus() {
  return {
    project_type: "confirmed",
    pages: "missing",
    features: "missing",
    content: "needs_review",
    budget: "missing",
    deadline: "unclear",
    definition_of_done: "missing",
  };
}

function buildFallbackResult() {
  return {
    originalText: EXAMPLE_REQUEST_TEXT,
    mode: "fallback",
    items: [],
    vagueFlags: buildStandardVagueFlags(),
    fieldStatus: {
      project_type: "unchecked",
      pages: "unchecked",
      features: "unchecked",
      content: "unchecked",
      budget: "unchecked",
      deadline: "unchecked",
      definition_of_done: "unchecked",
    },
    brief: {
      lines: [
        { field: "project_type", text: "To be confirmed", state: "to_be_confirmed" },
        { field: "pages", text: "To be confirmed", state: "to_be_confirmed" },
        { field: "features", text: "To be confirmed", state: "to_be_confirmed" },
        { field: "content", text: "To be confirmed", state: "to_be_confirmed" },
        { field: "budget", text: "To be confirmed", state: "to_be_confirmed" },
        { field: "deadline", text: "To be confirmed", state: "to_be_confirmed" },
        { field: "definition_of_done", text: "To be confirmed", state: "to_be_confirmed" },
      ],
    },
    checklist: [
      { text: "Project type (to be confirmed)", state: "to_be_confirmed" },
      { text: "Pages (to be confirmed)", state: "to_be_confirmed" },
      { text: "Features (to be confirmed)", state: "to_be_confirmed" },
      { text: "Content ownership (to be confirmed)", state: "to_be_confirmed" },
      { text: "Budget (to be confirmed)", state: "to_be_confirmed" },
      { text: "Deadline (to be confirmed)", state: "to_be_confirmed" },
      { text: "Definition of done (to be confirmed)", state: "to_be_confirmed" },
    ],
    // Fallback mode has no items and all fields are unchecked, so no questions are asked.
    questions: [],
  };
}

/**
 * Returns a fresh Contract B fixture object for ?mock=1.
 * previewMode can be "ai", "sample", "fallback", or null/empty.
 */
export function getFixtureResult(previewMode) {
  if (previewMode === "fallback") {
    return buildFallbackResult();
  }

  const resolvedMode = previewMode === "sample" ? "sample" : "ai";
  const items = buildStandardItems();
  const fieldStatus = buildStandardFieldStatus();

  const result = {
    originalText: EXAMPLE_REQUEST_TEXT,
    mode: resolvedMode,
    items,
    vagueFlags: buildStandardVagueFlags(),
    fieldStatus,
    brief: buildStandardBrief(),
    checklist: buildStandardChecklist(),
    questions: buildStandardQuestions(items, fieldStatus),
  };

  // Add apiSource only for mode "ai"; sample and fallback do not need it.
  if (resolvedMode === "ai") {
    result.apiSource = "mock";
  }

  return result;
}
