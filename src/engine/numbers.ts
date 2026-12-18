import { BARE_BUDGET_THRESHOLD } from "../config";
import {
  CURRENCY_WORD_SYMBOLS,
  EXTENDED_NUMBER_WORDS,
  MAGNITUDE_MULTIPLIERS,
  UNREADABLE_MAGNITUDE_RE,
} from "./lexicons";
import type { RawCandidate } from "./extractors";
import type { Category, NoteId, Quote } from "./types";

const MAGNITUDE_ALT = Object.keys(MAGNITUDE_MULTIPLIERS).join("|");
const CURRENCY_WORDS_ALT = Object.keys(CURRENCY_WORD_SYMBOLS).join("|");
const NUMBER_WORDS_ALT = Object.keys(EXTENDED_NUMBER_WORDS).join("|");
const CUR_SYMBOL_RE = "(?:₹|rs\\.?\\s*|inr\\s*|\\$|€|£)";

/**
 * Parses a numeric + magnitude phrase such as "5 hundred", "2 lakh", "3 crore", or "1.5 million".
 * Returns null if the phrase cannot be cleanly parsed.
 */
export function parseNumericMagnitude(
  phrase: string
): { numericValue: number; formattedValue: string } | null {
  const clean = phrase.trim().replace(/,/g, "");
  const m = new RegExp(
    `^(${CUR_SYMBOL_RE})?\\s*(\\d+(?:\\.\\d+)?)\\s*(${MAGNITUDE_ALT}|l)(?:\\s+(${CURRENCY_WORDS_ALT}))?$`,
    "i"
  ).exec(clean);

  if (!m) return null;

  const base = Number(m[2]);
  const rawUnit = m[3].toLowerCase();
  const mult = rawUnit === "l" ? 100_000 : MAGNITUDE_MULTIPLIERS[rawUnit];
  if (!Number.isFinite(base) || !mult) return null;

  const numericValue = base * mult;
  const curPrefix = m[1]?.trim() ?? "";
  const curWord = m[4]?.trim() ?? "";
  const magWord = rawUnit === "l" ? "lakh" : rawUnit;

  // Keep Indian units ("2 lakh", "3 crore") & millions readable, expand "5 hundred"/"20k" -> digits
  let core: string;
  if (magWord === "hundred" || magWord === "thousand" || magWord === "k") {
    core = String(numericValue);
  } else {
    const unitDisplay = rawUnit === "l" ? "lakh" : m[3];
    core = `${m[2]} ${unitDisplay}`;
  }

  const curNeedsSpace = /^(?:rs\.?|inr)$/i.test(curPrefix);
  const formattedValue = curPrefix
    ? `${curPrefix}${curNeedsSpace ? " " : ""}${core}`
    : curWord
      ? `${core} ${curWord}`
      : core;

  return { numericValue, formattedValue: formattedValue.trim() };
}

/**
 * Parses spelled-out word numbers with optional magnitude (e.g. "two thousand", "fifty five").
 */
export function parseSpelledNumber(wordsPhrase: string): number | null {
  const tokens = wordsPhrase
    .toLowerCase()
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);
  if (tokens.length === 0) return null;

  let total = 0;
  let current = 0;

  for (const tok of tokens) {
    if (tok === "and") continue;
    if (EXTENDED_NUMBER_WORDS[tok] !== undefined) {
      current += EXTENDED_NUMBER_WORDS[tok];
      continue;
    }
    const mult = MAGNITUDE_MULTIPLIERS[tok];
    if (mult) {
      if (current === 0) current = 1;
      if (mult >= 1000) {
        total += current * mult;
        current = 0;
      } else {
        current *= mult;
      }
      continue;
    }
    return null;
  }

  const value = total + current;
  return value > 0 ? value : null;
}

/**
 * Extracts N1 (digit + magnitude word, plus unreadable magnitude fallback)
 * and N4 (spelled-out number + magnitude + currency word) budget candidates.
 */
export function extractBudgetNumbers(text: string): RawCandidate[] {
  const out: RawCandidate[] = [];

  // 1. N1 Unreadable or stacked magnitude after a budget figure -> Unclear, NEVER partial Confirmed
  const unreadableRe = new RegExp(
    `\\b(?:budget\\s+(?:is|of|:)\\s*)?(${CUR_SYMBOL_RE}?\\s*\\d+(?:,\\d+)*(?:\\.\\d+)?\\s+(?:(?:lakh|lac|crore|hundred|thousand|million)\\s+(?:lakh|lac|crore|hundred|thousand|million)|[a-z-]+))\\b`,
    "gi"
  );
  unreadableRe.lastIndex = 0;
  let um: RegExpExecArray | null;
  while ((um = unreadableRe.exec(text)) !== null) {
    const fullMatch = um[0];
    const phrase = um[1];
    const hasBudgetContext = /\bbudget\b/i.test(fullMatch) || new RegExp(CUR_SYMBOL_RE, "i").test(phrase);
    if (!hasBudgetContext) continue;

    const parts = phrase.trim().split(/\s+/);
    const tail = parts[parts.length - 1];
    const isStackedMag =
      parts.length >= 3 &&
      MAGNITUDE_MULTIPLIERS[parts[1].toLowerCase()] !== undefined &&
      MAGNITUDE_MULTIPLIERS[parts[2].toLowerCase()] !== undefined;

    if (isStackedMag || UNREADABLE_MAGNITUDE_RE.test(tail)) {
      const start = um.index + fullMatch.indexOf(phrase);
      out.push({
        label: "unclear",
        category: "budget",
        start,
        end: start + phrase.length,
        note: "Budget magnitude could not be read unambiguously",
        noteIds: ["currencyOrMagnitudeMissing"],
      });
    }
  }

  // 2. N1 Digit/decimal + magnitude word in budget context (e.g. "budget is 5 hundred", "budget is 2 lakh", "₹2 lakh", "2 lacs", "3 crore", "$1.5 million")
  // Approximate compact-k budget without currency symbol (e.g. "budget around 15k", "around 10k budget") -> Unclear
  const approxKBudgetRe =
    /\b(?:budget|cost|price)\s+(?:(?:is|of|:)\s+)?(?:around|about|approx\.?|approximately|roughly)\s+(\d+(?:,\d+)*(?:\.\d+)?k)\b|\b(?:around|about|approx\.?|approximately|roughly)\s+(\d+(?:,\d+)*(?:\.\d+)?k)\s+(?:budget|cost|price)\b/gi;
  approxKBudgetRe.lastIndex = 0;
  let ak: RegExpExecArray | null;
  while ((ak = approxKBudgetRe.exec(text)) !== null) {
    const start = ak.index;
    const end = start + ak[0].length;
    if (out.some((o) => start < o.end && o.start < end)) continue;
    out.push({
      label: "unclear",
      category: "budget",
      start,
      end,
      note: "Approximate budget figure missing currency",
      noteIds: ["currencyOrMagnitudeMissing"],
    });
  }

  // H3: Single-letter "L" shorthand ("1.5L", "20L") -> Confirmed budget (lakh) when a cost cue
  // is present in the clause and NO volume/litre context exists; otherwise leave out of budget.
  const costWordRe = /\b(?:budget|cost|price|pay|paying|paid|rs|inr)\b|₹/i;
  const volumeUnitRe =
    /\b(?:bottle|bottles|litre|litres|liter|liters|water|milk|oil|petrol|diesel|juice|drink|tank|pack|jar|can|gallon|ml|volume)\b/i;
  const shorthandLRe = /(?:₹\s*|rs\.?\s*|inr\s*)?\b\d+(?:,\d+)*(?:\.\d+)?l\b/gi;
  shorthandLRe.lastIndex = 0;
  let lm: RegExpExecArray | null;
  while ((lm = shorthandLRe.exec(text)) !== null) {
    const start = lm.index;
    const end = start + lm[0].length;
    if (out.some((o) => start < o.end && o.start < end)) continue;
    // Check containing sentence/clause span delimited by ., !, ?, ;, \n, ,
    let clauseStart = start;
    while (clauseStart > 0 && !/[.!?\n;,]/.test(text[clauseStart - 1])) clauseStart--;
    let clauseEnd = end;
    while (clauseEnd < text.length && !/[.!?\n;,]/.test(text[clauseEnd])) clauseEnd++;
    const clauseText = text.slice(clauseStart, clauseEnd);
    if (!costWordRe.test(clauseText) || volumeUnitRe.test(clauseText)) continue;
    const parsed = parseNumericMagnitude(lm[0]);
    if (!parsed) continue;
    out.push({
      label: "confirmed",
      category: "budget",
      start,
      end,
      value: parsed.formattedValue,
      note: "Explicit budget with lakh shorthand",
    });
  }

  const n1BudgetRe = new RegExp(
    `(?:\\bbudget\\s+(?:is|of|:)\\s*)?((?:${CUR_SYMBOL_RE}\\s*)?\\d+(?:,\\d+)*(?:\\.\\d+)?(?:\\s+(?:${MAGNITUDE_ALT}))(?:\\s+(?:${CURRENCY_WORDS_ALT}))?)(?=\\s+budget\\b|\\b|\\s*$)`,
    "gi"
  );
  n1BudgetRe.lastIndex = 0;
  let m1: RegExpExecArray | null;
  while ((m1 = n1BudgetRe.exec(text)) !== null) {
    const full = m1[0];
    const core = m1[1];
    const start = m1.index + full.indexOf(core);
    const end = start + core.length;

    const hasBudgetPrefix = /\bbudget\s+(?:is|of|:)/i.test(full);
    const afterSlice = text.slice(end, Math.min(text.length, end + 16));
    const hasBudgetSuffix = /^\s+budget\b/i.test(afterSlice);
    const hasCurrency =
      new RegExp(CUR_SYMBOL_RE, "i").test(core) ||
      new RegExp(`\\b(?:${CURRENCY_WORDS_ALT})\\b`, "i").test(core);
    const isIndianCurrencyMag = /\b(?:lakh|lakhs|lac|lacs|crore|crores)\b/i.test(
      core
    );

    if (!hasBudgetPrefix && !hasBudgetSuffix && !hasCurrency && !isIndianCurrencyMag) {
      continue;
    }

    // Skip if already flagged as unreadable stacked magnitude
    if (out.some((o) => start < o.end && o.start < end)) continue;

    const parsed = parseNumericMagnitude(core);
    if (!parsed) continue;

    out.push({
      label: "confirmed",
      category: "budget",
      start,
      end,
      value: parsed.formattedValue,
      note: "Explicit budget with magnitude word",
    });
  }

  // 3. N4 Spelled-out word-number budgets (e.g. "two thousand pounds budget", "fifty thousand rupees")
  const wordNumGroup = `(?:${NUMBER_WORDS_ALT})(?:[\\s-]+(?:${NUMBER_WORDS_ALT}|${MAGNITUDE_ALT}|and))*`;
  const n4Re = new RegExp(
    `\\b(${wordNumGroup})\\s+(${CURRENCY_WORDS_ALT})\\b`,
    "gi"
  );
  n4Re.lastIndex = 0;
  let m4: RegExpExecArray | null;
  while ((m4 = n4Re.exec(text)) !== null) {
    const numVal = parseSpelledNumber(m4[1]);
    if (numVal === null) continue;

    const start = m4.index;
    const end = m4.index + m4[0].length;
    if (out.some((o) => start < o.end && o.start < end)) continue;

    out.push({
      label: "confirmed",
      category: "budget",
      start,
      end,
      value: m4[0].replace(/\s+/g, " ").trim(),
      note: "Explicit spelled-out budget stated",
    });
  }

  return out;
}

const HAS_CURRENCY_RE = new RegExp(
  `(?:₹|rs\\.?|inr|\\$|€|£|\\b(?:${CURRENCY_WORDS_ALT})\\b)`,
  "i"
);
const HAS_MAGNITUDE_RE = new RegExp(`(?:\\d\\s*k\\b|\\b(?:${MAGNITUDE_ALT})\\b)`, "i");

/**
 * Returns the numeric value if a budget quote is a bare number with neither currency
 * nor magnitude word (e.g. "budget is 500" -> 500, "budget is 5" -> 5). Returns null otherwise.
 */
export function extractBareBudgetFigure(rawBudgetText: string): number | null {
  const stripped = rawBudgetText
    .replace(/^budget\s+(?:is|of|:)\s*/i, "")
    .trim();
  if (!stripped) return null;
  if (HAS_CURRENCY_RE.test(rawBudgetText) || HAS_MAGNITUDE_RE.test(stripped)) {
    return null;
  }
  if (!/^\d[\d,]*(?:\.\d+)?$/.test(stripped)) return null;
  const val = Number(stripped.replace(/,/g, ""));
  return Number.isFinite(val) ? val : null;
}

function extractCandidateNumbers(
  cand: { category: Category; start: number; end: number; value?: string },
  text: string
): number[] {
  if (cand.start < 0 || cand.end > text.length || cand.start >= cand.end) return [];
  const raw = text.slice(cand.start, cand.end);
  if (cand.category === "deadline" && /\d[\/-]\d/.test(raw)) {
    return [];
  }
  const source = `${cand.value ?? ""} ${raw}`;
  const nums: number[] = [];
  const numRe = /\b(\d[\d,]*(?:\.\d+)?)\b/g;
  let m: RegExpExecArray | null;
  while ((m = numRe.exec(source)) !== null) {
    const val = Number(m[1].replace(/,/g, ""));
    if (Number.isFinite(val)) nums.push(val);
  }
  return nums;
}

/**
 * Applies N2 (bare budget < BARE_BUDGET_THRESHOLD without currency or magnitude -> Unclear)
 * and N3 (bare budget matching another non-budget category's figure -> Unclear sharedFigure).
 */
export function applyNumberAmbiguityChecks<
  T extends {
    label: "confirmed" | "unclear";
    category: Category;
    start: number;
    end: number;
    value?: string;
    budgetRole?: string;
    quotes?: Quote[];
    note: string;
    noteIds?: NoteId[];
  },
>(candidates: T[], text: string): T[] {
  return candidates.map((cand) => {
    const canUpgradeN2ToN3 =
      cand.label === "unclear" &&
      Boolean(cand.noteIds?.includes("currencyOrMagnitudeMissing"));
    if (cand.category !== "budget" || (cand.label !== "confirmed" && !canUpgradeN2ToN3)) {
      return cand;
    }
    if (cand.start < 0 || cand.end > text.length || cand.start >= cand.end) {
      return cand;
    }

    const rawSlice = text.slice(cand.start, cand.end);
    const bareVal = extractBareBudgetFigure(rawSlice);
    if (bareVal === null) {
      return cand;
    }

    // N3: Bare currency-less, magnitude-less budget matching another non-budget category's figure
    const matchingOther = candidates.find(
      (other) =>
        other !== cand &&
        other.label === "confirmed" &&
        other.category !== "budget" &&
        other.category !== "deadline" &&
        other.start >= 0 &&
        other.end <= text.length &&
        extractCandidateNumbers(other, text).includes(bareVal)
    );

    if (matchingOther) {
      const pair: Quote[] = [
        {
          span: { start: matchingOther.start, end: matchingOther.end },
          text: text.slice(matchingOther.start, matchingOther.end),
        },
        {
          span: { start: cand.start, end: cand.end },
          text: rawSlice,
        },
      ].sort((a, b) => a.span.start - b.span.start);

      return {
        ...cand,
        label: "unclear",
        value: undefined,
        budgetRole: undefined,
        quotes: pair,
        note: "Same figure as another detail; currency or unit missing",
        noteIds: ["sharedFigure"],
      };
    }

    // N2: Bare budget below threshold with no currency symbol/word or magnitude word
    if (bareVal < BARE_BUDGET_THRESHOLD) {
      return {
        ...cand,
        label: "unclear",
        value: undefined,
        budgetRole: undefined,
        note: "Currency or magnitude not stated",
        noteIds: ["currencyOrMagnitudeMissing"],
      };
    }

    return cand;
  });
}
