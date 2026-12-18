import { EXTENDED_NUMBER_WORDS, NUMBER_WORDS, VAGUE_LEXICON, findLikeBrandMatches } from "./lexicons";
import { extractBudgetNumbers, parseSpelledNumber } from "./numbers";
import { extractTypoToleranceMatches } from "./preprocess";
import type { Category, NoteId, Quote } from "./types";

export type RawCandidate = {
  label: "confirmed" | "unclear";
  category: Category;
  start: number;
  end: number;
  quotes?: Quote[];
  value?: string;
  note: string;
  noteIds?: NoteId[];
  budgetRole?: string;
  excludesCategory?: Category;
};

const NUMBER_WORD_ALT = Object.keys(NUMBER_WORDS).join("|");

const PRIMARY_WEB_DELIVERABLE_RE =
  /\b(?:website|landing\s+page|web\s+app(?:lication)?|e-?commerce\s+(?:store|shop)|ecommerce\s+(?:store|shop)|online\s+(?:store|shop)|portfolio)\b/i;

function parseCountToken(token: string): number | null {
  const lower = token.toLowerCase().trim();
  if (/^\d+$/.test(lower)) return Number(lower);
  if (NUMBER_WORDS[lower] !== undefined) return NUMBER_WORDS[lower];
  if (EXTENDED_NUMBER_WORDS[lower] !== undefined) return EXTENDED_NUMBER_WORDS[lower];
  return parseSpelledNumber(lower);
}

function normalizeUnit(unit: string, count: number): string {
  const lower = unit.toLowerCase().replace(/\s+/g, " ");
  if (/^pgs?$/.test(lower) || /^pages?$/.test(lower)) {
    return count === 1 ? "page" : "pages";
  }
  if (/^screens?$/.test(lower)) return count === 1 ? "screen" : "screens";
  if (/^views?$/.test(lower)) return count === 1 ? "view" : "views";
  if (/^sections?$/.test(lower)) return count === 1 ? "section" : "sections";
  if (/^videos?$/.test(lower)) return count === 1 ? "video" : "videos";
  if (/^posters?$/.test(lower)) return count === 1 ? "poster" : "posters";
  if (/^brochures?$/.test(lower)) return count === 1 ? "brochure" : "brochures";
  if (/^posts?$/.test(lower)) return count === 1 ? "post" : "posts";
  if (/^logo\s+concepts?$/.test(lower)) {
    return count === 1 ? "logo concept" : "logo concepts";
  }
  if (/^concepts?$/.test(lower)) return count === 1 ? "concept" : "concepts";
  if (/^items?$/.test(lower)) return count === 1 ? "item" : "items";
  if (/^products?$/.test(lower)) return count === 1 ? "product" : "products";
  if (/^modules?$/.test(lower)) return count === 1 ? "module" : "modules";
  return lower;
}

function collectMatches(
  text: string,
  pattern: RegExp,
  build: (match: RegExpExecArray) => Omit<RawCandidate, "start" | "end"> | null
): RawCandidate[] {
  const out: RawCandidate[] = [];
  pattern.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text)) !== null) {
    const built = build(m);
    if (built) {
      out.push({
        ...built,
        start: m.index,
        end: m.index + m[0].length,
      });
    }
  }
  return out;
}

const FREELANCER_WORK_PREFIX_RE =
  /\b(?:i\s+|we\s+)?(?:just\s+)?(?:saw|seen|loved?|like[ds]?|checked(?:\s+out)?|viewed|visited|browsed|admire[ds]?|impressed\s+by)\s+your\b/i;

const ACTIVE_REQUEST_RESET_RE =
  /\b(?:need|needs|want|wants|build|create|make|require|requires|looking\s+for|rebuild|redesign|develop|design)\b/i;

const ATTACHED_ASSET_PREFIX_RE =
  /\b(?:(?:i|we)(?:'ve|\s+have|\s+had)?\s+attached|attached(?:\s+(?:is|are))?|attaching|see\s+attached(?:\s+for)?|here(?:'s|\s+is)|enclosed(?:\s+(?:is|are))?)\s+(?:(?:our|my|the|a|an|some|all|these|this|current|existing|company)\s+){0,3}$/i;

const NON_REQUEST_PREP_RESET_RE = /\b(?:for|on|into|from|to|with)\b/i;

/**
 * H1 helper: returns true when a candidate span sits inside a freelancer-work praise/reference
 * phrase ("I saw your portfolio, website, brochure and video", "Love your logo") or is an
 * attached client-owned asset ("Attached logo and photos").
 */
function isNonRequestReferenceOrAttachment(
  text: string,
  start: number,
  allowAttachmentFilter: boolean
): boolean {
  let clauseStart = start;
  while (clauseStart > 0 && !/[.!?\n;]/.test(text[clauseStart - 1])) {
    clauseStart--;
  }
  const beforeInClause = text.slice(clauseStart, start);

  if (allowAttachmentFilter && ATTACHED_ASSET_PREFIX_RE.test(beforeInClause)) {
    return true;
  }

  FREELANCER_WORK_PREFIX_RE.lastIndex = 0;
  let lastMatch: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  const localRe = new RegExp(FREELANCER_WORK_PREFIX_RE.source, "gi");
  while ((m = localRe.exec(beforeInClause)) !== null) {
    lastMatch = m;
  }
  if (!lastMatch) return false;

  const tail = beforeInClause.slice(lastMatch.index + lastMatch[0].length);
  if (ACTIVE_REQUEST_RESET_RE.test(tail)) return false;
  if (NON_REQUEST_PREP_RESET_RE.test(tail)) return false;
  return true;
}

/**
 * Extracts explicit deliverable nouns.
 * DECISION: "blog" and "newsletter" are treated as features when paired with another
 * web deliverable (e.g., "website with a blog") or preceded by "with/add/include",
 * and as standalone deliverables otherwise.
 */
export function extractDeliverables(text: string): RawCandidate[] {
  const hasPrimaryWeb = PRIMARY_WEB_DELIVERABLE_RE.test(text);

  const specs: {
    re: RegExp;
    value: string;
    featureWhenSecondary?: boolean;
    bareUnclearDeliverable?: boolean;
  }[] = [
    // e.g., "e-commerce store", "online shop"
    {
      re: /\b(?:e-?commerce|ecommerce|online)\s+(?:store|shop)\b/gi,
      value: "E-commerce store",
    },
    // e.g., "landing page"
    { re: /\blanding\s+page\b/gi, value: "Landing page" },
    // e.g., "web app"
    { re: /\bweb\s+app(?:lication)?\b/gi, value: "Web app" },
    // e.g., "mobile app"
    { re: /\bmobile\s+app(?:lication)?\b/gi, value: "Mobile app" },
    // e.g., "brand identity"
    { re: /\bbrand\s+identity\b/gi, value: "Brand identity" },
    // e.g., "social media posts"
    { re: /\bsocial\s+media\s+posts?\b/gi, value: "Social media posts" },
    // e.g., "website"
    { re: /\bwebsite\b/gi, value: "Website" },
    // e.g., "dashboard"
    { re: /\bdashboard\b/gi, value: "Dashboard" },
    // e.g., "portfolio"
    { re: /\bportfolio\b/gi, value: "Portfolio" },
    // e.g., "brochure"
    { re: /\bbrochure\b/gi, value: "Brochure" },
    // e.g., "poster"
    { re: /\bposter\b/gi, value: "Poster" },
    // e.g., "video"
    { re: /\bvideos?\b/gi, value: "Video" },
    // e.g., "logo"
    { re: /\blogo\b/gi, value: "Logo" },
    // e.g., "app" (never inside "app store")
    { re: /\bapp\b(?!\s+store\b)/gi, value: "App" },
    // e.g., "site" (standalone, excluding "site map", "site visit", "construction site", etc.)
    {
      re: /\bsite\b(?!\s+(?:map|visit|reference|construction|building|job|work|survey|inspection|analysis|review))/gi,
      value: "Website",
    },
    // e.g., "web presence", "online platform", "digital solution" -> Unclear by default (vague terms)
    {
      re: /\b(?:web|online|digital)\s+(?:presence|platform|solution)\b/gi,
      value: "Website",
      bareUnclearDeliverable: true,
    },
    // e.g., "blog"
    { re: /\bblog\b/gi, value: "Blog", featureWhenSecondary: true },
    // e.g., "newsletter"
    { re: /\bnewsletter\b/gi, value: "Newsletter", featureWhenSecondary: true },
    // F6: bare "store" / "shop" without e-commerce/online/app/play qualifier -> deliverable Unclear
    { re: /\b(?:store|shop)\b/gi, value: "Store", bareUnclearDeliverable: true },
  ];

  const out: RawCandidate[] = [];
  for (const spec of specs) {
    out.push(
      ...collectMatches(text, spec.re, (m) => {
        if (isNonRequestReferenceOrAttachment(text, m.index, true)) {
          return null;
        }
        const before = text.slice(Math.max(0, m.index - 32), m.index).toLowerCase();
        const after = text
          .slice(m.index + m[0].length, m.index + m[0].length + 32)
          .toLowerCase();

        if (/^portfolio$/i.test(m[0])) {
          if (/\b(?:stock|investment|financial|crypto|property|real\s+estate)\s+$/.test(before)) {
            return null;
          }
        }
        if (/^videos?$/i.test(m[0])) {
          if (/^\s+(?:call|calls|meeting|meetings|chat|conference|conferencing|interview)\b/.test(after)) {
            return null;
          }
        }
        if (spec.bareUnclearDeliverable) {
          if (/(?:e-?commerce|ecommerce|online|app|play)\s+$/.test(before)) {
            return null;
          }
          if (
            /^store$/i.test(m[0]) &&
            /\b(?:to|can|will|should|must|we)\s+$/.test(before) &&
            /^\s+(?:user\s+|customer\s+)?(?:data|files|records|images|photos|videos|items|passwords|tokens|info|information|history|logs|sessions)\b/.test(
              after
            )
          ) {
            return null;
          }
          return {
            label: "unclear",
            category: "deliverable",
            note: 'Bare "store"/"shop" without online or physical context',
          };
        }
        if (spec.featureWhenSecondary) {
          const prefix = text.slice(Math.max(0, m.index - 20), m.index).toLowerCase();
          const isAdditive = /\b(?:with|add|include|plus|have)\s+(?:a\s+|an\s+|the\s+)?$/.test(prefix);
          if (hasPrimaryWeb || isAdditive) {
            return {
              label: "confirmed",
              category: "feature",
              value: spec.value,
              note: `Requested feature: ${spec.value}`,
            };
          }
        }
        return {
          label: "confirmed",
          category: "deliverable",
          value: spec.value,
          note: `Requested deliverable: ${spec.value}`,
        };
      })
    );
  }
  return out;
}

/**
 * Extracts explicit scope quantities (Confirmed) and quantity ranges (Unclear).
 */
export function extractScope(text: string): RawCandidate[] {
  const unitAlt =
    "pages?|pgs?|screens?|views?|sections?|videos?|posters?|brochures?|social\\s+media\\s+posts?|posts?|logo\\s+concepts?|concepts?|items?|products?|modules?";
  const extWordAlt = Object.keys(EXTENDED_NUMBER_WORDS).join("|");
  const compoundWordCount = `(?:${extWordAlt})(?:[\\s-]{1,2}(?:${extWordAlt})){0,2}`;
  const countAlt = `\\d+|${compoundWordCount}`;

  // e.g., "5-7 pages", "5 to 7 pages" -> Unclear
  const rangeRe = new RegExp(
    `\\b(${countAlt})\\s*(?:-|to|or)\\s*(${countAlt})\\s+(${unitAlt})\\b`,
    "gi"
  );
  const ranges = collectMatches(text, rangeRe, () => ({
    label: "unclear",
    category: "scope",
    note: "Scope range given; exact count is unclear",
  }));

  // e.g., "multi-page", "multipage" -> Unclear scope count (C.6)
  const multiPageRe = /\bmulti[-\s]?pages?\b/gi;
  const multiPages = collectMatches(text, multiPageRe, () => ({
    label: "unclear",
    category: "scope",
    note: "Multiple pages stated without exact count",
  }));

  // e.g., "one-pager", "five-pager", "5-pager" -> Confirmed page count (C.6)
  const pagerRe = new RegExp(`\\b(${countAlt})[-\s]+pagers?\\b`, "gi");
  const pagers = collectMatches(text, pagerRe, (m) => {
    const count = parseCountToken(m[1]);
    if (count === null || count <= 0) return null;
    return {
      label: "confirmed",
      category: "scope",
      value: `${count} ${count === 1 ? "page" : "pages"}`,
      note: `Explicit scope quantity: ${count} ${count === 1 ? "page" : "pages"}`,
    };
  });

  // e.g., "5 pages", "twenty five pages", "5-page", "5 pgs", "3 logo concepts", "10 screens"
  const exactRe = new RegExp(
    `\\b(${countAlt})(?:\\s*-|\\s+)(${unitAlt})\\b`,
    "gi"
  );
  const exacts = collectMatches(text, exactRe, (m) => {
    const count = parseCountToken(m[1]);
    if (count === null || count <= 0) return null;
    const unit = normalizeUnit(m[2], count);
    return {
      label: "confirmed",
      category: "scope",
      value: `${count} ${unit}`,
      note: `Explicit scope quantity: ${count} ${unit}`,
    };
  });

  return [...ranges, ...multiPages, ...pagers, ...exacts];
}

const MONTHS_RE_ALT =
  "January|Jan|February|Feb|March|Mar|April|Apr|May|June|Jun|July|Jul|August|Aug|September|Sept|Sep|October|Oct|November|Nov|December|Dec";

/**
 * Extracts absolute dates (Confirmed) and relative dates (Unclear).
 */
export function extractDeadlines(text: string): RawCandidate[] {
  const out: RawCandidate[] = [];

  // e.g., "by 20 January", "1st of March", "20th Jan'27", "15th March 2027"
  const dayMonthRe = new RegExp(
    `(?:\\b(?:by|before|on|until|due(?:\\s+by)?)\\s+)?\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTHS_RE_ALT})(?:\\s*'(\\d{2})|[,\\s]+(\\d{4}))?(?![a-zA-Z0-9])`,
    "gi"
  );
  out.push(
    ...collectMatches(text, dayMonthRe, (m) => {
      const day = Number(m[1]);
      if (day < 1 || day > 31) return null;
      const yearRaw = m[4] ?? (m[3] ? `20${m[3]}` : "");
      const yearPart = yearRaw ? ` ${yearRaw}` : "";
      return {
        label: "confirmed",
        category: "deadline",
        value: `${day} ${m[2]}${yearPart}`,
        note: "Absolute deadline date stated",
      };
    })
  );

  // e.g., "by January 20", "Jan 20, 2027", "Jan-20", "Jan 20 '27"
  const monthDayRe = new RegExp(
    `(?:\\b(?:by|before|on|until|due(?:\\s+by)?)\\s+)?\\b(${MONTHS_RE_ALT})[\\s-]+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*'(\\d{2})|[,\\s]+(\\d{4}))?(?![a-zA-Z0-9])`,
    "gi"
  );
  out.push(
    ...collectMatches(text, monthDayRe, (m) => {
      const day = Number(m[2]);
      if (day < 1 || day > 31) return null;
      const yearRaw = m[4] ?? (m[3] ? `20${m[3]}` : "");
      const yearPart = yearRaw ? `, ${yearRaw}` : "";
      return {
        label: "confirmed",
        category: "deadline",
        value: `${m[1]} ${day}${yearPart}`,
        note: "Absolute deadline date stated",
      };
    })
  );

  // e.g., "2027-01-20"
  const isoRe = /(?:\b(?:by|before|on|until|due(?:\s+by)?)\s+)?\b(\d{4})-(\d{2})-(\d{2})\b/gi;
  out.push(
    ...collectMatches(text, isoRe, (m) => {
      const month = Number(m[2]);
      const day = Number(m[3]);
      if (month < 1 || month > 12 || day < 1 || day > 31) return null;
      return {
        label: "confirmed",
        category: "deadline",
        value: `${m[1]}-${m[2]}-${m[3]}`,
        note: "Absolute ISO deadline date stated",
      };
    })
  );

  // e.g., "20/01/2027" (unambiguous) vs "05/06/2027" (ambiguous dd/mm vs mm/dd -> Unclear)
  const slashDateRe =
    /(?:\b(?:by|before|on|until|due(?:\s+by)?)\s+)?\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/gi;
  out.push(
    ...collectMatches(text, slashDateRe, (m) => {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (a < 1 || a > 31 || b < 1 || b > 31 || (a > 12 && b > 12)) return null;
      if (a <= 12 && b <= 12 && a !== b) {
        return {
          label: "unclear",
          category: "deadline",
          note: "Ambiguous numeric date (DD/MM vs MM/DD); confirm exact date",
        };
      }
      return {
        label: "confirmed",
        category: "deadline",
        value: `${m[1]}/${m[2]}/${m[3]}`,
        note: "Absolute calendar deadline stated",
      };
    })
  );

  // Approximate calendar windows (quarters, early/mid/late month, Nth week of month) -> always Unclear
  const approxCalendarRe = new RegExp(
    `(?:\\b(?:by|before|in|during|end\\s+of)\\s+)?\\b(?:q[1-4](?:\\s+\\d{4})?|\\d{4}-q[1-4]|(?:early|mid|late)[\\s-]+(?:${MONTHS_RE_ALT})(?:\\s+\\d{4})?|(?:first|second|third|fourth|last)\\s+week\\s+of\\s+(?:${MONTHS_RE_ALT})(?:\\s+\\d{4})?)\\b`,
    "gi"
  );
  out.push(
    ...collectMatches(text, approxCalendarRe, () => ({
      label: "unclear",
      category: "deadline",
      note: "Approximate timeframe; confirm exact calendar date",
    }))
  );

  // Relative dates -> always Unclear (unknown reference date)
  // e.g., "by Friday", "on Mon", "next Monday"
  const weekdayFullRe =
    /(?:\b(?:by|before|on|this|next|until)\s+)?\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi;
  const weekdayShortRe =
    /\b(?:by|before|on|this|next|until)\s+(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b/gi;
  // e.g., "next week", "in 2 weeks", "within 3 days", "5 days turnaround", "tomorrow", "end of month"
  const relativePhraseRe =
    /\b(?:(?:next|this)\s+(?:week|month|weekend|year)|(?:in|within)\s+(?:a\s+couple\s+of\s+|a\s+few\s+|a\s+|\d+\s+|one\s+|two\s+|three\s+|four\s+|five\s+|six\s+|seven\s+|ten\s+)(?:days?|weeks?|months?)|(?:\d+|one|two|three|four|five|six|seven|ten)\s+(?:days?|weeks?|months?)\s+(?:turnaround|delivery|timeline|deadline)|tomorrow|tonight|end\s+of\s+(?:the\s+)?(?:day|week|month|year)|eod|eow|eom)\b/gi;
  // e.g., "no rush", "not urgent"
  const noRushRe = /\b(?:no\s+rush|not\s+urgent|no\s+hurry)\b/gi;

  for (const re of [weekdayFullRe, weekdayShortRe, relativePhraseRe]) {
    out.push(
      ...collectMatches(text, re, () => ({
        label: "unclear",
        category: "deadline",
        note: "Relative timeframe; reference date is unknown",
      }))
    );
  }

  out.push(
    ...collectMatches(text, noRushRe, () => ({
      label: "unclear",
      category: "deadline",
      note: "No specific deadline date stated",
    }))
  );

  return out;
}

/**
 * Extracts budget mentions: single explicit figures (Confirmed) and ranges (Unclear).
 */
export function extractBudget(text: string): RawCandidate[] {
  const ranges: RawCandidate[] = [];
  const singles: RawCandidate[] = [];
  const cur = "(?:₹|rs\\.?\\s*|inr\\s*|\\$|€|£)";
  const amt = "\\d+(?:,\\d+)*(?:\\.\\d+)?k?";

  // e.g., "Budget is Rs. 15,000 - 20,000", "₹15k-20k", "$500 to $800", "15,000 - 20,000 rupees", "between $500 and $800"
  const rangeWithCurrencyRe = new RegExp(
    `(?:\\bbudget\\s+(?:is|of|:)\\s*)?(?:\\bbetween\\s+${cur}\\s*${amt}\\s+and\\s+${cur}?\\s*${amt}\\b|${cur}\\s*${amt}\\s*(?:-|to|–)\\s*${cur}?\\s*${amt}\\b|\\b\\d+(?:,\\d+)*(?:\\.\\d+)?k?\\s*(?:-|to|–)\\s*\\d+(?:,\\d+)*(?:\\.\\d+)?k?\\s*(?:rupees|inr|usd|dollars|euros|pounds)\\b|\\b\\d+(?:\\.\\d+)?k\\s*(?:-|to|–)\\s*\\d+(?:\\.\\d+)?k\\b)`,
    "gi"
  );
  ranges.push(
    ...collectMatches(text, rangeWithCurrencyRe, () => ({
      label: "unclear",
      category: "budget",
      note: "Budget range given; exact figure is unclear",
      noteIds: ["budgetRange"],
    }))
  );

  // e.g., "₹15000", "₹15,000/-", "Rs15000", "Rs. 15,000", "INR 15000", "$500", "€1,200"
  const symbolBudgetRe = /(?:₹\s*|rs\.?\s*|inr\s+|\$\s*|€\s*|£\s*)\d+(?:,\d+)*(?:\.\d+)?k?(?:\/-)?(?![a-z0-9])/gi;
  singles.push(
    ...collectMatches(text, symbolBudgetRe, (m) => ({
      label: "confirmed",
      category: "budget",
      value: m[0].replace(/\/-$/, "").replace(/\s+/g, " ").trim(),
      note: "Explicit budget stated",
    }))
  );

  // e.g., "50% advance", "30% upfront", "50% deposit" (role-labelled percentage milestone)
  const percentBudgetRe = /\b\d{1,3}%\s+(advance|deposit|upfront|milestone|balance)\b/gi;
  singles.push(
    ...collectMatches(text, percentBudgetRe, (m) => {
      const role = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
      return {
        label: "confirmed",
        category: "budget",
        value: m[0].replace(/\s+/g, " ").trim(),
        note: `Explicit ${role.toLowerCase()} percentage stated`,
        budgetRole: role,
      };
    })
  );

  // e.g., "20k rupees", "15000 INR", "500 dollars"
  const unitBudgetRe = /\b\d+(?:,\d+)*(?:\.\d+)?k?\s*(?:rupees|inr|usd|dollars|euros|pounds)\b/gi;
  singles.push(
    ...collectMatches(text, unitBudgetRe, (m) => ({
      label: "confirmed",
      category: "budget",
      value: m[0].replace(/\s+/g, " ").trim(),
      note: "Explicit budget stated",
    }))
  );

  // e.g., "budget is 20k", "budget of 15000", "budget is 20k rupees"
  const keywordBudgetRe =
    /\bbudget\s+(?:is|of|:)\s*(?:₹|rs\.?\s*|inr\s*|\$|€|£)?\s*\d+(?:,\d+)*(?:\.\d+)?k?(?:\s*(?:rupees|inr|usd|dollars|euros|pounds))?\b/gi;
  singles.push(
    ...collectMatches(text, keywordBudgetRe, (m) => {
      const cleaned = m[0].replace(/^budget\s+(?:is|of|:)\s*/i, "").trim();
      return {
        label: "confirmed",
        category: "budget",
        value: cleaned,
        note: "Explicit budget stated",
      };
    })
  );

  const numberCandidates = extractBudgetNumbers(text);

  // Never emit a Confirmed single budget figure if it overlaps a detected budget range or N1/N4 magnitude candidate
  const nonOverlappingSingles = singles.filter(
    (s) =>
      !ranges.some((r) => s.start < r.end && r.start < s.end) &&
      !numberCandidates.some((n) => s.start < n.end && n.start < s.end)
  );

  return [...ranges, ...numberCandidates, ...nonOverlappingSingles];
}

/**
 * Extracts explicit content ownership statements.
 */
export function extractContentResponsibilities(text: string): RawCandidate[] {
  const assets =
    "(?:photos?|images?|pictures?|pics|logo|text|content|copy|assets?|videos?|branding|materials?)";
  const assetList = `(?:all\\s+)?(?:the\\s+)?${assets}(?:\\s*(?:,|and|&)\\s*(?:the\\s+)?${assets})*`;

  const out: RawCandidate[] = [];

  // e.g., "I'll send the photos and text", "we will provide content"
  const clientSuppliesRe = new RegExp(
    `\\b(?:i'll|i will|we'll|we will|i can|we can|client will)\\s+(?:send|provide|share|give|supply|upload|email|write)\\s+${assetList}`,
    "gi"
  );
  out.push(
    ...collectMatches(text, clientSuppliesRe, (m) => ({
      label: "confirmed",
      category: "content",
      value: `Client (${m[0].replace(/\s+/g, " ").trim()})`,
      note: "Client responsible for supplying content",
    }))
  );

  // e.g., "we already have the photos and copy"
  const clientHasRe = new RegExp(
    `\\b(?:we|i)\\s+(?:already\\s+)?have\\s+${assetList}`,
    "gi"
  );
  out.push(
    ...collectMatches(text, clientHasRe, (m) => ({
      label: "confirmed",
      category: "content",
      value: `Client (${m[0].replace(/\s+/g, " ").trim()})`,
      note: "Client already has content",
    }))
  );

  // e.g., "content is ready"
  const readyRe = /\b(?:content|copy|photos?|images?)\s+(?:is|are)\s+ready\b/gi;
  out.push(
    ...collectMatches(text, readyRe, (m) => ({
      label: "confirmed",
      category: "content",
      value: `Client (${m[0].trim()})`,
      note: "Client confirmed content is ready",
    }))
  );

  // e.g., "I've attached logo and photos", "Attached logo and photos"
  const clientAttachedRe = new RegExp(
    `\\b(?:(?:i|we)(?:'ve|\\s+have|\\s+had)?\\s+attached|attached(?:\\s+(?:is|are))?|attaching)\\s+${assetList}`,
    "gi"
  );
  out.push(
    ...collectMatches(text, clientAttachedRe, (m) => ({
      label: "confirmed",
      category: "content",
      value: `Client (${m[0].replace(/\s+/g, " ").trim()})`,
      note: "Client attached content assets",
    }))
  );

  // e.g., "you will write the content"
  const freelancerSuppliesRe = new RegExp(
    `\\b(?:you'll|you will|you can|need you to|please)\\s+(?:write|create|provide|source|supply)\\s+${assetList}`,
    "gi"
  );
  out.push(
    ...collectMatches(text, freelancerSuppliesRe, (m) => ({
      label: "confirmed",
      category: "content",
      value: `Freelancer (${m[0].replace(/\s+/g, " ").trim()})`,
      note: "Freelancer responsible for content",
    }))
  );

  return out;
}

/**
 * Extracts explicit feature requests.
 */
export function extractFeatures(text: string): RawCandidate[] {
  const specs: { re: RegExp; value: string }[] = [
    { re: /\bcontact\s+form\b/gi, value: "Contact form" },
    { re: /\bappointment(?:\s+(?:booking|scheduling))?\b/gi, value: "Appointment booking" },
    { re: /\bbooking(?:\s+(?:system|form|feature))?\b/gi, value: "Booking" },
    { re: /\bpayment(?:\s+(?:gateway|integration))?\b/gi, value: "Payment" },
    { re: /\bcheckout\b/gi, value: "Checkout" },
    { re: /\bshopping\s+cart\b/gi, value: "Cart" },
    { re: /\bcart\b/gi, value: "Cart" },
    { re: /\blogin\b|\blog\s+in\b|\bsign[\s-]?in\b/gi, value: "Login" },
    { re: /\bsign[\s-]?up\b/gi, value: "Sign up" },
    { re: /\bregistration\b|\bregister\b/gi, value: "Sign up" },
    { re: /\bmembers?\s+area\b|\bmembership\b/gi, value: "Members area" },
    { re: /\badmin\s+(?:panel|dashboard)\b/gi, value: "Admin panel" },
    { re: /\b(?:photo\s+)?gallery\b/gi, value: "Gallery" },
    { re: /\bsearch\b/gi, value: "Search" },
    { re: /\b(?:live\s+)?chat\b/gi, value: "Chat" },
    { re: /\bwhatsapp(?:\s+button)?\b/gi, value: "WhatsApp button" },
    { re: /\b(?:google\s+)?maps?\b/gi, value: "Map" },
    { re: /\bmulti[-\s]?language\b|\bmultilingual\b/gi, value: "Multi-language" },
    { re: /\bdark\s+mode\b/gi, value: "Dark mode" },
    { re: /\b(?:online\s+)?ordering\b/gi, value: "Ordering" },
    { re: /\breviews\b/gi, value: "Reviews" },
    // C.10: Natural intent phrasing
    {
      re: /\b(?:customers|users|people|clients|members|shoppers)\s+(?:should\s+be\s+able\s+to|can|could|may)\s+pay(?:\s+online)?\b/gi,
      value: "Payment",
    },
    {
      re: /\b(?:let|allow)\s+(?:people|users|customers|clients)\s+(?:to\s+)?book(?:\s+(?:slots|appointments|online))?\b|\b(?:customers|users|people|clients)\s+(?:should\s+be\s+able\s+to|can)\s+book(?:\s+(?:slots|appointments))?\b/gi,
      value: "Booking",
    },
    {
      re: /\b(?:users|customers|members|clients)\s+(?:should\s+be\s+able\s+to|can)\s+(?:sign[\s-]?in|log[\s-]?in)\b/gi,
      value: "Login",
    },
    {
      re: /\b(?:shoppers|users|customers)\s+(?:should\s+be\s+able\s+to|can)\s+add(?:\s+items)?\s+to\s+cart\b/gi,
      value: "Cart",
    },
  ];

  const out: RawCandidate[] = [];
  for (const spec of specs) {
    out.push(
      ...collectMatches(text, spec.re, (m) => {
        if (isNonRequestReferenceOrAttachment(text, m.index, false)) {
          return null;
        }
        const raw = m[0].toLowerCase().trim();
        const before = text.slice(Math.max(0, m.index - 32), m.index).toLowerCase();
        const after = text
          .slice(m.index + m[0].length, m.index + m[0].length + 32)
          .toLowerCase();

        if (raw === "payment") {
          if (
            /\b(?:first|final|down|advance|milestone|balance|initial|second|partial|monthly|weekly)\s+$/.test(
              before
            ) ||
            /^\s+(?:terms?|schedules?|plans?|milestones?|modes?|methods?|structure|breakdown|split|installments?|cycles?|frequency|details?|status|proof|receipt|link|reminder)\b/.test(
              after
            )
          ) {
            return null;
          }
        } else if (raw === "chat") {
          if (
            /\b(?:let's|lets|let\s+us|to|can|could|we'll|will|want\s+to|wanna|have\s+a|for\s+a|quick|brief|whatsapp|zoom|phone|video|team)\s+$/.test(
              before
            ) ||
            /^\s+(?:about|over|with\s+(?:you|us|me|the)|tomorrow|later|soon|today|on\s+(?:call|zoom|phone|whatsapp|meet))\b/.test(
              after
            )
          ) {
            return null;
          }
        } else if (raw === "booking") {
          if (
            /^\s+(?:a\s+|an\s+|the\s+|our\s+|this\s+)?(?:call|meeting|session|consult(?:ation)?|chat|demo|interview|slot\s+with\s+you)\b/.test(
              after
            )
          ) {
            return null;
          }
        } else if (raw === "appointment") {
          if (
            /^\s+(?:with\s+(?:you|us|me)|to\s+(?:discuss|talk|meet|chat))\b/.test(after) ||
            /\bschedule\s+an\s+$/.test(before)
          ) {
            return null;
          }
        } else if (raw === "map" || raw === "maps") {
          if (
            /\b(?:mind|road|site)\s+$/.test(before) ||
            /^\s+(?:out\b|the\s+(?:plan|roadmap|scope|project|architecture|flow|workflow|process|requirements?)\b)/.test(
              after
            )
          ) {
            return null;
          }
        } else if (raw === "search") {
          if (
            /\bin\s+$/.test(before) ||
            /^\s+(?:for\s+(?:a|an|the|new|good|reliable|experienced|someone)|engine\s+ranking|results?\b)/.test(
              after
            )
          ) {
            return null;
          }
        } else if (raw === "ordering") {
          if (
            /^\s+(?:my|our|the|these)\s+(?:thoughts|ideas|notes|priorities|tasks|items|steps)\b/.test(
              after
            )
          ) {
            return null;
          }
        } else if (raw === "reviews") {
          if (
            /\b(?:code|design|peer|internal|weekly|monthly|annual|performance|draft|team|client)\s+$/.test(
              before
            ) ||
            /^\s+(?:the\s+(?:draft|proposal|mockups?|designs?|plan|scope|document)|our\s+)\b/.test(
              after
            )
          ) {
            return null;
          }
        } else if (raw === "whatsapp") {
          if (
            /\b(?:on|via|over|through|from|in)\s+$/.test(before) ||
            /^\s+(?:group|messages?|msg|number|chat|call|thread|status)\b/.test(after)
          ) {
            return null;
          }
        } else if (raw === "register") {
          if (
            /\bcash\s+$/.test(before) ||
            /^\s+(?:a\s+|an\s+|the\s+|my\s+|our\s+)?(?:domain|company|business|brand|trademark|gst|tax|with\s+(?:you|us|them))\b/.test(
              after
            )
          ) {
            return null;
          }
        } else if (raw === "login" || raw === "log in" || raw === "sign in" || raw === "sign-in") {
          if (
            /^\s+(?:credentials?|details?|info|passwords?|issues?|problems?|errors?)\b/.test(after)
          ) {
            return null;
          }
        } else if (raw === "gallery") {
          if (/\b(?:art|fine\s+art|craft)\s+$/.test(before)) {
            return null;
          }
        } else if (raw === "checkout") {
          if (/^\s+(?:my|our|the|this)\s+(?:site|website|link|page|portfolio|work)\b/.test(after)) {
            return null;
          }
        }

        return {
          label: "confirmed",
          category: "feature",
          value: spec.value,
          note: `Requested feature: ${spec.value}`,
        };
      })
    );
  }
  return out;
}

/**
 * Extracts technology stack and hosting/domain mentions.
 */
export function extractTechAndHosting(text: string): RawCandidate[] {
  const out: RawCandidate[] = [];

  const techList: [RegExp, string][] = [
    [/\bReact\s+Native\b/gi, "React Native"],
    [/\bNext\.?js\b/gi, "Next.js"],
    [/\bNode\.?js\b/gi, "Node.js"],
    [/\bReact\b/gi, "React"],
    [/\bWordPress\b/gi, "WordPress"],
    [/\bShopify\b/gi, "Shopify"],
    [/\bWix\b/gi, "Wix"],
    [/\bWebflow\b/gi, "Webflow"],
    [/\bSquarespace\b/gi, "Squarespace"],
    [/\bFlutter\b/gi, "Flutter"],
    [/\bDjango\b/gi, "Django"],
    [/\bNode\b/gi, "Node.js"],
    [/\bFigma\b/gi, "Figma"],
    [/\bVue\b/gi, "Vue"],
    [/\bAngular\b/gi, "Angular"],
    [/\bLaravel\b/gi, "Laravel"],
  ];

  for (const [re, label] of techList) {
    out.push(
      ...collectMatches(text, re, (m) => {
        if (isNonRequestReferenceOrAttachment(text, m.index, false)) {
          return null;
        }
        const before = text.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
        const after = text
          .slice(m.index + m[0].length, m.index + m[0].length + 32)
          .toLowerCase();

        if (m[0] === "react") {
          if (
            /^\s+(?:to|well|badly|quickly|fast|slowly|positively|negatively|against)\b/.test(after) ||
            /\b(?:how\s+\w+\s+|won't|didn't|doesn't|don't|shouldn't|wouldn't|they|users|people|customers)\s+$/.test(
              before
            )
          ) {
            return null;
          }
        } else if (label === "Node.js" && m[0].toLowerCase() === "node") {
          if (
            /\b(?:each|every|single|parent|child|root|leaf|graph|tree)\s+$/.test(before) ||
            /^\s+(?:in\s+(?:the|a)|of\s+(?:the|a)|graph|tree|structure|diagram|list|value|id)\b/.test(
              after
            )
          ) {
            return null;
          }
        } else if (label === "Angular") {
          if (
            /^\s+(?:design|style|look|corners?|shapes?|edges?|layout|aesthetic|typography|lines?)\b/.test(
              after
            )
          ) {
            return null;
          }
        } else if (label === "Vue") {
          if (/\b(?:point\s+of|deja|déjà)\s+$/.test(before)) {
            return null;
          }
        } else if (label === "Django") {
          if (/^\s+unchained\b/.test(after)) {
            return null;
          }
        }

        return {
          label: "confirmed",
          category: "technology",
          value: label,
          note: `Requested technology: ${label}`,
        };
      })
    );
  }

  const hostingProviderSpecs: [string, string][] = [
    ["GitHub\\s+Pages", "GitHub Pages"],
    ["Vercel", "Vercel"],
    ["Netlify", "Netlify"],
    ["GoDaddy", "GoDaddy"],
    ["Namecheap", "Namecheap"],
    ["Cloudflare", "Cloudflare"],
    ["AWS", "AWS"],
    ["Firebase", "Firebase"],
    ["Hostinger", "Hostinger"],
    ["Bluehost", "Bluehost"],
    ["SiteGround", "SiteGround"],
    ["DigitalOcean", "DigitalOcean"],
  ];

  for (const [patternCore, provider] of hostingProviderSpecs) {
    const re = new RegExp(
      `\\b${patternCore}(?:\\s+(?:hosting|domain(?:\\s+name)?))?\\b`,
      "gi"
    );
    out.push(
      ...collectMatches(text, re, (m) => {
        if (isNonRequestReferenceOrAttachment(text, m.index, false)) {
          return null;
        }
        return {
          label: "confirmed",
          category: "hosting",
          value: provider,
          note: `Hosting/domain provider: ${provider}`,
        };
      })
    );
  }

  // e.g., "we already have a domain"
  out.push(
    ...collectMatches(
      text,
      /\b(?:already\s+have|own|bought|have\s+a)\s+(?:custom\s+)?domain(?:\s+name)?\b/gi,
      () => ({
        label: "confirmed",
        category: "hosting",
        value: "Client has domain",
        note: "Client stated domain ownership",
      })
    )
  );

  // DECISION: bare mentions of "hosting" or "domain" without provider/ownership
  // are Unclear so we never assume who pays for or manages hosting.
  out.push(
    ...collectMatches(text, /\b(?:hosting|domain(?:\s+name)?)\b/gi, () => ({
      label: "unclear",
      category: "hosting",
      note: "Hosting/domain mentioned without provider or ownership details",
    }))
  );

  return out;
}

/**
 * Extracts revision limits and vague revision statements.
 */
export function extractRevisions(text: string): RawCandidate[] {
  const out: RawCandidate[] = [];
  const countAlt = `\\d+|${NUMBER_WORD_ALT}`;

  // e.g., "2 revisions", "one round of changes"
  const confirmedRe = new RegExp(
    `\\b(${countAlt})\\s+(?:rounds?\\s+of\\s+)?(?:revisions?|changes?|edits?|iterations?)\\b`,
    "gi"
  );
  out.push(
    ...collectMatches(text, confirmedRe, (m) => {
      const count = parseCountToken(m[1]);
      if (count === null || count <= 0) return null;
      return {
        label: "confirmed",
        category: "revisions",
        value: `${count} ${count === 1 ? "revision" : "revisions"}`,
        note: `Explicit revision limit: ${count}`,
      };
    })
  );

  // e.g., "unlimited revisions"
  out.push(
    ...collectMatches(text, /\bunlimited\s+(?:revisions?|changes?|edits?)\b/gi, () => ({
      label: "confirmed",
      category: "revisions",
      value: "Unlimited revisions",
      note: "Client requested unlimited revisions",
    }))
  );

  // e.g., "a few revisions", "some changes" -> Unclear
  out.push(
    ...collectMatches(
      text,
      /\b(?:a\s+few|some|several|couple\s+of)\s+(?:rounds?\s+of\s+)?(?:revisions?|changes?|edits?)\b/gi,
      () => ({
        label: "unclear",
        category: "revisions",
        note: "Vague revision allowance; exact count needed",
      })
    )
  );

  return out;
}

/**
 * Extracts definition-of-done / acceptance criteria mentions.
 * Mentions without concrete objective criteria are Unclear.
 */
export function extractDefinitionOfDone(text: string): RawCandidate[] {
  const out: RawCandidate[] = [];

  // Subjective or bare acceptance phrases -> Unclear
  const unclearPatterns: [RegExp, string][] = [
    [/\buntil\s+i(?:'m|\s+am)\s+happy\b/gi, "Subjective acceptance criteria"],
    [/\bwhen\s+it\s+looks\s+good\b/gi, "Subjective acceptance criteria"],
    [/\bapproved\s+by\s+me\b/gi, "Subjective sign-off without criteria"],
    [/\bsign[\s-]?off\b/gi, "Sign-off mentioned without criteria"],
    [/\bacceptance\b/gi, "Acceptance mentioned without criteria"],
  ];

  for (const [re, note] of unclearPatterns) {
    out.push(
      ...collectMatches(text, re, () => ({
        label: "unclear",
        category: "definition_of_done",
        note,
      }))
    );
  }

  // e.g., "must pass Lighthouse", "approved by the board"
  const concreteRe = /\b(?:must\s+pass|approved\s+by)\s+([a-z0-9][a-z0-9\s-]{2,30})(?=[.,;!\n]|$)/gi;
  out.push(
    ...collectMatches(text, concreteRe, (m) => {
      const target = m[1].trim();
      if (/^(?:me|us)$/i.test(target)) {
        return {
          label: "unclear",
          category: "definition_of_done",
          note: "Acceptance owner named without measurable criteria",
        };
      }
      return {
        label: "confirmed",
        category: "definition_of_done",
        value: m[0].replace(/\s+/g, " ").trim(),
        note: "Acceptance requirement stated",
      };
    })
  );

  // Bare "must pass" / "approved by"
  out.push(
    ...collectMatches(text, /\b(?:must\s+pass|approved\s+by)\b/gi, () => ({
      label: "unclear",
      category: "definition_of_done",
      note: "Acceptance mentioned without specific criteria",
    }))
  );

  return out;
}

/**
 * Extracts explicit exclusions ("no blog", "don't need a shop", "without login", "not an app").
 */
export function extractExplicitExclusions(text: string): RawCandidate[] {
  const targets: { pattern: string; label: string; settles?: Category }[] = [
    { pattern: "e-?commerce\\s+(?:store|shop)|online\\s+(?:store|shop)|shop|store", label: "E-commerce store", settles: "feature" },
    { pattern: "mobile\\s+app|web\\s+app|app(?!\\s+store\\b)", label: "App" },
    { pattern: "website", label: "Website" },
    { pattern: "contact\\s+form", label: "Contact form", settles: "feature" },
    { pattern: "admin\\s+(?:panel|dashboard)", label: "Admin panel", settles: "feature" },
    { pattern: "shopping\\s+cart|cart", label: "Cart", settles: "feature" },
    { pattern: "payment(?:\\s+gateway)?", label: "Payment", settles: "feature" },
    { pattern: "checkout", label: "Checkout", settles: "feature" },
    { pattern: "booking|appointment", label: "Booking", settles: "feature" },
    { pattern: "login|log\\s+in|sign[\\s-]?in|sign[\\s-]?up|registration|register", label: "Login", settles: "feature" },
    { pattern: "members?\\s+area|membership", label: "Members area", settles: "feature" },
    { pattern: "blog", label: "Blog", settles: "feature" },
    { pattern: "newsletter", label: "Newsletter", settles: "feature" },
    { pattern: "gallery", label: "Gallery", settles: "feature" },
    { pattern: "search", label: "Search", settles: "feature" },
    { pattern: "chat", label: "Chat", settles: "feature" },
    { pattern: "dark\\s+mode", label: "Dark mode", settles: "feature" },
    { pattern: "reviews", label: "Reviews", settles: "feature" },
    { pattern: "hosting(?:\\s+needed)?", label: "Hosting", settles: "hosting" },
    { pattern: "domain(?:\\s+needed)?", label: "Domain", settles: "hosting" },
    { pattern: "revisions?", label: "Revisions", settles: "revisions" },
    { pattern: "features?", label: "Extra features", settles: "feature" },
  ];

  const trig =
    "(?:don't\\s+need|do\\s+not\\s+need|don't\\s+want|do\\s+not\\s+want|won't\\s+need|will\\s+not\\s+need|no\\s+need\\s+for|leave\\s+out|forget|without|except(?:\\s+for)?|skip|exclude|bina|no|not)";
  const out: RawCandidate[] = [];

  for (const t of targets) {
    const prefixRe = new RegExp(
      `\\b${trig}\\s+(?:a\\s+|an\\s+|the\\s+|any\\s+)?(?:${t.pattern})\\b`,
      "gi"
    );
    out.push(
      ...collectMatches(text, prefixRe, (m) => {
        const prefixCheck = text.slice(Math.max(0, m.index - 10), m.index + 8).toLowerCase();
        if (/\bnot\s+only\b/.test(prefixCheck)) return null;
        return {
          label: "confirmed",
          category: "exclusion",
          value: `No ${t.label.toLowerCase()}`,
          note: `Explicitly excluded: ${t.label}`,
          excludesCategory: t.settles,
        };
      })
    );

    // C.4 & Phase D Postfix exclusions ("login is not required", "blog nahi chahiye", "hosting zaroor nahi")
    const postfixRe = new RegExp(
      `\\b(?:${t.pattern})\\s+(?:(?:is\\s+|are\\s+)?(?:not\\s+(?:required|needed)|out\\s+of\\s+scope)|nahi(?:n)?\\s+chahiye|(?:ki\\s+)?zaroorat\\s+nahi|(?:zaroor|zaroori|jaruri)\\s+nahi)\\b`,
      "gi"
    );
    out.push(
      ...collectMatches(text, postfixRe, () => ({
        label: "confirmed",
        category: "exclusion",
        value: `No ${t.label.toLowerCase()}`,
        note: `Explicitly excluded: ${t.label}`,
        excludesCategory: t.settles,
      }))
    );
  }

  return out;
}

/**
 * Extracts vague words/phrases from the lexicon as Unclear candidates.
 */
export function extractVagueTerms(text: string): RawCandidate[] {
  const out: RawCandidate[] = [];

  for (const entry of VAGUE_LEXICON) {
    out.push(
      ...collectMatches(text, entry.pattern, (m) => {
        if (entry.category === "design" && /^nice$/i.test(m[0])) {
          const before = text.slice(Math.max(0, m.index - 16), m.index).toLowerCase();
          const after = text
            .slice(m.index + m[0].length, m.index + m[0].length + 14)
            .toLowerCase();
          if (
            /(?:would|'d|will|'ll)\s+be\s+$/.test(before) ||
            /^\s+(?:to\s+have|if)\b/.test(after)
          ) {
            return null;
          }
        }
        return {
          label: "unclear",
          category: entry.category,
          note: entry.note,
        };
      })
    );
  }

  for (const m of findLikeBrandMatches(text)) {
    out.push({
      label: "unclear",
      category: "design",
      start: m.start,
      end: m.end,
      note: "Reference comparison without concrete specification",
    });
  }

  return out;
}

/**
 * Phase 1.3: Extracts implicit deliverable when business context exists but no explicit deliverable is found.
 * Only triggers when there's business context but NO explicit deliverable mention.
 */
function extractImplicitDeliverable(text: string): RawCandidate[] {
  // Only trigger if NO other explicit deliverable found
  const hasExplicitDeliverable = PRIMARY_WEB_DELIVERABLE_RE.test(text) ||
    /\b(?:site|mobile\s+app|app\b|dashboard|portfolio|brochure|poster|logo|video|brand\s+identity|social\s+media\s+posts?)\b/i.test(text);
  
  if (hasExplicitDeliverable) return [];
  
  // Check for business context patterns that imply a project request
  const businessContextPatterns: Array<{ re: RegExp; note: string }> = [
    {
      re: /\b(?:for\s+(?:my|our|the)\s+(?:business|company|startup|organization|firm|agency|brand|venture|enterprise))\b/gi,
      note: "Business context mentioned; project type not explicitly stated",
    },
    {
      re: /\b(?:starting\s+a\s+(?:business|company|startup|venture))\b/gi,
      note: "New business mentioned; project type not explicitly stated",
    },
    {
      re: /\b(?:launching\s+(?:my|our|a)\s+(?:product|service|business|company))\b/gi,
      note: "Product/service launch mentioned; deliverable type not explicitly stated",
    },
  ];

  const out: RawCandidate[] = [];
  
  for (const { re, note } of businessContextPatterns) {
    out.push(
      ...collectMatches(text, re, () => ({
        label: "unclear",
        category: "deliverable",
        note,
      }))
    );
  }
  
  return out;
}

export function extractAllCandidates(text: string): RawCandidate[] {
  return [
    ...extractExplicitExclusions(text),
    ...extractDeliverables(text),
    ...extractImplicitDeliverable(text),
    ...extractTypoToleranceMatches(text),
    ...extractScope(text),
    ...extractDeadlines(text),
    ...extractBudget(text),
    ...extractContentResponsibilities(text),
    ...extractFeatures(text),
    ...extractTechAndHosting(text),
    ...extractRevisions(text),
    ...extractDefinitionOfDone(text),
    ...extractVagueTerms(text),
  ];
}
