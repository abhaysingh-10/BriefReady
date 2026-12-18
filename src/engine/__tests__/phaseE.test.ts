import { describe, expect, it } from "vitest";
import { analyze } from "../analyze";
import { auditNumericCoverage } from "../audit";
import { buildBrief, buildQuestions } from "../generators";
import { guard } from "../guard";
import { SAMPLE_REQUESTS } from "../samples";

describe("Phase E: Residual Clause Audit & Numeric Coverage Audit", () => {
  it("flags unmatched request-verb clauses, guards them verbatim, asks polite next/later questions, and keeps brief/summary clean", () => {
    const text =
      "Build a website. We need CRM automation synced to Zendesk. Also looking for custom tax exports.";
    const res = analyze(text);

    expect(res.guard.dropped).toHaveLength(0);
    expect(res.unmatchedClauses?.map((u) => u.quote)).toEqual([
      "We need CRM automation synced to Zendesk",
      "Also looking for custom tax exports",
    ]);

    for (const u of res.unmatchedClauses ?? []) {
      expect(text.slice(u.start, u.end)).toBe(u.quote);
    }

    const questions = buildQuestions(res.findings, res.unmatchedClauses);
    const unmatchedQs = questions.filter((q) => q.id.startsWith("q-unmatched-"));
    expect(unmatchedQs).toHaveLength(2);
    expect(unmatchedQs[0].text).toBe(
      'Could you clarify what you mean by "We need CRM automation synced to Zendesk"?'
    );
    expect(["next", "later"]).toContain(unmatchedQs[0].priority);

    // Must never leak into Brief or Summary
    const brief = buildBrief(res.findings);
    const briefText = brief.map((f) => f.value).join(" ");
    expect(briefText).not.toContain("Zendesk");
    expect(briefText).not.toContain("tax exports");
    expect(res.summary?.text).not.toContain("Zendesk");
    expect(res.summary?.text).not.toContain("tax exports");
  });

  it("does not put clauses that already produced findings into unmatchedClauses (negative control)", () => {
    const text = "Build a 5-page website. We need a contact form and it must look modern.";
    const res = analyze(text);
    expect(res.unmatchedClauses).toHaveLength(0);
  });

  it("drops invalid synthetic unmatchedClauses via Evidence Guard", () => {
    const text = "We need custom billing rules.";
    const checked = guard(text, [], undefined, [
      { start: 0, end: 28, quote: "We need custom billing rules" },
      { start: 0, end: 999, quote: "out of bounds" },
      { start: 0, end: 7, quote: "Mismatch" },
    ]);
    expect(checked.validUnmatchedClauses).toHaveLength(1);
    expect(checked.validUnmatchedClauses?.[0].quote).toBe("We need custom billing rules");
  });

  it("achieves 100% numeric coverage across all 62 samples and noisy boilerplate", () => {
    for (const sample of SAMPLE_REQUESTS) {
      const res = analyze(sample.text);
      const audit = auditNumericCoverage(sample.text, res);
      expect(
        audit.uncoveredNumbers,
        `Sample "${sample.id}" had uncovered numbers`
      ).toEqual([]);
    }

    const noisy =
      "From: ops@example.com\nSent: 2027-01-05\nCall +91 98765-43210, Pin: 560001, Order #9981.\nNeed 5 pages and batch code 42 sync.";
    const res = analyze(noisy);
    const audit = auditNumericCoverage(noisy, res);
    expect(audit.maskedAsNonProject).toBeGreaterThanOrEqual(4);
    expect(audit.coveredByFindings).toBeGreaterThanOrEqual(1);
    expect(audit.coveredByUnmatchedClauses).toBeGreaterThanOrEqual(1);
    expect(audit.uncoveredNumbers).toEqual([]);
    expect(res.unmatchedClauses?.some((u) => u.quote.includes("42"))).toBe(true);
  });

  it("truncates unmatched quotes <=80 chars, formats orphan numbers cleanly, caps at 5, and ignores plain filler without verbs/numbers", () => {
    const longFiller = `Please also handle ${"enterprise ".repeat(12)}integrations cleanly.`;
    const longRes = analyze(longFiller);
    expect(longRes.unmatchedClauses).toHaveLength(1);
    // Stored span stays verbatim
    const stored = longRes.unmatchedClauses![0];
    expect(longFiller.slice(stored.start, stored.end)).toBe(stored.quote);
    expect(stored.quote.length).toBeGreaterThan(80);
    const longQs = buildQuestions(longRes.findings, longRes.unmatchedClauses).filter((q) =>
      q.id.startsWith("q-unmatched-")
    );
    expect(longQs).toHaveLength(1);
    expect(longQs[0].text.length).toBeLessThan(200);
    const quotedMatch = /"([^"]+)"/.exec(longQs[0].text);
    expect(quotedMatch?.[1].length).toBeLessThanOrEqual(80);
    expect(quotedMatch?.[1].endsWith("...")).toBe(true);

    // Orphan number short template
    const numRes = analyze("Build a website, 5.");
    const numQs = buildQuestions(numRes.findings, numRes.unmatchedClauses).filter((q) =>
      q.id.startsWith("q-unmatched-")
    );
    expect(numQs).toHaveLength(1);
    expect(numQs[0].text).toBe("What does '5' refer to?");

    // Capping >5 unmatched clauses into 4 specific + 1 merged remainder
    const many = Array.from({ length: 8 }, (_, i) => `We need module_${i + 1}.`).join(" ");
    const manyRes = analyze(many);
    const manyQs = buildQuestions(manyRes.findings, manyRes.unmatchedClauses).filter((q) =>
      q.id.startsWith("q-unmatched-")
    );
    expect(manyQs).toHaveLength(5);
    expect(manyQs[4].text).toContain("remaining");

    // Pathological "5 ".repeat(2500)
    const pathoRes = analyze("5 ".repeat(2500));
    const pathoUnmatchedQs = buildQuestions(pathoRes.findings, pathoRes.unmatchedClauses).filter(
      (q) => q.id.startsWith("q-unmatched-")
    );
    expect(pathoUnmatchedQs.length).toBeLessThanOrEqual(5);
    for (const q of pathoUnmatchedQs) {
      expect(q.text.length).toBeLessThan(200);
    }

    // Clauses with no request verb and no number produce zero unmatchedClauses
    const plainRes = analyze("Hello team, nice weather today.");
    expect(plainRes.unmatchedClauses).toHaveLength(0);
  });
});
