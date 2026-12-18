import {
  hasHardSeparatorStrictlyBetween,
  isWithinBoundedHedgeWindow,
} from "./scopeWindow";
import type { Category, NoteId } from "./types";

export const NOTE_TEXTS: Record<NoteId, string> = {
  laterMayBeCorrection: "The later statement may be a correction.",
  budgetRange: "Budget range.",
  currencyOrMagnitudeMissing: "Currency or magnitude not stated.",
  singlePageMayNotFit: "A single page may not fit these. Confirm with the client.",
  sharedFigure: "Same figure as another detail; currency or unit missing.",
};

export const CORRECTION_TRIGGERS_RE =
  /\b(?:actually|instead|change\s+that\s+to|make\s+it|scrap\s+that|updated|wait|sorry|correction|later\s+(?:on\s+)?(?:(?:they|he|she|we|i|the\s+client)\s+)?(?:said|asked|changed|updated|revised|mentioned|decided|confirmed))\b/i;

export const BUDGET_ROLE_PATTERNS: { pattern: RegExp; role: string }[] = [
  { pattern: /\bfirst\s+payment\b/i, role: "First payment" },
  { pattern: /\bper\s+month\b/i, role: "Monthly" },
  { pattern: /\bmonthly\b/i, role: "Monthly" },
  { pattern: /\bdeposit\b/i, role: "Deposit" },
  { pattern: /\badvance\b/i, role: "Advance" },
  { pattern: /\bupfront\b/i, role: "Upfront" },
  { pattern: /\bmilestone\b/i, role: "Milestone" },
  { pattern: /\bbalance\b/i, role: "Balance" },
  { pattern: /\bretainer\b/i, role: "Retainer" },
  { pattern: /\btotal(?:\s+budget)?\b/i, role: "Total" },
];

export const BUDGET_RANGE_PREFIX_RE =
  /\b(?:can\s+go\s+up\s+to|up\s+to|at\s+most|max(?:imum)?)\s*$/i;

export const BUDGET_RATE_SUFFIX_RE =
  /^\s*(?:\/\s*(?:hr|hour|mo|month|page|screen|post|day|week)|per\s+(?:hr|hour|mo|month|page|screen|post|item|module))\b/i;

export const SINGLE_PAGE_TENSION_ITEMS = new Set([
  "e-commerce store",
  "members area",
  "blog",
]);

export const MAGNITUDE_MULTIPLIERS: Record<string, number> = {
  hundred: 100,
  thousand: 1_000,
  k: 1_000,
  lakh: 100_000,
  lakhs: 100_000,
  lac: 100_000,
  lacs: 100_000,
  million: 1_000_000,
  millions: 1_000_000,
  crore: 10_000_000,
  crores: 10_000_000,
};

export const EXTENDED_NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

export const CURRENCY_WORD_SYMBOLS: Record<string, string> = {
  rupee: "₹",
  rupees: "₹",
  inr: "INR",
  rs: "Rs.",
  dollar: "$",
  dollars: "$",
  usd: "$",
  pound: "£",
  pounds: "£",
  gbp: "£",
  euro: "€",
  euros: "€",
  eur: "€",
};

export const UNREADABLE_MAGNITUDE_RE =
  /^(?:gazillion|bazillion|zillion|something|ish|lakh-?ish|k-?ish)$/i;

export const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
};

export type VagueLexiconEntry = {
  pattern: RegExp;
  category: Category;
  note: string;
};

/**
 * Vague-term lexicon producing Unclear findings.
 * Every pattern matches whole words/phrases only and uses /gi on the original text.
 */
export const VAGUE_LEXICON: VagueLexiconEntry[] = [
  // Design & look/feel
  { pattern: /\bgood[-\s]looking\b/gi, category: "design", note: "Subjective visual term" },
  { pattern: /\buser[-\s]friendly\b/gi, category: "design", note: "Vague UX term without criteria" },
  { pattern: /\bmodern\b/gi, category: "design", note: "Vague style term" },
  { pattern: /\bclean\b/gi, category: "design", note: "Vague style term" },
  { pattern: /\bsimple\b/gi, category: "design", note: "Vague style or scope term" },
  { pattern: /\bminimal\b/gi, category: "design", note: "Vague style term" },
  { pattern: /\bsleek\b/gi, category: "design", note: "Vague style term" },
  { pattern: /\bprofessional\b/gi, category: "design", note: "Vague style term" },
  { pattern: /\bnice\b/gi, category: "design", note: "Subjective style term" },
  { pattern: /\battractive\b/gi, category: "design", note: "Subjective visual term" },
  { pattern: /\bpremium\b/gi, category: "design", note: "Vague quality/style term" },
  { pattern: /\bcreative\b/gi, category: "design", note: "Vague style term" },
  { pattern: /\bcatchy\b/gi, category: "design", note: "Subjective style term" },
  { pattern: /\bintuitive\b/gi, category: "design", note: "Vague UX term without criteria" },
  { pattern: /\bresponsive\b/gi, category: "design", note: "Unspecified target devices or breakpoints" },
  { pattern: /\bsimilar\s+to\b/gi, category: "design", note: "Vague reference comparison" },

  // Deadline / urgency
  { pattern: /\bas\s+soon\s+as\s+possible\b/gi, category: "deadline", note: "No specific deadline date" },
  { pattern: /\bquickly\b/gi, category: "deadline", note: "No specific deadline date" },
  { pattern: /\bquick\b/gi, category: "deadline", note: "No specific deadline date" },
  { pattern: /\bfast\b/gi, category: "deadline", note: "No specific deadline date" },
  { pattern: /\basap\b/gi, category: "deadline", note: "No specific deadline date" },
  { pattern: /\burgent\b/gi, category: "deadline", note: "No specific deadline date" },
  { pattern: /\bsoon\b/gi, category: "deadline", note: "No specific deadline date" },
  // Hinglish / Hindi deadline urgency (Phase D)
  { pattern: /\bjald\s+se\s+jald\b/gi, category: "deadline", note: "No specific deadline date (Hinglish urgency)" },
  { pattern: /\bjaldi\b/gi, category: "deadline", note: "No specific deadline date (Hinglish urgency)" },
  { pattern: /(?<=^|[\s,।])जल्दी(?=$|[\s,।.!?])/gu, category: "deadline", note: "No specific deadline date (Hindi urgency)" },

  // Budget
  { pattern: /\baffordable\b/gi, category: "budget", note: "Vague budget term without a number" },
  { pattern: /\bcheap\b/gi, category: "budget", note: "Vague budget term without a number" },
  { pattern: /\breasonable\b/gi, category: "budget", note: "Vague budget term without a number" },

  // Scope / open-ended quantities
  { pattern: /\band\s+so\s+on\b/gi, category: "scope", note: "Open-ended scope list" },
  { pattern: /\betc\b\.?/gi, category: "scope", note: "Open-ended scope list" },
  { pattern: /\ba\s+few\b/gi, category: "scope", note: "Vague quantity" },
  { pattern: /\bseveral\b/gi, category: "scope", note: "Vague quantity" },
  { pattern: /\bsome\b/gi, category: "scope", note: "Vague quantity" },
  { pattern: /\bmany\b/gi, category: "scope", note: "Vague quantity" },
  { pattern: /\bbig\b/gi, category: "scope", note: "Vague size term" },
  { pattern: /\bsmall\b/gi, category: "scope", note: "Vague size term" },
  { pattern: /\blarge\b/gi, category: "scope", note: "Vague size term" },
  { pattern: /\bstandard\b/gi, category: "scope", note: "Unspecified standard scope" },
  { pattern: /\busual\b/gi, category: "scope", note: "Unspecified usual scope" },
  { pattern: /\bbasic\b/gi, category: "scope", note: "Unspecified basic scope" },
  // Hinglish / Hindi open-ended & vague quantities (Phase D)
  { pattern: /\bwag(?:h)?era\b/gi, category: "scope", note: "Open-ended scope list (Hinglish etc.)" },
  { pattern: /\bthod[aei](?:\s+sa)?\b/gi, category: "scope", note: "Vague quantity/size (Hinglish)" },
  { pattern: /\bkuch\b/gi, category: "scope", note: "Vague quantity (Hinglish)" },
  { pattern: /(?<=^|[\s,।])(?:वगैरह|कुछ)(?=$|[\s,।.!?])/gu, category: "scope", note: "Vague or open-ended scope (Hindi)" },
];

export type HedgeMatch = {
  phrase: string;
  start: number;
  end: number;
  scope: "clause" | "adjacent";
};

const CLAUSE_HEDGE_PATTERNS: RegExp[] = [
  /\bsomething\s+like\b/gi, // e.g., "something like 5 pages"
  /\bup\s+to\s+you\b/gi, // e.g., "design is up to you"
  /\bnot\s+sure\b/gi, // e.g., "not sure about hosting"
  /\bcould\s+be\b/gi, // e.g., "could be next week"
  /\bi\s+think\b/gi, // e.g., "I think 5 pages"
  /\bi\s+guess\b/gi, // e.g., "I guess a blog"
  /\bkind\s+of\b/gi, // e.g., "kind of a portfolio"
  /\bsort\s+of\b/gi, // e.g., "sort of a dashboard"
  /\bperhaps\b/gi, // e.g., "perhaps a contact form"
  /\bprobably\b/gi, // e.g., "probably React"
  /\bpossibly\b/gi, // e.g., "possibly 2 revisions"
  /\bmaybe\b/gi, // e.g., "maybe a blog"
  /\bmight\b/gi, // e.g., "might need login"
  /\btbd\b/gi, // e.g., "deadline TBD"
  // C.1: Optionality & priority markers
  /\bnice\s+to\s+have\b/gi,
  /\bwould\s+be\s+nice\b/gi,
  /\bnice\s+if\b/gi,
  /\bideally\b/gi,
  /\bpreferably\b/gi,
  /\bif\s+possible\b/gi,
  /\bif\s+time\s+permits\b/gi,
  /\bif\s+budget\s+allows\b/gi,
  /\boptional\b/gi,
  /\bbonus\b/gi,
  /\bin\s+(?:the\s+)?future\b/gi,
  /\bstretch\s+goal\b/gi,
  /\bnot\s+mandatory\b/gi,
  // C.2: Feature/cost question & hypothetical clauses (does not flag "Could you build a website?")
  /\bis\s+it\s+possible\s+to\b/gi,
  /\bdo\s+you\s+also\b/gi,
  /\bhow\s+much\s+(?:for|to)\b/gi,
  /\bcan\s+it\s+(?:have|include|support)\b/gi,
  /\bcould\s+it\s+(?:have|include|support)\b/gi,
  /\bwhat\s+if\b/gi,
  // C.3: Existing-state & third-party context (old/current site, competitor, previous dev)
  /\b(?:our|my|the)\s+(?:old|current|existing|previous|legacy)\s+(?:site|website|app|system|platform|store|shop|portal|dashboard|logo|brochure|video|portfolio)\b/gi,
  /\bcurrently\s+(?:we|i)\s+(?:use|have|run)\b/gi,
  /\bmy\s+previous\s+developer\b/gi,
  /\bpreviously\s+(?:used|we\s+used|built)\b/gi,
  /\bcompetitor\s+(?:has|uses)\b/gi,
  // Phase D: Hinglish / Hindi clause hedges
  /\bshayad\b/gi,
  /\bho\s+sakta\s+hai\b/gi,
  /(?<=^|[\s,।])शायद(?=$|[\s,।.!?])/gu,
];

// DECISION: Numeric/quantity approximators ("about", "around", "approximately", "roughly",
// "or so", "-ish", "no more than", "no less than", "approx", "lagbhag") apply to adjacent values.
const ADJACENT_HEDGE_PATTERNS: RegExp[] = [
  /\bno\s+(?:more|less)\s+than\b/gi,
  /\bnot\s+more\s+than\b/gi,
  /\bapprox\.?\b/gi,
  /\bapproximately\b/gi,
  /\broughly\b/gi,
  /\baround\b/gi,
  /\blagbhag\b/gi,
  /\b[kq]arib\b/gi,
  /\bkuch\b/gi,
  /\bthod[aei]\b/gi,
  /(?<=^|[\s,।])(?:लगभग|करीब|कुछ)(?=$|[\s,।.!?])/gu,
  /\bor\s+so\b/gi,
  /\b(?:\d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday)-?ish\b/gi,
  /\bish\b/gi,
  /\bphase\s+2\b/gi,
  /\beventually\b/gi,
];

// DECISION: "about" is only treated as a hedge when used before a quantity, currency,
// or timeframe (e.g., "about 5 pages", "about $500"), not in phrases like "website about cooking".
const ABOUT_APPROX_HEDGE_RE =
  /\babout\s+(?=(?:\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a\b|an\b|₹|rs\.?|inr|\$|€|£|half))/gi;

// General upper/lower-bound qualifiers before a numeric, currency, or quantity token
// (e.g. "under $500", "below ₹20k", "at least 5 pages") — never fires on "under construction" or "below the fold".
// Note: "up to", "at most", and "max(imum)" are intentionally left to BUDGET_RANGE_PREFIX_RE in classify.ts
// so cross-clause ranges like "₹45,000. We can go up to ₹80,000." pair together cleanly.
const BOUND_APPROX_HEDGE_RE =
  /\b(?:under|below|less\s+than|at\s+least|min(?:imum)?|starting\s+(?:at|from)|not\s+exceeding)\s+(?=(?:\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|₹|rs\.?|inr|\$|€|£))/gi;

/**
 * Finds hedge triggers inside a single clause string, returning clause-local offsets.
 */
export function findHedgesInClause(clauseText: string): HedgeMatch[] {
  const matches: HedgeMatch[] = [];

  for (const re of CLAUSE_HEDGE_PATTERNS) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(clauseText)) !== null) {
      matches.push({
        phrase: m[0].trim(),
        start: m.index,
        end: m.index + m[0].trimEnd().length,
        scope: "clause",
      });
    }
  }

  // C.1 "later" clause hedge (explicitly skip "no later than" / "not later than" for C.5 deadlines
  // and narrative correction cues like "later they said", "later changed", "later updated")
  const laterRe = /\blater\b/gi;
  let lm: RegExpExecArray | null;
  while ((lm = laterRe.exec(clauseText)) !== null) {
    const before = clauseText.slice(Math.max(0, lm.index - 6), lm.index).toLowerCase();
    const afterWide = clauseText.slice(lm.index + lm[0].length, lm.index + lm[0].length + 32).toLowerCase();
    if (/(?:no|not)\s+$/.test(before) && /^\s+than\b/.test(afterWide)) {
      continue;
    }
    if (/^\s+(?:on\s+)?(?:(?:they|he|she|we|i|the\s+client)\s+)?(?:said|asked|changed|updated|revised|mentioned|decided|confirmed)\b/.test(afterWide)) {
      continue;
    }
    matches.push({
      phrase: lm[0],
      start: lm.index,
      end: lm.index + lm[0].length,
      scope: "adjacent",
    });
  }

  for (const re of [...ADJACENT_HEDGE_PATTERNS, ABOUT_APPROX_HEDGE_RE, BOUND_APPROX_HEDGE_RE]) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(clauseText)) !== null) {
      matches.push({
        phrase: m[0].trim(),
        start: m.index,
        end: m.index + m[0].trimEnd().length,
        scope: "adjacent",
      });
    }
  }

  return matches;
}

/**
 * Determines whether a detected hedge in `clauseText` applies to a candidate span
 * at `[localStart, localEnd)` (clause-relative offsets).
 */
export function doesHedgeApplyToSpan(
  h: HedgeMatch,
  clauseText: string,
  localStart: number,
  localEnd: number,
  category?: Category
): boolean {
  // Time-deferral of client-supplied content ("I'll send the photos later") does not make
  // content ownership uncertain.
  if (category === "content" && /^(?:later|eventually)$/i.test(h.phrase)) {
    return false;
  }
  if (h.scope === "clause") {
    if (hasHardSeparatorStrictlyBetween(clauseText, h.start, h.end, localStart, localEnd)) {
      return false;
    }
    return isWithinBoundedHedgeWindow(
      clauseText,
      h.start,
      h.end,
      localStart,
      localEnd
    );
  }

  const beforeGap = clauseText.slice(h.end, localStart);
  const afterGap = clauseText.slice(localEnd, h.start);
  const overlaps = h.start < localEnd && localStart < h.end;
  const adjacentBefore =
    h.end <= localStart &&
    /^\s*(?:a\s+|an\s+|the\s+|to\s+|of\s+|at\s+|for\s+|[:\-]\s*)?$/i.test(beforeGap);
  const adjacentAfter =
    h.start >= localEnd &&
    /^\s*(?:or\s+so|-?ish|(?:in|for)(?=\s|$))?\s*$/i.test(afterGap);
  return overlaps || adjacentBefore || adjacentAfter;
}

/**
 * Matches "like that", "like this", or "like <Brand>" while avoiding "would like" / "looks like".
 */
export function findLikeBrandMatches(
  text: string
): { start: number; end: number; quote: string }[] {
  const results: { start: number; end: number; quote: string }[] = [];
  const re = /\blike\s+(that|this|[A-Z][a-zA-Z0-9.-]{1,})\b/g;
  let m: RegExpExecArray | null;

  while ((m = re.exec(text)) !== null) {
    const before = text.slice(Math.max(0, m.index - 16), m.index).toLowerCase();
    if (/(?:would|'d|looks?|feel|seems?|sounds?|don't|do not|didn't)\s+$/.test(before)) {
      continue;
    }
    // Avoid matching lowercase "like that" only if preceded by verb? No, "something like that" or "like that" is vague.
    // However, avoid "I like this" when preceded by "I " or "we ".
    if (/(?:^|\b(?:i|we|they|you))\s+$/.test(before) && /^(?:this|that)$/i.test(m[1])) {
      continue;
    }
    results.push({
      start: m.index,
      end: m.index + m[0].length,
      quote: m[0],
    });
  }

  return results;
}

export const NEGATION_PREFIX_TRIGGERS = [
  "don't need",
  "do not need",
  "don't want",
  "do not want",
  "without",
  "except for",
  "except",
  "skip",
  "exclude",
  "no",
  "not",
];
