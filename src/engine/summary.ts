import { REQUIRED_DECISION_CATEGORIES } from "./requiredDecisions";
import type {
  Category,
  Finding,
  PresentFinding,
  ProjectSummary,
  SummaryClause,
} from "./types";

function deduplicateOrdered(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const trimmed = val.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

/**
 * Formats a list of confirmed values into natural English:
 * 1 -> "A", 2 -> "A and B", 3+ -> "A, B and C".
 */
export function formatConfirmedList(values: string[]): string {
  const unique = deduplicateOrdered(values);
  if (unique.length === 0) return "";
  if (unique.length === 1) return unique[0];
  if (unique.length === 2) return `${unique[0]} and ${unique[1]}`;
  return `${unique.slice(0, -1).join(", ")} and ${unique[unique.length - 1]}`;
}

/**
 * Formats Confirmed budget findings, preserving roles cleanly
 * (e.g. "Deposit ₹10,000; total ₹50,000").
 */
export function formatRoleAwareBudgets(budgetFindings: PresentFinding[]): string {
  const confirmed = budgetFindings.filter(
    (f) => f.label === "confirmed" && f.category === "budget"
  );
  if (confirmed.length === 0) return "";

  const hasAnyRole = confirmed.some((f) => Boolean(f.budgetRole));
  if (!hasAnyRole) {
    return formatConfirmedList(confirmed.map((f) => f.value ?? f.quote));
  }

  const parts = deduplicateOrdered(
    confirmed.map((f) => f.value ?? f.quote)
  );
  if (parts.length <= 1) return parts[0] ?? "";

  return parts
    .map((part, idx) => {
      if (idx === 0) return part;
      // Lowercase leading role word for readability after semicolon
      return part.charAt(0).toLowerCase() + part.slice(1);
    })
    .join("; ");
}

const CLAUSE_CATEGORY_ORDER: readonly Category[] = [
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

function formatCategoryClause(category: Category, displayText: string): string {
  switch (category) {
    case "deliverable":
      return displayText;
    case "scope":
      return displayText;
    case "feature":
      return `with ${displayText}`;
    case "deadline":
      return `due ${displayText}`;
    case "budget":
      return `budget ${displayText}`;
    case "content":
      return `content (${displayText})`;
    case "design":
      return `design ${displayText}`;
    case "technology":
      return `using ${displayText}`;
    case "hosting":
      return `hosting ${displayText}`;
    case "revisions":
      return displayText;
    case "definition_of_done":
      return `done when ${displayText}`;
    case "exclusion":
      return `excluding ${displayText}`;
  }
}

/**
 * Builds a deterministic, plain-English project summary built strictly from Confirmed findings.
 * Every clause retains exact `sourceFindingIds` referencing only valid Confirmed findings.
 */
export function buildProjectSummary(findings: Finding[]): ProjectSummary {
  const conflictCats = new Set<Category>(
    findings.filter((f) => f.label === "conflict").map((f) => f.category)
  );
  const conflictCount = findings.filter((f) => f.label === "conflict").length;

  const confirmedByCategory = new Map<Category, PresentFinding[]>();
  const unresolvedCats = new Set<Category>();

  for (const f of findings) {
    if (f.label === "confirmed" && !conflictCats.has(f.category)) {
      const list = confirmedByCategory.get(f.category) ?? [];
      list.push(f);
      confirmedByCategory.set(f.category, list);
    } else if (
      f.label === "missing" ||
      f.label === "unclear" ||
      f.label === "conflict" ||
      f.label === "check"
    ) {
      if (REQUIRED_DECISION_CATEGORIES.includes(f.category)) {
        unresolvedCats.add(f.category);
      }
    }
  }

  for (const cat of confirmedByCategory.keys()) {
    if (!conflictCats.has(cat)) {
      unresolvedCats.delete(cat);
    }
  }

  const clauses: SummaryClause[] = [];

  for (const category of CLAUSE_CATEGORY_ORDER) {
    const items = confirmedByCategory.get(category);
    if (!items || items.length === 0) continue;

    const displayText =
      category === "budget"
        ? formatRoleAwareBudgets(items)
        : formatConfirmedList(items.map((f) => f.value ?? f.quote));

    if (!displayText) continue;

    clauses.push({
      category,
      text: formatCategoryClause(category, displayText),
      sourceFindingIds: items.map((f) => f.id),
    });
  }

  const hasConfirmed = clauses.length > 0;
  const unresolvedCount = unresolvedCats.size;

  const parts: string[] = [];
  if (hasConfirmed) {
    parts.push(`Confirmed so far: ${clauses.map((c) => c.text).join("; ")}.`);
  } else {
    parts.push("Nothing is confirmed yet.");
  }

  if (unresolvedCount > 0) {
    parts.push(
      `${unresolvedCount} ${
        unresolvedCount === 1 ? "decision still needs" : "decisions still need"
      } confirming.`
    );
  }

  if (conflictCount > 0) {
    parts.push(
      `${conflictCount} conflicting ${
        conflictCount === 1 ? "detail needs" : "details need"
      } a decision.`
    );
  }

  return {
    text: parts.join(" "),
    clauses,
    hasConfirmed,
    unresolvedCount,
    conflictCount,
  };
}

/**
 * Verifies 100% traceability: every clause in `summary.clauses` must map strictly to valid
 * Confirmed finding IDs of matching category (never Unclear, Missing, Conflict, or Check).
 */
export function verifySummaryTraceability(
  findings: Finding[],
  summary: ProjectSummary
): boolean {
  const conflictCats = new Set<Category>(
    findings.filter((f) => f.label === "conflict").map((f) => f.category)
  );
  const byId = new Map<string, Finding>(findings.map((f) => [f.id, f]));

  if (!summary.hasConfirmed) {
    return summary.clauses.length === 0;
  }
  if (summary.clauses.length === 0) return false;

  for (const clause of summary.clauses) {
    if (clause.sourceFindingIds.length === 0) return false;
    for (const id of clause.sourceFindingIds) {
      const src = byId.get(id);
      if (!src) return false;
      if (src.label !== "confirmed") return false;
      if (src.category !== clause.category) return false;
      if (conflictCats.has(src.category)) return false;
    }
  }

  return true;
}
