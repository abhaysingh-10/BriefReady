import { REQUIRED_DECISION_CATEGORIES } from "./requiredDecisions";
import { formatConfirmedList, formatRoleAwareBudgets } from "./summary";
import {
  isContradictionFinding,
  isPresentFinding,
  type BriefField,
  type BriefFieldKey,
  type Category,
  type ChecklistItem,
  type ConflictFinding,
  type Finding,
  type PresentFinding,
  type Question,
  type UnmatchedClause,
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

function pickDeterministicIndex(seed: string, length: number): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % length;
}

function buildFindingsSeed(findings: Finding[]): string {
  return findings
    .map((f) => {
      if (f.label === "missing") return `m:${f.category}`;
      if (isPresentFinding(f)) {
        return `${f.label}:${f.category}:${f.quote}`;
      }
      return `${f.label}:${f.category}:${f.quotes[0].text}/${f.quotes[1].text}`;
    })
    .join("|");
}

function joinQuotesForClient(quotes: string[]): string {
  const unique = deduplicateStrings(quotes).slice(0, 3);
  if (unique.length === 0) return "";
  if (unique.length === 1) return `"${unique[0]}"`;
  if (unique.length === 2) return `"${unique[0]}" and "${unique[1]}"`;
  return `"${unique[0]}", "${unique[1]}", and "${unique[2]}"`;
}

const ADDITIONAL_CONFLICT_NOTE_RE = /^Additional conflicting figure stated/i;

function stripClientWroteWrapper(hint: string): string {
  const match = /^Client wrote\s+"([\s\S]+)"$/i.exec(hint.trim());
  return match ? match[1].trim() : hint.trim();
}

/**
 * Formats a contradiction finding into a concise, direct note
 * (e.g. "3 different deadline dates: 5 jan, 6 jan, 8 jan" or "Conflicting: no login vs. log in").
 */
export function formatDirectConflictNote(c: ConflictFinding): string {
  const valueMatch =
    /^The client gave (two|\d+) different ([^.(]+?)(?:\s*\(also ([^)]+)\))?\.?$/i.exec(
      c.reason.trim()
    );
  if (valueMatch) {
    const count =
      valueMatch[1].toLowerCase() === "two" ? "2" : valueMatch[1];
    const topic = valueMatch[2].trim();
    const alsoValues: string[] = [];
    if (valueMatch[3]) {
      const quotedRe = /"([^"]+)"/g;
      let m: RegExpExecArray | null;
      while ((m = quotedRe.exec(valueMatch[3])) !== null) {
        alsoValues.push(m[1]);
      }
    }
    const allValues = deduplicateStrings([
      c.quotes[0].text,
      c.quotes[1].text,
      ...alsoValues,
    ]);
    return `${count} different ${topic}: ${allValues.join(", ")}`;
  }

  return `Conflicting: ${c.quotes[0].text} vs. ${c.quotes[1].text}`;
}

/**
 * Builds the 12-field draft brief strictly from Confirmed findings.
 * Any field without Confirmed findings defaults to the exact string "To be confirmed".
 */
export function buildBrief(findings: Finding[]): BriefField[] {
  const confirmedByCategory = new Map<Category, PresentFinding[]>();
  const unclearByCategory = new Map<Category, PresentFinding[]>();
  const conflictsByCategory = new Map<Category, ConflictFinding[]>();

  for (const f of findings) {
    if (isContradictionFinding(f)) {
      const list = conflictsByCategory.get(f.category) ?? [];
      list.push(f);
      conflictsByCategory.set(f.category, list);
    } else if (isPresentFinding(f) && f.label === "confirmed") {
      const list = confirmedByCategory.get(f.category) ?? [];
      list.push(f);
      confirmedByCategory.set(f.category, list);
    } else if (isPresentFinding(f) && f.label === "unclear") {
      const list = unclearByCategory.get(f.category) ?? [];
      list.push(f);
      unclearByCategory.set(f.category, list);
    }
  }

  return BRIEF_FIELD_DEFINITIONS.map(({ key, label }) => {
    const conflicts = conflictsByCategory.get(key) ?? [];
    const conflictNote =
      conflicts.length > 0
        ? deduplicateStrings(conflicts.map(formatDirectConflictNote)).join("; ")
        : undefined;

    const confirmedItems = (confirmedByCategory.get(key) ?? []).filter(
      (item) =>
        !conflicts.some((c) =>
          c.quotes.some(
            (q) => item.start < q.span.end && q.span.start < item.end
          )
        )
    );
    if (confirmedItems.length > 0) {
      const value =
        key === "budget"
          ? formatRoleAwareBudgets(confirmedItems)
          : formatConfirmedList(confirmedItems.map((f) => f.value ?? f.quote));

      return {
        key,
        label,
        value,
        isConfirmed: true,
        ...(conflictNote ? { conflictNote } : {}),
      };
    }

    if (conflictNote) {
      return {
        key,
        label,
        value: "To be confirmed",
        isConfirmed: false,
        conflictNote,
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
 * Optionally prepends the edited or generated Project summary block when provided.
 * UI-only unclearHints are intentionally excluded; conflict notes are included
 * for conflicted fields only because they report conflicting client statements.
 */
export function formatBriefForCopy(
  fields: BriefField[],
  summaryText?: string
): string {
  const fieldLines = fields
    .map((f) => {
      const displayValue = f.value.trim().length > 0 ? f.value : "To be confirmed";
      return f.conflictNote
        ? `${f.label}: ${displayValue} (${f.conflictNote})`
        : `${f.label}: ${displayValue}`;
    })
    .join("\n");

  const trimmedSummary = summaryText?.trim();
  if (trimmedSummary && trimmedSummary.length > 0) {
    return `Project summary:\n${trimmedSummary}\n\n${fieldLines}`;
  }
  return fieldLines;
}

/**
 * Builds an actionable deliverables checklist from Confirmed deliverables, scope,
 * and features, followed by "To be confirmed: <topic>" items for unresolved decisions.
 */
export function buildChecklist(findings: Finding[]): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const seenConfirmed = new Set<string>();
  let idx = 1;

  const conflictCats = new Set<Category>(
    findings
      .filter(isContradictionFinding)
      .map((f) => f.category)
  );

  const confirmedCategoriesForChecklist = new Set<Category>([
    "deliverable",
    "scope",
    "feature",
    "content",
    "revisions",
  ]);

  for (const f of findings) {
    if (
      f.label === "confirmed" &&
      confirmedCategoriesForChecklist.has(f.category)
    ) {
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
    if (conflictCats.has(category)) {
      items.push({
        id: `chk-${idx++}`,
        text: `To be confirmed: ${TOPIC_LABELS[category]} (conflicting)`,
        checked: false,
        isConfirmed: false,
        category,
      });
      continue;
    }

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

export type DynamicChecklistOptions = {
  findings?: Finding[];
  editedBriefKeys?: ReadonlySet<BriefFieldKey>;
  previousItems?: ChecklistItem[];
  changedBriefKey?: BriefFieldKey;
  editedChecklistIds?: ReadonlySet<string>;
  deletedChecklistIds?: ReadonlySet<string>;
};

const BRIEF_PLACEHOLDER_RE =
  /^(?:to\s+be\s+confirmed|tbc|tbd|not\s+confirmed|unconfirmed|unknown|none|n\/a|-+)$/i;

function isBriefPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length === 0 || BRIEF_PLACEHOLDER_RE.test(trimmed);
}

function collectUnresolvedDetailsForCategory(
  field: BriefField,
  findings: Finding[],
  isBriefEdited: boolean
): string[] {
  const details: string[] = [];
  if (!isBriefEdited) {
    if (field.conflictNote) details.push(field.conflictNote);
    for (const hint of field.unclearHints ?? []) {
      details.push(`Unclear: ${stripClientWroteWrapper(hint)}`);
    }
    for (const f of findings) {
      if (f.category !== field.key) continue;
      if (isContradictionFinding(f)) {
        if (!field.conflictNote) {
          details.push(formatDirectConflictNote(f));
        }
      } else if (f.label === "check") {
        details.push(f.reason);
      } else if (isPresentFinding(f) && f.label === "unclear") {
        if (field.conflictNote && ADDITIONAL_CONFLICT_NOTE_RE.test(f.note)) {
          continue;
        }
        details.push(`Unclear: ${f.quote}`);
      }
    }
  } else if (!isBriefPlaceholder(field.value)) {
    details.push(field.value.trim());
  }
  return deduplicateStrings(details);
}

/**
 * Builds a dynamic, Brief-synchronized checklist covering all 12 Brief categories:
 * - Confirmed Brief items appear first and are auto-ticked (`checked: true`), while
 *   remaining toggleable (untickable) by the user.
 * - Extra unedited unclear/check findings in otherwise confirmed categories are also listed.
 * - All remaining unresolved/missing/unclear/conflicting Brief fields appear unticked.
 * - Editing a Brief field dynamically updates and auto-ticks newly confirmed items while
 *   preserving manual unticks/edits/custom items on untouched entries.
 */
export function buildDynamicChecklist(
  briefFields: BriefField[],
  options: DynamicChecklistOptions = {}
): ChecklistItem[] {
  const findings = options.findings ?? [];
  const editedBriefKeys = options.editedBriefKeys;
  const previousById = new Map<string, ChecklistItem>(
    (options.previousItems ?? []).map((item) => [item.id, item])
  );
  const editedChecklistIds = options.editedChecklistIds;
  const deletedChecklistIds = options.deletedChecklistIds;
  const changedBriefKey = options.changedBriefKey;

  const confirmedItems: ChecklistItem[] = [];
  const pendingItems: ChecklistItem[] = [];

  for (const field of briefFields) {
    const id = `brief-${field.key}`;
    const isThisFieldChanged = changedBriefKey === field.key;
    const isDeleted =
      !isThisFieldChanged && Boolean(deletedChecklistIds?.has(id));
    const isBriefEdited = Boolean(editedBriefKeys?.has(field.key));
    const prev = previousById.get(id);

    if (field.isConfirmed && !isBriefPlaceholder(field.value)) {
      if (!isDeleted) {
        const defaultText = `${field.label} --> ${field.value.trim()}`;
        const preserveManualText =
          !isThisFieldChanged && Boolean(editedChecklistIds?.has(id)) && prev;
        const text = preserveManualText ? prev.text : defaultText;
        const checked = isThisFieldChanged
          ? true
          : prev && prev.isConfirmed
            ? prev.checked
            : true;

        confirmedItems.push({
          id,
          text,
          checked,
          isConfirmed: true,
          category: field.key,
        });
      }

      // Surface any unedited unclear/check points that coexist in a confirmed category
      if (!isBriefEdited) {
        const extraDetails = collectUnresolvedDetailsForCategory(
          { ...field, conflictNote: undefined, unclearHints: undefined },
          findings,
          false
        );
        extraDetails.forEach((detail, idx) => {
          const extraId = `brief-${field.key}-unclear-${idx + 1}`;
          if (deletedChecklistIds?.has(extraId)) return;
          const extraPrev = previousById.get(extraId);
          const defaultExtraText = `To be confirmed --> ${field.label} (${detail})`;
          const text =
            extraPrev && editedChecklistIds?.has(extraId)
              ? extraPrev.text
              : defaultExtraText;
          pendingItems.push({
            id: extraId,
            text,
            checked: extraPrev ? extraPrev.checked : false,
            isConfirmed: false,
            category: field.key,
          });
        });
      }
      continue;
    }

    if (isDeleted) continue;

    const details = collectUnresolvedDetailsForCategory(
      field,
      findings,
      isBriefEdited
    );
    const defaultPendingText =
      details.length > 0
        ? `To be confirmed --> ${field.label} (${details.join("; ")})`
        : `To be confirmed --> ${field.label}`;
    const preserveManualText =
      !isThisFieldChanged && Boolean(editedChecklistIds?.has(id)) && prev;
    const text = preserveManualText ? prev.text : defaultPendingText;
    const checked = isThisFieldChanged
      ? false
      : prev && !prev.isConfirmed
        ? prev.checked
        : false;

    pendingItems.push({
      id,
      text,
      checked,
      isConfirmed: false,
      category: field.key,
    });
  }

  const customItems = (options.previousItems ?? []).filter(
    (item) =>
      item.id.startsWith("custom-") && !deletedChecklistIds?.has(item.id)
  );

  return [...confirmedItems, ...pendingItems, ...customItems];
}

const UNCLEAR_QUESTION_VARIATIONS: Record<Category, string[]> = {
  deadline: [
    "Is there a specific calendar date you need this live by?",
    "What's the target go-live date you're aiming for?",
    "Could you specify an exact deadline or launch date?",
    "Do you have a fixed date in mind for completion?",
    "What date do you need this completed and launched by?",
    "Is there a hard deadline I should plan around?",
    "Could you confirm the specific date you're targeting?",
  ],
  deliverable: [
    "Could you confirm the exact deliverable you want built?",
    "What specific type of deliverable are you looking for?",
    "Could you clarify exactly what you need created?",
    "What's the precise deliverable you have in mind?",
    "Could you specify the exact format or type of deliverable?",
    "What exactly should the final deliverable be?",
  ],
  scope: [
    "Could you confirm the exact number of pages, screens, or items needed?",
    "How many pages or sections should this include?",
    "What's the total scope in terms of pages or screens?",
    "Could you specify how many deliverable items you need?",
    "What size are you thinking in terms of pages or components?",
    "Could you give me a specific count of pages or screens?",
    "How large should this be in terms of pages or sections?",
  ],
  feature: [
    "Could you confirm whether you want this included and what it needs to do?",
    "Should this feature be included, and if so, how should it work?",
    "What exactly should this feature do?",
    "Could you clarify the requirements for this functionality?",
    "Is this feature essential, and what behavior do you expect?",
    "Could you describe how this feature should function?",
    "What specific capabilities should this feature have?",
  ],
  budget: [
    "What budget figure or firm range are you working with?",
    "What's your allocated budget for this project?",
    "Could you share the budget range you have in mind?",
    "What investment level are you planning for this?",
    "Do you have a specific budget or range set aside?",
    "What budget are you working within?",
    "Could you confirm your budget parameters?",
  ],
  content: [
    "Who will supply the final text, images, and brand assets?",
    "Will you be providing the content, or do you need content creation included?",
    "Who's responsible for providing copy, images, and assets?",
    "Should I plan for content creation, or will you supply everything?",
    "Will you provide all written content and visuals?",
    "Do you have all the content ready, or do you need help creating it?",
    "Who will handle copywriting, photography, and graphics?",
  ],
  design: [
    "Could you share 2 reference websites or designs you like and what you like about them?",
    "What are 2 sites you admire, and what appeals to you about their design?",
    "Could you send over a couple of reference examples you're drawn to?",
    "Which websites inspire the look and feel you're after?",
    "What design style resonates with you—any reference examples?",
    "Could you point me to 2 sites that match your vision?",
    "What examples can you share that capture the aesthetic you want?",
  ],
  technology: [
    "Do you have a specific platform or technology requirement, or should I recommend one?",
    "Are you set on a particular tech stack, or open to suggestions?",
    "Should I recommend a platform, or do you have one in mind?",
    "Do you have technology constraints or preferences?",
    "Is there a required platform or framework you need to use?",
    "Are you open to platform recommendations, or is there a mandate?",
    "Do you have an existing tech stack I should work within?",
  ],
  hosting: [
    "Do you already own a domain and hosting account, or should we set those up for you?",
    "Should I include domain and hosting setup, or is that already handled?",
    "Do you have hosting and a domain ready to go?",
    "Will you need help with domain registration and hosting?",
    "Is hosting and domain management already sorted?",
    "Should domain and hosting be part of this scope?",
    "Do you have infrastructure in place, or should I include that?",
  ],
  revisions: [
    "How many rounds of revisions would you like included?",
    "What's your expected number of revision rounds?",
    "How many feedback cycles should I plan for?",
    "Should I include a specific number of revision rounds in the quote?",
    "What level of revision rounds are you comfortable with?",
    "How many iterations do you typically need?",
    "What's a reasonable revision count to build in?",
  ],
  definition_of_done: [
    "What specific checks or criteria need to be met for final sign-off?",
    "What does project completion and approval look like for you?",
    "How will we know when this is ready to launch?",
    "What criteria define success and final acceptance?",
    "What needs to be true for you to sign off on this?",
    "What are the key checkpoints for final approval?",
    "How should we define 'done' and launch-ready?",
  ],
  exclusion: [
    "Could you confirm what should be kept out of scope?",
    "What specifically should not be included in this project?",
    "Are there features or items you want explicitly excluded?",
    "What should I make sure to leave out?",
    "Is there anything you definitely don't want included?",
    "What boundaries or exclusions should I note?",
    "Are there any out-of-scope items I should document?",
  ],
};

function buildUnclearQuestionText(
  category: Category,
  quotes: string[],
  findingsSeed: string
): string {
  const ref = joinQuotesForClient(quotes);
  const variations = UNCLEAR_QUESTION_VARIATIONS[category];
  const idx = pickDeterministicIndex(
    `unclear:${category}:${findingsSeed}`,
    variations.length
  );
  return `You mentioned ${ref}. ${variations[idx]}`;
}

const MISSING_QUESTION_VARIATIONS: Record<Category, string[]> = {
  deliverable: [
    "What exact deliverable are you looking for (for example, a website, web app, mobile app, or logo)?",
    "Could you describe what you need built—is it a website, app, design, or something else?",
    "What type of project is this (website, mobile app, branding, etc.)?",
    "What should I be creating for you—web, mobile, design assets, or another format?",
    "What's the primary deliverable you're after?",
    "Could you specify what you need delivered at the end?",
  ],
  scope: [
    "Roughly how many pages, screens, or deliverables should this include?",
    "What's the size of this project in terms of pages or screens?",
    "How many pages or sections are you envisioning?",
    "Could you estimate the number of pages, screens, or components?",
    "What scope are you thinking—small site, large platform, or something in between?",
    "How big should this be in terms of deliverable items?",
  ],
  feature: [
    "Which specific features do you need (for example, contact form, booking, login, or payments)?",
    "What key functionality should this include?",
    "Are there must-have features I should plan for?",
    "What features are essential to this project?",
    "Could you list the core capabilities you need?",
    "What functionality is critical to include?",
    "Which features would make this project complete for you?",
  ],
  deadline: [
    "Is there a specific target date you need this completed by?",
    "Do you have a launch date or deadline in mind?",
    "When ideally would you like this finished?",
    "Is there a timeframe or deadline I should work toward?",
    "What's your target completion or go-live date?",
    "Do you have a date you're hoping to launch by?",
    "When do you need this ready?",
  ],
  budget: [
    "What budget range do you have allocated for this project?",
    "What's your budget for this work?",
    "Do you have a ballpark budget in mind?",
    "What investment range are you comfortable with?",
    "Could you share your budget expectations?",
    "What budget should I work within?",
    "What's the budget you've set aside?",
  ],
  content: [
    "Will you provide the text, images, and logo, or do you need help creating them?",
    "Who's handling content—will you supply it, or should I include content creation?",
    "Do you have all the copy and visuals ready, or should that be part of the scope?",
    "Should I plan to create content, or will you provide everything?",
    "Will you be supplying content, or do you need that produced?",
    "Are you providing written and visual content, or should I include that?",
    "Do you need content creation services, or is that handled?",
  ],
  design: [
    "Do you have a preferred visual style, and could you share 2 reference sites you like?",
    "What design direction are you drawn to—any examples you can share?",
    "Could you describe your design preferences or share a few inspiration links?",
    "What aesthetic are you going for, and what sites inspire you?",
    "Do you have design inspiration or reference examples in mind?",
    "What look and feel are you after—any reference websites?",
    "Could you share examples of designs that resonate with you?",
  ],
  technology: [
    "Do you have a preferred platform or tech stack, or are you open to a recommendation?",
    "Are there technology requirements, or should I suggest the best fit?",
    "Is there a platform you need to use, or can I recommend one?",
    "Do you have technical constraints or preferences I should know about?",
    "Should I recommend a tech stack, or do you have one in mind?",
    "Are you flexible on technology, or is there a required platform?",
    "Do you have an existing system this needs to integrate with?",
  ],
  hosting: [
    "Do you already have a domain and hosting provider, or do you need help setting them up?",
    "Should I include domain and hosting in the scope, or is that sorted?",
    "Do you have infrastructure ready, or should I plan for that?",
    "Will you need domain registration and hosting support?",
    "Is hosting and domain part of what you need, or already in place?",
    "Do you have a domain and server ready to go?",
    "Should I handle hosting setup, or do you have that covered?",
  ],
  revisions: [
    "How many rounds of revisions would you like included in the scope?",
    "What's a reasonable number of revision rounds to build in?",
    "How many feedback cycles do you typically need?",
    "Should I include a specific number of revision rounds?",
    "What level of revisions should I plan for?",
    "How many rounds of changes are you expecting?",
    "What revision count feels right for this project?",
  ],
  definition_of_done: [
    "What does final approval and launch readiness look like for you?",
    "How will we know this project is complete and ready to go live?",
    "What criteria define success and sign-off for you?",
    "What needs to happen for you to approve the final deliverable?",
    "What does 'done' mean in your eyes?",
    "What are the key milestones for final acceptance?",
    "How should we define project completion?",
  ],
  exclusion: [
    "Is there anything specific you want explicitly left out of scope?",
    "Are there features or tasks that should not be included?",
    "What should I make sure to exclude from this project?",
    "Is there anything you definitely don't want included?",
    "Should I note any out-of-scope items upfront?",
    "Are there boundaries or exclusions I should document?",
    "What should be clearly marked as not included?",
  ],
};

function buildMissingQuestionText(
  category: Category,
  findingsSeed: string
): string {
  const variations = MISSING_QUESTION_VARIATIONS[category];
  const idx = pickDeterministicIndex(
    `missing:${category}:${findingsSeed}`,
    variations.length
  );
  return variations[idx];
}

/**
 * Generates at most one polite, plain-English client question per unresolved topic.
 * Ordered strictly by priority: first -> next -> later.
 */
export function buildQuestions(
  findings: Finding[],
  unmatchedClauses?: UnmatchedClause[]
): Question[] {
  const confirmedCategories = new Set<Category>(
    findings.filter((f) => f.label === "confirmed").map((f) => f.category)
  );

  const unclearByCategory = new Map<Category, PresentFinding[]>();
  const missingByCategory = new Map<Category, Finding>();
  const conflictsByCategory = new Map<Category, ConflictFinding>();
  const checks: ConflictFinding[] = [];

  for (const f of findings) {
    if (isContradictionFinding(f)) {
      if (!conflictsByCategory.has(f.category)) {
        conflictsByCategory.set(f.category, f);
      }
    } else if (f.label === "check") {
      checks.push(f);
    } else if (f.label === "unclear" && isPresentFinding(f)) {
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

  const findingsSeed = buildFindingsSeed(findings);
  const questions: Question[] = [];

  for (const category of REQUIRED_DECISION_CATEGORIES) {
    const conflictItem = conflictsByCategory.get(category);
    if (conflictItem) {
      const q1 = conflictItem.quotes[0].text;
      const q2 = conflictItem.quotes[1].text;
      const text =
        conflictItem.conflictKind === "include_exclude"
          ? `You wrote "${q1}" and also "${q2}". Should this be included or left out?`
          : `You wrote "${q1}" and also "${q2}". Which one should we go with?`;

      questions.push({
        id: `q-${category}`,
        category,
        text,
        priority: "first",
        triggeredBy: conflictItem.id,
        kind: "conflict",
      });
      continue;
    }

    const unclearList = unclearByCategory.get(category) ?? [];
    const missingItem = missingByCategory.get(category);

    if (confirmedCategories.has(category)) continue;

    if (unclearList.length > 0) {
      const sharedFigItem = unclearList.find(
        (u) => u.noteIds?.includes("sharedFigure") && u.quotes?.length === 2
      );
      const questionText =
        sharedFigItem && sharedFigItem.quotes
          ? `You wrote "${sharedFigItem.quotes[0].text}" and "${sharedFigItem.quotes[1].text}". Which amount did you mean for the budget, and in which currency?`
          : buildUnclearQuestionText(
              category,
              unclearList.map((u) => u.quote),
              findingsSeed
            );

      questions.push({
        id: `q-${category}`,
        category,
        text: questionText,
        priority: QUESTION_PRIORITY[category],
        triggeredBy: (sharedFigItem ?? unclearList[0]).id,
      });
    } else if (missingItem) {
      questions.push({
        id: `q-${category}`,
        category,
        text: buildMissingQuestionText(category, findingsSeed),
        priority: QUESTION_PRIORITY[category],
        triggeredBy: missingItem.id,
      });
    }
  }

  for (const chk of checks) {
    questions.push({
      id: `q-${chk.id}`,
      category: chk.category,
      text: `You wrote "${chk.quotes[0].text}" alongside "${chk.quotes[1].text}". A single page may not fit these—should we plan multiple pages or keep everything on one page?`,
      priority: "first",
      triggeredBy: chk.id,
      kind: "check",
    });
  }

  if (unmatchedClauses && unmatchedClauses.length > 0) {
    const MAX_UNMATCHED_QUESTIONS = 5;
    const MAX_QUOTE_DISPLAY_CHARS = 80;

    const truncateForDisplay = (raw: string): string => {
      const compact = raw.replace(/\s+/g, " ").trim();
      if (compact.length <= MAX_QUOTE_DISPLAY_CHARS) return compact;
      return `${compact.slice(0, MAX_QUOTE_DISPLAY_CHARS - 3).trimEnd()}...`;
    };

    const seenUnmatched = new Set<string>();
    const uniqueClauses: { compact: string; display: string }[] = [];
    for (const u of unmatchedClauses) {
      const compact = u.quote.replace(/\s+/g, " ").trim();
      if (!compact) continue;
      const key = compact.toLowerCase();
      if (seenUnmatched.has(key)) continue;
      seenUnmatched.add(key);
      uniqueClauses.push({
        compact,
        display: truncateForDisplay(u.quote),
      });
    }

    const overflowed = uniqueClauses.length > MAX_UNMATCHED_QUESTIONS;
    const specificCount = overflowed
      ? MAX_UNMATCHED_QUESTIONS - 1
      : uniqueClauses.length;

    for (let i = 0; i < specificCount; i++) {
      const { compact, display } = uniqueClauses[i];
      const isSingleNumber = /^\d+(?:[.,]\d+)*$/.test(compact);
      const isOnlyNumbers = /^[\d\s.,]+$/.test(compact);
      const text = isSingleNumber
        ? `What does '${display}' refer to?`
        : isOnlyNumbers
          ? `What do '${display}' refer to?`
          : `Could you clarify what you mean by "${display}"?`;

      questions.push({
        id: `q-unmatched-${i + 1}`,
        category: "scope",
        text,
        priority: compact.length > 60 ? "later" : "next",
        triggeredBy: `unmatched-${i + 1}`,
      });
    }

    if (overflowed) {
      questions.push({
        id: `q-unmatched-${MAX_UNMATCHED_QUESTIONS}`,
        category: "scope",
        text: "Could you clarify the remaining unspecified requests or figures you mentioned?",
        priority: "later",
        triggeredBy: "unmatched-overflow",
      });
    }
  }

  return questions.sort(
    (a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]
  );
}

export const QUESTIONS_GREETING_VARIATIONS = [
  "Thanks for sharing the details. Before I put together a final quote and timeline, could you clarify a few quick points?",
  "I appreciate you outlining this. Before finalizing a proposal, I'd like to confirm a few specifics:",
  "This is really helpful. To ensure I quote accurately, could you help me nail down a few details?",
  "Thanks for the context. Before I draft a formal estimate, I need to clarify a few things:",
  "I've got a good sense of the project. To put together an accurate proposal, could we confirm a few items?",
  "Great overview—thank you. Before I finalize pricing and timeline, let me verify a few points:",
  "Thanks for walking me through this. To make sure my quote is spot-on, I'd like to confirm a few specifics:",
  "I appreciate the detail. Before I prepare the official proposal, could you help me lock down a few things?",
];

export const DEFAULT_QUESTIONS_GREETING = QUESTIONS_GREETING_VARIATIONS[0];

/**
 * Selects a natural opening greeting deterministically from the analysis findings
 * so identical client inputs always yield the exact same greeting.
 */
export function getQuestionsGreeting(findings: Finding[]): string {
  const idx = pickDeterministicIndex(
    `greeting:${buildFindingsSeed(findings)}`,
    QUESTIONS_GREETING_VARIATIONS.length
  );
  return QUESTIONS_GREETING_VARIATIONS[idx];
}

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
