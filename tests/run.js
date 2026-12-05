import { readFileSync } from "node:fs";
import { verifyQuote } from "../public/js/verify.js";

const casesUrl = new URL("./cases.json", import.meta.url);
const casesData = JSON.parse(readFileSync(casesUrl, "utf8"));
const cases = casesData.verifyQuote;

let passed = 0;
let failed = 0;

for (const testCase of cases) {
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
      `PASS: ${testCase.name} | expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`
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
      `FAIL: ${testCase.name} | expected=${JSON.stringify(expectedOut)} actual=${JSON.stringify(actualOut)}`
    );
  }
}

console.log(`\nSummary: ${passed} passed, ${failed} failed, ${cases.length} total`);

if (failed > 0) {
  process.exit(1);
}
