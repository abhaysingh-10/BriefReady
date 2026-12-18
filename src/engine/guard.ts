import {
  isContradictionFinding,
  isPresentFinding,
  type Finding,
  type GuardResult,
  type PresentFinding,
  type Quote,
  type UnmatchedClause,
} from "./types";

function verifyQuote(text: string, quoteObj: Quote): string | null {
  const { start, end } = quoteObj.span;
  const quote = quoteObj.text;

  if (!Number.isInteger(start) || !Number.isInteger(end)) {
    return `Non-integer offsets (${String(start)}, ${String(end)})`;
  }
  if (start < 0 || start >= end || end > text.length) {
    return `Offsets out of bounds [${start}, ${end}) for text length ${text.length}`;
  }
  if (quote.trim().length === 0) {
    return "Quote is empty or whitespace-only";
  }
  const actualSlice = text.slice(start, end);
  if (actualSlice !== quote) {
    return `Quote mismatch: expected slice "${actualSlice}", got "${quote}"`;
  }
  return null;
}

function verifyPresentFinding(text: string, finding: PresentFinding): string | null {
  const primaryError = verifyQuote(text, {
    span: { start: finding.start, end: finding.end },
    text: finding.quote,
  });
  if (primaryError) return primaryError;

  if (finding.quotes) {
    for (const q of finding.quotes) {
      const err = verifyQuote(text, q);
      if (err) return err;
    }
  }
  return null;
}

/**
 * Evidence Guard: verifies that every Confirmed, Unclear, Conflict, Check, and UnmatchedClause
 * entry is backed by valid, non-empty, exact verbatim slices of the original input string.
 * If a Conflict fails on either quote, the Conflict is dropped and its valid source
 * findings are restored so valid evidence is never lost.
 */
export function guard(
  text: string,
  findings: Finding[],
  conflictSources?: Map<string, [PresentFinding, PresentFinding]>,
  unmatchedClauses?: UnmatchedClause[]
): GuardResult {
  const valid: Finding[] = [];
  const dropped: { finding: Finding; reason: string }[] = [];

  for (const finding of findings) {
    if (finding.label === "missing") {
      valid.push(finding);
      continue;
    }

    if (isPresentFinding(finding)) {
      const err = verifyPresentFinding(text, finding);
      if (err) {
        dropped.push({ finding, reason: err });
        continue;
      }
      valid.push(finding);
      continue;
    }

    let failReason: string | null = null;
    for (const q of finding.quotes) {
      failReason = verifyQuote(text, q);
      if (failReason) break;
    }

    if (failReason) {
      dropped.push({ finding, reason: failReason });
      if (isContradictionFinding(finding) && conflictSources?.has(finding.id)) {
        const sources = conflictSources.get(finding.id)!;
        for (const src of sources) {
          if (!verifyPresentFinding(text, src)) {
            valid.push(src);
          }
        }
      }
      continue;
    }

    valid.push(finding);
  }

  let validUnmatchedClauses: UnmatchedClause[] | undefined;
  if (unmatchedClauses) {
    validUnmatchedClauses = [];
    for (const u of unmatchedClauses) {
      const err = verifyQuote(text, {
        span: { start: u.start, end: u.end },
        text: u.quote,
      });
      if (!err) {
        validUnmatchedClauses.push(u);
      }
    }
  }

  return validUnmatchedClauses !== undefined
    ? { valid, dropped, validUnmatchedClauses }
    : { valid, dropped };
}
