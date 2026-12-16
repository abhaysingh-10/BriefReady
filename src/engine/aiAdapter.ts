import { computeCounts } from "./analyze";
import { guard } from "./guard";
import { hasNonEnglishNotice } from "./language";
import { VAGUE_LEXICON, findHedgesInClause } from "./lexicons";
import { buildMissingFindings } from "./requiredDecisions";
import { buildProjectSummary } from "./summary";
import { segmentClauses } from "./segment";
import type {
  AnalyzeResult,
  Category,
  ConflictFinding,
  Finding,
  PresentFinding,
  Span,
} from "./types";

export type RawAiFinding = {
  label: "confirmed" | "unclear";
  category: Category;
  quote: string;
  value?: string;
  note: string;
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

const VALID_CATEGORIES = new Set<Category>([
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
]);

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

function findBestVerbatimSpan(
  text: string,
  quote: string,
  takenSpans: Span[]
): Span {
  if (!quote || quote.trim().length === 0) {
    return { start: -1, end: -1 };
  }

  let searchFrom = 0;
  let firstMatch: Span | null = null;

  while (searchFrom <= text.length - quote.length) {
    const idx = text.indexOf(quote, searchFrom);
    if (idx === -1) break;
    const candidate = { start: idx, end: idx + quote.length };
    if (!firstMatch) firstMatch = candidate;

    const overlapsTaken = takenSpans.some(
      (s) => candidate.start < s.end && s.start < candidate.end
    );
    if (!overlapsTaken) {
      return candidate;
    }
    searchFrom = idx + 1;
  }

  return firstMatch ?? { start: -1, end: -1 };
}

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
    if (h.scope === "clause") {
      return `Hedged by "${h.phrase}"`;
    }
    const beforeGap = clause.text.slice(h.end, localStart);
    const afterGap = clause.text.slice(localEnd, h.start);
    const overlaps = h.start < localEnd && localStart < h.end;
    const adjacentBefore =
      h.end <= localStart &&
      /^\s*(?:a\s+|an\s+|the\s+|to\s+|of\s+|at\s+)?$/i.test(beforeGap);
    const adjacentAfter =
      h.start >= localEnd && /^\s*(?:or\s+so|-?ish)?\s*$/i.test(afterGap);
    if (overlaps || adjacentBefore || adjacentAfter) {
      return `Hedged by "${h.phrase}"`;
    }
  }

  return null;
}

function resolveNonOverlappingPresent(
  findings: PresentFinding[]
): PresentFinding[] {
  const invalidSpans = findings.filter((f) => f.start < 0 || f.end <= f.start);
  const validSpans = findings
    .filter((f) => f.start >= 0 && f.end > f.start)
    .sort((a, b) => {
      const lenDiff = b.end - b.start - (a.end - a.start);
      if (lenDiff !== 0) return lenDiff;
      if (a.label !== b.label) return a.label === "unclear" ? -1 : 1;
      return a.start - b.start;
    });

  const kept: PresentFinding[] = [];
  for (const cand of validSpans) {
    const overlaps = kept.some((k) => cand.start < k.end && k.start < cand.end);
    if (!overlaps) kept.push(cand);
  }

  kept.sort((a, b) => a.start - b.start);
  return [...kept, ...invalidSpans];
}

/**
 * Converts a raw AI JSON payload into a strictly Evidence-Guarded AnalyzeResult.
 * Resolves exact character offsets on the original `text`, enforces deterministic
 * hedge/vague safety rules, drops any non-verbatim AI quotes via `guard()`, and
 * ensures Brief safety is never compromised.
 */
export function buildAnalyzeResultFromAi(
  text: string,
  raw: RawAiResponse
): AnalyzeResult {
  const clauses = segmentClauses(text);
  const takenSpans: Span[] = [];
  const presentCandidates: PresentFinding[] = [];
  const conflicts: ConflictFinding[] = [];

  let fIdx = 1;
  let cIdx = 1;
  let chkIdx = 1;

  // 1. Resolve conflicts first so their spans take priority in OriginalPanel
  for (const rc of raw.conflicts ?? []) {
    if (!rc || !VALID_CATEGORIES.has(rc.category)) continue;
    const label = rc.label === "check" ? "check" : "conflict";
    const spanA = findBestVerbatimSpan(text, rc.quoteA, takenSpans);
    const spanB = findBestVerbatimSpan(text, rc.quoteB, [
      ...takenSpans,
      ...(spanA.start >= 0 ? [spanA] : []),
    ]);

    const qA = { span: spanA, text: rc.quoteA ?? "" };
    const qB = { span: spanB, text: rc.quoteB ?? "" };
    const ordered: [typeof qA, typeof qB] =
      spanA.start <= spanB.start ? [qA, qB] : [qB, qA];

    if (spanA.start >= 0) takenSpans.push(spanA);
    if (spanB.start >= 0) takenSpans.push(spanB);

    const id = label === "conflict" ? `c-${cIdx++}` : `chk-${chkIdx++}`;
    const conflict: ConflictFinding = {
      id,
      label,
      category: rc.category,
      quotes: ordered,
      reason:
        typeof rc.reason === "string" && rc.reason.trim().length > 0
          ? rc.reason.trim()
          : "Conflicting statements in request.",
      sourceIds: [`ai-src-${id}-a`, `ai-src-${id}-b`],
      conflictKind: label === "check" ? "tension" : "value",
    };

    if (label === "conflict" && rc.isCorrection) {
      conflict.noteIds = ["laterMayBeCorrection"];
    } else if (label === "check") {
      conflict.noteIds = ["singlePageMayNotFit"];
    }

    conflicts.push(conflict);
  }

  // 2. Resolve single-quote findings with deterministic hedge/vague safety downgrades
  for (const rf of raw.findings ?? []) {
    if (!rf || !VALID_CATEGORIES.has(rf.category)) continue;
    if (rf.label !== "confirmed" && rf.label !== "unclear") continue;

    const quote = typeof rf.quote === "string" ? rf.quote : "";
    const span = findBestVerbatimSpan(text, quote, takenSpans);
    if (span.start >= 0) {
      // Skip if a Conflict already covers this exact span
      const coveredByConflict = conflicts.some(
        (c) =>
          c.label === "conflict" &&
          c.quotes.some(
            (q) => span.start < q.span.end && q.span.start < span.end
          )
      );
      if (coveredByConflict) continue;
      takenSpans.push(span);
    }

    let label: "confirmed" | "unclear" = rf.label;
    let note =
      typeof rf.note === "string" && rf.note.trim().length > 0
        ? rf.note.trim()
        : label === "confirmed"
          ? "Explicitly stated"
          : "Needs clarification";

    if (label === "confirmed") {
      const downgradeReason = shouldDowngradeConfirmedToUnclear(
        text,
        span.start,
        span.end,
        rf.category,
        clauses
      );
      if (downgradeReason) {
        label = "unclear";
        note = downgradeReason;
      }
    }

    const finding: PresentFinding = {
      id: `f-${fIdx++}`,
      label,
      category: rf.category,
      quote,
      start: span.start,
      end: span.end,
      note,
    };

    if (label === "confirmed" && typeof rf.value === "string" && rf.value.trim()) {
      finding.value = rf.value.trim();
    }
    if (typeof rf.budgetRole === "string" && rf.budgetRole.trim()) {
      finding.budgetRole = rf.budgetRole.trim();
    }

    presentCandidates.push(finding);
  }

  const resolvedPresent = resolveNonOverlappingPresent(presentCandidates);

  // Build settled categories from Confirmed exclusions
  const settledCategories = new Set<Category>();
  for (const f of resolvedPresent) {
    if (f.label === "confirmed" && f.category === "exclusion") {
      const lower = (f.value ?? f.quote).toLowerCase();
      if (/(?:hosting|domain)/.test(lower)) settledCategories.add("hosting");
      if (/(?:revision)/.test(lower)) settledCategories.add("revisions");
      if (/(?:blog|login|shop|feature)/.test(lower)) {
        settledCategories.add("feature");
      }
    }
  }

  const conflictCategories = new Set<Category>(
    conflicts.map((c) => c.category)
  );
  const irrelevantCategories = new Set<Category>(
    (raw.irrelevantCategories ?? []).filter(
      (cat) => VALID_CATEGORIES.has(cat) && !CORE_NEVER_IRRELEVANT.has(cat)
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

  const combined: Finding[] = [...conflicts, ...resolvedPresent, ...missing];
  const guardResult = guard(text, combined);

  const quotedCount = guardResult.valid.filter((f) => f.label !== "missing").length;
  const languageNotice = hasNonEnglishNotice(text, quotedCount);
  const summary = buildProjectSummary(guardResult.valid);

  return {
    findings: guardResult.valid,
    guard: guardResult,
    noDetailsFound,
    counts: computeCounts(guardResult.valid, guardResult.dropped),
    summary,
    mode: "ai",
    ...(languageNotice ? { languageNotice: true } : {}),
  };
}
