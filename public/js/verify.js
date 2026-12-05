const MAX_QUOTE_LENGTH = 200;

const FAIL_RESULT = Object.freeze({
  verified: false,
  start: -1,
  end: -1,
});

// Replace curly quotes and non-breaking spaces 1-to-1 so string indexes stay identical.
function normaliseText(value) {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00A0/g, " ");
}

// Escape only real regex syntax characters so the "u" flag never throws on unnecessary escapes.
function escapeRegex(word) {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Verify that a quote exists in the original client text and return its original [start, end) range.
export function verifyQuote(text, quote) {
  if (typeof text !== "string" || typeof quote !== "string") {
    return { ...FAIL_RESULT };
  }

  if (quote.length > MAX_QUOTE_LENGTH) {
    return { ...FAIL_RESULT };
  }

  const trimmedQuote = normaliseText(quote).trim();
  if (trimmedQuote.length === 0) {
    return { ...FAIL_RESULT };
  }

  const words = trimmedQuote.split(/\s+/).map(escapeRegex);
  const bodyPattern = words.join("\\s+");

  // Use Unicode letter/mark/number lookarounds instead of \b to handle scripts like Devanagari safely.
  const fullPattern = `(?<![\\p{L}\\p{M}\\p{N}])${bodyPattern}(?![\\p{L}\\p{M}\\p{N}])`;
  const regex = new RegExp(fullPattern, "iu");

  const normalisedText = normaliseText(text);
  const match = regex.exec(normalisedText);
  if (!match) {
    return { ...FAIL_RESULT };
  }

  return {
    verified: true,
    start: match.index,
    end: match.index + match[0].length,
  };
}
