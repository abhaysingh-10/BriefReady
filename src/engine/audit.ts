import { maskNonProjectText } from "./preprocess";
import { segmentClauses } from "./segment";
import {
  isPresentFinding,
  type AnalyzeResult,
  type Finding,
  type Span,
  type UnmatchedClause,
} from "./types";

const REQUEST_VERB_PHRASE_RE =
  /\b(?:need|needs|needed|want|wants|wanted|require|requires|required|looking\s+for|should|must|please(?:\s+also)?\s+(?:add|make|build|create|include|do|handle)|chahiye|चाहिए)\b/iu;

const POLITE_FILLER_OR_CONTACT_RE =
  /^(?:hi|hello|hey|dear|thanks|thank\s+you|regards|best|warm\s+regards|cheers|please\s+(?:feel\s+free|let\s+me\s+know|reach\s+out|call|email|contact)|let\s+me\s+know\s+if\s+you\s+need\s+anything|hope\s+you(?:'re|\s+are)\s+doing)\b/i;

const PRICE_OR_TIMING_INQUIRY_RE =
  /^\s*(?:how\s+(?:much|long)\b[^.!?\n]{0,80}(?:cost|price|budget|take|long|charge)|when\s+(?:can|could|should|will|would)\s+(?:you|we|this)\s+(?:start|begin|finish|deliver|launch)|what\s+(?:is|would|should)\s+(?:the\s+)?(?:cost|price|budget|timeline|turnaround))\b/i;

const STANDALONE_NUMBER_RE = /\d+(?:,\d+)*(?:\.\d+)?/g;

function findDuplicateQuoteSpans(text: string, findings: Finding[]): Span[] {
  const quoteTexts = new Set<string>();
  for (const f of findings) {
    if (f.label === "missing") continue;
    if (isPresentFinding(f)) {
      if (f.quote.trim().length >= 3) quoteTexts.add(f.quote);
      if (f.quotes) {
        for (const q of f.quotes) {
          if (q.text.trim().length >= 3) quoteTexts.add(q.text);
        }
      }
    } else {
      for (const q of f.quotes) {
        if (q.text.trim().length >= 3) quoteTexts.add(q.text);
      }
    }
  }

  const out: Span[] = [];
  for (const q of quoteTexts) {
    let from = 0;
    while (from <= text.length - q.length) {
      const idx = text.indexOf(q, from);
      if (idx === -1) break;
      const end = idx + q.length;
      const leftOk =
        idx === 0 || !/[a-zA-Z0-9]/.test(text[idx - 1]) || !/[a-zA-Z0-9]/.test(q[0]);
      const rightOk =
        end === text.length ||
        !/[a-zA-Z0-9]/.test(text[end]) ||
        !/[a-zA-Z0-9]/.test(q[q.length - 1]);
      if (leftOk && rightOk) {
        out.push({ start: idx, end });
      }
      from = end;
    }
  }
  return out;
}

function collectFindingSpans(findings: Finding[]): Span[] {
  const spans: Span[] = [];
  for (const f of findings) {
    if (f.label === "missing") continue;
    if (isPresentFinding(f)) {
      spans.push({ start: f.start, end: f.end });
      if (f.quotes) {
        for (const q of f.quotes) {
          spans.push(q.span);
        }
      }
    } else {
      spans.push(f.quotes[0].span, f.quotes[1].span);
    }
  }
  return spans;
}

function overlapsAny(start: number, end: number, spans: Span[]): boolean {
  return spans.some((s) => start < s.end && s.start < end);
}

/**
 * Phase E: Identifies clauses (from masked non-boilerplate text) that produced NO finding
 * yet contain either:
 * 1. An explicit request verb/phrase ("need", "want", "require", "looking for", "should",
 *    "must", "please add/make/build", "chahiye"), OR
 * 2. A non-masked standalone project number not attached to any existing finding.
 */
export function findResidualUnmatchedClauses(
  originalText: string,
  findings: Finding[]
): UnmatchedClause[] {
  if (!originalText) return [];
  const masked = maskNonProjectText(originalText);
  const clauses = segmentClauses(masked);
  const spans = [
    ...collectFindingSpans(findings),
    ...findDuplicateQuoteSpans(originalText, findings),
  ];

  const out: UnmatchedClause[] = [];

  for (const clause of clauses) {
    if (overlapsAny(clause.start, clause.end, spans)) {
      continue;
    }

    const trimmedClause = clause.text.trim();
    if (!trimmedClause) continue;

    STANDALONE_NUMBER_RE.lastIndex = 0;
    const hasUncoveredNumber = STANDALONE_NUMBER_RE.test(clause.text);
    const hasRequestVerb = REQUEST_VERB_PHRASE_RE.test(clause.text);

    if (!hasUncoveredNumber) {
      if (!hasRequestVerb) continue;
      if (
        POLITE_FILLER_OR_CONTACT_RE.test(trimmedClause) ||
        PRICE_OR_TIMING_INQUIRY_RE.test(trimmedClause)
      ) {
        continue;
      }
    }

    const quote = originalText.slice(clause.start, clause.end);
    if (quote.trim().length === 0) continue;

    out.push({
      start: clause.start,
      end: clause.end,
      quote,
    });
  }

  // Fallback for standalone project numbers sitting inside a clause that already had another finding
  // (e.g., "5 hundred website" where "website" matched deliverable, leaving "5" unattached).
  const coveredSpans: Span[] = [
    ...spans,
    ...out.map((u) => ({ start: u.start, end: u.end })),
  ];
  STANDALONE_NUMBER_RE.lastIndex = 0;
  let nm: RegExpExecArray | null;
  while ((nm = STANDALONE_NUMBER_RE.exec(masked)) !== null) {
    const start = nm.index;
    const end = start + nm[0].length;
    if (overlapsAny(start, end, coveredSpans)) continue;
    const quote = originalText.slice(start, end);
    if (quote.trim().length === 0) continue;
    out.push({ start, end, quote });
    coveredSpans.push({ start, end });
  }

  return out.sort((a, b) => a.start - b.start);
}

export type NumericCoverageAudit = {
  totalNumbersInInput: number;
  maskedAsNonProject: number;
  coveredByFindings: number;
  coveredByUnmatchedClauses: number;
  uncoveredNumbers: { value: string; start: number; end: number }[];
};

/**
 * Phase E numeric coverage audit: verifies that every digit sequence in `text`
 * is either attached to a Finding, masked as non-project (Phase C.8), or captured
 * inside a verified UnmatchedClause.
 */
export function auditNumericCoverage(
  text: string,
  result: AnalyzeResult
): NumericCoverageAudit {
  const masked = maskNonProjectText(text);
  const findingSpans = [
    ...collectFindingSpans(result.findings),
    ...findDuplicateQuoteSpans(text, result.findings),
  ];
  const unmatchedSpans: Span[] = (result.unmatchedClauses ?? []).map((u) => ({
    start: u.start,
    end: u.end,
  }));

  let totalNumbersInInput = 0;
  let maskedAsNonProject = 0;
  let coveredByFindings = 0;
  let coveredByUnmatchedClauses = 0;
  const uncoveredNumbers: { value: string; start: number; end: number }[] = [];

  STANDALONE_NUMBER_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = STANDALONE_NUMBER_RE.exec(text)) !== null) {
    totalNumbersInInput++;
    const start = m.index;
    const end = start + m[0].length;

    if (overlapsAny(start, end, findingSpans)) {
      coveredByFindings++;
      continue;
    }

    if (masked.slice(start, end).trim().length === 0) {
      maskedAsNonProject++;
      continue;
    }

    if (overlapsAny(start, end, unmatchedSpans)) {
      coveredByUnmatchedClauses++;
      continue;
    }

    uncoveredNumbers.push({ value: m[0], start, end });
  }

  return {
    totalNumbersInInput,
    maskedAsNonProject,
    coveredByFindings,
    coveredByUnmatchedClauses,
    uncoveredNumbers,
  };
}
