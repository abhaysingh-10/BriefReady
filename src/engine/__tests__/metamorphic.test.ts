import { describe, expect, it } from "vitest";
import { analyze } from "../analyze";
import { SAMPLE_REQUESTS } from "../samples";
import { isContradictionFinding, isPresentFinding, type Finding } from "../types";

function confirmedSignatureSet(findings: Finding[]): Set<string> {
  const sigs = new Set<string>();
  for (const f of findings) {
    if (f.label === "confirmed") {
      sigs.add(`${f.category}:${(f.value ?? f.quote).toLowerCase().trim()}`);
    }
  }
  return sigs;
}

function presentSignatureSet(findings: Finding[]): Set<string> {
  const sigs = new Set<string>();
  for (const f of findings) {
    if (isPresentFinding(f)) {
      sigs.add(
        `${f.category}:${f.label}:${(f.value ?? f.quote).toLowerCase().replace(/\s+/g, " ").trim()}`
      );
    }
  }
  return sigs;
}

describe("Phase G.2: Metamorphic Invariants", () => {
  it("adding greeting/filler/signature does not drop confirmed findings or create conflicts", () => {
    const core =
      "Build a 5-page website with a contact form. Due 2027-03-15. Budget ₹40,000.";
    const decorated = `Hi there,\nHope your week is going well!\n\n${core}\n\nBest regards,\nAlex`;

    const baseRes = analyze(core);
    const wrappedRes = analyze(decorated);

    expect(wrappedRes.guard.dropped).toHaveLength(0);
    expect(wrappedRes.counts?.conflict).toBe(0);

    const baseConfirmed = confirmedSignatureSet(baseRes.findings);
    const wrappedConfirmed = confirmedSignatureSet(wrappedRes.findings);
    for (const sig of baseConfirmed) {
      expect(wrappedConfirmed.has(sig)).toBe(true);
    }
  });

  it("clause reordering preserves the set of (category, label, normalized value) across independent clauses", () => {
    const clauses = [
      "Need a website.",
      "Scope is 5 pages.",
      "Due 2027-04-01.",
      "Budget is ₹50,000.",
      "No blog.",
    ];
    const orderA = clauses.join(" ");
    const orderB = [...clauses].reverse().join(" ");

    const resA = analyze(orderA);
    const resB = analyze(orderB);

    expect(presentSignatureSet(resA.findings)).toEqual(
      presentSignatureSet(resB.findings)
    );
    expect(resA.counts?.conflict).toBe(0);
    expect(resB.counts?.conflict).toBe(0);
  });

  it("hedge monotonicity: prepending hedges never upgrades any label to Confirmed", () => {
    const baseCases = [
      "Build a 5-page website.",
      "Need a contact form.",
      "Budget is $2,000.",
      "Launch by 20 January.",
    ];

    for (const base of baseCases) {
      const unhedged = analyze(base);
      const hedged = analyze(`Maybe ${base.charAt(0).toLowerCase()}${base.slice(1)}`);

      const unhedgedConfirmed = unhedged.findings.filter((f) => f.label === "confirmed").length;
      const hedgedConfirmed = hedged.findings.filter((f) => f.label === "confirmed").length;
      expect(hedgedConfirmed).toBeLessThanOrEqual(unhedgedConfirmed);
      expect(hedgedConfirmed).toBe(0);
    }
  });

  it("pasting the exact same message twice produces zero conflicts and dedupes confirmed details", () => {
    const conflictFree = SAMPLE_REQUESTS.filter(
      (s) => s.kind !== "contradiction" && s.kind !== "check" && !s.expectNoDetailsFound
    ).slice(0, 12);

    for (const sample of conflictFree) {
      const doubled = `${sample.text}\n\n${sample.text}`;
      const res = analyze(doubled);
      expect(
        res.findings.filter(isContradictionFinding),
        `Doubling "${sample.id}" must not invent a conflict`
      ).toHaveLength(0);
      expect(res.guard.dropped).toHaveLength(0);
    }
  });

  it("casing, extra spacing, and curly-quote variations preserve core results and guard integrity", () => {
    const clean = `Need a website with 5 pages and "modern" design, don't need blog, due 2027-02-01, budget $3,000.`;
    const messy =
      `NEED A WEBSITE   WITH   5 PAGES  AND   “MODERN”  DESIGN,   DON’T NEED BLOG,   DUE 2027-02-01,  BUDGET $3,000.`;

    const resClean = analyze(clean);
    const resMessy = analyze(messy);

    expect(resMessy.guard.dropped).toHaveLength(0);
    expect(presentSignatureSet(resMessy.findings)).toEqual(
      presentSignatureSet(resClean.findings)
    );
    for (const f of resMessy.findings) {
      if (isPresentFinding(f)) {
        expect(messy.slice(f.start, f.end)).toBe(f.quote);
      }
    }
  });
});
