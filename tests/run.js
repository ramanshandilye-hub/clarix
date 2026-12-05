import { readFileSync } from "node:fs";
import { verifyQuote } from "../public/js/verify.js";
import { scanVagueWords } from "../public/js/rules.js";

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

const total = casesData.verifyQuote.length + casesData.scanVagueWords.length;
console.log(`\nSummary: ${passed} passed, ${failed} failed, ${total} total`);

if (failed > 0) {
  process.exit(1);
}
