import { describe, expect, it } from "vitest";
import { analyze } from "../analyze";
import { SAMPLE_REQUESTS } from "../samples";
import { isPresentFinding, type PresentFinding } from "../types";

describe("Deterministic analysis engine", () => {
  it("achieves 100% quote integrity and zero overlaps across all samples", () => {
    for (const sample of SAMPLE_REQUESTS) {
      const result = analyze(sample.text);
      expect(result.guard.dropped).toHaveLength(0);

      const present = result.findings.filter(
        (f): f is PresentFinding =>
          f.label === "confirmed" || f.label === "unclear"
      );
      for (let i = 0; i < present.length; i++) {
        const f = present[i];
        expect(sample.text.slice(f.start, f.end)).toBe(f.quote);
        if (i > 0) {
          expect(present[i - 1].end).toBeLessThanOrEqual(f.start);
        }
      }

      if (sample.expectNoDetailsFound) {
        expect(result.noDetailsFound).toBe(true);
      }

      if (!sample.heldOut) {
        for (const exp of sample.expected) {
          const matched = result.findings.some((f) => {
            if (f.category !== exp.category || f.label !== exp.label) return false;
            if (!exp.quoteSubstr || f.label === "missing") return true;
            if (isPresentFinding(f)) {
              return f.quote.toLowerCase().includes(exp.quoteSubstr.toLowerCase());
            }
            return f.quotes.some((q) =>
              q.text.toLowerCase().includes(exp.quoteSubstr!.toLowerCase())
            );
          });
          expect(
            matched,
            `Sample "${sample.id}" expected ${exp.label} ${exp.category}${exp.quoteSubstr ? ` ("${exp.quoteSubstr}")` : ""}`
          ).toBe(true);
        }
      }

      for (const forbiddenCat of sample.forbiddenConfirmedCategories ?? []) {
        const hasConfirmed = result.findings.some(
          (f) => f.label === "confirmed" && f.category === forbiddenCat
        );
        expect(
          hasConfirmed,
          `Sample "${sample.id}" must not emit Confirmed for ${forbiddenCat}`
        ).toBe(false);
      }
    }
  });

  it("never produces Confirmed for hedged quantities or features", () => {
    const res = analyze("Need about 5 pages and maybe a blog, around $500.");
    const confirmed = res.findings.filter((f) => f.label === "confirmed");
    expect(confirmed).toHaveLength(0);

    const scope = res.findings.find((f) => f.category === "scope");
    const blog = res.findings.find(
      (f): f is PresentFinding =>
        (f.label === "confirmed" || f.label === "unclear") &&
        f.quote.toLowerCase().includes("blog")
    );
    const budget = res.findings.find((f) => f.category === "budget");
    expect(scope?.label).toBe("unclear");
    expect(blog?.label).toBe("unclear");
    expect(budget?.label).toBe("unclear");
  });

  it("flips negated features into exclusions and never Confirmed features", () => {
    const res = analyze("Website with no blog, don't need a shop, without login or chat.");
    const confirmedFeatures = res.findings.filter(
      (f) => f.label === "confirmed" && f.category === "feature"
    );
    expect(confirmedFeatures).toHaveLength(0);

    const exclusions = res.findings.filter((f) => f.category === "exclusion");
    expect(exclusions.length).toBeGreaterThanOrEqual(3);
  });

  it("distinguishes relative dates (Unclear) from absolute dates (Confirmed)", () => {
    const rel = analyze("Need a poster by Friday.");
    const abs = analyze("Need a poster by 20 January.");

    expect(rel.findings.find((f) => f.category === "deadline")?.label).toBe("unclear");
    expect(abs.findings.find((f) => f.category === "deadline")?.label).toBe("confirmed");
  });

  it("does not falsely hedge 'website about cooking'", () => {
    const res = analyze("Build a website about cooking.");
    const deliverable = res.findings.find((f) => f.category === "deliverable");
    expect(deliverable?.label).toBe("confirmed");
    expect(deliverable && "value" in deliverable ? deliverable.value : undefined).toBe("Website");
  });

  it("is strictly deterministic across repeated runs", () => {
    const text = "Build a clean 5-page website by 20 January with contact form, maybe a blog.";
    const run1 = analyze(text);
    const run2 = analyze(text);
    expect(run1).toEqual(run2);
  });

  it("produces Missing findings for unresolved categories on a vague one-liner", () => {
    const res = analyze("Build a modern website quickly.");
    const missingCategories = new Set(
      res.findings.filter((f) => f.label === "missing").map((f) => f.category)
    );
    expect(missingCategories.has("budget")).toBe(true);
    expect(missingCategories.has("hosting")).toBe(true);
    expect(missingCategories.has("content")).toBe(true);
    expect(missingCategories.has("scope")).toBe(true);
    expect(missingCategories.has("design")).toBe(false); // Unclear "modern"
    expect(missingCategories.has("deadline")).toBe(false); // Unclear "quickly"
  });

  it("handles empty and long (>5000 char) inputs cleanly with 100% quote integrity", () => {
    const emptyRes = analyze("");
    expect(emptyRes.noDetailsFound).toBe(true);
    expect(emptyRes.findings.filter((f) => f.label === "missing")).toHaveLength(11);

    const longText = `${"Please review. ".repeat(340)}Build a 5-page website by 20 January.`;
    expect(longText.length).toBeGreaterThan(5000);
    const longRes = analyze(longText);
    expect(longRes.guard.dropped).toHaveLength(0);
    for (const f of longRes.findings) {
      if (f.label === "confirmed" || f.label === "unclear") {
        expect(longText.slice(f.start, f.end)).toBe(f.quote);
      }
    }
  });

  it("avoids substring false positives ('would like', 'English', 'appointment')", () => {
    const text = "I would like a website in English with appointment booking.";
    const res = analyze(text);
    const categories = res.findings
      .filter(
        (f): f is PresentFinding =>
          f.label === "confirmed" || f.label === "unclear"
      )
      .map((f) => `${f.label}:${f.category}:${f.quote}`);

    expect(categories.some((c) => c.includes("like"))).toBe(false);
    expect(categories.some((c) => c.includes("English"))).toBe(false);
    expect(categories.some((c) => c.includes("deliverable:app"))).toBe(false);
    expect(res.findings.some((f) => f.category === "feature" && f.label === "confirmed")).toBe(
      true
    );
  });

  it("keeps deliverables Confirmed before 'with maybe ...' and marks 'Budget is Rs. 15,000 - 20,000' Unclear", () => {
    const text =
      "Looking for a sleek, minimal portfolio website with maybe 6 pages and a gallery. Budget is Rs. 15,000 - 20,000, launch next week. Revisions until I am happy.";
    const res = analyze(text);

    const deliverables = res.findings.filter((f) => f.category === "deliverable");
    expect(deliverables.length).toBeGreaterThanOrEqual(1);
    expect(deliverables.every((d) => d.label === "confirmed")).toBe(true);

    const scope = res.findings.find((f) => f.category === "scope");
    expect(scope?.label).toBe("unclear");

    const gallery = res.findings.find(
      (f) => f.category === "feature" && f.label === "confirmed"
    );
    expect(gallery && "quote" in gallery ? gallery.quote : "").toBe("gallery");

    const budget = res.findings.find((f) => f.category === "budget");
    expect(budget?.label).toBe("unclear");
    expect(budget && "quote" in budget ? budget.quote : "").toContain("15,000 - 20,000");
  });
});
