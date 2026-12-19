import { findHedgesInClause, VAGUE_LEXICON } from "./lexicons";
import {
  isPresentFinding,
  type BriefField,
  type BriefFieldKey,
  type ConflictFinding,
  type Finding,
  type PresentFinding,
} from "./types";

export type BriefFieldStatus =
  | "confirmed"
  | "unclear"
  | "conflict"
  | "check"
  | "missing";

export type StructuredBriefField = {
  key: BriefFieldKey;
  label: string;
  value: string;
  status: BriefFieldStatus;
  answered: boolean;
  isConfirmed: boolean;
  isApproximate: boolean;
  isConditional: boolean;
  qualifications: string[];
  conflictNote?: string;
  unclearHints?: string[];
  checkNote?: string;
};

export type StructuredSummaryPayload = {
  fields: StructuredBriefField[];
  supportingContext?: string;
  removedItems: string[];
};

const PLACEHOLDER_VALUE_RE =
  /^(?:to\s+be\s+confirmed|tbc|tbd|not\s+confirmed|unconfirmed|unknown|none|n\/a|-+)$/i;

const APPROXIMATE_RE =
  /\b(?:approx(?:imately)?|about|around|roughly|estimated?|est\.?|circa|or\s+so|up\s+to|at\s+(?:least|most)|under|over|below|above|max(?:imum)?|min(?:imum)?|between|ish)\b|~|\d[\d,.]*k?\s*(?:-|–|to)\s*(?:₹|rs\.?\s*|inr\s*|\$|€|£)?\s*\d|\b\w+-ish\b/i;

const CONDITIONAL_RE =
  /\b(?:maybe|possibly|perhaps|might|could|may\s+be|if\s+(?:needed|required|possible|approved|budget|applicable)|subject\s+to|depending\s+on|pending|tentative(?:ly)?|ideally|hopefully|optionally|optional|unclear|unconfirmed|to\s+be\s+confirmed|tbd|tbc)\b/i;

const EXPLICIT_CONFLICT_RE =
  /\b(?:conflict(?:ing|s)?|contradict(?:s|ory|ion)?|inconsistent|versus)\b/i;

const COMPETING_VS_RE =
  /\b\d[\d,.]*\s*(?:pages?|screens?|views?|sections?|videos?|posters?|concepts?|days?|weeks?|months?)\b.*\b(?:vs\.?|or)\b.*\b\d[\d,.]*\s*(?:pages?|screens?|views?|sections?|videos?|posters?|concepts?|days?|weeks?|months?)\b/i;

const COMPETING_BUDGET_RE =
  /(?:₹|rs\.?|inr|\$|€|£)\s*\d[\d,.]*k?.*\b(?:vs\.?|or)\b.*(?:₹|rs\.?|inr|\$|€|£)\s*\d[\d,.]*k?/i;

const RELATIVE_TIME_RE =
  /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thurs|fri|sat|sun|tomorrow|tonight|next\s+(?:week|month|weekend|year)|this\s+(?:week|month|weekend)|(?:in|within)\s+\d+\s+(?:days?|weeks?|months?)|end\s+of\s+(?:the\s+)?(?:day|week|month|year)|q[1-4]|eod|eow|eom|asap|soon|quickly)\b/i;

const CORE_UNRESOLVED_ORDER: readonly BriefFieldKey[] = [
  "deliverable",
  "scope",
  "budget",
  "deadline",
];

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

function formatNaturalList(values: string[]): string {
  const unique = deduplicateOrdered(values);
  if (unique.length === 0) return "";
  if (unique.length === 1) return unique[0];
  if (unique.length === 2) return `${unique[0]} and ${unique[1]}`;
  return `${unique.slice(0, -1).join(", ")} and ${unique[unique.length - 1]}`;
}

export function isPlaceholderBriefValue(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length === 0 || PLACEHOLDER_VALUE_RE.test(trimmed);
}

function hasVagueTerm(text: string): boolean {
  for (const entry of VAGUE_LEXICON) {
    entry.pattern.lastIndex = 0;
    if (entry.pattern.test(text)) return true;
  }
  return false;
}

function detectEditedFieldQualifiers(
  key: BriefFieldKey,
  value: string
): {
  status: BriefFieldStatus;
  isApproximate: boolean;
  isConditional: boolean;
  qualifications: string[];
} {
  const trimmed = value.trim();
  if (isPlaceholderBriefValue(trimmed)) {
    return {
      status: "missing",
      isApproximate: false,
      isConditional: false,
      qualifications: [],
    };
  }

  const qualifications: string[] = [];
  const isConflict =
    EXPLICIT_CONFLICT_RE.test(trimmed) ||
    COMPETING_VS_RE.test(trimmed) ||
    COMPETING_BUDGET_RE.test(trimmed);

  if (isConflict) {
    qualifications.push("Conflicting values noted");
    return {
      status: "conflict",
      isApproximate: false,
      isConditional: false,
      qualifications,
    };
  }

  const isApproximate = APPROXIMATE_RE.test(trimmed);
  if (isApproximate) {
    qualifications.push("Approximate or range value");
  }

  const isConditional = CONDITIONAL_RE.test(trimmed);
  if (isConditional) {
    qualifications.push("Conditional or tentative");
  }

  const hedges = findHedgesInClause(trimmed);
  for (const h of hedges) {
    qualifications.push(`Qualified by "${h.phrase}"`);
  }

  const isRelativeDate = key === "deadline" && RELATIVE_TIME_RE.test(trimmed);
  if (isRelativeDate) {
    qualifications.push("Relative or unanchored timeframe");
  }

  const vague =
    (key === "design" ||
      key === "definition_of_done" ||
      key === "scope" ||
      key === "budget" ||
      key === "deadline") &&
    hasVagueTerm(trimmed);
  if (vague) {
    qualifications.push("Contains unspecific wording");
  }

  const isUnclear =
    isApproximate ||
    isConditional ||
    hedges.length > 0 ||
    isRelativeDate ||
    vague;

  return {
    status: isUnclear ? "unclear" : "confirmed",
    isApproximate,
    isConditional,
    qualifications: deduplicateOrdered(qualifications),
  };
}

/**
 * Updates a BriefField when the user edits its value in the Brief tab.
 * Clears stale conflictNote/unclearHints from the original extraction and
 * recomputes `isConfirmed` from the new value so edits immediately take precedence.
 */
export function updateBriefFieldValue(
  field: BriefField,
  nextValue: string
): BriefField {
  const { status } = detectEditedFieldQualifiers(field.key, nextValue);
  return {
    key: field.key,
    label: field.label,
    value: nextValue,
    isConfirmed: status === "confirmed",
  };
}

function stripClientWrotePrefix(hint: string): string {
  const match = /^Client wrote\s+"([\s\S]+)"$/i.exec(hint.trim());
  return match ? match[1].trim() : hint.trim();
}

/**
 * Builds the structured representation of the CURRENT Brief fields (primary source of truth).
 * Optionally enriches unedited fields with any co-occurring unclear/check findings from analysis
 * without letting original findings override fields that the user has edited.
 */
export function buildStructuredBriefFields(
  fields: BriefField[],
  options?: {
    findings?: Finding[];
    editedKeys?: ReadonlySet<BriefFieldKey>;
  }
): StructuredBriefField[] {
  const findings = options?.findings ?? [];
  const editedKeys = options?.editedKeys;

  const unclearByCat = new Map<BriefFieldKey, PresentFinding[]>();
  const checkByCat = new Map<BriefFieldKey, ConflictFinding[]>();

  for (const f of findings) {
    if (isPresentFinding(f) && f.label === "unclear") {
      const list = unclearByCat.get(f.category) ?? [];
      list.push(f);
      unclearByCat.set(f.category, list);
    } else if (f.label === "check") {
      const list = checkByCat.get(f.category) ?? [];
      list.push(f);
      checkByCat.set(f.category, list);
    }
  }

  return fields.map((field) => {
    const isEdited = Boolean(editedKeys?.has(field.key));
    const trimmed = field.value.trim();
    const isPlaceholder = isPlaceholderBriefValue(trimmed);

    // Unedited check findings (e.g. single-page + shop tension)
    const checkFindings = !isEdited ? checkByCat.get(field.key) ?? [] : [];
    const checkNote = checkFindings[0]?.reason;

    if (isPlaceholder) {
      if (field.conflictNote) {
        return {
          key: field.key,
          label: field.label,
          value: trimmed || "To be confirmed",
          status: "conflict",
          answered: false,
          isConfirmed: false,
          isApproximate: false,
          isConditional: false,
          qualifications: [field.conflictNote],
          conflictNote: field.conflictNote,
        };
      }

      const hints = field.unclearHints ?? [];
      const extractedUnclear = !isEdited ? unclearByCat.get(field.key) ?? [] : [];
      const rawHintTexts = deduplicateOrdered([
        ...hints.map(stripClientWrotePrefix),
        ...extractedUnclear.map((u) => u.quote),
      ]);

      if (rawHintTexts.length > 0) {
        const joinedHints = rawHintTexts.join("; ");
        const isApproximate = APPROXIMATE_RE.test(joinedHints);
        const isConditional = CONDITIONAL_RE.test(joinedHints);
        return {
          key: field.key,
          label: field.label,
          value: trimmed || "To be confirmed",
          status: "unclear",
          answered: false,
          isConfirmed: false,
          isApproximate,
          isConditional,
          qualifications: rawHintTexts,
          unclearHints: hints.length > 0 ? hints : rawHintTexts.map((q) => `Client wrote "${q}"`),
          ...(checkNote ? { checkNote } : {}),
        };
      }

      if (checkNote) {
        return {
          key: field.key,
          label: field.label,
          value: trimmed || "To be confirmed",
          status: "check",
          answered: false,
          isConfirmed: false,
          isApproximate: false,
          isConditional: false,
          qualifications: [checkNote],
          checkNote,
        };
      }

      return {
        key: field.key,
        label: field.label,
        value: trimmed || "To be confirmed",
        status: "missing",
        answered: false,
        isConfirmed: false,
        isApproximate: false,
        isConditional: false,
        qualifications: [],
      };
    }

    // If an unedited unresolved field carries a conflictNote, treat the whole field as conflict
    if (field.conflictNote && !isEdited && !field.isConfirmed) {
      return {
        key: field.key,
        label: field.label,
        value: trimmed || "To be confirmed",
        status: "conflict",
        answered: !isPlaceholder,
        isConfirmed: false,
        isApproximate: false,
        isConditional: false,
        qualifications: [field.conflictNote],
        conflictNote: field.conflictNote,
      };
    }

    // Non-placeholder value: evaluate current field value as primary truth
    const analyzed = detectEditedFieldQualifiers(field.key, trimmed);
    const status: BriefFieldStatus =
      analyzed.status === "confirmed" && !field.isConfirmed && isEdited
        ? "confirmed"
        : analyzed.status === "confirmed" && !field.isConfirmed && !isEdited
          ? "unclear"
          : analyzed.status;

    const extraUnclear = !isEdited ? unclearByCat.get(field.key) ?? [] : [];
    const extraQualifications = extraUnclear.map(
      (u) => `Additional unconfirmed mention: "${u.quote}"`
    );

    const qualifications = deduplicateOrdered([
      ...analyzed.qualifications,
      ...extraQualifications,
      ...(!isEdited && field.conflictNote ? [field.conflictNote] : []),
      ...(checkNote ? [checkNote] : []),
    ]);

    return {
      key: field.key,
      label: field.label,
      value: trimmed,
      status,
      answered: true,
      isConfirmed: status === "confirmed",
      isApproximate: analyzed.isApproximate,
      isConditional: analyzed.isConditional,
      qualifications,
      ...(field.conflictNote && (status === "conflict" || !isEdited)
        ? { conflictNote: field.conflictNote }
        : {}),
      ...(extraUnclear.length > 0
        ? { unclearHints: extraUnclear.map((u) => `Client wrote "${u.quote}"`) }
        : {}),
      ...(checkNote ? { checkNote } : {}),
    };
  });
}

function splitFieldTokens(value: string): string[] {
  if (isPlaceholderBriefValue(value)) return [];
  return value
    .split(/[,;]+|\band\b/i)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);
}

/**
 * Identifies values present in the initial Brief that are no longer present in ANY current Brief field.
 * Used to forbid the AI from reintroducing removed requirements out of supporting context.
 */
export function computeRemovedBriefItems(
  initialFields: BriefField[],
  currentFields: BriefField[]
): string[] {
  if (initialFields.length === 0) return [];
  const currentCombined = currentFields
    .filter((f) => !isPlaceholderBriefValue(f.value))
    .map((f) => f.value.toLowerCase())
    .join(" | ");

  const normalizedCurrent = currentFields
    .filter((f) => !isPlaceholderBriefValue(f.value))
    .map((f) => f.value.toLowerCase().replace(/-/g, " "))
    .join(" | ");

  const removed: string[] = [];
  for (const init of initialFields) {
    if (isPlaceholderBriefValue(init.value)) continue;
    for (const token of splitFieldTokens(init.value)) {
      const lower = token.toLowerCase();
      const normLower = lower.replace(/-/g, " ");
      if (!currentCombined.includes(lower) && !normalizedCurrent.includes(normLower)) {
        removed.push(token);
      }
    }
  }
  return deduplicateOrdered(removed);
}

export function computeBriefSignature(fields: StructuredBriefField[]): string {
  return JSON.stringify(
    fields.map((f) => ({
      k: f.key,
      v: f.value.trim(),
      s: f.status,
      a: f.isApproximate,
      c: f.isConditional,
      q: f.qualifications,
      cn: f.conflictNote ?? "",
      ch: f.checkNote ?? "",
    }))
  );
}

function articleFor(phrase: string): "a" | "an" {
  const firstWord = phrase.trim().toLowerCase();
  if (/^(?:[aeiou]|hour|honest|honor)/i.test(firstWord) && !/^(?:uni|use|user|one\b)/i.test(firstWord)) {
    return "an";
  }
  return "a";
}

function lowerFirst(str: string): string {
  if (!str) return str;
  // Preserve acronyms/proper nouns like "CRM", "SEO", "React", "Next.js", "iOS", "API"
  if (
    /^[A-Z]{2,}\b/.test(str) ||
    /^(?:Next\.js|WordPress|Shopify|Webflow|React|Flutter|Figma|Stripe|PayPal|HubSpot|WhatsApp|YouTube|Instagram|LinkedIn|Google|AWS|Vercel|Netlify|Cloudflare|GoDaddy|Android|iOS)\b/.test(
      str
    )
  ) {
    return str;
  }
  return str.charAt(0).toLowerCase() + str.slice(1);
}

function parseFieldList(value: string): string[] {
  const trimmed = value.trim();
  if (!trimmed || isPlaceholderBriefValue(trimmed)) return [];
  // Split comma/semicolon lists and trailing "and" conjunctions cleanly
  const commaParts = trimmed
    .split(/\s*[;,]\s*/)
    .flatMap((part) => part.split(/\s+and\s+/i))
    .map((p) => p.trim())
    .filter(Boolean);
  return deduplicateOrdered(commaParts);
}

function extractUnclearPhrase(field: StructuredBriefField): string | null {
  if (field.answered) return field.value;
  if (field.unclearHints && field.unclearHints.length > 0) {
    const raw = stripClientWrotePrefix(field.unclearHints[0]);
    return raw.replace(/^(?:maybe|probably|possibly|perhaps)\s+/i, "").trim();
  }
  return null;
}

function canAttachScopeAsAdjective(deliverable: string, scope: string): boolean {
  const delLower = deliverable.toLowerCase();
  const scopeLower = scope.toLowerCase();
  // Avoid redundant "2-video video" or "3-logo-concept logo"
  if (delLower.includes("video") && scopeLower.includes("video")) return false;
  if (delLower.includes("poster") && scopeLower.includes("poster")) return false;
  if (delLower.includes("brochure") && scopeLower.includes("brochure")) return false;
  if (delLower.includes("social media") && scopeLower.includes("post")) return false;
  if (delLower.includes("logo") && scopeLower.includes("concept")) return false;

  return /\b(?:pages?|screens?|views?|sections?)\b/i.test(scopeLower);
}

function formatScopeAdjective(scope: string): string {
  return scope
    .trim()
    .replace(/\b(\d+)\s+pages?\b/gi, "$1-page")
    .replace(/\b(\d+)\s+screens?\b/gi, "$1-screen")
    .replace(/\b(\d+)\s+views?\b/gi, "$1-view")
    .replace(/\b(\d+)\s+sections?\b/gi, "$1-section")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\s+pages?\b/gi, "$1-page")
    .replace(/^about\s+/i, "approximately ");
}

function normalizeExclusionItem(raw: string): string {
  return raw
    .trim()
    .replace(/^(?:no|without|not\s+including|exclude|excluding)\s+/i, "")
    .replace(/^(?:an?|the)\s+/i, "")
    .trim();
}

function formatExclusionSentence(exclusionValue: string): string {
  const items = parseFieldList(exclusionValue)
    .map(normalizeExclusionItem)
    .filter(Boolean);
  if (items.length === 0) return "";
  const formatted = items.map((item, idx) =>
    idx === 0 ? item.charAt(0).toUpperCase() + item.slice(1) : lowerFirst(item)
  );
  if (formatted.length === 1) {
    return `${formatted[0]} is excluded from the project scope.`;
  }
  return `${formatNaturalList(formatted)} are excluded from the project scope.`;
}

function formatContentSentence(contentValue: string): string {
  const trimmed = contentValue.trim().replace(/\.+$/, "");
  if (!trimmed) return "";
  if (/^(?:i['’]?ll|i\s+will|we['’]?ll|we\s+will)\s+(?:send|provide|supply|share|give)\b/i.test(trimmed)) {
    const rest = trimmed.replace(
      /^(?:i['’]?ll|i\s+will|we['’]?ll|we\s+will)\s+(?:send|provide|supply|share|give)\s+(?:all\s+)?/i,
      ""
    );
    return `The client will provide ${lowerFirst(rest)}.`;
  }
  if (/^client\s+(?:will|to|provides?|supplies?)/i.test(trimmed)) {
    return `The ${trimmed.charAt(0).toLowerCase() + trimmed.slice(1)}.`;
  }
  if (/^the\s+client\b/i.test(trimmed)) {
    return `${trimmed.charAt(0).toUpperCase() + trimmed.slice(1)}.`;
  }
  if (/^(?:you|agency|developer|freelancer|team)\s+(?:will|to)\b/i.test(trimmed)) {
    const rest = trimmed.replace(/^(?:you|agency|developer|freelancer|team)\s+(?:will|to)\s+/i, "");
    return `Content creation will be handled by the delivery team (${lowerFirst(rest)}).`;
  }
  if (/^(?:need\s+you\s+to\s+)/i.test(trimmed)) {
    const rest = trimmed.replace(/^need\s+you\s+to\s+/i, "");
    return `The delivery team is expected to ${lowerFirst(rest)}.`;
  }
  if (/^client$/i.test(trimmed)) {
    return "The client will supply the project content and assets.";
  }
  const clientParenMatch = /^client\s*\(([^)]+)\)$/i.exec(trimmed);
  if (clientParenMatch) {
    const inner = clientParenMatch[1].trim();
    const cleanedInner = inner.replace(
      /^(?:i['’]?ll|i\s+will|we['’]?ll|we\s+will)\s+(?:send|provide|supply|share|give)\s+(?:all\s+)?/i,
      ""
    );
    return `The client will supply ${lowerFirst(cleanedInner)}.`;
  }
  return `Content will be supplied as specified: ${lowerFirst(trimmed)}.`;
}

function formatBudgetPhrase(field: StructuredBriefField): string {
  const raw =
    field.status === "confirmed"
      ? field.value
      : extractUnclearPhrase(field) ?? field.value;
  const cleaned = raw.replace(/^budget\s*(?:is|of|:)?\s*/i, "").trim();
  if (!cleaned) return "";

  if (field.status === "confirmed") {
    if (/^(?:deposit|advance|upfront|monthly|retainer|total)\b/i.test(cleaned)) {
      return `confirmed budget terms are ${lowerFirst(cleaned)}`;
    }
    return `confirmed budget is ${cleaned}`;
  }

  // Unclear / approximate / conditional
  if (/^(?:around|about|approx|roughly|under|up\s+to|max|between|estimated)/i.test(cleaned)) {
    return `estimated budget is ${lowerFirst(cleaned)}`;
  }
  return `tentative budget is ${lowerFirst(cleaned)} (subject to confirmation)`;
}

function formatDeadlinePhrase(field: StructuredBriefField): string {
  const raw =
    field.status === "confirmed"
      ? field.value
      : extractUnclearPhrase(field) ?? field.value;
  const cleaned = raw.replace(/^(?:deadline|launch|due|completed|finish(?:ed)?)\s*(?:is|by|on|:)?\s*/i, "").trim();
  if (!cleaned) return "";

  if (field.status === "confirmed") {
    const cleanDate = cleaned.replace(/^(?:by|on|before)\s+/i, "").trim();
    return `target deadline is ${cleanDate || cleaned}`;
  }

  return `tentative timeline is ${lowerFirst(cleaned)} (subject to confirmation)`;
}

/**
 * Generates a concise, natural, professional deterministic project summary directly from
 * the CURRENT structured Brief fields. Used as the immediate/offline fallback when AI is
 * unavailable or unconfigured, and guaranteed never to mention removed or stale items.
 */
export function buildBriefFallbackSummary(
  structuredFields: StructuredBriefField[]
): string {
  const byKey = new Map<BriefFieldKey, StructuredBriefField>(
    structuredFields.map((f) => [f.key, f])
  );

  const hasAnySignal = structuredFields.some(
    (f) => f.answered || f.status === "unclear" || f.status === "conflict" || f.status === "check"
  );

  if (!hasAnySignal) {
    return "No project details have been confirmed yet. Fill in the brief fields to generate a project summary.";
  }

  const sentences: string[] = [];

  const deliverable = byKey.get("deliverable");
  const scope = byKey.get("scope");
  const feature = byKey.get("feature");
  const technology = byKey.get("technology");
  const exclusion = byKey.get("exclusion");
  const content = byKey.get("content");
  const design = byKey.get("design");
  const hosting = byKey.get("hosting");
  const revisions = byKey.get("revisions");
  const dod = byKey.get("definition_of_done");
  const budget = byKey.get("budget");
  const deadline = byKey.get("deadline");

  // 1. Opening overview sentence (Deliverable + Scope + Tech + Confirmed Features)
  const delConfirmed = deliverable?.status === "confirmed" ? deliverable.value : null;
  const delUnclear =
    deliverable && deliverable.status === "unclear"
      ? extractUnclearPhrase(deliverable)
      : null;
  const deliverablePhrase = delConfirmed ?? delUnclear;

  const scopeValue =
    scope && (scope.status === "confirmed" || (scope.status === "unclear" && scope.answered))
      ? scope.value
      : scope?.status === "unclear"
        ? extractUnclearPhrase(scope)
        : null;

  let opening = "";
  let scopeHandledInOpening = false;

  if (deliverablePhrase) {
    const delLower = lowerFirst(deliverablePhrase);
    const qualifiedDel = delUnclear && !delConfirmed ? `tentative ${delLower}` : delLower;

    if (scopeValue && canAttachScopeAsAdjective(deliverablePhrase, scopeValue)) {
      const adj = lowerFirst(formatScopeAdjective(scopeValue));
      opening = `The project involves developing ${articleFor(adj)} ${adj} ${delLower}`;
      scopeHandledInOpening = true;
    } else if (scopeValue && scopeValue.toLowerCase() === lowerFirst(deliverablePhrase)) {
      opening = `The project involves ${lowerFirst(scopeValue)}`;
      scopeHandledInOpening = true;
    } else if (scopeValue) {
      opening = `The project involves ${articleFor(qualifiedDel)} ${qualifiedDel} covering ${lowerFirst(scopeValue)}`;
      scopeHandledInOpening = true;
    } else {
      opening = `The project involves developing ${articleFor(qualifiedDel)} ${qualifiedDel}`;
    }
  } else if (scopeValue) {
    opening = `The project scope covers ${lowerFirst(scopeValue)}`;
    scopeHandledInOpening = true;
  }

  const techConfirmed = technology?.status === "confirmed" ? technology.value : null;
  if (techConfirmed) {
    const techList = formatNaturalList(parseFieldList(techConfirmed));
    opening = opening
      ? `${opening} using ${techList}`
      : `The project will be built using ${techList}`;
  }

  const confirmedFeatures =
    feature?.status === "confirmed" ? parseFieldList(feature.value).map(lowerFirst) : [];
  const unclearFeatureText =
    feature?.status === "unclear" ? extractUnclearPhrase(feature) : null;

  if (confirmedFeatures.length > 0) {
    const featText = formatNaturalList(confirmedFeatures);
    opening = opening
      ? `${opening}, featuring ${featText}`
      : `The project features ${featText}`;
  } else if (unclearFeatureText) {
    const featText = lowerFirst(unclearFeatureText);
    opening = opening
      ? `${opening}, potentially featuring ${featText}`
      : `The project is expected to include ${featText} (subject to confirmation)`;
  }

  if (opening) {
    sentences.push(`${opening}.`);
  }

  // Additional unconfirmed feature note if confirmed features also exist
  if (confirmedFeatures.length > 0 && feature?.unclearHints && feature.unclearHints.length > 0) {
    const extraHint = stripClientWrotePrefix(feature.unclearHints[0])
      .replace(/^(?:maybe|perhaps|possibly)\s+/i, "")
      .trim();
    if (extraHint) {
      sentences.push(`${extraHint.charAt(0).toUpperCase() + extraHint.slice(1)} is also under consideration pending confirmation.`);
    }
  }

  // 2. Exclusions
  if (exclusion?.status === "confirmed" && exclusion.value) {
    const exclSentence = formatExclusionSentence(exclusion.value);
    if (exclSentence) sentences.push(exclSentence);
  }

  // 3. Content responsibilities
  if (content?.status === "confirmed" && content.value) {
    const contentSentence = formatContentSentence(content.value);
    if (contentSentence) sentences.push(contentSentence);
  } else if (content?.status === "unclear" && content.answered) {
    sentences.push(`Content responsibilities remain tentative (${lowerFirst(content.value)}).`);
  }

  // 4. Design, Hosting, Revisions, Definition of done (when explicitly answered/confirmed)
  const opsDetails: string[] = [];
  if (design?.status === "confirmed" && design.value) {
    opsDetails.push(`design direction follows ${lowerFirst(design.value)}`);
  }
  if (hosting?.status === "confirmed" && hosting.value) {
    opsDetails.push(`hosting/domain is set to ${hosting.value}`);
  }
  if (revisions?.status === "confirmed" && revisions.value) {
    opsDetails.push(`revisions cover ${lowerFirst(revisions.value)}`);
  }
  if (dod?.status === "confirmed" && dod.value) {
    opsDetails.push(`acceptance criteria require ${lowerFirst(dod.value)}`);
  }
  if (opsDetails.length > 0) {
    const joined = opsDetails.join("; ");
    sentences.push(`${joined.charAt(0).toUpperCase() + joined.slice(1)}.`);
  }

  // 5. Budget & Deadline (confirmed, unclear/approximate, or core unresolved)
  const hasBudgetSignal =
    budget && (budget.status === "confirmed" || budget.status === "unclear");
  const hasDeadlineSignal =
    deadline && (deadline.status === "confirmed" || deadline.status === "unclear");

  const budgetPhrase = hasBudgetSignal ? formatBudgetPhrase(budget) : "";
  const deadlinePhrase = hasDeadlineSignal ? formatDeadlinePhrase(deadline) : "";

  if (budgetPhrase && deadlinePhrase) {
    sentences.push(
      `The ${budgetPhrase}, and the ${deadlinePhrase}.`
    );
  } else if (budgetPhrase) {
    if (deadline?.status === "missing") {
      sentences.push(`The ${budgetPhrase}, while the delivery deadline remains to be confirmed.`);
    } else {
      sentences.push(`The ${budgetPhrase}.`);
    }
  } else if (deadlinePhrase) {
    if (budget?.status === "missing") {
      sentences.push(`The ${deadlinePhrase}, while the budget remains to be confirmed.`);
    } else {
      sentences.push(`The ${deadlinePhrase}.`);
    }
  }

  // 6. Conflicts & Checks (never pick a winner)
  const conflictFields = structuredFields.filter(
    (f) => f.status === "conflict" || Boolean(f.conflictNote)
  );
  if (conflictFields.length > 0) {
    const labels = formatNaturalList(
      conflictFields.map((f) => f.label.toLowerCase())
    );
    sentences.push(
      `Conflicting requirements for ${labels} need clarification before confirming scope.`
    );
  }

  const checkFields = structuredFields.filter((f) => f.status === "check" || Boolean(f.checkNote));
  if (checkFields.length > 0) {
    sentences.push(
      checkFields[0].checkNote
        ? `${checkFields[0].checkNote.replace(/\.+$/, "")}.`
        : "Some requested features may conflict with the stated scope and require confirmation."
    );
  }

  // 7. Key missing core fields (briefly, only if not already mentioned above and not dominating)
  const missingCore: string[] = [];
  for (const key of CORE_UNRESOLVED_ORDER) {
    const f = byKey.get(key);
    if (!f || f.status !== "missing") continue;
    if (key === "scope" && scopeHandledInOpening) continue;
    if (key === "deadline" && budgetPhrase) continue; // already noted above
    if (key === "budget" && deadlinePhrase) continue; // already noted above
    missingCore.push(f.label.toLowerCase());
  }

  if (missingCore.length > 0 && sentences.length > 0) {
    const formattedMissing = formatNaturalList(missingCore);
    sentences.push(
      `${formattedMissing.charAt(0).toUpperCase() + formattedMissing.slice(1)} ${
        missingCore.length === 1 ? "remains" : "remain"
      } to be confirmed.`
    );
  }

  if (sentences.length === 0) {
    // Only unclear/check/missing without deliverable/scope/budget/deadline
    const unclearNames = structuredFields
      .filter((f) => f.status === "unclear")
      .map((f) => f.label.toLowerCase());
    if (unclearNames.length > 0) {
      return `Initial project details (${formatNaturalList(unclearNames)}) require clarification before confirming the brief.`;
    }
    return "No project details have been confirmed yet. Fill in the brief fields to generate a project summary.";
  }

  return sentences.join(" ").replace(/\s{2,}/g, " ").trim();
}

const META_PREFIX_RE = /^(?:project\s+summary|summary|overview)\s*:\s*/i;

/**
 * Cleans and validates an AI-generated summary against the current Brief fields and removed items.
 */
export function validateAiSummaryResponse(
  rawSummary: string | null | undefined,
  payload?: Pick<StructuredSummaryPayload, "fields" | "removedItems">
): { valid: boolean; cleaned: string; reason?: string } {
  if (!rawSummary || typeof rawSummary !== "string") {
    return { valid: false, cleaned: "", reason: "Empty summary" };
  }

  let cleaned = rawSummary.trim();
  // Strip wrapping quotes if the model returned quoted text
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  cleaned = cleaned.replace(META_PREFIX_RE, "").trim();

  if (cleaned.length < 12) {
    return { valid: false, cleaned: "", reason: "Summary too short" };
  }
  if (cleaned.startsWith("{") || cleaned.startsWith("[") || /^[-*•]\s+/m.test(cleaned)) {
    return { valid: false, cleaned: "", reason: "Invalid formatting (JSON or bullet list)" };
  }

  if (payload && payload.removedItems.length > 0) {
    const lowerSummary = cleaned.toLowerCase();
    for (const removed of payload.removedItems) {
      const escaped = removed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`\\b${escaped}\\b`, "i");
      if (re.test(lowerSummary)) {
        return {
          valid: false,
          cleaned: "",
          reason: `Reintroduced removed item "${removed}"`,
        };
      }
    }
  }

  return { valid: true, cleaned };
}
