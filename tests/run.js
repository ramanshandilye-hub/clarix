import { readFileSync } from "node:fs";
import { verifyQuote } from "../public/js/verify.js";
import { scanVagueWords, FIELDS } from "../public/js/rules.js";
import { buildBrief } from "../public/js/brief.js";
import { pickQuestions } from "../public/js/questions.js";
import { buildResultFromAi } from "../public/js/pipeline.js";

const casesUrl = new URL("./cases.json", import.meta.url);
const casesData = JSON.parse(readFileSync(casesUrl, "utf8"));

let passed = 0;
let failed = 0;

// 1. Run verifyQuote cases.
for (const testCase of casesData.verifyQuote) {
  const actual = verifyQuote(testCase.text, testCase.quote);

  const expected = testCase.verified
    ? { verified: true, start: testCase.start, end: testCase.end }
    : { verified: false, start: -1, end: -1 };

  const coordsMatch =
    actual.verified === expected.verified &&
    actual.start === expected.start &&
    actual.end === expected.end;

  let sliceMatches = true;
  let actualSlice = null;

  if (testCase.verified) {
    actualSlice =
      typeof testCase.text === "string" && actual.start >= 0 && actual.end >= 0
        ? testCase.text.slice(actual.start, actual.end)
        : null;
    sliceMatches = actualSlice === testCase.expectedSlice;
  }

  if (coordsMatch && sliceMatches) {
    passed += 1;
    console.log(
      `PASS [verifyQuote]: ${testCase.name} | expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`
    );
  } else {
    failed += 1;
    const expectedOut = testCase.verified
      ? { ...expected, slice: testCase.expectedSlice }
      : expected;
    const actualOut = testCase.verified
      ? { ...actual, slice: actualSlice }
      : actual;
    console.log(
      `FAIL [verifyQuote]: ${testCase.name} | expected=${JSON.stringify(expectedOut)} actual=${JSON.stringify(actualOut)}`
    );
  }
}

// 2. Run scanVagueWords cases.
for (const testCase of casesData.scanVagueWords) {
  const actualFlags = scanVagueWords(testCase.text);
  const expectedFlags = testCase.expected;

  let casePassed = actualFlags.length === expectedFlags.length;
  let failureDetail = "";

  if (!casePassed) {
    failureDetail = `count mismatch: expected ${expectedFlags.length}, got ${actualFlags.length}`;
  } else {
    for (let i = 0; i < actualFlags.length; i += 1) {
      const actualFlag = actualFlags[i];
      const expectedFlag = expectedFlags[i];

      if (
        actualFlag.word !== expectedFlag.word ||
        actualFlag.negationWarning !== expectedFlag.negationWarning
      ) {
        casePassed = false;
        failureDetail = `flag[${i}] mismatch: expected=${JSON.stringify(expectedFlag)} actual=${JSON.stringify({ word: actualFlag.word, negationWarning: actualFlag.negationWarning })}`;
        break;
      }

      if (
        typeof expectedFlag.sentence === "string" &&
        actualFlag.sentence !== expectedFlag.sentence
      ) {
        casePassed = false;
        failureDetail = `flag[${i}] sentence mismatch: expected=${JSON.stringify(expectedFlag.sentence)} actual=${JSON.stringify(actualFlag.sentence)}`;
        break;
      }

      const slice = testCase.text.slice(actualFlag.start, actualFlag.end);
      if (slice !== actualFlag.quote) {
        casePassed = false;
        failureDetail = `flag[${i}] slice mismatch: text.slice(${actualFlag.start}, ${actualFlag.end})=${JSON.stringify(slice)} !== quote=${JSON.stringify(actualFlag.quote)}`;
        break;
      }

      if (actualFlag.quote.length > 200) {
        casePassed = false;
        failureDetail = `flag[${i}] quote exceeds 200 chars (${actualFlag.quote.length})`;
        break;
      }

      const verification = verifyQuote(testCase.text, actualFlag.quote);
      if (!verification.verified) {
        casePassed = false;
        failureDetail = `flag[${i}] quote failed verifyQuote: ${JSON.stringify(actualFlag.quote)}`;
        break;
      }
    }
  }

  const actualSummary = actualFlags.map((f) => ({
    word: f.word,
    negationWarning: f.negationWarning,
  }));

  if (casePassed) {
    passed += 1;
    console.log(
      `PASS [scanVagueWords]: ${testCase.name} | expected=${JSON.stringify(expectedFlags)} actual=${JSON.stringify(actualSummary)}`
    );
  } else {
    failed += 1;
    console.log(
      `FAIL [scanVagueWords]: ${testCase.name} | ${failureDetail} | expected=${JSON.stringify(expectedFlags)} actual=${JSON.stringify(actualFlags)}`
    );
  }
}

// 3. Run buildBrief cases.
for (const testCase of casesData.buildBrief) {
  const beforeItems = JSON.stringify(testCase.items);
  const beforeFieldStatus = JSON.stringify(testCase.fieldStatus);

  const actual = buildBrief(testCase.items, testCase.fieldStatus);
  const expectedChecklist = testCase.expectedLines.map((line) => ({
    text: line.text,
    state: line.state,
  }));

  const linesMatch =
    JSON.stringify(actual.lines) === JSON.stringify(testCase.expectedLines);
  const checklistMatch =
    JSON.stringify(actual.checklist) === JSON.stringify(expectedChecklist);
  const inputsUnchanged =
    JSON.stringify(testCase.items) === beforeItems &&
    JSON.stringify(testCase.fieldStatus) === beforeFieldStatus;

  if (linesMatch && checklistMatch && inputsUnchanged) {
    passed += 1;
    console.log(
      `PASS [buildBrief]: ${testCase.name} | lines=${actual.lines.length} checklist=${actual.checklist.length}`
    );
  } else {
    failed += 1;
    console.log(
      `FAIL [buildBrief]: ${testCase.name} | inputsUnchanged=${inputsUnchanged} | expected=${JSON.stringify(testCase.expectedLines)} actual=${JSON.stringify(actual)}`
    );
  }
}

// 4. Run pickQuestions cases.
for (const testCase of casesData.pickQuestions) {
  const beforeItems = JSON.stringify(testCase.items);
  const beforeFieldStatus = JSON.stringify(testCase.fieldStatus);

  const actual = pickQuestions(testCase.items, testCase.fieldStatus);
  const expected = testCase.expected;

  let casePassed =
    actual.length <= 5 &&
    actual.length === expected.length &&
    JSON.stringify(testCase.items) === beforeItems &&
    JSON.stringify(testCase.fieldStatus) === beforeFieldStatus;

  let failureDetail = "";
  if (!casePassed) {
    failureDetail = `count or immutability check failed (len=${actual.length}, expected=${expected.length})`;
  } else {
    for (let i = 0; i < actual.length; i += 1) {
      const actualQ = actual[i];
      const expectedQ = expected[i];

      if (actualQ.field !== expectedQ.field) {
        casePassed = false;
        failureDetail = `q[${i}] field mismatch: expected=${expectedQ.field}, got=${actualQ.field}`;
        break;
      }

      if (typeof expectedQ.text === "string" && actualQ.text !== expectedQ.text) {
        casePassed = false;
        failureDetail = `q[${i}] text mismatch: expected=${JSON.stringify(expectedQ.text)}, got=${JSON.stringify(actualQ.text)}`;
        break;
      }

      if (
        typeof expectedQ.textContains === "string" &&
        (typeof actualQ.text !== "string" ||
          actualQ.text.trim().length === 0 ||
          !actualQ.text.includes(expectedQ.textContains))
      ) {
        casePassed = false;
        failureDetail = `q[${i}] text missing ${JSON.stringify(expectedQ.textContains)}: got=${JSON.stringify(actualQ.text)}`;
        break;
      }
    }
  }

  if (casePassed) {
    passed += 1;
    console.log(
      `PASS [pickQuestions]: ${testCase.name} | expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`
    );
  } else {
    failed += 1;
    console.log(
      `FAIL [pickQuestions]: ${testCase.name} | ${failureDetail} | expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`
    );
  }
}

// 5. Run pipeline cases.
const expectedFieldNames = FIELDS.map((entry) => entry.field);

function checkPipelineCase(testCase) {
  const beforeRawItems = JSON.stringify(testCase.rawItems);
  const result = buildResultFromAi(testCase.text, testCase.rawItems, testCase.apiSource);

  if (JSON.stringify(testCase.rawItems) !== beforeRawItems) {
    return { ok: false, detail: "rawItems input was mutated" };
  }

  const checks = testCase.checks;

  if (checks.aiItem) {
    const aiMatch = result.items.find(
      (item) => item.source === "ai" && item.field === checks.aiItem.field
    );
    if (!aiMatch) {
      return {
        ok: false,
        detail: `missing ai item for field ${checks.aiItem.field}`,
      };
    }
    for (const [key, expectedVal] of Object.entries(checks.aiItem)) {
      if (aiMatch[key] !== expectedVal) {
        return {
          ok: false,
          detail: `aiItem.${key}: expected=${JSON.stringify(expectedVal)} actual=${JSON.stringify(aiMatch[key])}`,
        };
      }
    }
  }

  if (checks.fieldStatus) {
    for (const [field, expectedStatus] of Object.entries(checks.fieldStatus)) {
      if (result.fieldStatus[field] !== expectedStatus) {
        return {
          ok: false,
          detail: `fieldStatus.${field}: expected=${JSON.stringify(expectedStatus)} actual=${JSON.stringify(result.fieldStatus[field])}`,
        };
      }
    }
  }

  if (Array.isArray(checks.notInBriefLabels)) {
    const builtBrief = buildBrief(result.items, result.fieldStatus);
    for (const forbidden of checks.notInBriefLabels) {
      const inResultBrief = result.brief.lines.some((line) => line.text === forbidden);
      const inBuiltBrief = builtBrief.lines.some((line) => line.text === forbidden);
      if (inResultBrief || inBuiltBrief) {
        return {
          ok: false,
          detail: `forbidden label ${JSON.stringify(forbidden)} appeared in brief`,
        };
      }
    }
  }

  if (checks.noMissingForField) {
    const hasMissing = result.items.some(
      (item) => item.field === checks.noMissingForField && item.status === "missing"
    );
    if (hasMissing) {
      return {
        ok: false,
        detail: `unexpected missing item for field ${checks.noMissingForField}`,
      };
    }
  }

  if (checks.sameRangeCount) {
    const { start, end, count } = checks.sameRangeCount;
    const matching = result.items.filter(
      (item) => item.source === "ai" && item.start === start && item.end === end
    );
    if (matching.length !== count) {
      return {
        ok: false,
        detail: `range ${start}:${end} AI item count: expected=${count} actual=${matching.length}`,
      };
    }
  }

  if (Array.isArray(checks.inBriefLines)) {
    for (const expectedLine of checks.inBriefLines) {
      const found = result.brief.lines.some(
        (line) =>
          line.field === expectedLine.field &&
          line.text === expectedLine.text &&
          line.state === expectedLine.state
      );
      if (!found) {
        return {
          ok: false,
          detail: `expected brief line missing: ${JSON.stringify(expectedLine)}`,
        };
      }
    }
  }

  if (Array.isArray(checks.ruleItemsPresent)) {
    for (const expectedRule of checks.ruleItemsPresent) {
      const found = result.items.some(
        (item) =>
          item.source === "rule" &&
          item.field === expectedRule.field &&
          item.label === expectedRule.label &&
          item.status === expectedRule.status &&
          item.start === expectedRule.start &&
          item.end === expectedRule.end
      );
      if (!found) {
        return {
          ok: false,
          detail: `expected rule item missing: ${JSON.stringify(expectedRule)}`,
        };
      }
    }
  }

  if (checks.hasAllSevenFields) {
    const hasAllStatus = expectedFieldNames.every((name) =>
      Object.prototype.hasOwnProperty.call(result.fieldStatus, name)
    );
    const hasAllBriefLines = expectedFieldNames.every((name) =>
      result.brief.lines.some((line) => line.field === name)
    );
    if (!hasAllStatus || !hasAllBriefLines) {
      return {
        ok: false,
        detail: `missing 7 fields (fieldStatus=${hasAllStatus}, briefLines=${hasAllBriefLines})`,
      };
    }
  }

  if (Array.isArray(checks.aiItems)) {
    for (const expectedAi of checks.aiItems) {
      const aiMatch = result.items.find(
        (item) => item.source === "ai" && item.field === expectedAi.field
      );
      if (!aiMatch) {
        return {
          ok: false,
          detail: `missing ai item for field ${expectedAi.field}`,
        };
      }
      for (const [key, expectedVal] of Object.entries(expectedAi)) {
        if (aiMatch[key] !== expectedVal) {
          return {
            ok: false,
            detail: `${expectedAi.field}.${key}: expected=${JSON.stringify(expectedVal)} actual=${JSON.stringify(aiMatch[key])}`,
          };
        }
      }
    }
  }

  if (Array.isArray(checks.fieldsNotMissing)) {
    for (const field of checks.fieldsNotMissing) {
      if (result.fieldStatus[field] === "missing") {
        return {
          ok: false,
          detail: `fieldStatus.${field} unexpectedly "missing"`,
        };
      }
    }
  }

  if (checks.differentFieldsSameRange) {
    const { fields, quote } = checks.differentFieldsSameRange;
    const foundItems = fields.map((field) =>
      result.items.find((item) => item.source === "ai" && item.field === field)
    );
    if (foundItems.some((item) => !item)) {
      return {
        ok: false,
        detail: `expected both AI items (${fields.join(", ")}) in result.items`,
      };
    }

    const activeItems = foundItems.filter(
      (item) => item.status === "confirmed" || item.status === "unclear"
    );
    const reviewItems = foundItems.filter((item) => item.status === "needs_review");
    if (activeItems.length !== 1 || reviewItems.length !== 1) {
      return {
        ok: false,
        detail: `expected 1 active (confirmed/unclear) and 1 needs_review, got statuses=${JSON.stringify(foundItems.map((i) => i.status))}`,
      };
    }

    const reviewItem = reviewItems[0];
    if (reviewItem.quote !== quote || reviewItem.quoteVerified !== true) {
      return {
        ok: false,
        detail: `needs_review item quote/quoteVerified mismatch: quote=${JSON.stringify(reviewItem.quote)} quoteVerified=${reviewItem.quoteVerified}`,
      };
    }

    for (const field of fields) {
      if (result.fieldStatus[field] === "missing") {
        return {
          ok: false,
          detail: `fieldStatus.${field} unexpectedly "missing"`,
        };
      }
    }

    const builtBrief = buildBrief(result.items, result.fieldStatus);
    const inResultBrief = result.brief.lines.some((line) => line.text === reviewItem.label);
    const inBuiltBrief = builtBrief.lines.some((line) => line.text === reviewItem.label);
    if (inResultBrief || inBuiltBrief) {
      return {
        ok: false,
        detail: `needs_review label ${JSON.stringify(reviewItem.label)} appeared in brief`,
      };
    }
  }

  return { ok: true, detail: "all checks matched" };
}

for (const testCase of casesData.pipeline) {
  try {
    const outcome = checkPipelineCase(testCase);
    if (outcome.ok) {
      passed += 1;
      console.log(`PASS [pipeline]: ${testCase.name} | expected=pass actual=${outcome.detail}`);
    } else {
      failed += 1;
      console.log(`FAIL [pipeline]: ${testCase.name} | expected=pass actual=${outcome.detail}`);
    }
  } catch (error) {
    failed += 1;
    console.log(
      `FAIL [pipeline]: ${testCase.name} | expected=no crash actual=threw ${error.name}: ${error.message}`
    );
  }
}

const total =
  casesData.verifyQuote.length +
  casesData.scanVagueWords.length +
  casesData.buildBrief.length +
  casesData.pickQuestions.length +
  casesData.pipeline.length;
console.log(`\nSummary: ${passed} passed, ${failed} failed, ${total} total`);

if (failed > 0) {
  process.exit(1);
}
