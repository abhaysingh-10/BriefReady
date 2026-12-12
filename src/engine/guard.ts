import type { Finding, GuardResult } from "./types";

/**
 * Evidence Guard: verifies that every Confirmed or Unclear finding is backed by
 * a valid, non-empty, exact verbatim slice of the original input string.
 * Missing findings pass through unchanged.
 */
export function guard(text: string, findings: Finding[]): GuardResult {
  const valid: Finding[] = [];
  const dropped: { finding: Finding; reason: string }[] = [];

  for (const finding of findings) {
    if (finding.label === "missing") {
      valid.push(finding);
      continue;
    }

    const { start, end, quote } = finding;

    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      dropped.push({
        finding,
        reason: `Non-integer offsets (${String(start)}, ${String(end)})`,
      });
      continue;
    }

    if (start < 0 || start >= end || end > text.length) {
      dropped.push({
        finding,
        reason: `Offsets out of bounds [${start}, ${end}) for text length ${text.length}`,
      });
      continue;
    }

    if (quote.trim().length === 0) {
      dropped.push({
        finding,
        reason: "Quote is empty or whitespace-only",
      });
      continue;
    }

    const actualSlice = text.slice(start, end);
    if (actualSlice !== quote) {
      dropped.push({
        finding,
        reason: `Quote mismatch: expected slice "${actualSlice}", got "${quote}"`,
      });
      continue;
    }

    valid.push(finding);
  }

  return { valid, dropped };
}
