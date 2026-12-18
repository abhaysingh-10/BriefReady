import { performance } from "node:perf_hooks";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { analyze } from "../analyze";
import { auditNumericCoverage } from "../audit";
import { doesHedgeApplyToSpan, findHedgesInClause } from "../lexicons";
import { maskNonProjectText } from "../preprocess";
import { segmentClauses } from "../segment";
import { verifySummaryTraceability } from "../summary";
import { isPresentFinding } from "../types";

describe("Phase G.3: Property-Based Fuzzing (fast-check)", () => {
  const tokenPool = fc.constantFrom(
    "website",
    "landing page",
    "5 pages",
    "12 pages",
    "maybe",
    "roughly",
    "about",
    "modern",
    "by Friday",
    "20 January",
    "budget is 500",
    "₹25,000",
    "no blog",
    "contact form",
    "skip login",
    "Vercel",
    "Next.js",
    "—",
    "“quote”",
    "5 hundred",
    "2 lakh",
    ". ",
    ", ",
    "\n"
  );

  it("never throws, drops 0 deterministic findings, keeps 100% traceability & non-overlapping spans", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string({ maxLength: 600 }),
          fc.array(tokenPool, { minLength: 1, maxLength: 35 }).map((arr) => arr.join(" "))
        ),
        (text) => {
          const res = analyze(text);

          // 1. Evidence Guard never drops deterministic items
          expect(res.guard.dropped).toHaveLength(0);

          // 2. Summary is 100% traceable
          expect(res.summary).toBeDefined();
          expect(verifySummaryTraceability(res.findings, res.summary!)).toBe(true);

          // 3. Verbatim quotes and strict non-overlapping present spans
          const present = res.findings.filter(isPresentFinding);
          for (let i = 0; i < present.length; i++) {
            const f = present[i];
            expect(text.slice(f.start, f.end)).toBe(f.quote);
            if (i > 0) {
              expect(present[i - 1].end).toBeLessThanOrEqual(f.start);
            }
          }
          // 4. Every non-masked number is covered by a finding or unmatched clause
          const numAudit = auditNumericCoverage(text, res);
          expect(numAudit.uncoveredNumbers).toHaveLength(0);

          // 5. No Confirmed finding has an applicable hedge inside its scope window
          const clauses = segmentClauses(maskNonProjectText(text));
          for (const f of present) {
            if (f.label !== "confirmed") continue;
            const containingClause =
              clauses.find((c) => f.start >= c.start && f.end <= c.end) ??
              clauses.find((c) => f.start >= c.start && f.start < c.end);
            if (!containingClause) continue;
            const clauseHedges = findHedgesInClause(containingClause.text).filter((h) =>
              doesHedgeApplyToSpan(
                h,
                containingClause.text,
                f.start - containingClause.start,
                f.end - containingClause.start,
                f.category
              )
            );
            expect(clauseHedges).toHaveLength(0);
          }
        }
      ),
      { numRuns: 150 }
    );
  });

  it("analyzes worst-case 5,000-char pathological inputs in under 100ms", () => {
    const denseClause =
      "Need a 5-page website with maybe a blog, about $500, no login, by Friday, Vercel hosting, Contact form. ";
    const bigInput = denseClause.repeat(50).slice(0, 5000);
    expect(bigInput.length).toBe(5000);

    const start = performance.now();
    const res = analyze(bigInput);
    const elapsedMs = performance.now() - start;

    expect(res.guard.dropped).toHaveLength(0);
    expect(elapsedMs).toBeLessThan(100);
  });
});
