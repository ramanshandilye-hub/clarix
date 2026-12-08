const MAX_QUOTE_LENGTH = 200;
const CONTEXT_WORDS = 5;
const NEGATION_LOOKBACK = 3;

const NEGATION_WORDS = new Set(["not", "no", "don't", "never", "without"]);
const HINDI_NEGATION_WORDS = new Set(["nahi", "nahin", "mat", "नहीं"]);

export const VAGUE_WORDS = [
  "modern",
  "simple",
  "clean",
  "quick",
  "quickly",
  "fast",
  "asap",
  "soon",
  "urgent",
  "professional",
  "user-friendly",
  "easy",
  "attractive",
  "beautiful",
  "nice",
  "good",
  "premium",
  "minimal",
  "creative",
  "unique",
  "latest",
  "high quality",
  "all the necessary features",
  "etc",
  "similar to",
  "jaldi",
  "accha",
  "badhiya",
  "sundar",
  "aasan",
  "जल्दी",
  "आधुनिक",
  "अच्छा",
  "अच्छी",
  "सुंदर",
];

export const FIELDS = [
  {
    field: "project_type",
    label: "Project type",
    question: "What type of product do you want built (for example: website, web app, mobile app, or landing page)?",
  },
  {
    field: "pages",
    label: "Pages or screens",
    question: "Which specific pages or screens are needed in the first version?",
  },
  {
    field: "features",
    label: "Core features",
    question: "What key features or user actions must work on launch day?",
  },
  {
    field: "content",
    label: "Content and assets",
    question: "Who will provide the text, images, logo, and branding assets?",
  },
  {
    field: "budget",
    label: "Budget",
    question: "What is your target budget or budget range for this project?",
  },
  {
    field: "deadline",
    label: "Deadline",
    question: "When do you need this completed or launched?",
  },
  {
    field: "definition_of_done",
    label: "Definition of done",
    question: "How will you test and sign off that the final delivery is complete?",
  },
];

// Escape only real regex syntax characters so the "u" flag never throws.
function escapeRegex(word) {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Build a case-insensitive whole-word Unicode regex for a vague word or phrase.
function buildWordRegex(phrase) {
  const parts = phrase.trim().split(/\s+/).map(escapeRegex);
  const body = parts.join("\\s+");
  const pattern = `(?<![\\p{L}\\p{M}\\p{N}])${body}(?![\\p{L}\\p{M}\\p{N}])`;
  return new RegExp(pattern, "igu");
}

// Normalise curly apostrophes and strip outer punctuation from a single word token.
function cleanWordToken(token) {
  return token
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, "")
    .toLowerCase();
}

// Split text into trimmed sentence slices with exact original [start, end) offsets.
// Splits on newlines and on . ! ? or Devanagari danda only when followed by whitespace or end.
function splitSentences(text) {
  const sentences = [];
  const boundaryRegex = /\r?\n|[.!?।]+(?=\s|$)/g;
  let chunkStart = 0;

  for (const match of text.matchAll(boundaryRegex)) {
    const isNewline = match[0].startsWith("\r") || match[0].startsWith("\n");
    const rawEnd = isNewline ? match.index : match.index + match[0].length;
    addTrimmedSentence(sentences, text, chunkStart, rawEnd);
    chunkStart = match.index + match[0].length;
  }

  addTrimmedSentence(sentences, text, chunkStart, text.length);
  return sentences;
}

function addTrimmedSentence(sentences, fullText, rawStart, rawEnd) {
  if (rawStart >= rawEnd) {
    return;
  }

  const rawSlice = fullText.slice(rawStart, rawEnd);
  const leadingSpaces = rawSlice.length - rawSlice.trimStart().length;
  const trailingSpaces = rawSlice.length - rawSlice.trimEnd().length;

  const start = rawStart + leadingSpaces;
  const end = rawEnd - trailingSpaces;
  if (start < end) {
    sentences.push({
      text: fullText.slice(start, end),
      start,
      end,
    });
  }
}

function extractCleanWords(textSlice) {
  return textSlice
    .split(/\s+/)
    .map(cleanWordToken)
    .filter((token) => token.length > 0);
}

// Check English negations in the 3 words before, and Hindi/Hinglish negations in 3 words before or after.
function hasNegationNear(sentenceText, relativeMatchStart, relativeMatchEnd) {
  const beforeWords = extractCleanWords(
    sentenceText.slice(0, relativeMatchStart)
  ).slice(-NEGATION_LOOKBACK);
  if (
    beforeWords.some(
      (word) => NEGATION_WORDS.has(word) || HINDI_NEGATION_WORDS.has(word)
    )
  ) {
    return true;
  }

  const afterWords = extractCleanWords(
    sentenceText.slice(relativeMatchEnd)
  ).slice(0, NEGATION_LOOKBACK);
  return afterWords.some((word) => HINDI_NEGATION_WORDS.has(word));
}

// Build a quote from the same sentence containing the match and up to 5 words on each side.
function buildQuoteRange(originalText, sentence, matchStart, matchEnd) {
  const tokens = [];
  for (const tokenMatch of sentence.text.matchAll(/\S+/g)) {
    const absStart = sentence.start + tokenMatch.index;
    tokens.push({
      absStart,
      absEnd: absStart + tokenMatch[0].length,
    });
  }

  let firstMatchToken = -1;
  let lastMatchToken = -1;
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].absEnd > matchStart && tokens[i].absStart < matchEnd) {
      if (firstMatchToken === -1) {
        firstMatchToken = i;
      }
      lastMatchToken = i;
    }
  }

  if (firstMatchToken === -1) {
    return {
      quote: originalText.slice(matchStart, matchEnd),
      start: matchStart,
      end: matchEnd,
    };
  }

  let leftIdx = Math.max(0, firstMatchToken - CONTEXT_WORDS);
  let rightIdx = Math.min(tokens.length - 1, lastMatchToken + CONTEXT_WORDS);

  // Shrink outer context words if the window exceeds 200 characters while keeping the match intact.
  while (
    tokens[rightIdx].absEnd - tokens[leftIdx].absStart > MAX_QUOTE_LENGTH &&
    (leftIdx < firstMatchToken || rightIdx > lastMatchToken)
  ) {
    const leftCount = firstMatchToken - leftIdx;
    const rightCount = rightIdx - lastMatchToken;
    if (rightCount >= leftCount && rightIdx > lastMatchToken) {
      rightIdx -= 1;
    } else if (leftIdx < firstMatchToken) {
      leftIdx += 1;
    }
  }

  let start = tokens[leftIdx].absStart;
  let end = tokens[rightIdx].absEnd;

  // Fallback guard if the matched token itself has surrounding punctuation exceeding 200 chars.
  if (end - start > MAX_QUOTE_LENGTH) {
    start = matchStart;
    end = Math.min(matchEnd, matchStart + MAX_QUOTE_LENGTH);
  }

  return {
    quote: originalText.slice(start, end),
    start,
    end,
  };
}

// Scan client text for vague words and return flagged matches ordered by position.
export function scanVagueWords(text) {
  if (typeof text !== "string" || text.length === 0) {
    return [];
  }

  const sentences = splitSentences(text);
  const compiledWords = VAGUE_WORDS.map((word) => ({
    word,
    regex: buildWordRegex(word),
  }));

  const matches = [];

  for (const sentence of sentences) {
    for (const { word, regex } of compiledWords) {
      regex.lastIndex = 0;
      for (const match of sentence.text.matchAll(regex)) {
        const matchStart = sentence.start + match.index;
        const matchEnd = matchStart + match[0].length;
        const { quote, start, end } = buildQuoteRange(
          text,
          sentence,
          matchStart,
          matchEnd
        );

        matches.push({
          word,
          sentence: sentence.text,
          quote,
          start,
          end,
          negationWarning: hasNegationNear(
            sentence.text,
            match.index,
            match.index + match[0].length
          ),
          _matchStart: matchStart,
        });
      }
    }
  }

  matches.sort((a, b) => a._matchStart - b._matchStart);

  return matches.map(({ _matchStart, ...flag }) => flag);
}
