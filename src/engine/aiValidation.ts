import {
  CURRENCY_WORD_SYMBOLS,
  EXTENDED_NUMBER_WORDS,
  MAGNITUDE_MULTIPLIERS,
  VAGUE_LEXICON,
} from "./lexicons";
import { parseSpelledNumber } from "./numbers";
import type { Category, Span } from "./types";

export type AiCommitment =
  | "firm"
  | "optional"
  | "conditional"
  | "hypothetical"
  | "question"
  | "existing_state"
  | "third_party_example"
  | "negated";

export type ValidatedAiFinding = {
  label: "confirmed" | "unclear";
  commitment?: AiCommitment;
  category: Category;
  quote: string;
  value?: string;
  note: string;
  budgetRole?: string;
};

export type ValidatedAiConflict = {
  label: "conflict" | "check";
  category: Category;
  quoteA: string;
  quoteB: string;
  reason: string;
  isCorrection?: boolean;
};

export type ValidatedAiResponse = {
  findings: ValidatedAiFinding[];
  conflicts: ValidatedAiConflict[];
  irrelevantCategories: Category[];
};

export const VALID_CATEGORIES = new Set<Category>([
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

const VALID_COMMITMENTS = new Set<AiCommitment>([
  "firm",
  "optional",
  "conditional",
  "hypothetical",
  "question",
  "existing_state",
  "third_party_example",
  "negated",
]);

const MAX_FINDINGS = 80;
const MAX_CONFLICTS = 30;
const MAX_IRRELEVANT = 12;
const MAX_QUOTE_CHARS = 600;
const MAX_VALUE_CHARS = 200;
const MAX_NOTE_CHARS = 300;
const MAX_ROLE_CHARS = 40;

function readBoundedString(
  val: unknown,
  maxLen: number
): string | undefined {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > maxLen) return undefined;
  return trimmed;
}

/**
 * B.1 Runtime schema validator for untrusted Groq JSON payloads.
 * Caps array/string lengths, validates category/label/commitment enums, and drops
 * malformed items individually without ever throwing.
 */
export function validateRawAiResponse(raw: unknown): ValidatedAiResponse {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { findings: [], conflicts: [], irrelevantCategories: [] };
  }

  const record = raw as Record<string, unknown>;
  const findings: ValidatedAiFinding[] = [];
  const conflicts: ValidatedAiConflict[] = [];
  const irrelevantCategories: Category[] = [];

  if (Array.isArray(record.findings)) {
    for (const item of record.findings.slice(0, MAX_FINDINGS)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const r = item as Record<string, unknown>;

      if (typeof r.category !== "string" || !VALID_CATEGORIES.has(r.category as Category)) {
        continue;
      }
      const category = r.category as Category;

      // Keep raw string bounds (untrimmed quote allowed up to limit; blank checked below)
      if (typeof r.quote !== "string" || r.quote.length === 0 || r.quote.length > MAX_QUOTE_CHARS) {
        continue;
      }
      if (r.quote.trim().length === 0) continue;

      let commitment: AiCommitment | undefined;
      if (r.commitment !== undefined) {
        if (
          typeof r.commitment === "string" &&
          VALID_COMMITMENTS.has(r.commitment as AiCommitment)
        ) {
          commitment = r.commitment as AiCommitment;
        } else {
          continue; // invalid commitment enum -> drop entry
        }
      }

      let label: "confirmed" | "unclear";
      if (r.label === "confirmed" || r.label === "unclear") {
        label = r.label;
      } else if (commitment) {
        label = commitment === "firm" || commitment === "negated" ? "confirmed" : "unclear";
      } else {
        continue;
      }

      const value = readBoundedString(r.value, MAX_VALUE_CHARS);
      const budgetRole = readBoundedString(r.budgetRole, MAX_ROLE_CHARS);
      const note =
        readBoundedString(r.note, MAX_NOTE_CHARS) ??
        (label === "confirmed" ? "Explicitly stated" : "Needs clarification");

      findings.push({
        label,
        ...(commitment ? { commitment } : {}),
        category,
        quote: r.quote,
        ...(value ? { value } : {}),
        note,
        ...(budgetRole ? { budgetRole } : {}),
      });
    }
  }

  if (Array.isArray(record.conflicts)) {
    for (const item of record.conflicts.slice(0, MAX_CONFLICTS)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const r = item as Record<string, unknown>;

      if (typeof r.category !== "string" || !VALID_CATEGORIES.has(r.category as Category)) {
        continue;
      }
      if (r.label !== "conflict" && r.label !== "check") continue;
      if (
        typeof r.quoteA !== "string" ||
        r.quoteA.trim().length === 0 ||
        r.quoteA.length > MAX_QUOTE_CHARS
      ) {
        continue;
      }
      if (
        typeof r.quoteB !== "string" ||
        r.quoteB.trim().length === 0 ||
        r.quoteB.length > MAX_QUOTE_CHARS
      ) {
        continue;
      }

      const reason =
        readBoundedString(r.reason, MAX_NOTE_CHARS) ??
        "Conflicting statements in request.";
      const isCorrection =
        typeof r.isCorrection === "boolean" ? r.isCorrection : undefined;

      conflicts.push({
        label: r.label,
        category: r.category as Category,
        quoteA: r.quoteA,
        quoteB: r.quoteB,
        reason,
        ...(isCorrection !== undefined ? { isCorrection } : {}),
      });
    }
  }

  if (Array.isArray(record.irrelevantCategories)) {
    for (const cat of record.irrelevantCategories.slice(0, MAX_IRRELEVANT)) {
      if (typeof cat === "string" && VALID_CATEGORIES.has(cat as Category)) {
        if (!irrelevantCategories.includes(cat as Category)) {
          irrelevantCategories.push(cat as Category);
        }
      }
    }
  }

  return { findings, conflicts, irrelevantCategories };
}

function normalizeChar(ch: string): string {
  const nfkc = ch.normalize("NFKC");
  return nfkc
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u2013\u2014\u2212]/g, "-");
}

function buildNormalizedTextWithMap(text: string): {
  norm: string;
  toOrigStart: number[];
  toOrigEnd: number[];
} {
  let norm = "";
  const toOrigStart: number[] = [];
  const toOrigEnd: number[] = [];
  let inWhitespace = false;

  let i = 0;
  while (i < text.length) {
    const cp = text.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;
    const rawUnit = text.slice(i, i + step);

    if (/\s/.test(rawUnit)) {
      if (norm.length > 0 && !inWhitespace) {
        norm += " ";
        toOrigStart.push(i);
        toOrigEnd.push(i + step);
        inWhitespace = true;
      } else if (inWhitespace) {
        toOrigEnd[toOrigEnd.length - 1] = i + step;
      }
    } else {
      inWhitespace = false;
      const mapped = normalizeChar(rawUnit);
      for (let j = 0; j < mapped.length; j++) {
        norm += mapped[j];
        toOrigStart.push(i);
        toOrigEnd.push(i + step);
      }
    }

    i += step;
  }

  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    toOrigStart.pop();
    toOrigEnd.pop();
  }

  return { norm, toOrigStart, toOrigEnd };
}

function normalizeQueryString(q: string): string {
  return normalizeChar(q).trim().replace(/\s+/g, " ");
}

/**
 * B.2 Finds the first unclaimed occurrence of `quote` in `text`.
 * First checks exact matches; if typographic differences exist (curly quotes,
 * dashes, NFKC forms, or collapsed whitespace), maps normalized match offsets
 * back to exact character indices in the original text.
 */
export function findBestVerbatimSpanNormalized(
  text: string,
  quote: string,
  takenSpans: Span[]
): { span: Span; verbatimQuote: string } {
  if (!quote || quote.trim().length === 0) {
    return { span: { start: -1, end: -1 }, verbatimQuote: quote };
  }

  const isClaimed = (cand: Span): boolean =>
    takenSpans.some((s) => cand.start < s.end && s.start < cand.end);

  // Pass 1: exact substring match (deterministic first unclaimed occurrence)
  let searchFrom = 0;
  while (searchFrom <= text.length - quote.length) {
    const idx = text.indexOf(quote, searchFrom);
    if (idx === -1) break;
    const candidate = { start: idx, end: idx + quote.length };
    if (!isClaimed(candidate)) {
      return { span: candidate, verbatimQuote: quote };
    }
    searchFrom = idx + 1;
  }

  // Pass 2: NFKC / curly-quote / dash / whitespace normalized fallback with exact reverse map
  const normQuery = normalizeQueryString(quote);
  if (!normQuery) {
    return { span: { start: -1, end: -1 }, verbatimQuote: quote };
  }

  const { norm, toOrigStart, toOrigEnd } = buildNormalizedTextWithMap(text);
  let normFrom = 0;
  while (normFrom <= norm.length - normQuery.length) {
    const idx = norm.indexOf(normQuery, normFrom);
    if (idx === -1) break;
    const origStart = toOrigStart[idx];
    const origEnd = toOrigEnd[idx + normQuery.length - 1];
    if (origStart !== undefined && origEnd !== undefined && origStart < origEnd) {
      const candidate = { start: origStart, end: origEnd };
      if (!isClaimed(candidate)) {
        return {
          span: candidate,
          verbatimQuote: text.slice(origStart, origEnd),
        };
      }
    }
    normFrom = idx + 1;
  }

  return { span: { start: -1, end: -1 }, verbatimQuote: quote };
}

const SCOPE_CUE_RE =
  /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|single|multi|few|several|many|some|couple|page|pages|pg|pgs|screen|screens|view|views|section|sections|module|modules|workflow|workflows|slide|slides|endpoint|endpoints|item|items|product|products|video|videos|poster|posters|brochure|brochures|post|posts|concept|concepts|size|small|medium|large|basic|standard|usual|etc)\b/i;

const DEADLINE_CUE_RE =
  /\b(?:\d+|january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat|sunday|sun|tomorrow|tonight|today|asap|urgent|quick|quickly|fast|soon|rush|hurry|day|days|week|weeks|weekend|month|months|year|years|q[1-4]|eod|eow|eom|deadline|due|launch|schedule|timeline|tbd)\b/i;

const CURRENCY_SYMBOL_RE = /[₹$€£]/;
const CURRENCY_WORDS_ALT = Object.keys(CURRENCY_WORD_SYMBOLS).join("|");
const NUMBER_WORDS_ALT = Object.keys(EXTENDED_NUMBER_WORDS).join("|");
const MAGNITUDE_ALT = Object.keys(MAGNITUDE_MULTIPLIERS).join("|");

const BUDGET_CUE_RE = new RegExp(
  `(?:[₹$€£]|\\d|\\b(?:${CURRENCY_WORDS_ALT}|${NUMBER_WORDS_ALT}|${MAGNITUDE_ALT}|budget|cost|price|pricing|fee|rate|affordable|cheap|reasonable|retainer|deposit|advance|upfront|milestone|balance|total|quote|estimate|tbd)\\b)`,
  "i"
);

const HOSTING_CUE_RE =
  /\b(?:hosting|host|domain|server|cloud|dns|ssl|cpanel|vercel|netlify|godaddy|namecheap|cloudflare|aws|firebase|hostinger|bluehost|siteground|digitalocean|github\s+pages|heroku|render|deploy|deployment)\b/i;

const TECH_CUE_RE =
  /\b(?:react|next\.?js|node\.?js|node|wordpress|shopify|wix|webflow|squarespace|flutter|django|figma|vue|angular|laravel|typescript|javascript|python|php|ruby|rails|java|swift|kotlin|html|css|tailwind|postgres|mysql|mongo|mongodb|supabase|stripe|razorpay|hubspot|salesforce|airtable|notion|zapier|cms|crm|api|graphql|rest|backend|frontend|database|tech|stack|platform|framework|software|plugin|theme)\b/i;

const OTHER_CATEGORY_CUE_RE =
  /\b(?:website|site|landing\s+page|web\s+app|mobile\s+app|app|portfolio|dashboard|portal|logo|brochure|poster|video|blog|newsletter|store|shop|crm|cms|login|log\s+in|sign\s*in|sign\s*up|register|registration|booking|appointment|payment|checkout|cart|gallery|search|chat|contact\s+form|dark\s+mode|reviews|analytics|seo|email|content|photos?|copy|text|images?|assets?|revisions?|changes?|edits?|approved?|sign[-\s]?off|lighthouse|wcag|speed|accessible)\b/i;

function hasAnyCategoryCue(quote: string): boolean {
  if (
    SCOPE_CUE_RE.test(quote) ||
    DEADLINE_CUE_RE.test(quote) ||
    BUDGET_CUE_RE.test(quote) ||
    HOSTING_CUE_RE.test(quote) ||
    TECH_CUE_RE.test(quote) ||
    OTHER_CATEGORY_CUE_RE.test(quote)
  ) {
    return true;
  }
  return VAGUE_LEXICON.some((v) => {
    v.pattern.lastIndex = 0;
    return v.pattern.test(quote);
  });
}

/**
 * B.3 Validates whether an extracted quote plausibly belongs to its AI category.
 * If blatantly mismatched (e.g. "$500" under scope, or "Vercel" under technology),
 * re-routes to the obvious category, downgrades to `unclear` when another cue exists,
 * or marks `drop: true` when the quote contains zero cues for any category (F7).
 */
export function validateCategoryQuoteCompatibility(
  category: Category,
  label: "confirmed" | "unclear",
  quote: string,
  note: string
): {
  category: Category;
  label: "confirmed" | "unclear";
  note: string;
  changed: boolean;
  drop?: boolean;
} {
  const isVagueDesign = VAGUE_LEXICON.some((v) => {
    v.pattern.lastIndex = 0;
    return v.category === "design" && v.pattern.test(quote);
  });

  if (category === "scope") {
    const hasCurrencyCue =
      CURRENCY_SYMBOL_RE.test(quote) ||
      new RegExp(`\\b(?:${CURRENCY_WORDS_ALT})\\b`, "i").test(quote);
    if (hasCurrencyCue) {
      return {
        category: "budget",
        label,
        note: "Re-routed from scope to budget based on currency cue",
        changed: true,
      };
    }
    if (!SCOPE_CUE_RE.test(quote)) {
      if (DEADLINE_CUE_RE.test(quote)) {
        return {
          category: "deadline",
          label,
          note: "Re-routed from scope to deadline based on timeframe cue",
          changed: true,
        };
      }
      if (!hasAnyCategoryCue(quote)) {
        return {
          category,
          label,
          note: "Incompatible scope quote contains no cue for any category",
          changed: true,
          drop: true,
        };
      }
      return {
        category,
        label: "unclear",
        note: "Scope statement lacks concrete count or unit",
        changed: label !== "unclear",
      };
    }
  }

  if (category === "deadline" && !DEADLINE_CUE_RE.test(quote)) {
    if (!hasAnyCategoryCue(quote)) {
      return {
        category,
        label,
        note: "Incompatible deadline quote contains no cue for any category",
        changed: true,
        drop: true,
      };
    }
    return {
      category,
      label: "unclear",
      note: "Deadline quote does not state a clear date or timeframe",
      changed: label !== "unclear",
    };
  }

  if (category === "budget" && !BUDGET_CUE_RE.test(quote)) {
    if (DEADLINE_CUE_RE.test(quote)) {
      return {
        category: "deadline",
        label,
        note: "Re-routed from budget to deadline",
        changed: true,
      };
    }
    if (!hasAnyCategoryCue(quote)) {
      return {
        category,
        label,
        note: "Incompatible budget quote contains no cue for any category",
        changed: true,
        drop: true,
      };
    }
    return {
      category,
      label: "unclear",
      note: "Budget quote does not contain a currency or amount",
      changed: label !== "unclear",
    };
  }

  if (category === "technology" && !TECH_CUE_RE.test(quote)) {
    if (HOSTING_CUE_RE.test(quote)) {
      return {
        category: "hosting",
        label,
        note: "Re-routed from technology to hosting provider/domain",
        changed: true,
      };
    }
    if (isVagueDesign) {
      return {
        category: "design",
        label: "unclear",
        note: "Re-routed vague style term to design",
        changed: true,
      };
    }
    if (!hasAnyCategoryCue(quote)) {
      return {
        category,
        label,
        note: "Incompatible technology quote contains no cue for any category",
        changed: true,
        drop: true,
      };
    }
    return {
      category,
      label: "unclear",
      note: "Unclear technology reference; needs confirmation",
      changed: label !== "unclear",
    };
  }

  if (category === "hosting" && !HOSTING_CUE_RE.test(quote)) {
    if (TECH_CUE_RE.test(quote)) {
      return {
        category: "technology",
        label,
        note: "Re-routed from hosting to technology stack",
        changed: true,
      };
    }
    if (!hasAnyCategoryCue(quote)) {
      return {
        category,
        label,
        note: "Incompatible hosting quote contains no cue for any category",
        changed: true,
        drop: true,
      };
    }
    return {
      category,
      label: "unclear",
      note: "Unclear hosting reference; needs confirmation",
      changed: label !== "unclear",
    };
  }

  return { category, label, note, changed: false };
}

function extractNormalizedNumbersFromText(str: string): number[] {
  const nums = new Set<number>();

  // 1. Numeric literals with optional k suffix or ordinal ("5k" -> 5000, "15th" -> 15)
  const re = /\b(\d[\d,]*(?:\.\d+)?)(?:(k)|(?:st|nd|rd|th))?\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(str)) !== null) {
    const base = Number(m[1].replace(/,/g, ""));
    if (!Number.isFinite(base)) continue;
    if (m[2]) {
      nums.add(base * 1000);
    } else {
      nums.add(base);
    }
  }

  // 2. Numeric + magnitude phrase ("5 hundred" -> 500, "2 lakh" -> 200000)
  const magRe = new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s+(${MAGNITUDE_ALT})\\b`, "gi");
  while ((m = magRe.exec(str)) !== null) {
    const base = Number(m[1]);
    const mult = MAGNITUDE_MULTIPLIERS[m[2].toLowerCase()];
    if (Number.isFinite(base) && mult) {
      nums.add(base * mult);
    }
  }

  // 3. Spelled-out numbers ("two thousand" -> 2000, "five" -> 5), bounded for ReDoS safety
  const wordGroupRe = new RegExp(
    `\\b((?:${NUMBER_WORDS_ALT}|zero)(?:[\\s-]{1,3}(?:${NUMBER_WORDS_ALT}|${MAGNITUDE_ALT}|and)){0,8})\\b`,
    "gi"
  );
  while ((m = wordGroupRe.exec(str)) !== null) {
    const val = parseSpelledNumber(m[1]);
    if (val !== null) nums.add(val);
  }

  return [...nums];
}

function extractCurrencies(str: string): string[] {
  const found = new Set<string>();
  if (/₹|\b(?:rupee|rupees|inr|rs\.?)\b/i.test(str)) found.add("inr");
  if (/\$|\b(?:dollar|dollars|usd)\b/i.test(str)) found.add("usd");
  if (/£|\b(?:pound|pounds|gbp)\b/i.test(str)) found.add("gbp");
  if (/€|\b(?:euro|euros|eur)\b/i.test(str)) found.add("eur");
  return [...found];
}

const MONTH_CANON: Record<string, string> = {
  jan: "jan", january: "jan",
  feb: "feb", february: "feb",
  mar: "mar", march: "mar",
  apr: "apr", april: "apr",
  may: "may",
  jun: "jun", june: "jun",
  jul: "jul", july: "jul",
  aug: "aug", august: "aug",
  sep: "sep", sept: "sep", september: "sep",
  oct: "oct", october: "oct",
  nov: "nov", november: "nov",
  dec: "dec", december: "dec",
};

function extractMonthTokens(str: string): string[] {
  const out = new Set<string>();
  const words = str.toLowerCase().match(/\b[a-z]+\b/g) ?? [];
  for (const w of words) {
    if (MONTH_CANON[w]) out.add(MONTH_CANON[w]);
  }
  return [...out];
}

/**
 * B.4 Ensures every number, currency amount, and calendar month appearing in AI `value`
 * is grounded in the verbatim `quote`. On material mismatch, clears invented `value`
 * and downgrades the finding to `unclear`.
 */
export function validateValueGrounding(
  label: "confirmed" | "unclear",
  quote: string,
  value?: string
): {
  label: "confirmed" | "unclear";
  value?: string;
  grounded: boolean;
  reason?: string;
} {
  if (label !== "confirmed" || !value) {
    return { label, value: label === "confirmed" ? value : undefined, grounded: true };
  }

  const quoteNums = extractNormalizedNumbersFromText(quote);
  const valNums = extractNormalizedNumbersFromText(value);
  for (const n of valNums) {
    if (!quoteNums.includes(n)) {
      return {
        label: "unclear",
        value: undefined,
        grounded: false,
        reason: `Normalized number ${n} does not appear in quote "${quote}"`,
      };
    }
  }

  const quoteCurrencies = extractCurrencies(quote);
  const valCurrencies = extractCurrencies(value);
  for (const c of valCurrencies) {
    if (!quoteCurrencies.includes(c)) {
      return {
        label: "unclear",
        value: undefined,
        grounded: false,
        reason: `Currency in value does not appear in quote "${quote}"`,
      };
    }
  }

  const quoteMonths = extractMonthTokens(quote);
  const valMonths = extractMonthTokens(value);
  for (const m of valMonths) {
    if (!quoteMonths.includes(m)) {
      return {
        label: "unclear",
        value: undefined,
        grounded: false,
        reason: `Month token in value does not appear in quote "${quote}"`,
      };
    }
  }

  return { label: "confirmed", value, grounded: true };
}

const COMMITMENT_UNCLEAR_NOTES: Partial<Record<AiCommitment, string>> = {
  optional: "Optional or nice-to-have request; confirm before including",
  conditional: "Conditional requirement; confirm triggering condition",
  hypothetical: "Hypothetical idea; confirm with the client",
  question: "Asked as a question rather than a firm requirement",
  existing_state: "Describes existing/previous setup, not new project scope",
  third_party_example: "Third-party reference/example; confirm specific requirements",
};

/**
 * B.5 Deterministic mapping of AI `commitment` attribute to final BriefReady status/category.
 * Only `"firm"` may become Confirmed; `"negated"` maps to exclusion (or unclear for non-excludable fields);
 * all non-firm commitments become Unclear.
 */
export function resolveCommitmentOutcome(
  commitment: AiCommitment | undefined,
  fallbackLabel: "confirmed" | "unclear",
  category: Category,
  quote: string,
  note: string,
  shouldFlipCategoryFn: (cat: Category) => boolean
): {
  label: "confirmed" | "unclear";
  category: Category;
  note: string;
  value?: string;
} {
  if (!commitment) {
    return { label: fallbackLabel, category, note };
  }

  if (commitment === "firm") {
    return { label: "confirmed", category, note };
  }

  if (commitment === "negated") {
    if (category === "exclusion" || shouldFlipCategoryFn(category)) {
      return {
        label: "confirmed",
        category: "exclusion",
        value: `No ${quote.trim().toLowerCase()}`,
        note: `Explicitly excluded ("${quote}")`,
      };
    }
    return {
      label: "unclear",
      category,
      note: `Negated constraint ("${quote}"); confirm exact boundary`,
    };
  }

  return {
    label: "unclear",
    category,
    note: COMMITMENT_UNCLEAR_NOTES[commitment] ?? note,
  };
}
