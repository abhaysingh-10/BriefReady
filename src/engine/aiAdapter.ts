import { computeCounts } from "./analyze";
import { findResidualUnmatchedClauses } from "./audit";
import {
  findBestVerbatimSpanNormalized,
  resolveCommitmentOutcome,
  validateCategoryQuoteCompatibility,
  validateRawAiResponse,
  validateValueGrounding,
  type AiCommitment,
} from "./aiValidation";
import {
  classifyText,
  deduplicateConfirmed,
  hasClauseNegationAt,
  resolveOverlaps,
  shouldFlipToExclusion,
} from "./classify";
import { resolveUnclearAndConflicts } from "./conflicts";
import { guard } from "./guard";
import { hasNonEnglishNotice } from "./language";
import { VAGUE_LEXICON, doesHedgeApplyToSpan, findHedgesInClause } from "./lexicons";
import { applyNumberAmbiguityChecks } from "./numbers";
import { buildMissingFindings } from "./requiredDecisions";
import { segmentClauses } from "./segment";
import { buildProjectSummary } from "./summary";
import {
  isConflictOrCheckFinding,
  isContradictionFinding,
  type AnalyzeResult,
  type Category,
  type ConflictFinding,
  type Finding,
  type PresentFinding,
  type Span,
} from "./types";

export type RawAiFinding = {
  label?: "confirmed" | "unclear";
  commitment?: AiCommitment;
  category: Category;
  quote: string;
  value?: string;
  note?: string;
  budgetRole?: string;
};

export type RawAiConflict = {
  label: "conflict" | "check";
  category: Category;
  quoteA: string;
  quoteB: string;
  reason: string;
  isCorrection?: boolean;
};

export type RawAiResponse = {
  findings: RawAiFinding[];
  conflicts: RawAiConflict[];
  irrelevantCategories?: Category[];
};

const CORE_NEVER_IRRELEVANT = new Set<Category>([
  "deliverable",
  "scope",
  "deadline",
  "budget",
]);

const RELATIVE_DEADLINE_RE =
  /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thurs|fri|sat|sun|tomorrow|tonight|next\s+(?:week|month|weekend|year)|this\s+(?:week|month|weekend)|(?:in|within)\s+\d+\s+(?:days?|weeks?|months?)|end\s+of\s+(?:the\s+)?(?:day|week|month|year)|q[1-4]|eod|eow|eom)\b/i;

const BUDGET_RANGE_OR_CAP_RE =
  /\b(?:under|below|less\s+than|up\s+to|at\s+most|max(?:imum)?|between|around|approx(?:imately)?|roughly)\b|\d[\d,.]*k?\s*(?:-|to|–)\s*(?:₹|rs\.?\s*|inr\s*|\$|€|£)?\s*\d/i;

function shouldDowngradeConfirmedToUnclear(
  text: string,
  start: number,
  end: number,
  category: Category,
  clauses: ReturnType<typeof segmentClauses>
): string | null {
  if (start < 0 || end > text.length || start >= end) return null;
  const quote = text.slice(start, end);

  for (const entry of VAGUE_LEXICON) {
    entry.pattern.lastIndex = 0;
    if (entry.pattern.test(quote)) {
      return `Vague wording ("${quote}")`;
    }
  }

  if (category === "deadline" && RELATIVE_DEADLINE_RE.test(quote)) {
    return "Relative or unanchored timeframe";
  }

  if (category === "budget" && BUDGET_RANGE_OR_CAP_RE.test(quote)) {
    return "Budget range or cap; exact figure is unclear";
  }

  const clause = clauses.find((c) => start >= c.start && end <= c.end);
  if (!clause) return null;

  const hedges = findHedgesInClause(clause.text);
  const localStart = start - clause.start;
  const localEnd = end - clause.start;

  for (const h of hedges) {
    if (doesHedgeApplyToSpan(h, clause.text, localStart, localEnd, category)) {
      return `Hedged by "${h.phrase}"`;
    }
  }

  return null;
}

function resolveNonOverlappingPresent(
  findings: PresentFinding[]
): PresentFinding[] {
  const invalidSpans = findings.filter((f) => f.start < 0 || f.end <= f.start);
  const kept = resolveOverlaps(findings.filter((f) => f.start >= 0 && f.end > f.start));
  return [...kept, ...invalidSpans];
}

/**
 * Checks if two findings refer to the same semantic finding based on category
 * (or exclusion vs negated item) and span overlap.
 */
function findingsMatch(
  a: PresentFinding,
  b: PresentFinding,
  overlapThreshold = 0.5
): boolean {
  const categoryCompatible =
    a.category === b.category ||
    b.category === "exclusion" ||
    a.category === "exclusion";
  if (!categoryCompatible) return false;
  if (a.start < 0 || b.start < 0) return false;

  const overlapStart = Math.max(a.start, b.start);
  const overlapEnd = Math.min(a.end, b.end);
  if (overlapStart >= overlapEnd) return false;

  const overlapLen = overlapEnd - overlapStart;
  const minLen = Math.min(a.end - a.start, b.end - b.start);
  if (minLen <= 0) return false;

  return overlapLen / minLen >= overlapThreshold;
}

function isHighPrecisionRuleAddition(ruleFinding: PresentFinding): boolean {
  if (ruleFinding.category === "exclusion") return true;
  if (ruleFinding.label === "unclear") {
    // Preserve deterministic vague/hedged/range/N2/N3 ambiguity findings missed by AI
    return true;
  }
  if (ruleFinding.category === "deliverable" && ruleFinding.label === "confirmed") {
    return true;
  }
  if (ruleFinding.category === "scope" && /\d+\s+\w+/.test(ruleFinding.value || "")) {
    return true;
  }
  if (
    ruleFinding.category === "budget" &&
    /(?:[₹$€£]|rupees|dollars|pounds|euros|inr|usd|gbp|eur|\d[\d,]*k\b|hundred|thousand|lakh|lac|crore|million)/i.test(
      `${ruleFinding.quote} ${ruleFinding.value ?? ""}`
    )
  ) {
    return true;
  }
  if (
    ruleFinding.category === "deadline" &&
    /\b(?:\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+\d{1,2}|\d{4}-\d{2}-\d{2}|\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4})\b/i.test(
      `${ruleFinding.quote} ${ruleFinding.value ?? ""}`
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Applies clause-level negation flipping (including "skip", "exclude", "no", "without", etc.)
 * using shared deterministic rules so negated features never remain Confirmed.
 */
function applyNegationFlip(
  finding: PresentFinding,
  clauses: ReturnType<typeof segmentClauses>
): PresentFinding {
  if (finding.start < 0 || finding.end <= finding.start) return finding;
  if (!hasClauseNegationAt(clauses, finding.start, finding.end, finding.category)) {
    return finding;
  }

  return {
    ...finding,
    category: "exclusion",
    label: "confirmed",
    value: `No ${finding.quote.trim().toLowerCase()}`,
    note: `Negated in clause: ${finding.quote}`,
  };
}

function spansOverlap(a: Span, b: Span): boolean {
  return a.start >= 0 && b.start >= 0 && a.start < b.end && b.start < a.end;
}

const INCLUDE_EXCLUDE_CATEGORIES = new Set<Category>([
  "feature",
  "deliverable",
  "exclusion",
]);

function conflictCategoriesCompatible(a: ConflictFinding, b: ConflictFinding): boolean {
  if (a.category === b.category) return true;
  return (
    (a.conflictKind === "include_exclude" || b.conflictKind === "include_exclude") &&
    INCLUDE_EXCLUDE_CATEGORIES.has(a.category) &&
    INCLUDE_EXCLUDE_CATEGORIES.has(b.category)
  );
}

function conflictsOverlap(a: ConflictFinding, b: ConflictFinding): boolean {
  if (!conflictCategoriesCompatible(a, b)) return false;
  const bothOverlap =
    (spansOverlap(a.quotes[0].span, b.quotes[0].span) &&
      spansOverlap(a.quotes[1].span, b.quotes[1].span)) ||
    (spansOverlap(a.quotes[0].span, b.quotes[1].span) &&
      spansOverlap(a.quotes[1].span, b.quotes[0].span));
  if (bothOverlap) return true;

  // For same-category value contradictions (3+ competing values in any category),
  // prevent double-highlighting the same quote across two separate conflict cards.
  if (
    a.category === b.category &&
    a.conflictKind === "value" &&
    b.conflictKind === "value"
  ) {
    return a.quotes.some((qa) => b.quotes.some((qb) => spansOverlap(qa.span, qb.span)));
  }

  return false;
}

type AnnotatedAiCandidate = {
  finding: PresentFinding;
  rawLabel: "confirmed" | "unclear";
  rawCategory: Category;
};

/**
 * Merges AI findings with deterministic rule findings.
 * Tracks every label/negation disagreement and always preserves the less-certain / safer label.
 */
function mergeFindings(
  aiCandidates: AnnotatedAiCandidate[],
  ruleFindings: PresentFinding[],
  clauses: ReturnType<typeof segmentClauses>
): {
  merged: PresentFinding[];
  disagreements: number;
  aiMoreConfident: number;
  rulesMoreConfident: number;
  disagreementsByCategory: Partial<
    Record<Category, { aiMoreConfident: number; rulesMoreConfident: number }>
  >;
  ruleContribution: number;
} {
  const merged: PresentFinding[] = [];
  const usedRuleIndices = new Set<number>();
  let disagreements = 0;
  let aiMoreConfident = 0;
  let rulesMoreConfident = 0;
  const disagreementsByCategory: Partial<
    Record<Category, { aiMoreConfident: number; rulesMoreConfident: number }>
  > = {};

  const recordDisagreement = (
    cat: Category,
    dir: "aiMoreConfident" | "rulesMoreConfident"
  ) => {
    disagreements++;
    if (dir === "aiMoreConfident") aiMoreConfident++;
    else rulesMoreConfident++;
    const bucket = disagreementsByCategory[cat] ?? {
      aiMoreConfident: 0,
      rulesMoreConfident: 0,
    };
    bucket[dir]++;
    disagreementsByCategory[cat] = bucket;
  };

  for (const { finding: aiFinding, rawLabel, rawCategory } of aiCandidates) {
    // Unpack compound AI confirmed findings (e.g. "store and members area") when they
    // wrap 2+ distinct non-overlapping deterministic findings so cautious/unclear sub-items
    // (like bare "store") are preserved instead of silently swallowed.
    if (
      aiFinding.label === "confirmed" &&
      aiFinding.start >= 0 &&
      (aiFinding.category === "feature" || aiFinding.category === "deliverable")
    ) {
      const containedRules = ruleFindings
        .map((rf, index) => ({ rf, index }))
        .filter(
          ({ rf, index }) =>
            !usedRuleIndices.has(index) &&
            rf.start >= aiFinding.start &&
            rf.end <= aiFinding.end &&
            (rf.end - rf.start) < (aiFinding.end - aiFinding.start)
        );
      if (containedRules.length >= 2) {
        for (const { rf, index } of containedRules) {
          usedRuleIndices.add(index);
          merged.push(rf);
        }
        continue;
      }
    }

    let matchedRule: { finding: PresentFinding; index: number } | null = null;

    for (let i = 0; i < ruleFindings.length; i++) {
      if (usedRuleIndices.has(i)) continue;
      if (findingsMatch(aiFinding, ruleFindings[i])) {
        matchedRule = { finding: ruleFindings[i], index: i };
        break;
      }
    }

    if (matchedRule) {
      usedRuleIndices.add(matchedRule.index);
      const ruleFinding = matchedRule.finding;
      const effectiveAi = applyNegationFlip(aiFinding, clauses);

      // Count disagreement if Groq's original label or wanted/exclusion polarity disagreed
      const aiWasDowngradedOrFlipped =
        rawLabel === "confirmed" &&
        (effectiveAi.label === "unclear" ||
          ruleFinding.label === "unclear" ||
          (shouldFlipToExclusion(rawCategory) &&
            rawCategory !== "exclusion" &&
            ruleFinding.category === "exclusion"));
      const rulesWereMoreConfident =
        rawLabel === "unclear" &&
        ruleFinding.label === "confirmed" &&
        ruleFinding.category !== "exclusion";

      if (aiWasDowngradedOrFlipped || rawLabel !== effectiveAi.label || rawCategory !== effectiveAi.category) {
        recordDisagreement(rawCategory, "aiMoreConfident");
      } else if (rulesWereMoreConfident) {
        recordDisagreement(rawCategory, "rulesMoreConfident");
      }

      if (effectiveAi.category === "exclusion" || ruleFinding.category === "exclusion") {
        merged.push(
          ruleFinding.category === "exclusion" ? ruleFinding : effectiveAi
        );
      } else if (effectiveAi.label === "unclear" || ruleFinding.label === "unclear") {
        // Less-certain label wins; prefer rule finding when it carries rich ambiguity noteIds/quotes
        if (
          ruleFinding.label === "unclear" &&
          (ruleFinding.noteIds?.length || ruleFinding.quotes?.length)
        ) {
          merged.push(ruleFinding);
        } else {
          const base = effectiveAi.label === "unclear" ? effectiveAi : ruleFinding;
          merged.push({ ...base, label: "unclear", value: undefined });
        }
      } else {
        // Both confirmed and compatible: preserve AI semantic normalization or fall back to deterministic value/role
        merged.push({
          ...effectiveAi,
          ...(effectiveAi.value ? {} : ruleFinding.value ? { value: ruleFinding.value } : {}),
          ...(effectiveAi.budgetRole
            ? {}
            : ruleFinding.budgetRole
              ? { budgetRole: ruleFinding.budgetRole }
              : {}),
        });
      }
    } else {
      const flipped = applyNegationFlip(aiFinding, clauses);
      const changedLocally =
        rawLabel !== flipped.label || rawCategory !== flipped.category;
      if (changedLocally) {
        recordDisagreement(rawCategory, "aiMoreConfident");
      }
      merged.push(flipped);
    }
  }

  for (let i = 0; i < ruleFindings.length; i++) {
    if (usedRuleIndices.has(i)) continue;
    const ruleFinding = ruleFindings[i];
    if (isHighPrecisionRuleAddition(ruleFinding)) {
      merged.push(ruleFinding);
    }
  }

  const ruleContribution = ruleFindings.filter(
    (rf, i) => !usedRuleIndices.has(i) && isHighPrecisionRuleAddition(rf)
  ).length;

  return {
    merged,
    disagreements,
    aiMoreConfident,
    rulesMoreConfident,
    disagreementsByCategory,
    ruleContribution,
  };
}

/**
 * Converts a raw AI JSON payload into a strictly Evidence-Guarded AnalyzeResult.
 * Runs deterministic rules in parallel and merges them: applies conflict detection,
 * N1–N4 number checks, and clause negation flipping across the merged set.
 */
export function buildAnalyzeResultFromAi(
  text: string,
  raw: RawAiResponse | unknown
): AnalyzeResult {
  const validated = validateRawAiResponse(raw);
  const detClassification = classifyText(text);
  const rulePresentFindings = detClassification.findings;
  const { domain, irrelevantCategories: detectedIrrelevantCategories } = detClassification;

  const clauses = segmentClauses(text);
const MUTUALLY_EXCLUSIVE_CATEGORIES = new Set<Category>([
  "scope",
  "deadline",
  "budget",
  "revisions",
  "technology",
  "hosting",
  "design",
  "content",
  "definition_of_done",
]);

  const takenSpans: Span[] = [];
  const aiCandidates: AnnotatedAiCandidate[] = [];
  const aiConflicts: ConflictFinding[] = [];
  const extraConflictedSpans: { category: Category; span: Span }[] = [];
  const validationDrops: { finding: Finding; reason: string }[] = [];

  let fIdx = 1;
  let cIdx = 1;
  let chkIdx = 1;

  // Step 1: Parse AI conflicts first so their spans take priority in OriginalPanel
  for (const rc of validated.conflicts) {
    const label = rc.label;
    const matchA = findBestVerbatimSpanNormalized(text, rc.quoteA, takenSpans);
    const matchB = findBestVerbatimSpanNormalized(text, rc.quoteB, [
      ...takenSpans,
      ...(matchA.span.start >= 0 ? [matchA.span] : []),
    ]);

    const qA = { span: matchA.span, text: matchA.verbatimQuote };
    const qB = { span: matchB.span, text: matchB.verbatimQuote };
    const ordered: [typeof qA, typeof qB] =
      matchA.span.start <= matchB.span.start ? [qA, qB] : [qB, qA];

    const id = label === "conflict" ? `c-${cIdx++}` : `chk-${chkIdx++}`;
    const conflict: ConflictFinding = {
      id,
      label: label === "conflict" ? "unclear" : "check",
      category: rc.category,
      quotes: ordered,
      reason: rc.reason,
      sourceIds: [`ai-src-${id}-a`, `ai-src-${id}-b`],
      conflictKind: label === "check" ? "tension" : "value",
    };

    if (label === "conflict" && rc.isCorrection) {
      conflict.noteIds = ["laterMayBeCorrection"];
    } else if (label === "check") {
      conflict.noteIds = ["singlePageMayNotFit"];
    }

    // Drop invalid AI conflicts immediately before they claim takenSpans,
    // suppress real findings, or enter conflictSources / conflictCategories.
    // For 3+ way value conflicts in mutually exclusive categories (e.g. tech stack,
    // scope, deadline, budget, hosting, revisions), capture the extra competing span
    // so it is downgraded to `unclear` instead of remaining `confirmed`.
    if (
      matchA.span.start < 0 ||
      matchA.span.end <= matchA.span.start ||
      matchB.span.start < 0 ||
      matchB.span.end <= matchB.span.start
    ) {
      if (
        label === "conflict" &&
        MUTUALLY_EXCLUSIVE_CATEGORIES.has(rc.category)
      ) {
        const rawA = findBestVerbatimSpanNormalized(text, rc.quoteA, []);
        const rawB = findBestVerbatimSpanNormalized(text, rc.quoteB, []);
        const rawBothValid =
          rawA.span.start >= 0 &&
          rawA.span.end > rawA.span.start &&
          rawB.span.start >= 0 &&
          rawB.span.end > rawB.span.start;
        if (rawBothValid) {
          const sharesSameCategoryConflict = aiConflicts.some(
            (existing) =>
              isContradictionFinding(existing) &&
              existing.category === rc.category &&
              existing.quotes.some(
                (q) =>
                  spansOverlap(q.span, rawA.span) ||
                  spansOverlap(q.span, rawB.span)
              )
          );
          if (sharesSameCategoryConflict) {
            if (matchA.span.start >= 0) {
              extraConflictedSpans.push({ category: rc.category, span: matchA.span });
            }
            if (matchB.span.start >= 0) {
              extraConflictedSpans.push({ category: rc.category, span: matchB.span });
            }
            continue;
          }
        }
      }
      validationDrops.push({
        finding: conflict,
        reason:
          matchA.span.start < 0
            ? `Unverified conflict quoteA: "${rc.quoteA}"`
            : `Unverified conflict quoteB: "${rc.quoteB}"`,
      });
      continue;
    }

    takenSpans.push(matchA.span);
    takenSpans.push(matchB.span);
    aiConflicts.push(conflict);
  }

  // Step 2: Parse AI single-quote findings with commitment mapping, hedge downgrades,
  // category-quote compatibility, and value grounding
  for (const rf of validated.findings) {
    const matched = findBestVerbatimSpanNormalized(text, rf.quote, takenSpans);
    const span = matched.span;
    const quote = matched.verbatimQuote;

    if (span.start >= 0) {
      const coveredByConflict = aiConflicts.some(
        (c) =>
          isContradictionFinding(c) &&
          c.quotes.some(
            (q) => span.start < q.span.end && q.span.start < span.end
          )
      );
      if (coveredByConflict) continue;
      takenSpans.push(span);
    } else {
      // If the quote failed only because a valid AI contradiction already claimed its span,
      // skip it cleanly instead of emitting a bogus [-1, -1) finding or false guard drop.
      const unclaimedMatch = findBestVerbatimSpanNormalized(text, rf.quote, []);
      if (unclaimedMatch.span.start >= 0) {
        const coveredByConflict = aiConflicts.some(
          (c) =>
            isContradictionFinding(c) &&
            c.quotes.some(
              (q) =>
                unclaimedMatch.span.start < q.span.end &&
                q.span.start < unclaimedMatch.span.end
            )
        );
        if (coveredByConflict) continue;
      }
    }

    const commitmentResolved = resolveCommitmentOutcome(
      rf.commitment,
      rf.label,
      rf.category,
      quote,
      rf.note,
      shouldFlipToExclusion
    );

    let label: "confirmed" | "unclear" = commitmentResolved.label;
    let category: Category = commitmentResolved.category;
    let note = commitmentResolved.note;
    let candidateValue = commitmentResolved.value ?? rf.value;

    if (label === "confirmed") {
      const downgradeReason = shouldDowngradeConfirmedToUnclear(
        text,
        span.start,
        span.end,
        category,
        clauses
      );
      if (downgradeReason) {
        label = "unclear";
        note = downgradeReason;
        candidateValue = undefined;
      }
    }

    // B.3 Category-quote compatibility check (skip if invalid span so guard drops it)
    if (span.start >= 0 && category !== "exclusion") {
      const compat = validateCategoryQuoteCompatibility(
        category,
        label,
        quote,
        note
      );
      if (compat.drop) {
        validationDrops.push({
          finding: {
            id: `f-drop-${validationDrops.length + 1}`,
            label,
            category,
            quote,
            start: span.start,
            end: span.end,
            note,
          },
          reason: compat.note,
        });
        continue;
      }
      category = compat.category;
      label = compat.label;
      note = compat.note;
      if (label !== "confirmed") {
        candidateValue = undefined;
      }
    }

    // B.4 Value grounding check (numbers, currencies, months must be grounded in quote)
    if (span.start >= 0 && label === "confirmed" && candidateValue) {
      const grounded = validateValueGrounding(label, quote, candidateValue);
      label = grounded.label;
      candidateValue = grounded.value;
      if (!grounded.grounded && grounded.reason) {
        note = grounded.reason;
      }
    }

    const finding: PresentFinding = {
      id: `f-${fIdx++}`,
      label,
      category,
      quote,
      start: span.start,
      end: span.end,
      note,
    };

    if (label === "confirmed" && typeof candidateValue === "string" && candidateValue.trim()) {
      finding.value = candidateValue.trim();
    }
    if (label === "confirmed" && rf.budgetRole) {
      finding.budgetRole = rf.budgetRole;
    }

    aiCandidates.push({
      finding,
      rawLabel: rf.label,
      rawCategory: rf.category,
    });
  }

  // Step 3: Merge AI + deterministic findings, apply N2/N3 ambiguity & overlap/dedupe cleanup
  const {
    merged: mergedPresent,
    disagreements,
    aiMoreConfident,
    rulesMoreConfident,
    disagreementsByCategory,
    ruleContribution,
  } = mergeFindings(aiCandidates, rulePresentFindings, clauses);

  const verifiedAiFindingCount = aiCandidates.filter(
    (c) => c.finding.start >= 0 && c.finding.end > c.finding.start
  ).length;
  const verifiedAiConflictCount = aiConflicts.filter(
    (c) => c.quotes[0].span.start >= 0 && c.quotes[1].span.start >= 0
  ).length;
  const aiContribution = verifiedAiFindingCount + verifiedAiConflictCount;

  const overlapResolved = resolveNonOverlappingPresent(mergedPresent);
  const numberChecked = applyNumberAmbiguityChecks(overlapResolved, text);
  const dedupedPresent = deduplicateConfirmed(numberChecked);

  // Re-index merged findings sequentially so every finding has a globally unique ID
  // (preventing ID collisions between AI candidates and deterministic rule candidates).
  const resolvedPresent: PresentFinding[] = dedupedPresent.map((f, idx) => ({
    ...f,
    id: `f-${idx + 1}`,
  }));

  // Step 4: Build Missing findings combining deterministic + AI settled exclusions
  const settledCategories = new Set<Category>(detClassification.settledCategories);
  for (const f of resolvedPresent) {
    if (f.label === "confirmed" && f.category === "exclusion") {
      const lower = (f.value ?? f.quote).toLowerCase();
      if (/(?:hosting|domain)/.test(lower)) settledCategories.add("hosting");
      if (/(?:revision)/.test(lower)) settledCategories.add("revisions");
      if (/(?:blog|login|shop|feature|form|booking|payment|cart|chat|gallery)/.test(lower)) {
        settledCategories.add("feature");
      }
    }
  }

  const conflictCategories = new Set<Category>(
    aiConflicts.map((c) => c.category)
  );
  const irrelevantCategories = new Set<Category>(
    validated.irrelevantCategories.filter(
      (cat) => !CORE_NEVER_IRRELEVANT.has(cat)
    )
  );

  const validPresentForMissing = resolvedPresent.filter(
    (f) => f.start >= 0 && f.end > f.start
  );
  const { missing, noDetailsFound } = buildMissingFindings(
    validPresentForMissing,
    settledCategories,
    conflictCategories,
    irrelevantCategories
  );

  // Step 5: Run deterministic conflict detection strictly over valid-span findings
  // so invalid [-1, -1) candidates can never form bogus conflicts that guard() drops
  // while restoring the valid side back into Confirmed.
  const invalidSpanPresent = resolvedPresent.filter(
    (f) => f.start < 0 || f.end <= f.start
  );
  const combinedBeforeConflicts: Finding[] = [...validPresentForMissing, ...missing];
  const { findings: withDetectedConflicts, conflictSources } = resolveUnclearAndConflicts(
    combinedBeforeConflicts,
    text
  );

  const detectedConflicts = withDetectedConflicts.filter(
    (f): f is ConflictFinding => isConflictOrCheckFinding(f)
  );
  const detectedContradictions = detectedConflicts.filter(isContradictionFinding);
  const nonOverlapAiConflicts = aiConflicts.filter((aiConf) => {
    if (detectedConflicts.some((dc) => conflictsOverlap(dc, aiConf))) {
      return false;
    }
    // Suppress AI tension ("check") cards whose quotes are already in a contradiction
    if (
      !isContradictionFinding(aiConf) &&
      detectedContradictions.some((dc) =>
        aiConf.quotes.some((qa) => dc.quotes.some((qd) => spansOverlap(qa.span, qd.span)))
      )
    ) {
      return false;
    }
    return true;
  });

  // Also suppress AI tension cards overlapping kept AI contradictions
  const keptAiContradictions = nonOverlapAiConflicts.filter((c) =>
    isContradictionFinding(c)
  );
  const filteredAiConflicts = nonOverlapAiConflicts.filter((aiConf) => {
    if (isContradictionFinding(aiConf)) return true;
    return !keptAiContradictions.some((kc) =>
      aiConf.quotes.some((qa) => kc.quotes.some((qk) => spansOverlap(qa.span, qk.span)))
    );
  });

  // Any PresentFinding already consumed into or overlapping a kept AI contradiction
  // must not remain Confirmed/present alongside it (nor double-highlight the conflict span).
  // Any non-consumed PresentFinding matched to a deduplicated AI value conflict quote
  // must also be downgraded to unclear if it was still Confirmed (3-way overlap safety).
  const droppedAiValueConflictQuotes = [
    ...extraConflictedSpans,
    ...aiConflicts
      .filter(
        (aiConf) =>
          isContradictionFinding(aiConf) &&
          aiConf.conflictKind === "value" &&
          !nonOverlapAiConflicts.includes(aiConf) &&
          !detectedContradictions.some(
            (dc) =>
              dc.conflictKind === "include_exclude" &&
              conflictCategoriesCompatible(dc, aiConf) &&
              aiConf.quotes.some((qa) => dc.quotes.some((qd) => spansOverlap(qa.span, qd.span)))
          )
      )
      .flatMap((aiConf) =>
        aiConf.quotes
          .filter((q) => q.span.start >= 0 && q.span.end > q.span.start)
          .map((q) => ({ category: aiConf.category, span: q.span }))
      ),
  ];

  const filteredWithDetectedConflicts = withDetectedConflicts
    .filter((f) => {
      if (f.label === "missing" || isConflictOrCheckFinding(f)) return true;
      if (keptAiContradictions.length === 0) return true;
      return !keptAiContradictions.some((aiConf) =>
        aiConf.quotes.some((q) => spansOverlap({ start: f.start, end: f.end }, q.span))
      );
    })
    .map((f) => {
      if (
        f.label === "confirmed" &&
        !isConflictOrCheckFinding(f) &&
        droppedAiValueConflictQuotes.some(
          (dq) =>
            dq.category === f.category &&
            spansOverlap({ start: f.start, end: f.end }, dq.span)
        )
      ) {
        return {
          ...f,
          label: "unclear" as const,
          value: undefined,
          note: "Additional conflicting figure stated; confirm with client",
        };
      }
      return f;
    });

  // Ensure conflict/check IDs remain unique across AI and deterministic detections.
  // Build a fresh conflictSources map keyed strictly by the NEW deterministic conflict IDs
  // so an AI conflict can NEVER collide with or inherit a deterministic conflict's sources
  // (and guard() can NEVER restore unrelated Confirmed findings at the front of the list).
  let mergedConflictIdx = 1;
  let mergedCheckIdx = 1;
  const aiConflictSet = new Set<ConflictFinding>(filteredAiConflicts);
  const remappedConflictSources = new Map<
    string,
    [PresentFinding, PresentFinding]
  >();
  const reindexedConflicts = [
    ...filteredAiConflicts,
    ...filteredWithDetectedConflicts.filter((f): f is ConflictFinding =>
      isConflictOrCheckFinding(f)
    ),
  ].map((c) => {
    const isTension = c.conflictKind === "tension" || c.label === "check";
    const nextId = isTension
      ? `chk-${mergedCheckIdx++}`
      : `c-${mergedConflictIdx++}`;
    if (!aiConflictSet.has(c) && conflictSources.has(c.id)) {
      remappedConflictSources.set(nextId, conflictSources.get(c.id)!);
    }
    return nextId === c.id ? c : { ...c, id: nextId };
  });

  // Final safety invariant: no PresentFinding may remain Confirmed if its span overlaps
  // ANY valid contradiction quote in reindexedConflicts.
  const allContradictions = reindexedConflicts.filter(isContradictionFinding);
  const remainingAfterConflicts = filteredWithDetectedConflicts
    .filter((f) => !isConflictOrCheckFinding(f))
    .filter((f) => {
      if (f.label !== "confirmed" || allContradictions.length === 0) return true;
      return !allContradictions.some((conf) =>
        conf.quotes.some((q) => spansOverlap({ start: f.start, end: f.end }, q.span))
      );
    });

  const finalFindings: Finding[] = [
    ...reindexedConflicts,
    ...remainingAfterConflicts,
    ...invalidSpanPresent,
  ];

  // Step 6: Evidence Guard + residual unmatched audit + summary + counts + hybrid metadata
  const preGuardCheck = guard(text, finalFindings, remappedConflictSources);
  const residualCandidates = findResidualUnmatchedClauses(text, preGuardCheck.valid);
  const guardResult = guard(
    text,
    finalFindings,
    remappedConflictSources,
    residualCandidates
  );
  if (validationDrops.length > 0) {
    guardResult.dropped.push(...validationDrops);
  }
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
    mode: "ai",
    domain,
    irrelevantCategories: detectedIrrelevantCategories,
    ...(languageNotice ? { languageNotice: true } : {}),
    meta: {
      mode: "ai",
      engineDisagreements: disagreements,
      aiMoreConfident,
      rulesMoreConfident,
      disagreementsByCategory,
      aiContribution,
      ruleContribution,
    },
  };
}
