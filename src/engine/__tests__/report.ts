import { performance } from "node:perf_hooks";
import { analyze, buildBrief } from "../index";
import { guard } from "../guard";
import { SAMPLE_REQUESTS } from "../samples";
import type { Finding } from "../types";

const startMs = performance.now();

let totalFindings = 0;
let totalPresentFindings = 0;
let validQuotes = 0;
let overlapViolations = 0;

let totalExpectations = 0;
let passedExpectations = 0;

let forbiddenChecks = 0;
let forbiddenViolations = 0;

let briefTotalFields = 0;
let briefSafeFields = 0;

for (const sample of SAMPLE_REQUESTS) {
  const res = analyze(sample.text);
  const present = res.findings.filter((f) => f.label !== "missing");

  totalFindings += res.findings.length;
  totalPresentFindings += present.length;

  for (let i = 0; i < present.length; i++) {
    const f = present[i];
    if (sample.text.slice(f.start, f.end) === f.quote && f.quote.trim().length > 0) {
      validQuotes++;
    }
    if (i > 0 && present[i - 1].end > f.start) {
      overlapViolations++;
    }
  }

  for (const exp of sample.expected) {
    totalExpectations++;
    const matched = res.findings.some((f) => {
      if (f.category !== exp.category || f.label !== exp.label) return false;
      if (!exp.quoteSubstr || f.label === "missing") return true;
      return f.quote.toLowerCase().includes(exp.quoteSubstr.toLowerCase());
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
    const hasConfirmed = res.findings.some(
      (f) => f.label === "confirmed" && f.category === field.key
    );
    if (
      (hasConfirmed && field.isConfirmed && field.value !== "To be confirmed") ||
      (!hasConfirmed && !field.isConfirmed && field.value === "To be confirmed")
    ) {
      briefSafeFields++;
    }
  }
}

// Adversarial Evidence Guard verification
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
];
const guardCheck = guard("Build a website.", syntheticBad);

const elapsedMs = performance.now() - startMs;

const quoteIntegrityPct =
  totalPresentFindings > 0
    ? ((validQuotes / totalPresentFindings) * 100).toFixed(1)
    : "100.0";
const expectationPct = ((passedExpectations / totalExpectations) * 100).toFixed(1);
const falseConfirmedPct =
  forbiddenChecks > 0
    ? ((forbiddenViolations / forbiddenChecks) * 100).toFixed(1)
    : "0.0";
const briefSafetyPct = ((briefSafeFields / briefTotalFields) * 100).toFixed(1);

console.log("=== BriefReady Engine Evaluation Report ===");
console.log(`Samples tested:            ${SAMPLE_REQUESTS.length}`);
console.log(`Total findings emitted:    ${totalFindings} (${totalPresentFindings} quoted)`);
console.log(`Quote integrity:           ${validQuotes}/${totalPresentFindings} (${quoteIntegrityPct}%)`);
console.log(`Span overlap violations:   ${overlapViolations}`);
console.log(`Expectation accuracy:      ${passedExpectations}/${totalExpectations} (${expectationPct}%)`);
console.log(`Hedged false-Confirmed:    ${forbiddenViolations}/${forbiddenChecks} (${falseConfirmedPct}%)`);
console.log(`Brief safety invariant:    ${briefSafeFields}/${briefTotalFields} (${briefSafetyPct}%)`);
console.log(`Adversarial guard drops:   ${guardCheck.dropped.length}/${syntheticBad.length}`);
console.log(`Execution time:            ${elapsedMs.toFixed(2)} ms`);

if (
  validQuotes !== totalPresentFindings ||
  overlapViolations > 0 ||
  passedExpectations !== totalExpectations ||
  forbiddenViolations > 0 ||
  briefSafeFields !== briefTotalFields ||
  guardCheck.dropped.length !== syntheticBad.length
) {
  process.exit(1);
}
