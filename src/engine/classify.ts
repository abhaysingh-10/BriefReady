import { extractAllCandidates, type RawCandidate } from "./extractors";
import { findHedgesInClause } from "./lexicons";
import { segmentClauses, type Clause } from "./segment";
import type { Category, PresentFinding } from "./types";

const CATEGORY_PRIORITY: Record<Category, number> = {
  exclusion: 12,
  deadline: 11,
  budget: 10,
  scope: 9,
  content: 8,
  revisions: 7,
  definition_of_done: 6,
  hosting: 5,
  technology: 4,
  feature: 3,
  deliverable: 2,
  design: 1,
};

const NEGATION_IN_CLAUSE_RE =
  /\b(?:don't\s+need|do\s+not\s+need|don't\s+want|do\s+not\s+want|without|except(?:\s+for)?|no|not)\s+/gi;

const NON_EXCLUSION_NEGATIONS_RE =
  /^(?:sure|really|yet|urgent|rush|hurry|problem|worries|necessary|necessarily)\b/i;

function findContainingClause(clauses: Clause[], start: number, end: number): Clause | null {
  for (const c of clauses) {
    if (start >= c.start && end <= c.end) {
      return c;
    }
  }
  for (const c of clauses) {
    if (start >= c.start && start < c.end) {
      return c;
    }
  }
  return null;
}

function hasActiveNegationBefore(clauseText: string, localStart: number): boolean {
  // Check from the start of the clause, or after a positive restart like ", we want"
  const prefix = clauseText.slice(0, localStart);
  const restartMatch = /,\s*(?:we|i|you|just|only|please)\b[^,]*$/i.exec(prefix);
  const effectivePrefix = restartMatch
    ? prefix.slice(restartMatch.index + 1)
    : prefix;

  NEGATION_IN_CLAUSE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = NEGATION_IN_CLAUSE_RE.exec(effectivePrefix)) !== null) {
    const after = effectivePrefix.slice(m.index + m[0].length);
    if (NON_EXCLUSION_NEGATIONS_RE.test(after)) {
      continue;
    }
    return true;
  }
  return false;
}

function shouldFlipToExclusion(category: Category): boolean {
  return (
    category === "feature" ||
    category === "deliverable" ||
    category === "hosting" ||
    category === "revisions"
  );
}

/**
 * Resolves overlapping candidates:
 * 1. Keep the longer span.
 * 2. On an equal-length tie, keep the more cautious label (unclear > confirmed).
 * 3. On a tie in both length and label, keep higher category priority.
 */
export function resolveOverlaps(candidates: RawCandidate[]): RawCandidate[] {
  const sorted = [...candidates].sort((a, b) => {
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    if (a.label !== b.label) return a.label === "unclear" ? -1 : 1;
    return CATEGORY_PRIORITY[b.category] - CATEGORY_PRIORITY[a.category];
  });

  const kept: RawCandidate[] = [];
  for (const cand of sorted) {
    if (cand.start >= cand.end) continue;
    const overlaps = kept.some((k) => cand.start < k.end && k.start < cand.end);
    if (!overlaps) {
      kept.push(cand);
    }
  }

  return kept.sort((a, b) => a.start - b.start);
}

export type ClassifyOutput = {
  findings: PresentFinding[];
  settledCategories: Set<Category>;
};

/**
 * Runs deterministic extraction, clause-level negation & hedge classification,
 * and overlap resolution on the raw input string.
 */
export function classifyText(text: string): ClassifyOutput {
  const clauses = segmentClauses(text);
  const raw = extractAllCandidates(text);

  const classified: RawCandidate[] = raw.map((cand) => {
    const clause = findContainingClause(clauses, cand.start, cand.end);
    if (!clause) return cand;

    let updated: RawCandidate = { ...cand };

    // 1. Clause-level negation safety: a negated feature/deliverable is NEVER Confirmed as wanted.
    if (
      updated.category !== "exclusion" &&
      shouldFlipToExclusion(updated.category) &&
      hasActiveNegationBefore(clause.text, updated.start - clause.start)
    ) {
      const origCategory = updated.category;
      const rawName = text.slice(updated.start, updated.end).trim();
      updated = {
        label: "confirmed",
        category: "exclusion",
        start: updated.start,
        end: updated.end,
        value: `No ${rawName.toLowerCase()}`,
        note: `Negated in clause: ${rawName}`,
        excludesCategory: origCategory,
      };
    }

    // 2. Clause-level hedge downgrade: any Confirmed candidate affected by a hedge becomes Unclear.
    if (updated.label === "confirmed") {
      const hedges = findHedgesInClause(clause.text);
      const localStart = updated.start - clause.start;
      const localEnd = updated.end - clause.start;

      const applicableHedges = hedges.filter((h) => {
        if (h.scope === "clause") return true;
        // "adjacent" hedges (about, around, roughly, approximately, or so, -ish)
        // apply when adjacent before or after the candidate (or overlapping it, e.g. "5ish").
        const beforeGap = clause.text.slice(h.end, localStart);
        const afterGap = clause.text.slice(localEnd, h.start);
        const overlaps = h.start < localEnd && localStart < h.end;
        const adjacentBefore =
          h.end <= localStart && /^\s*(?:a\s+|an\s+|the\s+|to\s+|of\s+|at\s+)?$/i.test(beforeGap);
        const adjacentAfter =
          h.start >= localEnd && /^\s*(?:or\s+so|-?ish)?\s*$/i.test(afterGap);
        return overlaps || adjacentBefore || adjacentAfter;
      });

      if (applicableHedges.length > 0) {
        // DECISION: When a hedge immediately precedes the candidate (e.g. "about 5 pages",
        // "maybe a contact form"), expand start to include the hedge trigger so the highlight
        // shows why the phrase is unclear. Trailing "or so" / "-ish" also expands end.
        let expandedStart = updated.start;
        let expandedEnd = updated.end;
        let chosenHedge = applicableHedges[0];

        for (const h of applicableHedges) {
          const betweenBefore = clause.text.slice(h.end, localStart);
          if (h.end <= localStart && /^\s*(?:a\s+|an\s+|the\s+)?$/i.test(betweenBefore)) {
            expandedStart = clause.start + h.start;
            chosenHedge = h;
            break;
          }
          const betweenAfter = clause.text.slice(localEnd, h.start);
          if (h.start >= localEnd && /^\s*$/.test(betweenAfter) && /^(?:or so|ish)$/i.test(h.phrase)) {
            expandedEnd = clause.start + h.end;
            chosenHedge = h;
            break;
          }
        }

        updated = {
          label: "unclear",
          category: updated.category,
          start: expandedStart,
          end: expandedEnd,
          note: `Hedged by "${chosenHedge.phrase}"`,
          excludesCategory: undefined,
        };
      }
    }

    return updated;
  });

  const resolved = resolveOverlaps(classified);
  const settledCategories = new Set<Category>();

  const findings: PresentFinding[] = resolved.map((cand, idx) => {
    if (cand.label === "confirmed" && cand.category === "exclusion" && cand.excludesCategory) {
      settledCategories.add(cand.excludesCategory);
    }

    const base: PresentFinding = {
      id: `f-${idx + 1}`,
      label: cand.label,
      category: cand.category,
      quote: text.slice(cand.start, cand.end),
      start: cand.start,
      end: cand.end,
      note: cand.note,
    };

    if (cand.label === "confirmed" && cand.value) {
      base.value = cand.value;
    }

    return base;
  });

  return { findings, settledCategories };
}
