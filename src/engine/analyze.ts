import { findResidualUnmatchedClauses } from "./audit";
import { classifyText } from "./classify";
import { detectConflicts } from "./conflicts";
import { guard } from "./guard";
import { hasNonEnglishNotice } from "./language";
import { buildMissingFindings, combineFindings } from "./requiredDecisions";
import { buildProjectSummary } from "./summary";
import type { AnalyzeCounts, AnalyzeResult, Finding } from "./types";

export function computeCounts(
  validFindings: Finding[],
  dropped: { finding: Finding }[]
): AnalyzeCounts {
  let confirmed = 0;
  let unclear = 0;
  let missing = 0;
  let conflict = 0;
  let quotesVerified = 0;

  for (const f of validFindings) {
    if (f.label === "confirmed") {
      confirmed++;
      quotesVerified += f.quotes ? f.quotes.length : 1;
    } else if (f.label === "unclear") {
      unclear++;
      quotesVerified += f.quotes ? f.quotes.length : 1;
    } else if (f.label === "check") {
      unclear++;
      quotesVerified += f.quotes.length;
    } else if (f.label === "conflict") {
      conflict++;
      quotesVerified += f.quotes.length;
    } else {
      missing++;
    }
  }

  let droppedQuotes = 0;
  for (const d of dropped) {
    const f = d.finding;
    if (f.label === "missing") continue;
    if (f.label === "conflict" || f.label === "check") {
      droppedQuotes += f.quotes.length;
    } else {
      droppedQuotes += f.quotes ? f.quotes.length : 1;
    }
  }

  return {
    confirmed,
    unclear,
    missing,
    conflict,
    quotesVerified,
    totalQuotesChecked: quotesVerified + droppedQuotes,
  };
}

/**
 * Pure deterministic analysis entrypoint.
 * Always passes findings (including Conflicts and Check items) through the Evidence Guard.
 */
export function analyze(text: string): AnalyzeResult {
  const { findings: present, settledCategories } = classifyText(text);
  const { missing, noDetailsFound } = buildMissingFindings(present, settledCategories);
  const combined = combineFindings(present, missing);
  const { findings: withConflicts, conflictSources } = detectConflicts(combined, text);
  const residualCandidates = findResidualUnmatchedClauses(text, withConflicts);
  const guardResult = guard(text, withConflicts, conflictSources, residualCandidates);

  const quotedCount = guardResult.valid.filter((f) => f.label !== "missing").length;
  const languageNotice = hasNonEnglishNotice(text, quotedCount);
  const summary = buildProjectSummary(guardResult.valid);

  return {
    findings: guardResult.valid,
    guard: guardResult,
    noDetailsFound,
    counts: computeCounts(guardResult.valid, guardResult.dropped),
    summary,
    unmatchedClauses: guardResult.validUnmatchedClauses ?? [],
    mode: "deterministic",
    meta: {
      mode: "deterministic",
      engineDisagreements: 0,
    },
    ...(languageNotice ? { languageNotice: true } : {}),
  };
}
