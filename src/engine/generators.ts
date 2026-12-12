import { REQUIRED_DECISION_CATEGORIES } from "./requiredDecisions";
import type {
  BriefField,
  BriefFieldKey,
  Category,
  ChecklistItem,
  Finding,
  PresentFinding,
  Question,
} from "./types";

const BRIEF_FIELD_DEFINITIONS: readonly { key: BriefFieldKey; label: string }[] = [
  { key: "deliverable", label: "Deliverable" },
  { key: "scope", label: "Size and scope" },
  { key: "feature", label: "Features" },
  { key: "deadline", label: "Deadline" },
  { key: "budget", label: "Budget" },
  { key: "content", label: "Content supplied by" },
  { key: "design", label: "Design direction" },
  { key: "technology", label: "Technology" },
  { key: "hosting", label: "Hosting and domain" },
  { key: "revisions", label: "Revisions" },
  { key: "definition_of_done", label: "Definition of done" },
  { key: "exclusion", label: "Not included" },
];

const TOPIC_LABELS: Record<Category, string> = {
  deliverable: "Deliverable type",
  scope: "Size and scope",
  feature: "Required features",
  deadline: "Target deadline",
  budget: "Budget",
  content: "Content ownership",
  design: "Design direction and 2 reference sites",
  technology: "Technology / platform",
  hosting: "Hosting and domain",
  revisions: "Revision rounds",
  definition_of_done: "Acceptance criteria / sign-off",
  exclusion: "Exclusions",
};

const QUESTION_PRIORITY: Record<Category, "first" | "next" | "later"> = {
  deadline: "first",
  deliverable: "first",
  scope: "first",
  feature: "first",
  budget: "first",
  content: "next",
  design: "next",
  technology: "next",
  hosting: "next",
  definition_of_done: "next",
  revisions: "later",
  exclusion: "later",
};

function deduplicateStrings(values: string[]): string[] {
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

function joinQuotesForClient(quotes: string[]): string {
  const unique = deduplicateStrings(quotes).slice(0, 3);
  if (unique.length === 0) return "";
  if (unique.length === 1) return `"${unique[0]}"`;
  if (unique.length === 2) return `"${unique[0]}" and "${unique[1]}"`;
  return `"${unique[0]}", "${unique[1]}", and "${unique[2]}"`;
}

/**
 * Builds the 12-field draft brief strictly from Confirmed findings.
 * Any field without Confirmed findings defaults to the exact string "To be confirmed".
 */
export function buildBrief(findings: Finding[]): BriefField[] {
  const confirmedByCategory = new Map<Category, string[]>();
  const unclearByCategory = new Map<Category, PresentFinding[]>();

  for (const f of findings) {
    if (f.label === "confirmed") {
      const list = confirmedByCategory.get(f.category) ?? [];
      list.push(f.value ?? f.quote);
      confirmedByCategory.set(f.category, list);
    } else if (f.label === "unclear") {
      const list = unclearByCategory.get(f.category) ?? [];
      list.push(f);
      unclearByCategory.set(f.category, list);
    }
  }

  return BRIEF_FIELD_DEFINITIONS.map(({ key, label }) => {
    const confirmedValues = deduplicateStrings(confirmedByCategory.get(key) ?? []);
    if (confirmedValues.length > 0) {
      return {
        key,
        label,
        value: confirmedValues.join(", "),
        isConfirmed: true,
      };
    }

    // DECISION: "Not included" also uses "To be confirmed" when no exclusions are stated
    // so the brief never assumes zero exclusions without client confirmation.
    const unclearList = unclearByCategory.get(key) ?? [];
    const unclearHints = deduplicateStrings(
      unclearList.map((u) => `Client wrote "${u.quote}"`)
    );

    const field: BriefField = {
      key,
      label,
      value: "To be confirmed",
      isConfirmed: false,
    };

    if (unclearHints.length > 0) {
      field.unclearHints = unclearHints;
    }

    return field;
  });
}

/**
 * Formats the draft brief into clean plain text suitable for pasting.
 * UI-only unclearHints are intentionally excluded.
 */
export function formatBriefForCopy(fields: BriefField[]): string {
  return fields.map((f) => `${f.label}: ${f.value}`).join("\n");
}

/**
 * Builds an actionable deliverables checklist from Confirmed deliverables, scope,
 * and features, followed by "To be confirmed: <topic>" items for unresolved decisions.
 */
export function buildChecklist(findings: Finding[]): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const seenConfirmed = new Set<string>();
  let idx = 1;

  const confirmedCategoriesForChecklist = new Set<Category>([
    "deliverable",
    "scope",
    "feature",
    "content",
    "revisions",
  ]);

  for (const f of findings) {
    if (f.label === "confirmed" && confirmedCategoriesForChecklist.has(f.category)) {
      const text = (f.value ?? f.quote).trim();
      const dedupeKey = `${f.category}:${text.toLowerCase()}`;
      if (!seenConfirmed.has(dedupeKey)) {
        seenConfirmed.add(dedupeKey);
        items.push({
          id: `chk-${idx++}`,
          text,
          checked: false,
          isConfirmed: true,
          category: f.category,
        });
      }
    }
  }

  const confirmedCats = new Set(
    findings.filter((f) => f.label === "confirmed").map((f) => f.category)
  );
  const unclearCats = new Set(
    findings.filter((f) => f.label === "unclear").map((f) => f.category)
  );
  const missingCats = new Set(
    findings.filter((f) => f.label === "missing").map((f) => f.category)
  );

  for (const category of REQUIRED_DECISION_CATEGORIES) {
    if (confirmedCats.has(category)) continue;
    // Only add To be confirmed if the category is still unresolved (Missing or Unclear)
    if (missingCats.has(category) || unclearCats.has(category)) {
      items.push({
        id: `chk-${idx++}`,
        text: `To be confirmed: ${TOPIC_LABELS[category]}`,
        checked: false,
        isConfirmed: false,
        category,
      });
    }
  }

  return items;
}

export function formatChecklistForCopy(items: ChecklistItem[]): string {
  return items
    .map((item) => `[${item.checked ? "x" : " "}] ${item.text}`)
    .join("\n");
}

function buildUnclearQuestionText(category: Category, quotes: string[]): string {
  const ref = joinQuotesForClient(quotes);
  switch (category) {
    case "deadline":
      return `You mentioned ${ref}. Is there a specific calendar date you need this live by?`;
    case "deliverable":
      return `You mentioned ${ref}. Could you confirm the exact deliverable you want built?`;
    case "scope":
      return `You mentioned ${ref}. Could you confirm the exact number of pages, screens, or items needed?`;
    case "feature":
      return `You mentioned ${ref}. Could you confirm whether you want this included and what it needs to do?`;
    case "budget":
      return `You mentioned ${ref}. What budget figure or firm range are you working with?`;
    case "content":
      return `You mentioned ${ref}. Who will supply the final text, images, and brand assets?`;
    case "design":
      return `You mentioned ${ref}. Could you share 2 reference websites or designs you like and what you like about them?`;
    case "technology":
      return `You mentioned ${ref}. Do you have a specific platform or technology requirement, or should I recommend one?`;
    case "hosting":
      return `You mentioned ${ref}. Do you already own a domain and hosting account, or should we set those up for you?`;
    case "revisions":
      return `You mentioned ${ref}. How many rounds of revisions would you like included?`;
    case "definition_of_done":
      return `You mentioned ${ref}. What specific checks or criteria need to be met for final sign-off?`;
    case "exclusion":
      return `You mentioned ${ref}. Could you confirm what should be kept out of scope?`;
  }
}

function buildMissingQuestionText(category: Category): string {
  switch (category) {
    case "deliverable":
      return "What exact deliverable are you looking for (for example, a website, web app, mobile app, or logo)?";
    case "scope":
      return "Roughly how many pages, screens, or deliverables should this include?";
    case "feature":
      return "Which specific features do you need (for example, contact form, booking, login, or payments)?";
    case "deadline":
      return "Is there a specific target date you need this completed by?";
    case "budget":
      return "What budget range do you have allocated for this project?";
    case "content":
      return "Will you provide the text, images, and logo, or do you need help creating them?";
    case "design":
      return "Do you have a preferred visual style, and could you share 2 reference sites you like?";
    case "technology":
      return "Do you have a preferred platform or tech stack, or are you open to a recommendation?";
    case "hosting":
      return "Do you already have a domain and hosting provider, or do you need help setting them up?";
    case "revisions":
      return "How many rounds of revisions would you like included in the scope?";
    case "definition_of_done":
      return "What does final approval and launch readiness look like for you?";
    case "exclusion":
      return "Is there anything specific you want explicitly left out of scope?";
  }
}

/**
 * Generates at most one polite, plain-English client question per unresolved topic.
 * Ordered strictly by priority: first -> next -> later.
 */
export function buildQuestions(findings: Finding[]): Question[] {
  const confirmedCategories = new Set<Category>(
    findings.filter((f) => f.label === "confirmed").map((f) => f.category)
  );

  const unclearByCategory = new Map<Category, PresentFinding[]>();
  const missingByCategory = new Map<Category, Finding>();

  for (const f of findings) {
    if (f.label === "unclear") {
      const list = unclearByCategory.get(f.category) ?? [];
      list.push(f);
      unclearByCategory.set(f.category, list);
    } else if (f.label === "missing") {
      if (!missingByCategory.has(f.category)) {
        missingByCategory.set(f.category, f);
      }
    }
  }

  const priorityOrder: Record<"first" | "next" | "later", number> = {
    first: 0,
    next: 1,
    later: 2,
  };

  const questions: Question[] = [];

  for (const category of REQUIRED_DECISION_CATEGORIES) {
    const unclearList = unclearByCategory.get(category) ?? [];
    const missingItem = missingByCategory.get(category);

    // If Confirmed already exists and there are no Unclear items, no question needed.
    // DECISION: Even if a category has a Confirmed item, if it ALSO has Unclear items
    // (e.g. a conflicting relative date alongside an absolute date), keep questions clean
    // by skipping only when fully settled without unresolved Unclear items? Wait: if client
    // wrote "by Friday? Wait, by 20 January", deadline IS confirmed as 20 January — asking
    // when Confirmed exists is redundant unless unconfirmed. So skip if Confirmed exists.
    if (confirmedCategories.has(category)) continue;

    if (unclearList.length > 0) {
      questions.push({
        id: `q-${category}`,
        category,
        text: buildUnclearQuestionText(
          category,
          unclearList.map((u) => u.quote)
        ),
        priority: QUESTION_PRIORITY[category],
        triggeredBy: unclearList[0].id,
      });
    } else if (missingItem) {
      questions.push({
        id: `q-${category}`,
        category,
        text: buildMissingQuestionText(category),
        priority: QUESTION_PRIORITY[category],
        triggeredBy: missingItem.id,
      });
    }
  }

  return questions.sort(
    (a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]
  );
}

export const DEFAULT_QUESTIONS_GREETING =
  "Thanks for sharing the details. Before I put together a final quote and timeline, could you clarify a few quick points?";

export function formatQuestionsForCopy(
  questions: Question[],
  greeting: string = DEFAULT_QUESTIONS_GREETING
): string {
  const groups: { key: "first" | "next" | "later"; heading: string }[] = [
    { key: "first", heading: "Ask first" },
    { key: "next", heading: "Ask next" },
    { key: "later", heading: "Can wait" },
  ];

  const sections: string[] = [];
  if (greeting.trim().length > 0) {
    sections.push(greeting.trim());
  }

  let num = 1;
  for (const g of groups) {
    const items = questions.filter((q) => q.priority === g.key);
    if (items.length === 0) continue;
    const lines = items.map((q) => `${num++}. ${q.text}`);
    sections.push(`${g.heading}:\n${lines.join("\n")}`);
  }

  return sections.join("\n\n");
}
