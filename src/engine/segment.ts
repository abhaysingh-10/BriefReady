export type Clause = {
  text: string;
  start: number;
  end: number;
};

const ABBREVIATIONS = new Set([
  "rs",
  "etc",
  "approx",
  "vs",
  "mr",
  "mrs",
  "ms",
  "dr",
  "no",
  "inc",
  "ltd",
  "st",
  "eg",
  "ie",
]);

const RESPONSIBILITY_PREFIX_RE =
  /^(?:i'll|i will|we'll|we will|i can|we can|client will|you'll|you will|you can|need you to|please|we have|content is)\s+/i;

const NEGATION_PREFIX_RE =
  /^(?:no|not|without|except|don't need|do not need|don't want|do not want)\s+/i;

const HEDGE_LIST_PREFIX_RE =
  /^(?:maybe|perhaps|probably|possibly|i think|i guess|not sure|shayad)\s+/i;

const CONJUNCTION_RIGHT_STARTER_RE =
  /^(?:maybe|perhaps|probably|possibly|roughly|around|about|approximately|i think|i guess|not sure|might|could be|no\b|not\b|don't\b|do not\b|without\b|except\b|i\b|i'll\b|i've\b|we\b|we'll\b|you\b|you'll\b|it\b|there\b|also\b|please\b|need\b|want\b|add\b|include\b|make\b|keep\b|build\b|a\b|an\b|the\b|\d+)/i;

function isAbbreviationBeforeDot(text: string, dotIndex: number): boolean {
  let start = dotIndex - 1;
  while (start >= 0 && /[a-zA-Z.]/.test(text[start])) {
    start--;
  }
  const token = text.slice(start + 1, dotIndex).replace(/\./g, "").toLowerCase();
  return ABBREVIATIONS.has(token);
}

/**
 * Splits raw input into non-empty clauses while preserving exact [start, end)
 * offsets relative to the original string. Never mutates or trims `text`.
 */
export function segmentClauses(text: string): Clause[] {
  if (text.length === 0) return [];

  const sentenceBounds: { start: number; end: number }[] = [];
  let segStart = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    // Split on newlines, !, ?, ;, and Devanagari purna viram (।)
    if (ch === "\n" || ch === "!" || ch === "?" || ch === ";" || ch === "\u0964") {
      if (i > segStart) {
        sentenceBounds.push({ start: segStart, end: i });
      }
      segStart = i + 1;
      continue;
    }

    // Split on sentence-ending period (followed by whitespace or EOF, not an abbreviation or decimal)
    if (ch === ".") {
      const next = text[i + 1];
      const prev = text[i - 1];
      const isDecimal = prev !== undefined && /\d/.test(prev) && next !== undefined && /\d/.test(next);
      const isEndOrSpace = next === undefined || /\s/.test(next);

      if (!isDecimal && isEndOrSpace && !isAbbreviationBeforeDot(text, i)) {
        if (i > segStart) {
          sentenceBounds.push({ start: segStart, end: i });
        }
        segStart = i + 1;
      }
    }
  }

  if (segStart < text.length) {
    sentenceBounds.push({ start: segStart, end: text.length });
  }

  // Second pass: split on `but`, qualifying `and`, and comma before hedge/negation within each sentence
  const clauses: Clause[] = [];

  for (const bound of sentenceBounds) {
    splitOnConjunctions(text, bound.start, bound.end, clauses);
  }

  return clauses;
}

const HEDGE_OR_NEGATION_STARTER_RE =
  /^(?:maybe|perhaps|probably|possibly|roughly|around|about\s+(?:\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|₹|rs\.?|inr|\$|€|£)|approximately|i think|i guess|not sure|might|could be|no\b|not\b|don't\b|do not\b|without\b|except\b)/i;

const COMMA_CLAUSE_BREAK_RE =
  /,\s+(?=(?:maybe|perhaps|probably|possibly|roughly|around|about\s+(?:\d|one|two|three|four|five|six|seven|eight|nine|ten|₹|rs\.?|inr|\$|€|£)|approximately|i think|i guess|not sure|might|could be|no\b|not\b|don't\b|do not\b|without\b|except\b))/i;

function splitOnConjunctions(
  fullText: string,
  rangeStart: number,
  rangeEnd: number,
  out: Clause[]
): void {
  const slice = fullText.slice(rangeStart, rangeEnd);
  const conjRe = /(?:,\s*|\s+)(and|but)\s+|\s+(with|including)\s+|(,\s+)/gi;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = conjRe.exec(slice)) !== null) {
    const keyword = match[1]?.toLowerCase();
    const prep = match[2]?.toLowerCase();
    const matchStart = match.index;
    const matchEnd = matchStart + match[0].length;
    const leftTrimmed = slice.slice(cursor, matchStart).trimStart();
    const rightRest = slice.slice(matchEnd);

    if (prep) {
      // Split before "with maybe ..." / "including around ..." so earlier confirmed deliverables aren't hedged
      if (HEDGE_OR_NEGATION_STARTER_RE.test(rightRest)) {
        pushTrimmedClause(fullText, rangeStart + cursor, rangeStart + matchStart, out);
        cursor = matchEnd;
      }
      continue;
    }

    if (!keyword) {
      // Plain comma: only split when followed by a hedge or negation trigger
      if (COMMA_CLAUSE_BREAK_RE.test(slice.slice(matchStart))) {
        pushTrimmedClause(fullText, rangeStart + cursor, rangeStart + matchStart, out);
        cursor = matchEnd;
      }
      continue;
    }

    // Never split inside "and so on"
    if (keyword === "and" && /^so\s+on\b/i.test(rightRest)) {
      continue;
    }

    let shouldSplit = false;
    if (keyword === "but") {
      shouldSplit = true;
    } else if (match[0].trimStart().startsWith(",")) {
      // ", and ..." almost always introduces a separate clause
      shouldSplit = !RESPONSIBILITY_PREFIX_RE.test(leftTrimmed);
    } else {
      // Plain " and ": split if it won't break "I'll send X and Y" / "no X and Y"
      // or sentence-initial hedged list "Maybe 5 pages and a blog" (keep "website with maybe 6 pages and a gallery" splitting cleanly)
      const leftIsHedgeList =
        cursor === 0 &&
        HEDGE_LIST_PREFIX_RE.test(leftTrimmed) &&
        /^(?:a|an|the)\s+[a-z]+/i.test(rightRest);
      const leftIsCompoundGuard =
        RESPONSIBILITY_PREFIX_RE.test(leftTrimmed) ||
        NEGATION_PREFIX_RE.test(leftTrimmed) ||
        leftIsHedgeList;
      if (!leftIsCompoundGuard && CONJUNCTION_RIGHT_STARTER_RE.test(rightRest)) {
        shouldSplit = true;
      }
    }

    if (shouldSplit) {
      pushTrimmedClause(fullText, rangeStart + cursor, rangeStart + matchStart, out);
      cursor = matchEnd;
    }
  }

  pushTrimmedClause(fullText, rangeStart + cursor, rangeEnd, out);
}

function pushTrimmedClause(
  fullText: string,
  start: number,
  end: number,
  out: Clause[]
): void {
  let s = start;
  let e = end;
  while (s < e && /\s/.test(fullText[s])) s++;
  while (e > s && /\s/.test(fullText[e - 1])) e--;
  if (s < e) {
    out.push({
      text: fullText.slice(s, e),
      start: s,
      end: e,
    });
  }
}
