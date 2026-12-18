export type ScopeSegment = {
  text: string;
  start: number;
  end: number;
};

const HARD_SEGMENT_SPLIT_RE =
  /\r?\n|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]+|\s+[-–—|]\s+|\s+(?:but|also|plus|and\s+(?:we|i))\b|,\s+(?=(?:by|on|with|using|in|for|at|from|via|before|after|until|within|need|needs|want|wants|use|using|add|include|have|build|make|create|get|keep|discuss|send|provide|i\b|we\b|\d|[₹$€£]))/giu;

const NEGATION_SCOPE_HARD_STOP_RE = /[;\r\n!?]|\bbut\b/i;

const SCOPE_PREPOSITION_START_RE =
  /^(?:by|on|with|using|in|for|at|from|via|before|after|until|within|about|around|during|since|under|over)\b/i;

const SCOPE_BREAKER_RE =
  /\b(?:need|want|use|using|add|include|have|build|make|create|get|keep|discuss|send|provide|also|plus|will|can|should|would|must|may|might|we|i|you|they|he|she|it|client|then|next)\b/i;

const SCOPE_MONTH_OR_DATE_RE =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow)\b/i;

// Completed standalone numeric+unit scope phrase without a joining list conjunction/comma
// (e.g. "5 pages " before "contact form" in an unpunctuated run-on message).
const UNJOINED_NUMERIC_SCOPE_BEFORE_RE =
  /^\d[\d,]*\s+(?:pages?|pgs?|screens?|views?|sections?|modules?|workflows?|items?|products?|videos?|posters?|brochures?|posts?|concepts?)\s+(?!(?:or|nor|and)\b|,)/i;

/**
 * Splits a clause into sub-segments at emoji, line breaks, spaced dashes/pipes,
 * "but"/"also"/"plus"/"and we"/"and I", and commas followed by prepositions, verbs, digits, or currency.
 * Preserves exact offsets relative to `clauseText`.
 */
export function splitScopeSegments(clauseText: string): ScopeSegment[] {
  if (!clauseText) return [];
  const out: ScopeSegment[] = [];
  HARD_SEGMENT_SPLIT_RE.lastIndex = 0;
  let cursor = 0;
  let m: RegExpExecArray | null;

  while ((m = HARD_SEGMENT_SPLIT_RE.exec(clauseText)) !== null) {
    const start = cursor;
    const end = m.index;
    if (end > start && clauseText.slice(start, end).trim().length > 0) {
      out.push({ text: clauseText.slice(start, end), start, end });
    }
    cursor = m.index + m[0].length;
    if (m[0].length === 0) break;
  }

  if (cursor < clauseText.length && clauseText.slice(cursor).trim().length > 0) {
    out.push({
      text: clauseText.slice(cursor),
      start: cursor,
      end: clauseText.length,
    });
  }

  return out;
}

export function findContainingScopeSegment(
  segments: ScopeSegment[],
  localStart: number,
  localEnd: number
): ScopeSegment | null {
  for (const s of segments) {
    if (localStart >= s.start && localEnd <= s.end) return s;
  }
  for (const s of segments) {
    if (localStart >= s.start && localStart < s.end) return s;
  }
  return null;
}

/**
 * Returns the continuous slice between two spans only if no hard segment separator
 * sits strictly between them (ignoring separators inside either span, e.g. "do you also").
 */
export function hasHardSeparatorStrictlyBetween(
  clauseText: string,
  spanAStart: number,
  spanAEnd: number,
  spanBStart: number,
  spanBEnd: number
): boolean {
  const firstEnd = spanAEnd <= spanBStart ? spanAEnd : spanBEnd;
  const secondStart = spanAEnd <= spanBStart ? spanBStart : spanAStart;
  if (firstEnd > secondStart) return false;

  HARD_SEGMENT_SPLIT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = HARD_SEGMENT_SPLIT_RE.exec(clauseText)) !== null) {
    const sepStart = m.index;
    const sepEnd = m.index + m[0].length;
    if (m[0].length === 0) break;
    // Ignore separators contained inside span A or span B themselves (e.g. "do you also")
    const insideA = sepStart >= spanAStart && sepEnd <= spanAEnd;
    const insideB = sepStart >= spanBStart && sepEnd <= spanBEnd;
    if (insideA || insideB) continue;

    if (sepStart >= firstEnd && sepEnd <= secondStart) {
      return true;
    }
  }
  return false;
}

/**
 * Bounded list-continuation window used by F1 negation:
 * continues across comma/or/nor/and-separated short noun phrases (<= 3 content words),
 * ending at prepositions, dates, digits/currency, or verbs/clause restarts.
 */
export function isWithinBoundedNegationWindow(between: string): boolean {
  if (!between.trim()) return true;
  if (NEGATION_SCOPE_HARD_STOP_RE.test(between)) return false;

  const listItems = between
    .trim()
    .split(/\s*(?:,\s*(?:or|nor|and)\b|,|\b(?:or|nor|and)\b)\s*/i);

  for (const rawSeg of listItems) {
    const seg = rawSeg.trim();
    if (!seg) continue;
    if (/\d|[₹$€£]/.test(seg)) return false;
    if (SCOPE_MONTH_OR_DATE_RE.test(seg)) return false;
    if (SCOPE_PREPOSITION_START_RE.test(seg)) return false;
    if (SCOPE_BREAKER_RE.test(seg)) return false;

    const words = seg.split(/\s+/).filter(Boolean);
    const contentWords =
      words.length > 0 && /^(?:a|an|the|any)$/i.test(words[0])
        ? words.slice(1)
        : words;
    if (contentWords.length > 3) return false;
  }

  return true;
}

/**
 * Bounded window check for whole-clause hedges (F9) inside a single hard segment.
 * Safe direction: only lifts the hedge when a completed unjoined scope count or
 * comma-separated tail clause boundary separates the hedge from the candidate.
 */
export function isWithinBoundedHedgeWindow(
  segmentText: string,
  hedgeStartInSeg: number,
  hedgeEndInSeg: number,
  candStartInSeg: number,
  candEndInSeg: number
): boolean {
  // Overlapping hedge + candidate always downgrades
  if (hedgeStartInSeg < candEndInSeg && candStartInSeg < hedgeEndInSeg) {
    return true;
  }

  // Hedge BEFORE candidate
  if (hedgeEndInSeg <= candStartInSeg) {
    const between = segmentText.slice(hedgeEndInSeg, candStartInSeg).trimStart();
    if (!between) return true;

    // Unjoined numeric scope item (e.g. "maybe 5 pages contact form") stops after "5 pages "
    // whereas "maybe 5 pages and a blog" or "maybe build a 5-page website" stays within window.
    if (UNJOINED_NUMERIC_SCOPE_BEFORE_RE.test(between)) {
      return false;
    }

    return true;
  }

  // Candidate BEFORE trailing hedge (e.g. "Build a website, blog optional" vs "Blog is optional")
  const betweenAfter = segmentText.slice(candEndInSeg, hedgeStartInSeg);
  if (/,/.test(betweenAfter)) {
    const afterComma = betweenAfter.slice(betweenAfter.indexOf(",") + 1).trim();
    // Comma followed by another clause subject before the hedge isolates the pre-comma item
    if (afterComma.length > 0) {
      return false;
    }
  }

  return true;
}
