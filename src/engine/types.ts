export type Label = "confirmed" | "unclear" | "missing";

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
  value?: string; // normalised value, e.g. "5 pages" (confirmed only)
  note: string; // short human explanation, e.g. "Vague style term"
};

export type MissingFinding = {
  id: string;
  label: "missing";
  category: Category;
  note: string; // e.g. "No deadline stated"
};

export type Finding = PresentFinding | MissingFinding;

export type GuardResult = {
  valid: Finding[];
  dropped: { finding: Finding; reason: string }[];
};

export type AnalyzeResult = {
  findings: Finding[];
  guard: GuardResult;
  noDetailsFound: boolean;
};

export type Question = {
  id: string;
  category: Category;
  text: string;
  priority: "first" | "next" | "later";
  triggeredBy: string; // Finding id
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
};

export type ChecklistItem = {
  id: string;
  text: string;
  checked: boolean;
  isConfirmed: boolean;
  category?: Category;
};
