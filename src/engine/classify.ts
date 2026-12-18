import { extractAllCandidates, type RawCandidate } from "./extractors";
import {
  BUDGET_RANGE_PREFIX_RE,
  BUDGET_RATE_SUFFIX_RE,
  BUDGET_ROLE_PATTERNS,
  findHedgesInClause,
} from "./lexicons";
import { applyNumberAmbiguityChecks } from "./numbers";
import { maskNonProjectText } from "./preprocess";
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
  /\b(?:don't\s+need|do\s+not\s+need|don't\s+want|do\s+not\s+want|won't\s+need|will\s+not\s+need|no\s+need\s+for|leave\s+out|forget|without|except(?:\s+for)?|skip|exclude|bina|no|not)\s+|(?<=^|[\s,।])बिना\s+/giu;

const NON_EXCLUSION_NEGATIONS_RE =
  /^(?:sure|really|yet|urgent|rush|hurry|problem|worries|necessary|necessarily|more\s+than|less\s+than|later\s+than|need\s+to\s+worry|only)\b/i;

const POSTFIX_NEGATION_AFTER_RE =
  /^\s*(?:(?:is\s+|are\s+)?(?:not\s+(?:required|needed)|out\s+of\s+scope)\b|nahi(?:n)?\s+chahiye\b|(?:ki\s+)?zaroorat\s+nahi\b|(?:zaroor|zaroori|jaruri)\s+nahi\b|नहीं\s+चाहिए|ज़रूरत\s+नहीं|जरूरी\s+नहीं)/iu;

const SKIP_NON_EXCLUSION_AFTER_RE = /^(?:ahead|back|to|through|past|over)\b/i;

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

const NEGATION_SCOPE_HARD_STOP_RE = /[;\r\n!?]|\bbut\b/i;

const NEGATION_SCOPE_PREPOSITION_START_RE =
  /^(?:by|on|with|using|in|for|at|from|via|before|after|until|within|about|around|during|since|under|over)\b/i;

const NEGATION_SCOPE_BREAKER_RE =
  /\b(?:need|want|use|using|add|include|have|build|make|create|get|keep|discuss|send|provide|also|plus|will|can|should|would|must|may|might|we|i|you|they|he|she|it|client|then|next)\b/i;

const NEGATION_SCOPE_MONTH_OR_DATE_RE =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow)\b/i;

function isWithinBoundedNegationScope(between: string): boolean {
  if (!between.trim()) return true;
  if (NEGATION_SCOPE_HARD_STOP_RE.test(between)) return false;

  // Scope continues only across comma/or/nor/and-separated short noun phrases (<= 3 content words),
  // stopping at prepositions, dates, digits/currency, or verbs/clause restarts.
  const segments = between
    .trim()
    .split(/\s*(?:,\s*(?:or|nor|and)\b|,|\b(?:or|nor|and)\b)\s*/i);

  for (const rawSeg of segments) {
    const seg = rawSeg.trim();
    if (!seg) continue;
    if (/\d|[₹$€£]/.test(seg)) return false;
    if (NEGATION_SCOPE_MONTH_OR_DATE_RE.test(seg)) return false;
    if (NEGATION_SCOPE_PREPOSITION_START_RE.test(seg)) return false;
    if (NEGATION_SCOPE_BREAKER_RE.test(seg)) return false;

    const words = seg.split(/\s+/).filter(Boolean);
    const contentWords =
      words.length > 0 && /^(?:a|an|the|any)$/i.test(words[0])
        ? words.slice(1)
        : words;
    if (contentWords.length > 3) return false;
  }

  return true;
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
    if (/^skip\b/i.test(m[0]) && SKIP_NON_EXCLUSION_AFTER_RE.test(after)) {
      continue;
    }
    if (isWithinBoundedNegationScope(after)) {
      return true;
    }
  }
  return false;
}

export function hasClauseNegationAt(
  clauses: Clause[],
  start: number,
  end: number,
  category: Category
): boolean {
  if (category === "exclusion" || !shouldFlipToExclusion(category)) return false;
  const clause = findContainingClause(clauses, start, end);
  if (!clause) return false;
  if (hasActiveNegationBefore(clause.text, start - clause.start)) return true;
  const suffix = clause.text.slice(end - clause.start);
  return POSTFIX_NEGATION_AFTER_RE.test(suffix);
}

export function shouldFlipToExclusion(category: Category): boolean {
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
export function resolveOverlaps<
  T extends {
    label: "confirmed" | "unclear";
    category: Category;
    start: number;
    end: number;
  },
>(candidates: T[]): T[] {
  const sorted = [...candidates].sort((a, b) => {
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    if (a.label !== b.label) return a.label === "unclear" ? -1 : 1;
    return CATEGORY_PRIORITY[b.category] - CATEGORY_PRIORITY[a.category];
  });

  const kept: T[] = [];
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

const MONTH_MAP: Record<string, number> = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sept: 9, sep: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

export function normalizeConfirmedDedupeKey(cand: {
  label: "confirmed" | "unclear";
  category: Category;
  value?: string;
  budgetRole?: string;
}): string | null {
  if (cand.label !== "confirmed" || !cand.value) return null;
  const val = cand.value.trim();

  if (cand.category === "deadline") {
    const dm = /^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/i.exec(val);
    if (dm && MONTH_MAP[dm[2].toLowerCase()]) {
      return `deadline:${MONTH_MAP[dm[2].toLowerCase()]}-${Number(dm[1])}-${dm[3] ?? ""}`;
    }
    const md = /^([a-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?$/i.exec(val);
    if (md && MONTH_MAP[md[1].toLowerCase()]) {
      return `deadline:${MONTH_MAP[md[1].toLowerCase()]}-${Number(md[2])}-${md[3] ?? ""}`;
    }
    return `deadline:${val.toLowerCase()}`;
  }

  if (cand.category === "budget") {
    const rolePrefix = cand.budgetRole ? `${cand.budgetRole.toLowerCase()}:` : "";
    return `budget:${rolePrefix}${val.toLowerCase().replace(/[\s,]+/g, "")}`;
  }

  if (cand.category === "scope") {
    return `scope:${val.toLowerCase()}`;
  }

  return null;
}

function applyBudgetRolesAndRanges(
  candidates: RawCandidate[],
  clauses: Clause[],
  text: string
): RawCandidate[] {
  const result = candidates.map((c) => ({ ...c }));

  // Tag role words (deposit, advance, retainer, total, etc.) on Confirmed budgets
  let lastBudgetEndInClause = -1;
  let lastClauseStart = -1;

  for (const cand of result) {
    if (cand.category !== "budget" || cand.label !== "confirmed") continue;
    const clause = findContainingClause(clauses, cand.start, cand.end);
    const clauseStart = clause ? clause.start : 0;
    if (clauseStart !== lastClauseStart) {
      lastClauseStart = clauseStart;
      lastBudgetEndInClause = -1;
    }

    const searchFrom = Math.max(clauseStart, lastBudgetEndInClause, cand.start - 32);
    const prefix = text.slice(searchFrom, cand.start);
    lastBudgetEndInClause = cand.end;

    let matchedRate = false;
    const suffix = text.slice(cand.end, Math.min(clause ? clause.end : text.length, cand.end + 18));
    const rateMatch = BUDGET_RATE_SUFFIX_RE.exec(suffix);
    if (rateMatch) {
      cand.budgetRole = "Rate";
      cand.end = cand.end + rateMatch[0].length;
      cand.value = text.slice(cand.start, cand.end).replace(/\s+/g, " ").trim();
      cand.note = "Per-unit or hourly rate stated";
      matchedRate = true;
    }

    if (!matchedRate && !cand.budgetRole) {
      for (const { pattern, role } of BUDGET_ROLE_PATTERNS) {
        if (pattern.test(prefix)) {
          cand.budgetRole = role;
          const base = (cand.value ?? text.slice(cand.start, cand.end)).trim();
          cand.value = `${role} ${base}`;
          break;
        }
      }
    }
  }

  // Handle cross-clause / prefix range wording ("Budget is ₹45,000. We can go up to ₹80,000.")
  const budgetIndices = result
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => c.category === "budget" && c.label === "confirmed");

  const toDrop = new Set<number>();

  for (let i = 0; i < budgetIndices.length; i++) {
    const { c: curr, idx: currIdx } = budgetIndices[i];
    if (toDrop.has(currIdx)) continue;
    const clause = findContainingClause(clauses, curr.start, curr.end);
    const clauseStart = clause ? clause.start : 0;
    const prefix = text.slice(Math.max(clauseStart, curr.start - 28), curr.start);

    if (!BUDGET_RANGE_PREFIX_RE.test(prefix)) continue;

    curr.label = "unclear";
    curr.value = undefined;
    curr.budgetRole = undefined;
    curr.note = "Budget range given; exact figure is unclear";
    curr.noteIds = ["budgetRange"];

    if (i > 0) {
      const { c: prev, idx: prevIdx } = budgetIndices[i - 1];
      if (!toDrop.has(prevIdx) && !prev.budgetRole && prev.label === "confirmed") {
        const hasBetween = result.some(
          (other, oIdx) =>
            oIdx !== prevIdx &&
            oIdx !== currIdx &&
            !toDrop.has(oIdx) &&
            other.start >= prev.end &&
            other.end <= curr.start
        );

        if (!hasBetween && curr.end - prev.start <= 80) {
          prev.label = "unclear";
          prev.end = curr.end;
          prev.value = undefined;
          prev.note = "Budget range given; exact figure is unclear";
          prev.noteIds = ["budgetRange"];
          toDrop.add(currIdx);
        } else {
          prev.label = "unclear";
          prev.value = undefined;
          prev.note = "Budget range given; exact figure is unclear";
          prev.noteIds = ["budgetRange"];
        }
      }
    }
  }

  return result.filter((_, idx) => !toDrop.has(idx));
}

export function deduplicateConfirmed<
  T extends {
    label: "confirmed" | "unclear";
    category: Category;
    value?: string;
    budgetRole?: string;
  },
>(candidates: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const cand of candidates) {
    const key = normalizeConfirmedDedupeKey(cand);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(cand);
  }
  return out;
}

/**
 * Runs deterministic extraction, clause-level negation & hedge classification,
 * and overlap resolution on the raw input string.
 */
export function classifyText(text: string): ClassifyOutput {
  const maskedText = maskNonProjectText(text);
  const clauses = segmentClauses(maskedText);
  const raw = extractAllCandidates(maskedText);

  const classified: RawCandidate[] = raw.map((cand) => {
    const clause = findContainingClause(clauses, cand.start, cand.end);
    if (!clause) return cand;

    let updated: RawCandidate = { ...cand };

    // 1. Clause-level negation safety: a negated feature/deliverable is NEVER Confirmed as wanted.
    if (
      updated.category !== "exclusion" &&
      shouldFlipToExclusion(updated.category) &&
      hasClauseNegationAt(clauses, updated.start, updated.end, updated.category)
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
  const withBudgetRolesAndRanges = applyBudgetRolesAndRanges(resolved, clauses, text);
  const withNumberAmbiguity = applyNumberAmbiguityChecks(withBudgetRolesAndRanges, text);
  const deduped = deduplicateConfirmed(withNumberAmbiguity);
  const settledCategories = new Set<Category>();

  const findings: PresentFinding[] = deduped.map((cand, idx) => {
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

    if (cand.quotes && cand.quotes.length > 0) {
      base.quotes = cand.quotes;
    }
    if (cand.label === "confirmed" && cand.value) {
      base.value = cand.value;
    }
    if (cand.noteIds && cand.noteIds.length > 0) {
      base.noteIds = cand.noteIds;
    }
    if (cand.budgetRole) {
      base.budgetRole = cand.budgetRole;
    }

    return base;
  });

  return { findings, settledCategories };
}
