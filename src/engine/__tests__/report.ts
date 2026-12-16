import { performance } from "node:perf_hooks";
import { analyze, buildBrief, buildProjectSummary, verifySummaryTraceability } from "../index";
import { guard } from "../guard";
import { SAMPLE_REQUESTS } from "../samples";
import {
  isPresentFinding,
  type ConflictFinding,
  type Finding,
  type PresentFinding,
} from "../types";

const startMs = performance.now();

let totalFindings = 0;
let totalQuotedUnits = 0;
let validQuotes = 0;
let overlapViolations = 0;

let totalExpectations = 0;
let passedExpectations = 0;

let forbiddenChecks = 0;
let forbiddenViolations = 0;

let briefTotalFields = 0;
let briefSafeFields = 0;

let conflictSamplesTotal = 0;
let conflictSamplesCaught = 0;
let falseConflicts = 0;

let summaryTotal = 0;
let summaryTraceable = 0;

function matchesQuoteSubstr(f: Finding, substr: string): boolean {
  const lower = substr.toLowerCase();
  if (f.label === "missing") return false;
  if (isPresentFinding(f)) {
    return f.quote.toLowerCase().includes(lower);
  }
  return f.quotes.some((q) => q.text.toLowerCase().includes(lower));
}

for (const sample of SAMPLE_REQUESTS) {
  const res = analyze(sample.text);
  const singlePresent = res.findings.filter(
    (f): f is PresentFinding => f.label === "confirmed" || f.label === "unclear"
  );
  const conflictOrCheck = res.findings.filter(
    (f): f is ConflictFinding => f.label === "conflict" || f.label === "check"
  );

  totalFindings += res.findings.length;

  for (let i = 0; i < singlePresent.length; i++) {
    const f = singlePresent[i];
    totalQuotedUnits++;
    if (sample.text.slice(f.start, f.end) === f.quote && f.quote.trim().length > 0) {
      validQuotes++;
    }
    if (i > 0 && singlePresent[i - 1].end > f.start) {
      overlapViolations++;
    }
  }

  for (const c of conflictOrCheck) {
    if (c.label !== "conflict" && c.label !== "check") continue;
    for (const q of c.quotes) {
      totalQuotedUnits++;
      if (
        sample.text.slice(q.span.start, q.span.end) === q.text &&
        q.text.trim().length > 0
      ) {
        validQuotes++;
      }
    }
  }

  const emittedConflicts = res.findings.filter((f) => f.label === "conflict");
  if (sample.kind === "contradiction") {
    conflictSamplesTotal++;
    if (emittedConflicts.length > 0) {
      conflictSamplesCaught++;
    } else {
      console.error(`[MISS CONFLICT] Sample "${sample.id}" emitted 0 conflicts`);
    }
  } else if (emittedConflicts.length > 0) {
    falseConflicts += emittedConflicts.length;
    console.error(
      `[FALSE CONFLICT] Sample "${sample.id}" emitted ${emittedConflicts.length} unexpected conflict(s)`
    );
  }

  for (const exp of sample.expected) {
    totalExpectations++;
    const matched = res.findings.some((f) => {
      if (f.category !== exp.category || f.label !== exp.label) return false;
      if (!exp.quoteSubstr || f.label === "missing") return true;
      return matchesQuoteSubstr(f, exp.quoteSubstr);
    });
    if (matched) {
      passedExpectations++;
    } else {
      console.error(
        `[MISS] Sample "${sample.id}": expected ${exp.label} ${exp.category}${exp.quoteSubstr ? ` ("${exp.quoteSubstr}")` : ""}`
      );
    }
  }

  for (const cat of sample.forbiddenConfirmedCategories ?? []) {
    forbiddenChecks++;
    const leaked = res.findings.some(
      (f) => f.label === "confirmed" && f.category === cat
    );
    if (leaked) {
      forbiddenViolations++;
      console.error(`[LEAK] Sample "${sample.id}": false Confirmed for ${cat}`);
    }
  }

  const brief = buildBrief(res.findings);
  for (const field of brief) {
    briefTotalFields++;
    const hasConflict = res.findings.some(
      (f) => f.label === "conflict" && f.category === field.key
    );
    const hasConfirmed =
      !hasConflict &&
      res.findings.some(
        (f) => f.label === "confirmed" && f.category === field.key
      );
    if (
      (hasConfirmed && field.isConfirmed && field.value !== "To be confirmed") ||
      (!hasConfirmed && !field.isConfirmed && field.value === "To be confirmed")
    ) {
      briefSafeFields++;
    }
  }

  summaryTotal++;
  const summary = res.summary ?? buildProjectSummary(res.findings);
  if (verifySummaryTraceability(res.findings, summary)) {
    summaryTraceable++;
  } else {
    console.error(`[SUMMARY TRACEABILITY FAIL] Sample "${sample.id}"`);
  }
}

// Adversarial Evidence Guard verification (single finding + Conflict finding)
const syntheticBad: Finding[] = [
  {
    id: "adv-1",
    label: "confirmed",
    category: "budget",
    quote: "$9999",
    start: 0,
    end: 5,
    value: "$9999",
    note: "Hallucinated budget",
  },
  {
    id: "adv-2",
    label: "unclear",
    category: "scope",
    quote: "OOB",
    start: 0,
    end: 999,
    note: "Out-of-bounds span",
  },
  {
    id: "adv-3",
    label: "conflict",
    category: "scope",
    quotes: [
      { span: { start: 0, end: 5 }, text: "Build" },
      { span: { start: 6, end: 15 }, text: "99 pages" },
    ],
    reason: "Hallucinated second quote",
    sourceIds: ["f-1", "f-2"],
  },
];
const guardCheck = guard("Build a website.", syntheticBad);

const elapsedMs = performance.now() - startMs;

const quoteIntegrityPct =
  totalQuotedUnits > 0
    ? ((validQuotes / totalQuotedUnits) * 100).toFixed(1)
    : "100.0";
const expectationPct = ((passedExpectations / totalExpectations) * 100).toFixed(1);
const falseConfirmedPct =
  forbiddenChecks > 0
    ? ((forbiddenViolations / forbiddenChecks) * 100).toFixed(1)
    : "0.0";
const briefSafetyPct = ((briefSafeFields / briefTotalFields) * 100).toFixed(1);
const summaryTracePct = ((summaryTraceable / summaryTotal) * 100).toFixed(1);
const conflictRecallPct =
  conflictSamplesTotal > 0
    ? ((conflictSamplesCaught / conflictSamplesTotal) * 100).toFixed(1)
    : "100.0";

console.log("=== BriefReady Engine Evaluation Report ===");
console.log(`Samples tested:            ${SAMPLE_REQUESTS.length}`);
console.log(`Total findings emitted:    ${totalFindings} (${totalQuotedUnits} quotes)`);
console.log(`Quote integrity:           ${validQuotes}/${totalQuotedUnits} (${quoteIntegrityPct}%)`);
console.log(`Span overlap violations:   ${overlapViolations}`);
console.log(`Expectation accuracy:      ${passedExpectations}/${totalExpectations} (${expectationPct}%)`);
console.log(`Hedged false-Confirmed:    ${forbiddenViolations}/${forbiddenChecks} (${falseConfirmedPct}%)`);
console.log(`Conflicts caught:          ${conflictSamplesCaught}/${conflictSamplesTotal} (${conflictRecallPct}%)`);
console.log(`False conflicts:           ${falseConflicts}`);
console.log(`Brief safety invariant:    ${briefSafeFields}/${briefTotalFields} (${briefSafetyPct}%)`);
console.log(`Summary traceability:      ${summaryTraceable}/${summaryTotal} (${summaryTracePct}%)`);
console.log(`Adversarial guard drops:   ${guardCheck.dropped.length}/${syntheticBad.length}`);
console.log(`Execution time:            ${elapsedMs.toFixed(2)} ms`);

if (
  validQuotes !== totalQuotedUnits ||
  overlapViolations > 0 ||
  passedExpectations !== totalExpectations ||
  forbiddenViolations > 0 ||
  falseConflicts > 0 ||
  conflictSamplesCaught !== conflictSamplesTotal ||
  briefSafeFields !== briefTotalFields ||
  summaryTraceable !== summaryTotal ||
  guardCheck.dropped.length !== syntheticBad.length
) {
  process.exit(1);
}
