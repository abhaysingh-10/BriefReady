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

  it("checks both quotes of a Conflict and restores valid source findings if one quote fails", () => {
    const conflictText = "I need a 5 page website. Actually make it 12 pages.";
    const s1 = conflictText.indexOf("5 page");
    const e1 = s1 + "5 page".length;
    const s2 = conflictText.indexOf("12 pages");
    const e2 = s2 + "12 pages".length;

    const src1: Finding = {
      id: "f-1",
      label: "confirmed",
      category: "scope",
      quote: "5 page",
      start: s1,
      end: e1,
      value: "5 pages",
      note: "Explicit scope quantity",
    };
    const src2: Finding = {
      id: "f-2",
      label: "confirmed",
      category: "scope",
      quote: "12 pages",
      start: s2,
      end: e2,
      value: "12 pages",
      note: "Explicit scope quantity",
    };

    const validConflict: Finding = {
      id: "c-1",
      label: "unclear",
      category: "scope",
      quotes: [
        { span: { start: s1, end: e1 }, text: "5 page" },
        { span: { start: s2, end: e2 }, text: "12 pages" },
      ],
      reason: "Conflicting scope counts",
      sourceIds: ["f-1", "f-2"],
      conflictKind: "value",
    };

    const goodRes = guard(conflictText, [validConflict]);
    expect(goodRes.valid).toHaveLength(1);
    expect(goodRes.dropped).toHaveLength(0);

    const badConflict: Finding = {
      ...validConflict,
      quotes: [
        { span: { start: s1, end: e1 }, text: "5 page" },
        { span: { start: s2, end: e2 }, text: "99 pages" },
      ],
    };

    const sourcesMap = new Map([["c-1", [src1, src2] as [typeof src1, typeof src2]]]);
    const badRes = guard(conflictText, [badConflict], sourcesMap);
    expect(badRes.dropped).toHaveLength(1);
    expect(badRes.valid).toHaveLength(2);
    expect(badRes.valid.map((f) => f.id)).toEqual(["f-1", "f-2"]);
  });
});
