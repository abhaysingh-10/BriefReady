import { describe, expect, it } from "vitest";
import { analyze } from "../analyze";
import { SAMPLE_REQUESTS } from "../samples";
import { isContradictionFinding } from "../types";

describe("Contradiction Detection (R3-1: C1, C2, C3)", () => {
  it("flags C1 scope conflict with correction note under unclear label and updates counts", () => {
    const res = analyze("I need a 5 page website. Actually make it 12 pages.");
    expect(res.guard.dropped).toHaveLength(0);

    const conflicts = res.findings.filter(isContradictionFinding);
    expect(conflicts).toHaveLength(1);

    const c = conflicts[0];
    expect(c.label).toBe("unclear");
    expect(c.category).toBe("scope");
    expect(c.quotes[0].text).toBe("5 page");
    expect(c.quotes[1].text).toBe("12 pages");
    expect(c.noteIds).toContain("laterMayBeCorrection");

    expect(res.counts?.conflict).toBe(1);
    expect(res.counts?.confirmed).toBe(1); // only "website" remains Confirmed
    expect(res.counts?.quotesVerified).toBe(3); // "website" + 2 conflict quotes
  });

  it("flags C1 deadline conflict across different dates under unclear label", () => {
    const res = analyze("Need it by 20 January. Launch must be by 5 January.");
    const conflicts = res.findings.filter(isContradictionFinding);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].label).toBe("unclear");
    expect(conflicts[0].category).toBe("deadline");
  });

  it("flags C1 budget conflict across competing total figures under unclear label", () => {
    const res = analyze("Budget is ₹45,000. Actually budget is ₹60,000.");
    const conflicts = res.findings.filter(isContradictionFinding);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].label).toBe("unclear");
    expect(conflicts[0].category).toBe("budget");
    expect(conflicts[0].noteIds).toContain("laterMayBeCorrection");
  });

  it("recognizes login (D7) & members area (D9) and flags C2 include vs exclude under unclear label", () => {
    const loginRes = analyze("Users must be able to log in.");
    expect(
      loginRes.findings.some(
        (f) => f.label === "confirmed" && f.category === "feature" && f.value === "Login"
      )
    ).toBe(true);

    const c2Res = analyze("No login. Users must be able to log in.");
    const conflicts = c2Res.findings.filter(isContradictionFinding);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].label).toBe("unclear");
    expect(conflicts[0].category).toBe("feature");

    const nonMatch = analyze("No blog. Users must be able to log in.");
    expect(nonMatch.findings.filter(isContradictionFinding)).toHaveLength(0);
  });

  it("flags C3 'Check this' for one-page site with shop/members area, not with sections", () => {
    const tension = analyze(
      "Just a simple one-page site with an online shop and a members area."
    );
    const checks = tension.findings.filter((f) => f.label === "check");
    const conflicts = tension.findings.filter(isContradictionFinding);
    expect(checks).toHaveLength(1);
    expect(conflicts).toHaveLength(0);
    expect(tension.counts?.unclear).toBeGreaterThanOrEqual(1);

    const sectionsOk = analyze("One page site with 5 sections.");
    expect(sectionsOk.findings.filter((f) => f.label === "check")).toHaveLength(0);
    expect(sectionsOk.findings.filter(isContradictionFinding)).toHaveLength(0);
  });

  it("never flags any PRD 4.1 must-not-flag cases", () => {
    // 1. Repeated identical date
    const repeatDate = analyze("Launch by 20 January. We need it live by 20 January.");
    expect(repeatDate.findings.filter(isContradictionFinding)).toHaveLength(0);
    expect(
      repeatDate.findings.filter((f) => f.label === "confirmed" && f.category === "deadline")
    ).toHaveLength(1);

    // 2. Range wording across clauses ("up to")
    const rangeUpTo = analyze("Budget is ₹45,000. We can go up to ₹80,000.");
    expect(rangeUpTo.findings.filter(isContradictionFinding)).toHaveLength(0);
    const budget = rangeUpTo.findings.find((f) => f.category === "budget");
    expect(budget?.label).toBe("unclear");
    if (budget && budget.label === "unclear" && !isContradictionFinding(budget)) {
      expect(budget.noteIds).toContain("budgetRange");
    }

    // 3. Role-labelled figures (deposit vs total)
    const depositTotal = analyze(
      "Need a deposit of ₹10,000 and total budget of ₹50,000."
    );
    expect(depositTotal.findings.filter(isContradictionFinding)).toHaveLength(0);
    const budgets = depositTotal.findings.filter(
      (f) => f.label === "confirmed" && f.category === "budget"
    );
    expect(budgets).toHaveLength(2);

    // 4. Different unit families (pages vs screens)
    const diffUnits = analyze("Website with 3 pages and 8 screens.");
    expect(diffUnits.findings.filter(isContradictionFinding)).toHaveLength(0);

    // 5. Value + hedged value
    const hedged = analyze("Need 5 pages, maybe 10 pages.");
    expect(hedged.findings.filter(isContradictionFinding)).toHaveLength(0);

    // 6. Deposit + "later they said total" must not false-conflict distinct roles
    const depositLaterTotal = analyze(
      "Deposit ₹10,000, later they said ₹50,000 total."
    );
    expect(depositLaterTotal.findings.filter(isContradictionFinding)).toHaveLength(0);
    expect(
      depositLaterTotal.findings.filter(
        (f) => f.label === "confirmed" && f.category === "budget"
      )
    ).toHaveLength(2);
  });

  it("suppresses 3+ conflicting values and trailing-comma budget hedges cleanly", () => {
    const text =
      "We need a one-page website for our store and members area. Make it 5 pages with a contact form and no login. Actually make it 12 pages, users must log in, and add a blog. Deadline is 2027-01-20, wait we need to launch by 2027-03-10. Budget ₹40,000, later they said ₹75,000 total.";
    const res = analyze(text);
    const contradictions = res.findings.filter(isContradictionFinding);
    expect(contradictions.map((c) => c.category)).toEqual(
      expect.arrayContaining(["scope", "deadline", "budget", "feature"])
    );

    // Deliverable stays Confirmed; conflicted categories + 3rd scope figure never stay Confirmed
    expect(
      res.findings.some(
        (f) => f.label === "confirmed" && f.category === "deliverable" && f.value === "Website"
      )
    ).toBe(true);
    expect(
      res.findings.filter(
        (f) =>
          f.label === "confirmed" &&
          (f.category === "scope" ||
            f.category === "deadline" ||
            f.category === "budget" ||
            f.category === "exclusion")
      )
    ).toHaveLength(0);

    // Budget conflict quotes must not absorb trailing comma or falsely hedge by "later"
    const budgetConflict = contradictions.find((c) => c.category === "budget");
    expect(budgetConflict?.quotes.map((q) => q.text)).toEqual(["₹40,000", "₹75,000"]);
    expect(budgetConflict?.noteIds).toContain("laterMayBeCorrection");

    // 3-way scope conflict accurately counts 3 different page counts and names the 3rd quote
    const scopeConflict = contradictions.find((c) => c.category === "scope");
    expect(scopeConflict?.reason).toBe('The client gave 3 different page counts (also "12 pages").');

    // Deadline conflict preceded by "wait" attaches laterMayBeCorrection
    const deadlineConflict = contradictions.find((c) => c.category === "deadline");
    expect(deadlineConflict?.noteIds).toContain("laterMayBeCorrection");
  });

  it("does not hedge budget with narrative 'later they said' even without a comma", () => {
    const res = analyze("Budget ₹40,000 later they said ₹75,000 total.");
    const contradictions = res.findings.filter(isContradictionFinding);
    const budgetConflict = contradictions.find((c) => c.category === "budget");
    expect(budgetConflict).toBeDefined();
    expect(budgetConflict?.quotes.map((q) => q.text)).toEqual(["₹40,000", "₹75,000"]);
    expect(budgetConflict?.noteIds).toContain("laterMayBeCorrection");
    expect(
      res.findings.filter((f) => f.label === "unclear" && !isContradictionFinding(f))
    ).toHaveLength(0);
  });

  it("detects dynamic revisions conflicts across arbitrary briefs", () => {
    const res = analyze(
      "Need a brand identity logo with 2 revisions. Actually we expect 5 revisions included."
    );
    const revConflict = res.findings
      .filter(isContradictionFinding)
      .find((c) => c.category === "revisions");
    expect(revConflict).toBeDefined();
    expect(revConflict?.noteIds).toContain("laterMayBeCorrection");
    expect(
      res.findings.filter((f) => f.label === "confirmed" && f.category === "revisions")
    ).toHaveLength(0);
  });

  it("treats general bound caps and approximate calendar windows as Unclear", () => {
    const res = analyze(
      "Need a mobile app with at least 6 screens, budget under $500, and launch by Q2. Also check mid-May."
    );
    expect(
      res.findings.some((f) => f.label === "confirmed" && f.category === "budget")
    ).toBe(false);
    expect(
      res.findings.some((f) => f.label === "confirmed" && f.category === "scope")
    ).toBe(false);
    expect(
      res.findings.some((f) => f.label === "confirmed" && f.category === "deadline")
    ).toBe(false);
    expect(
      res.findings.filter((f) => f.label === "unclear" && f.category === "deadline").length
    ).toBeGreaterThanOrEqual(2);
  });

  it("produces 0 false conflicts across all original non-contradictory samples", () => {
    for (const sample of SAMPLE_REQUESTS) {
      if (sample.kind === "contradiction" || sample.kind === "check") continue;
      const res = analyze(sample.text);
      expect(
        res.findings.filter(isContradictionFinding),
        `Sample "${sample.id}" must not produce a false Conflict`
      ).toHaveLength(0);
    }
  });
});
