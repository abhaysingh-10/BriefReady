import { describe, expect, it } from "vitest";
import { analyze } from "../analyze";
import { buildBrief, formatBriefForCopy } from "../generators";
import {
  buildProjectSummary,
  formatConfirmedList,
  verifySummaryTraceability,
} from "../summary";
import { SAMPLE_REQUESTS } from "../samples";
import type { ProjectSummary } from "../types";

describe("Traceable Project Summary (4A.2, 4A.3, R3-2)", () => {
  it("formats natural lists with 'and' and Oxford-free serial punctuation", () => {
    expect(formatConfirmedList(["Contact form"])).toBe("Contact form");
    expect(formatConfirmedList(["Contact form", "Gallery"])).toBe(
      "Contact form and Gallery"
    );
    expect(formatConfirmedList(["Contact form", "Gallery", "Blog"])).toBe(
      "Contact form, Gallery and Blog"
    );
  });

  it("formats role-aware budgets cleanly without flattening into ambiguous lists", () => {
    const res = analyze(
      "Need a business website with a contact form and gallery. Deposit ₹10,000 and total ₹50,000."
    );
    const brief = buildBrief(res.findings);
    const budgetField = brief.find((f) => f.key === "budget");
    expect(budgetField?.isConfirmed).toBe(true);
    expect(budgetField?.value).toBe("Deposit ₹10,000; total ₹50,000");

    const summary = res.summary ?? buildProjectSummary(res.findings);
    expect(summary.hasConfirmed).toBe(true);
    expect(summary.text).toContain("Deposit ₹10,000; total ₹50,000");
    expect(summary.text).toContain("Contact form and Gallery");
    expect(verifySummaryTraceability(res.findings, summary)).toBe(true);
  });

  it("reports unresolved decisions and conflicts accurately when nothing or partial items confirm", () => {
    const emptyRes = analyze("Hey let us talk about this soon maybe.");
    expect(emptyRes.summary?.hasConfirmed).toBe(false);
    expect(emptyRes.summary?.text).toContain("Nothing is confirmed yet.");
    expect(verifySummaryTraceability(emptyRes.findings, emptyRes.summary!)).toBe(true);

    const conflictRes = analyze("Need a 5 page website for $2,000, wait make it 8 pages.");
    expect(conflictRes.summary?.conflictCount).toBe(1);
    expect(conflictRes.summary?.text).toContain("1 conflicting detail needs a decision.");
    expect(conflictRes.summary?.text).not.toContain("5 pages");
    expect(conflictRes.summary?.text).not.toContain("8 pages");
    expect(verifySummaryTraceability(conflictRes.findings, conflictRes.summary!)).toBe(true);
  });

  it("enforces 100% traceability across all sample requests and rejects bad source IDs (negative test)", () => {
    for (const sample of SAMPLE_REQUESTS) {
      const res = analyze(sample.text);
      const summary = res.summary ?? buildProjectSummary(res.findings);
      expect(
        verifySummaryTraceability(res.findings, summary),
        `Traceability failed on sample "${sample.id}"`
      ).toBe(true);
    }

    // Negative traceability test: summary clause citing an Unclear/Missing finding MUST fail
    const unclearSample = analyze("Need an affordable modern website by Friday.");
    const badSummary: ProjectSummary = {
      text: "Confirmed so far: affordable modern website.",
      hasConfirmed: true,
      unresolvedCount: 5,
      conflictCount: 0,
      clauses: [
        {
          category: "design",
          text: "modern",
          sourceFindingIds: [
            unclearSample.findings.find((f) => f.label === "unclear")!.id,
          ],
        },
      ],
    };
    expect(verifySummaryTraceability(unclearSample.findings, badSummary)).toBe(false);

    // Negative traceability test: non-existent ID fails
    const ghostSummary: ProjectSummary = {
      ...badSummary,
      clauses: [
        {
          category: "budget",
          text: "$9999",
          sourceFindingIds: ["does-not-exist"],
        },
      ],
    };
    expect(verifySummaryTraceability(unclearSample.findings, ghostSummary)).toBe(false);
  });

  it("prepends summary text cleanly in formatBriefForCopy when provided", () => {
    const res = analyze("Need a website due 2027-02-01 for $2,000.");
    const brief = buildBrief(res.findings);
    const plain = formatBriefForCopy(brief);
    const withSummary = formatBriefForCopy(brief, res.summary?.text);
    expect(plain.startsWith("Deliverable:")).toBe(true);
    expect(withSummary.startsWith("Project summary:\n")).toBe(true);
    expect(withSummary).toContain(res.summary!.text);
  });
});
