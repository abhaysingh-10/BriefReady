import type { Category, Finding, MissingFinding, PresentFinding } from "./types";

export const REQUIRED_DECISION_CATEGORIES: readonly Category[] = [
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
];

const MISSING_NOTES: Record<Category, string> = {
  deliverable: "No deliverable type stated",
  scope: "No size or scope quantity stated",
  feature: "No features or functionality stated",
  deadline: "No deadline or timeline stated",
  budget: "No budget stated",
  content: "Not stated who will supply text, images, or assets",
  design: "No design direction or references stated",
  technology: "No technology or platform stated",
  hosting: "No hosting or domain details stated",
  revisions: "No revision allowance stated",
  definition_of_done: "No acceptance criteria or sign-off rule stated",
  exclusion: "No exclusions stated",
};

/**
 * Checks each of the 11 required decision categories.
 * - Confirmed finding (or an exclusion settling that category) -> nothing added
 * - Unclear finding only -> keep Unclear; do not also add Missing
 * - Neither -> add a MissingFinding
 */
export function buildMissingFindings(
  presentFindings: PresentFinding[],
  settledCategories: Set<Category>,
  extraPresentCategories?: Set<Category>,
  irrelevantCategories?: Set<Category>
): { missing: MissingFinding[]; noDetailsFound: boolean } {
  const missing: MissingFinding[] = [];
  let missingIndex = 1;

  for (const category of REQUIRED_DECISION_CATEGORIES) {
    if (irrelevantCategories?.has(category)) continue;

    const hasConfirmedOrUnclear = presentFindings.some(
      (f) => f.category === category
    );
    const isSettledByExclusion = settledCategories.has(category);
    const hasConflict = extraPresentCategories?.has(category) ?? false;

    if (!hasConfirmedOrUnclear && !isSettledByExclusion && !hasConflict) {
      missing.push({
        id: `m-${missingIndex++}`,
        label: "missing",
        category,
        note: MISSING_NOTES[category],
      });
    }
  }

  return {
    missing,
    noDetailsFound:
      presentFindings.length === 0 && (extraPresentCategories?.size ?? 0) === 0,
  };
}

export function combineFindings(
  present: PresentFinding[],
  missing: MissingFinding[]
): Finding[] {
  return [...present, ...missing];
}
