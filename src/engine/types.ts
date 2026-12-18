export type Label = "confirmed" | "unclear" | "missing" | "check";

export type Span = {
  start: number;
  end: number;
};

export type Quote = {
  span: Span;
  text: string;
};

export type NoteId =
  | "laterMayBeCorrection"
  | "budgetRange"
  | "currencyOrMagnitudeMissing"
  | "singlePageMayNotFit"
  | "sharedFigure";

export type Category =
  | "deliverable"
  | "scope"
  | "feature"
  | "deadline"
  | "budget"
  | "content"
  | "design"
  | "technology"
  | "hosting"
  | "revisions"
  | "definition_of_done"
  | "exclusion";

export type PresentFinding = {
  id: string;
  label: "confirmed" | "unclear";
  category: Category;
  quote: string; // exact substring of the input
  start: number; // char offset, inclusive
  end: number; // char offset, exclusive
  quotes?: Quote[];
  value?: string; // normalised value, e.g. "5 pages" (confirmed only)
  note: string; // short human explanation, e.g. "Vague style term"
  noteIds?: NoteId[];
  budgetRole?: string;
};

export type MissingFinding = {
  id: string;
  label: "missing";
  category: Category;
  note: string; // e.g. "No deadline stated"
};

export type ConflictFinding = {
  id: string;
  label: "unclear" | "check";
  category: Category;
  quotes: [Quote, Quote]; // ordered chronologically by span.start
  reason: string;
  noteIds?: NoteId[];
  sourceIds: [string, string];
  conflictKind?: "value" | "include_exclude" | "tension";
};

export type Finding = PresentFinding | MissingFinding | ConflictFinding;

export function isConflictOrCheckFinding(f: Finding): f is ConflictFinding {
  return "quotes" in f && Array.isArray(f.quotes) && "reason" in f && "sourceIds" in f;
}

export function isContradictionFinding(
  f: Finding
): f is ConflictFinding & { label: "unclear" } {
  return (
    isConflictOrCheckFinding(f) &&
    f.label === "unclear" &&
    (f.conflictKind === "value" ||
      f.conflictKind === "include_exclude" ||
      f.conflictKind !== "tension")
  );
}

export function isPresentFinding(f: Finding): f is PresentFinding {
  return (f.label === "confirmed" || f.label === "unclear") && !isConflictOrCheckFinding(f);
}

export type UnmatchedClause = {
  start: number;
  end: number;
  quote: string;
};

export type GuardResult = {
  valid: Finding[];
  dropped: { finding: Finding; reason: string }[];
  validUnmatchedClauses?: UnmatchedClause[];
};

export type AnalyzeCounts = {
  confirmed: number;
  unclear: number; // includes "check" findings
  missing: number;
  conflict: number;
  quotesVerified: number;
  totalQuotesChecked: number;
};

export type SummaryClause = {
  text: string;
  category: Category;
  sourceFindingIds: string[];
};

export type ProjectSummary = {
  text: string;
  clauses: SummaryClause[];
  hasConfirmed: boolean;
  unresolvedCount: number;
  conflictCount: number;
};

export type FallbackReason =
  | "timeout"
  | "http_error"
  | "rate_limited"
  | "no_key"
  | "no_verified_quotes";

export type AnalyzeMeta = {
  mode?: "deterministic" | "ai";
  fallbackReason?: FallbackReason;
  engineDisagreements?: number;
  aiMoreConfident?: number;
  rulesMoreConfident?: number;
  disagreementsByCategory?: Partial<
    Record<Category, { aiMoreConfident: number; rulesMoreConfident: number }>
  >;
  aiContribution?: number;
  ruleContribution?: number;
};

export type AnalyzeResult = {
  findings: Finding[];
  guard: GuardResult;
  noDetailsFound: boolean;
  counts?: AnalyzeCounts;
  summary?: ProjectSummary;
  unmatchedClauses?: UnmatchedClause[];
  mode?: "deterministic" | "ai";
  fallbackReason?: string;
  languageNotice?: boolean;
  meta?: AnalyzeMeta;
};

export type Question = {
  id: string;
  category: Category;
  text: string;
  priority: "first" | "next" | "later";
  triggeredBy: string; // Finding id
  kind?: "conflict" | "check";
};

export type BriefFieldKey =
  | "deliverable"
  | "scope"
  | "feature"
  | "deadline"
  | "budget"
  | "content"
  | "design"
  | "technology"
  | "hosting"
  | "revisions"
  | "definition_of_done"
  | "exclusion";

export type BriefField = {
  key: BriefFieldKey;
  label: string;
  value: string;
  isConfirmed: boolean;
  unclearHints?: string[];
  conflictNote?: string;
};

export type ChecklistItem = {
  id: string;
  text: string;
  checked: boolean;
  isConfirmed: boolean;
  category?: Category;
};
