import { describe, expect, it } from "vitest";
import { guard } from "../guard";
import type { Finding } from "../types";

describe("Evidence Guard", () => {
  const sampleText = "Build a 5-page website by 20 January.";

  it("keeps valid verbatim findings and Missing findings", () => {
    const start = sampleText.indexOf("5-page");
    const end = start + "5-page".length;

    const findings: Finding[] = [
      {
        id: "f-1",
        label: "confirmed",
        category: "scope",
        quote: "5-page",
        start,
        end,
        value: "5 pages",
        note: "Explicit scope quantity",
      },
      {
        id: "m-1",
        label: "missing",
        category: "budget",
        note: "No budget stated",
      },
    ];

    const res = guard(sampleText, findings);
    expect(res.valid).toHaveLength(2);
    expect(res.dropped).toHaveLength(0);
  });

  it("drops findings with hallucinated quotes, wrong case, out-of-bounds offsets, or blank quotes", () => {
    const badFindings: Finding[] = [
      {
        id: "bad-mismatch",
        label: "confirmed",
        category: "scope",
        quote: "6-page",
        start: 8,
        end: 14,
        value: "6 pages",
        note: "Hallucinated count",
      },
      {
        id: "bad-case",
        label: "confirmed",
        category: "deliverable",
        quote: "Website",
        start: 15,
        end: 22,
        value: "Website",
        note: "Case mismatch against lowercase 'website'",
      },
      {
        id: "bad-oob",
        label: "unclear",
        category: "deadline",
        quote: "January.",
        start: 29,
        end: 999,
        note: "End offset out of bounds",
      },
      {
        id: "bad-empty",
        label: "unclear",
        category: "design",
        quote: " ",
        start: 5,
        end: 6,
        note: "Whitespace-only quote",
      },
      {
        id: "bad-neg",
        label: "confirmed",
        category: "deliverable",
        quote: "Build",
        start: -1,
        end: 5,
        note: "Negative start offset",
      },
    ];

    const res = guard(sampleText, badFindings);
    expect(res.valid).toHaveLength(0);
    expect(res.dropped).toHaveLength(5);
    expect(res.dropped.map((d) => d.finding.id)).toEqual([
      "bad-mismatch",
      "bad-case",
      "bad-oob",
      "bad-empty",
      "bad-neg",
    ]);
  });
});
