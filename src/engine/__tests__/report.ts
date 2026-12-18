import { performance } from "node:perf_hooks";
import {
  analyze,
  buildAnalyzeResultFromAi,
  buildBrief,
  buildProjectSummary,
  verifySummaryTraceability,
} from "../index";
import { guard } from "../guard";
import { SAMPLE_REQUESTS, type SampleRequest } from "../samples";
import {
  isPresentFinding,
  type Category,
  type ConflictFinding,
  type Finding,
  type PresentFinding,
} from "../types";

const ALL_CATEGORIES: readonly Category[] = [
  "deliverable",
  "scope",
  "feature",
  "deadline",
  "budget",
  "content",
  "design",
  "technology",
  "hosting",
  "revisions",
  "definition_of_done",
  "exclusion",
];

function matchesQuoteSubstr(f: Finding, substr: string): boolean {
  const lower = substr.toLowerCase();
  if (f.label === "missing") return false;
  if (isPresentFinding(f)) {
    return f.quote.toLowerCase().includes(lower);
  }
  return f.quotes.some((q) => q.text.toLowerCase().includes(lower));
}

type CorpusStats = {
  samplesCount: number;
  totalFindings: number;
  totalQuotedUnits: number;
  validQuotes: number;
  overlapViolations: number;
  totalExpectations: number;
  passedExpectations: number;
  forbiddenChecks: number;
  forbiddenViolations: number;
  briefTotalFields: number;
  briefSafeFields: number;
  summaryTotal: number;
  summaryTraceable: number;
  conflictSamplesTotal: number;
  conflictSamplesCaught: number;
  falseConflicts: number;
  perCategory: Record<
    Category,
    { expected: number; matched: number; emittedConfirmed: number; falseConfirmed: number }
  >;
};

function createEmptyStats(): CorpusStats {
  const perCategory = {} as CorpusStats["perCategory"];
  for (const cat of ALL_CATEGORIES) {
    perCategory[cat] = { expected: 0, matched: 0, emittedConfirmed: 0, falseConfirmed: 0 };
  }
  return {
    samplesCount: 0,
    totalFindings: 0,
    totalQuotedUnits: 0,
    validQuotes: 0,
    overlapViolations: 0,
    totalExpectations: 0,
    passedExpectations: 0,
    forbiddenChecks: 0,
    forbiddenViolations: 0,
    briefTotalFields: 0,
    briefSafeFields: 0,
    summaryTotal: 0,
    summaryTraceable: 0,
    conflictSamplesTotal: 0,
    conflictSamplesCaught: 0,
    falseConflicts: 0,
    perCategory,
  };
}

function evaluateCorpus(samples: SampleRequest[], labelPrefix: string): CorpusStats {
  const stats = createEmptyStats();
  stats.samplesCount = samples.length;

  for (const sample of samples) {
    const res = analyze(sample.text);
    const singlePresent = res.findings.filter(
      (f): f is PresentFinding => f.label === "confirmed" || f.label === "unclear"
    );
    const conflictOrCheck = res.findings.filter(
      (f): f is ConflictFinding => f.label === "conflict" || f.label === "check"
    );

    stats.totalFindings += res.findings.length;

    for (let i = 0; i < singlePresent.length; i++) {
      const f = singlePresent[i];
      if (f.label === "confirmed") {
        stats.perCategory[f.category].emittedConfirmed++;
      }
      stats.totalQuotedUnits++;
      if (sample.text.slice(f.start, f.end) === f.quote && f.quote.trim().length > 0) {
        stats.validQuotes++;
      }
      if (i > 0 && singlePresent[i - 1].end > f.start) {
        stats.overlapViolations++;
      }
    }

    for (const c of conflictOrCheck) {
      for (const q of c.quotes) {
        stats.totalQuotedUnits++;
        if (sample.text.slice(q.span.start, q.span.end) === q.text && q.text.trim().length > 0) {
          stats.validQuotes++;
        }
      }
    }

    const emittedConflicts = res.findings.filter((f) => f.label === "conflict");
    if (sample.kind === "contradiction") {
      stats.conflictSamplesTotal++;
      if (emittedConflicts.length > 0) {
        stats.conflictSamplesCaught++;
      } else {
        console.error(`[${labelPrefix} MISS CONFLICT] Sample "${sample.id}"`);
      }
    } else if (emittedConflicts.length > 0) {
      stats.falseConflicts += emittedConflicts.length;
      console.error(
        `[${labelPrefix} FALSE CONFLICT] Sample "${sample.id}" (${emittedConflicts.length})`
      );
    }

    for (const exp of sample.expected) {
      stats.totalExpectations++;
      stats.perCategory[exp.category].expected++;
      const matched = res.findings.some((f) => {
        if (f.category !== exp.category || f.label !== exp.label) return false;
        if (!exp.quoteSubstr || f.label === "missing") return true;
        return matchesQuoteSubstr(f, exp.quoteSubstr);
      });
      if (matched) {
        stats.passedExpectations++;
        stats.perCategory[exp.category].matched++;
      } else {
        console.error(
          `[${labelPrefix} MISS] "${sample.id}": expected ${exp.label} ${exp.category}${exp.quoteSubstr ? ` ("${exp.quoteSubstr}")` : ""}`
        );
      }
    }

    for (const cat of sample.forbiddenConfirmedCategories ?? []) {
      stats.forbiddenChecks++;
      const leaked = res.findings.some(
        (f) => f.label === "confirmed" && f.category === cat
      );
      if (leaked) {
        stats.forbiddenViolations++;
        stats.perCategory[cat].falseConfirmed++;
        console.error(`[${labelPrefix} LEAK] "${sample.id}": false Confirmed for ${cat}`);
      }
    }

    const brief = buildBrief(res.findings);
    for (const field of brief) {
      stats.briefTotalFields++;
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
        stats.briefSafeFields++;
      }
    }

    stats.summaryTotal++;
    const summary = res.summary ?? buildProjectSummary(res.findings);
    if (verifySummaryTraceability(res.findings, summary)) {
      stats.summaryTraceable++;
    } else {
      console.error(`[${labelPrefix} SUMMARY FAIL] Sample "${sample.id}"`);
    }
  }

  return stats;
}

const primarySamples = SAMPLE_REQUESTS.filter((s) => !s.heldOut);
const heldOutSamples = SAMPLE_REQUESTS.filter((s) => Boolean(s.heldOut));

const startMs = performance.now();
const primary = evaluateCorpus(primarySamples, "PRIMARY");
const heldOut = evaluateCorpus(heldOutSamples, "HELD-OUT");
const corpusElapsedMs = performance.now() - startMs;

// Worst-case 5,000-char timing probe
const worstCaseText =
  `${"Need a 5-page website with maybe a blog, about $500, no login, by Friday, Vercel hosting. ".repeat(58)}`.slice(
    0,
    5000
  );
const worstStartMs = performance.now();
analyze(worstCaseText);
const worstCaseMs = performance.now() - worstStartMs;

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

// Offline AI replay probes to report engine disagreement rate, direction & category breakdown
const replayProbes = [
  {
    text: "Need a modern website with about 5 pages by Friday, budget $2,000.",
    raw: {
      findings: [
        { commitment: "firm" as const, category: "deliverable" as const, quote: "website", value: "Website", note: "Deliverable" },
        { label: "confirmed" as const, category: "design" as const, quote: "modern", value: "Modern", note: "Overconfident" },
        { label: "confirmed" as const, category: "scope" as const, quote: "about 5 pages", value: "5 pages", note: "Overconfident" },
        { commitment: "firm" as const, category: "budget" as const, quote: "$2,000", value: "$2,000", note: "Budget" },
      ],
      conflicts: [],
    },
  },
  {
    text: "Build a HubSpot CRM portal with 4 workflows, due 2027-05-01, skip the blog.",
    raw: {
      findings: [
        { commitment: "firm" as const, category: "deliverable" as const, quote: "HubSpot CRM portal", value: "HubSpot CRM portal", note: "CRM" },
        { commitment: "firm" as const, category: "scope" as const, quote: "4 workflows", value: "4 workflows", note: "Workflows" },
        { commitment: "firm" as const, category: "feature" as const, quote: "blog", value: "Blog", note: "Negated feature" },
      ],
      conflicts: [],
    },
  },
  {
    text: "Build a website, budget ₹50,000.",
    raw: {
      findings: [
        { label: "unclear" as const, category: "deliverable" as const, quote: "website", note: "AI hesitated" },
        { commitment: "firm" as const, category: "budget" as const, quote: "₹50,000", value: "₹50,000", note: "Budget" },
      ],
      conflicts: [],
    },
  },
];

let totalAiInputs = 0;
let totalDisagreements = 0;
let totalAiMoreConfident = 0;
let totalRulesMoreConfident = 0;
const replayDisagreementsByCat: Partial<
  Record<Category, { aiMoreConfident: number; rulesMoreConfident: number }>
> = {};

for (const probe of replayProbes) {
  totalAiInputs += probe.raw.findings.length;
  const r = buildAnalyzeResultFromAi(probe.text, probe.raw);
  totalDisagreements += r.meta?.engineDisagreements ?? 0;
  totalAiMoreConfident += r.meta?.aiMoreConfident ?? 0;
  totalRulesMoreConfident += r.meta?.rulesMoreConfident ?? 0;
  for (const [cat, bucket] of Object.entries(r.meta?.disagreementsByCategory ?? {})) {
    const c = cat as Category;
    const agg = replayDisagreementsByCat[c] ?? { aiMoreConfident: 0, rulesMoreConfident: 0 };
    agg.aiMoreConfident += bucket.aiMoreConfident;
    agg.rulesMoreConfident += bucket.rulesMoreConfident;
    replayDisagreementsByCat[c] = agg;
  }
}

// F8: Corpus N1-N4 ambiguity recall and false-flag audit
const AMBIGUITY_POS_IDS = new Set([
  "n1-budget-5-hundred",
  "n1-budget-2-lakh",
  "n4-spelled-out-budget",
  "n2-bare-small-budget",
  "n3-shared-bare-figure",
  "heldout-retainer-and-spelled-words",
]);
let ambiguityExpectedTotal = 0;
let ambiguityMatched = 0;
let ambiguityFalseFlags = 0;
let totalUnmatchedClauses = 0;
let fullyExpressedPrimaryUnmatched = 0;
const unmatchedAuditRows: Array<{
  sampleId: string;
  group: "primary" | "held-out";
  fullyExpressed: boolean;
  start: number;
  end: number;
  quote: string;
}> = [];

for (const sample of SAMPLE_REQUESTS) {
  const res = analyze(sample.text);
  const unmatched = res.unmatchedClauses ?? [];
  totalUnmatchedClauses += unmatched.length;
  if (!sample.heldOut && sample.fullyExpressed) {
    fullyExpressedPrimaryUnmatched += unmatched.length;
  }
  for (const u of unmatched) {
    unmatchedAuditRows.push({
      sampleId: sample.id,
      group: sample.heldOut ? "held-out" : "primary",
      fullyExpressed: Boolean(sample.fullyExpressed),
      start: u.start,
      end: u.end,
      quote: u.quote,
    });
  }

  const flaggedAmbiguity = res.findings.filter(
    (f): f is PresentFinding =>
      isPresentFinding(f) &&
      Boolean(f.noteIds?.some((n) => n === "currencyOrMagnitudeMissing" || n === "sharedFigure"))
  );

  if (AMBIGUITY_POS_IDS.has(sample.id)) {
    ambiguityExpectedTotal++;
    const needAmbiguityFlag =
      sample.id === "n2-bare-small-budget" || sample.id === "n3-shared-bare-figure";
    if (needAmbiguityFlag) {
      const expectedNote =
        sample.id === "n2-bare-small-budget" ? "currencyOrMagnitudeMissing" : "sharedFigure";
      if (flaggedAmbiguity.some((f) => f.noteIds?.includes(expectedNote))) {
        ambiguityMatched++;
      } else {
        console.error(`[AMBIGUITY MISS] Sample "${sample.id}" missing ${expectedNote}`);
      }
    } else {
      const budgetMatched = sample.expected
        .filter((e) => e.category === "budget")
        .every((e) =>
          res.findings.some(
            (f) =>
              f.category === e.category &&
              f.label === e.label &&
              (!e.quoteSubstr || (isPresentFinding(f) && f.quote.toLowerCase().includes(e.quoteSubstr.toLowerCase())))
          )
        );
      if (budgetMatched && flaggedAmbiguity.length === 0) {
        ambiguityMatched++;
      } else {
        ambiguityFalseFlags += flaggedAmbiguity.length;
        console.error(`[AMBIGUITY N1/N4 FAIL] Sample "${sample.id}"`);
      }
    }
  } else if (
    flaggedAmbiguity.length > 0 &&
    !sample.forbiddenConfirmedCategories?.includes("budget")
  ) {
    ambiguityFalseFlags += flaggedAmbiguity.length;
    console.error(`[AMBIGUITY FALSE FLAG] Sample "${sample.id}"`);
  }
}

const pct = (num: number, den: number): string =>
  den > 0 ? ((num / den) * 100).toFixed(1) : "100.0";

const totalQuoted = primary.totalQuotedUnits + heldOut.totalQuotedUnits;
const totalValidQuotes = primary.validQuotes + heldOut.validQuotes;
const totalFalseConfirmed = primary.forbiddenViolations + heldOut.forbiddenViolations;
const totalForbiddenChecks = primary.forbiddenChecks + heldOut.forbiddenChecks;
const totalBriefSafe = primary.briefSafeFields + heldOut.briefSafeFields;
const totalBriefFields = primary.briefTotalFields + heldOut.briefTotalFields;
const totalSummaryTrace = primary.summaryTraceable + heldOut.summaryTraceable;
const totalSummaryCount = primary.summaryTotal + heldOut.summaryTotal;
const totalConflictsCaught = primary.conflictSamplesCaught + heldOut.conflictSamplesCaught;
const totalConflictSamples = primary.conflictSamplesTotal + heldOut.conflictSamplesTotal;
const totalFalseConflicts = primary.falseConflicts + heldOut.falseConflicts;
const heldOutAccPct =
  heldOut.totalExpectations > 0
    ? (heldOut.passedExpectations / heldOut.totalExpectations) * 100
    : 100;

console.log("=== BriefReady Engine Evaluation Report ===");
console.log(
  `Samples tested:            ${SAMPLE_REQUESTS.length} (Primary: ${primary.samplesCount}, Held-out: ${heldOut.samplesCount})`
);
console.log(`Quote integrity:           ${totalValidQuotes}/${totalQuoted} (${pct(totalValidQuotes, totalQuoted)}%)`);
console.log(`Span overlap violations:   ${primary.overlapViolations + heldOut.overlapViolations}`);
console.log(
  `Primary expectations:      ${primary.passedExpectations}/${primary.totalExpectations} (${pct(primary.passedExpectations, primary.totalExpectations)}%)`
);
console.log(
  `Held-out expectations:     ${heldOut.passedExpectations}/${heldOut.totalExpectations} (${pct(heldOut.passedExpectations, heldOut.totalExpectations)}%) [gate >= 90%]`
);
console.log(
  `False-Confirmed violations:${totalFalseConfirmed}/${totalForbiddenChecks} (${totalForbiddenChecks > 0 ? ((totalFalseConfirmed / totalForbiddenChecks) * 100).toFixed(1) : "0.0"}%)`
);
console.log(
  `Ambiguity (N1-N4) recall:  ${ambiguityMatched}/${ambiguityExpectedTotal} (${pct(ambiguityMatched, ambiguityExpectedTotal)}%), falseFlags=${ambiguityFalseFlags}`
);
console.log(
  `Conflicts caught:          ${totalConflictsCaught}/${totalConflictSamples} (${pct(totalConflictsCaught, totalConflictSamples)}%)`
);
console.log(`False conflicts:           ${totalFalseConflicts}`);
console.log(`Brief safety invariant:    ${totalBriefSafe}/${totalBriefFields} (${pct(totalBriefSafe, totalBriefFields)}%)`);
console.log(`Summary traceability:      ${totalSummaryTrace}/${totalSummaryCount} (${pct(totalSummaryTrace, totalSummaryCount)}%)`);
console.log(`Adversarial guard drops:   ${guardCheck.dropped.length}/${syntheticBad.length}`);
console.log(
  `AI replay disagreement:    ${totalDisagreements}/${totalAiInputs} (${pct(totalDisagreements, totalAiInputs)}%) [AI more confident: ${totalAiMoreConfident}, Rules more confident: ${totalRulesMoreConfident}]`
);
const catBreakdown = Object.entries(replayDisagreementsByCat)
  .map(([c, b]) => `${c}(ai=${b.aiMoreConfident},rules=${b.rulesMoreConfident})`)
  .join(", ");
console.log(`AI disagreement by cat:    ${catBreakdown || "none"}`);
console.log(`Corpus execution time:     ${corpusElapsedMs.toFixed(2)} ms`);
console.log(`5,000-char worst-case:     ${worstCaseMs.toFixed(2)} ms`);
console.log(
  `Unmatched clauses / sample:${(totalUnmatchedClauses / SAMPLE_REQUESTS.length).toFixed(2)} (${totalUnmatchedClauses}/${SAMPLE_REQUESTS.length}, fullyExpressed primary: ${fullyExpressedPrimaryUnmatched})`
);
console.log("\n--- Corpus Unmatched Clauses Audit ---");
if (unmatchedAuditRows.length === 0) {
  console.log("  (none)");
} else {
  for (const row of unmatchedAuditRows) {
    console.log(
      `  [${row.group}${row.fullyExpressed ? ", fullyExpressed" : ""}] ${row.sampleId} (${row.start}..${row.end}): "${row.quote}"`
    );
  }
}

console.log("\n--- Per-Category Recall & Safety Precision (Primary + Held-out) ---");
for (const cat of ALL_CATEGORIES) {
  const exp = primary.perCategory[cat].expected + heldOut.perCategory[cat].expected;
  const hit = primary.perCategory[cat].matched + heldOut.perCategory[cat].matched;
  const emittedConf =
    primary.perCategory[cat].emittedConfirmed + heldOut.perCategory[cat].emittedConfirmed;
  const leak =
    primary.perCategory[cat].falseConfirmed + heldOut.perCategory[cat].falseConfirmed;
  const safetyPrec = emittedConf > 0 ? pct(emittedConf - leak, emittedConf) : "100.0";
  console.log(
    `  ${cat.padEnd(20)} recall=${String(hit).padStart(2)}/${String(exp).padStart(2)} (${pct(hit, exp).padStart(5)}%)  safetyPrec=${safetyPrec.padStart(5)}%  falseConfirmed=${leak}`
  );
}

if (
  totalValidQuotes !== totalQuoted ||
  primary.overlapViolations + heldOut.overlapViolations > 0 ||
  primary.passedExpectations !== primary.totalExpectations ||
  heldOut.forbiddenViolations > 0 ||
  heldOutAccPct < 90 ||
  totalFalseConfirmed > 0 ||
  ambiguityMatched !== ambiguityExpectedTotal ||
  ambiguityFalseFlags > 0 ||
  totalFalseConflicts > 0 ||
  primary.conflictSamplesCaught !== primary.conflictSamplesTotal ||
  totalBriefSafe !== totalBriefFields ||
  totalSummaryTrace !== totalSummaryCount ||
  guardCheck.dropped.length !== syntheticBad.length ||
  worstCaseMs >= 100 ||
  fullyExpressedPrimaryUnmatched > 0
) {
  process.exit(1);
}
