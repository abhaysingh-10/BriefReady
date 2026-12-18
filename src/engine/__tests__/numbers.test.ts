import { describe, expect, it } from "vitest";
import { analyze } from "../analyze";
import { buildBrief, buildQuestions } from "../generators";
import { parseNumericMagnitude, parseSpelledNumber } from "../numbers";
import { isContradictionFinding, type PresentFinding } from "../types";

describe("Number Correctness Rules (N1, N4; fixes D1, D2, D8)", () => {
  it("parses magnitude words completely and never confirms partial digits (N1)", () => {
    expect(parseNumericMagnitude("5 hundred")?.formattedValue).toBe("500");
    expect(parseNumericMagnitude("2 lakh")?.formattedValue).toBe("2 lakh");
    expect(parseNumericMagnitude("3 crore")?.formattedValue).toBe("3 crore");
    expect(parseNumericMagnitude("1.5 million")?.formattedValue).toBe("1.5 million");

    const resHundred = analyze("Need 5 pages, budget is 5 hundred.");
    const budgetH = resHundred.findings.find(
      (f): f is PresentFinding =>
        f.category === "budget" && f.label !== "missing"
    );
    expect(budgetH?.label).toBe("confirmed");
    expect(budgetH?.quote).toBe("5 hundred");
    expect(budgetH?.value).toBe("500");
    expect(budgetH?.value).not.toBe("5");

    const resLakh = analyze("Website project, budget is 2 lakh.");
    const budgetL = resLakh.findings.find(
      (f): f is PresentFinding =>
        f.category === "budget" && f.label !== "missing"
    );
    expect(budgetL?.label).toBe("confirmed");
    expect(budgetL?.quote).toBe("2 lakh");
    expect(budgetL?.value).toBe("2 lakh");
    expect(budgetL?.value).not.toBe("2");

    const resMillion = analyze("Enterprise app, budget is $1.5 million.");
    const budgetM = resMillion.findings.find(
      (f): f is PresentFinding =>
        f.category === "budget" && f.label !== "missing"
    );
    expect(budgetM?.label).toBe("confirmed");
    expect(budgetM?.quote).toBe("$1.5 million");
  });

  it("marks unreadable magnitude tokens as Unclear with note instead of Confirmed partial digit", () => {
    const res = analyze("Need a site, budget is 5 gazillion.");
    const budget = res.findings.find((f) => f.category === "budget");
    expect(budget?.label).toBe("unclear");
    if (budget && budget.label === "unclear") {
      expect(budget.noteIds).toContain("currencyOrMagnitudeMissing");
    }

    const stacked = analyze("Need a site, budget is 2 lakh crore.");
    const stackedBudget = stacked.findings.find((f) => f.category === "budget");
    expect(stackedBudget?.label).toBe("unclear");
  });

  it("extracts spelled-out budgets with currency words (N4, D8) without false flags", () => {
    expect(parseSpelledNumber("two thousand")).toBe(2000);
    expect(parseSpelledNumber("fifty five thousand")).toBe(55000);

    const res1 = analyze("two thousand pounds budget for our portfolio site.");
    const b1 = res1.findings.find((f) => f.category === "budget");
    expect(b1?.label).toBe("confirmed");
    if (b1 && b1.label === "confirmed") {
      expect(b1.quote).toBe("two thousand pounds");
    }

    const res2 = analyze("I need this done in two weeks for two thousand pounds.");
    const b2 = res2.findings.find((f) => f.category === "budget");
    const d2 = res2.findings.find((f) => f.category === "deadline");
    expect(b2?.label).toBe("confirmed");
    expect(d2?.label).toBe("unclear");
    expect(res2.findings.filter(isContradictionFinding)).toHaveLength(0);

    // Non-budget phrases and V2-9 bare phrase remain safe
    const noFlag = analyze("5 pages and 5 days.");
    expect(noFlag.findings.find((f) => f.category === "budget")?.label).toBe("missing");

    const v29 = analyze("we have 500 for this.");
    expect(v29.findings.find((f) => f.category === "budget")?.label).toBe("missing");
  });

  it("downgrades bare small budgets without currency or magnitude (N2)", () => {
    const res = analyze("Need a website, budget is 500.");
    const budget = res.findings.find((f) => f.category === "budget");
    expect(budget?.label).toBe("unclear");
    if (budget && budget.label === "unclear") {
      expect(budget.noteIds).toContain("currencyOrMagnitudeMissing");
    }

    const brief = buildBrief(res.findings);
    expect(brief.find((f) => f.key === "budget")?.value).toBe("To be confirmed");

    // With magnitude "k" or explicit currency symbol/word, it remains Confirmed
    const resMag = analyze("Need a website, budget is 20k.");
    expect(resMag.findings.find((f) => f.category === "budget")?.label).toBe("confirmed");
    const resCur = analyze("Need a website, budget is $500.");
    expect(resCur.findings.find((f) => f.category === "budget")?.label).toBe("confirmed");
  });

  it("flags bare budget matching another field figure as sharedFigure with targeted question (N3)", () => {
    const res = analyze("Need 5 pages, budget is 5.");
    const budget = res.findings.find((f) => f.category === "budget");
    expect(budget?.label).toBe("unclear");
    if (budget && budget.label === "unclear") {
      expect(budget.noteIds).toContain("sharedFigure");
      expect(budget.quotes).toHaveLength(2);
      expect(budget.quotes?.map((q) => q.text)).toEqual(["5 pages", "budget is 5"]);
    }

    const questions = buildQuestions(res.findings);
    const budgetQuestions = questions.filter((q) => q.category === "budget");
    expect(budgetQuestions).toHaveLength(1);
    expect(budgetQuestions[0].text).toBe(
      'You wrote "5 pages" and "budget is 5". Which amount did you mean for the budget, and in which currency?'
    );

    const brief = buildBrief(res.findings);
    expect(brief.find((f) => f.key === "budget")?.value).toBe("To be confirmed");

    // Negative cases: well-specified budgets or non-budget pairs must NOT trigger sharedFigure
    const wellSpec = analyze("£2,000 budget, two weeks for a 5 page website.");
    expect(wellSpec.findings.find((f) => f.category === "budget")?.label).toBe("confirmed");
    expect(
      wellSpec.findings.some(
        (f) => f.label === "unclear" && f.noteIds?.includes("sharedFigure")
      )
    ).toBe(false);

    const nonBudget = analyze("Need 5 pages and 5 days turnaround.");
    expect(
      nonBudget.findings.some(
        (f) => f.label === "unclear" && f.noteIds?.includes("sharedFigure")
      )
    ).toBe(false);
  });
});
