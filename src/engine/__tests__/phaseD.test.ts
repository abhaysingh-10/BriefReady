import { describe, expect, it } from "vitest";
import { analyze } from "../analyze";
import { buildAnalyzeResultFromAi } from "../aiAdapter";
import { hasNonEnglishNotice } from "../language";

describe("Phase D: Hinglish & Hindi Safety Rules", () => {
  it("downgrades Hinglish hedge & vague words (shayad, lagbhag, kuch, thoda, jaldi, wagera, approx) to Unclear", () => {
    const res = analyze(
      "Shayad 5 pages website chahiye, budget lagbhag ₹25,000, jaldi chahiye, kuch sections wagera aur approx $500 extra."
    );

    expect(res.guard.dropped).toHaveLength(0);
    expect(res.findings.some((f) => f.label === "confirmed" && f.category === "scope")).toBe(
      false
    );
    expect(res.findings.some((f) => f.label === "confirmed" && f.category === "budget")).toBe(
      false
    );
    expect(res.findings.some((f) => f.label === "confirmed" && f.category === "deadline")).toBe(
      false
    );

    const unclearQuotes = res.findings
      .filter((f) => f.label === "unclear")
      .map((f) => ("quote" in f ? f.quote.toLowerCase() : ""));
    expect(unclearQuotes.some((q) => q.includes("jaldi"))).toBe(true);
    expect(unclearQuotes.some((q) => q.includes("wagera"))).toBe(true);
  });

  it("flips Hinglish prefix and postfix negations (bina, nahi chahiye, zaroor nahi) to exclusions", () => {
    const res = analyze(
      "Website bana do bina login ke. Blog nahi chahiye aur hosting zaroor nahi."
    );

    expect(res.findings.some((f) => f.label === "confirmed" && f.category === "feature")).toBe(
      false
    );
    expect(res.findings.some((f) => f.label === "confirmed" && f.category === "hosting")).toBe(
      false
    );
    expect(
      res.findings.filter((f) => f.label === "confirmed" && f.category === "exclusion").length
    ).toBeGreaterThanOrEqual(2);
  });

  it("handles Devanagari hedge and vague markers without false Confirmed or broken offsets", () => {
    const devText = "शायद 5 pages वेबसाइट, बजट लगभग ₹30,000 और जल्दी चाहिए।";
    const res = analyze(devText);
    expect(res.guard.dropped).toHaveLength(0);
    expect(res.findings.some((f) => f.label === "confirmed" && f.category === "budget")).toBe(
      false
    );
    expect(res.findings.find((f) => f.category === "deadline")?.label).toBe("unclear");
    expect(res.languageNotice).toBe(true);
  });

  it("downgrades overconfident AI Confirmed labels on Hinglish inputs and flips Hinglish exclusions", () => {
    const text =
      "Shayad 5 pages website chahiye. Budget approx $2,000. Delivery jaldi chahiye. Blog nahi chahiye.";

    const res = buildAnalyzeResultFromAi(text, {
      findings: [
        {
          commitment: "firm",
          category: "scope",
          quote: "5 pages",
          value: "5 pages",
          note: "AI missed shayad",
        },
        {
          commitment: "firm",
          category: "budget",
          quote: "$2,000",
          value: "$2,000",
          note: "AI missed approx",
        },
        {
          commitment: "firm",
          category: "deadline",
          quote: "jaldi",
          value: "ASAP",
          note: "AI missed jaldi",
        },
        {
          commitment: "firm",
          category: "feature",
          quote: "Blog",
          value: "Blog",
          note: "AI missed nahi chahiye",
        },
      ],
      conflicts: [],
    });

    expect(res.findings.find((f) => f.category === "scope")?.label).toBe("unclear");
    expect(res.findings.find((f) => f.category === "budget")?.label).toBe("unclear");
    expect(res.findings.find((f) => f.category === "deadline")?.label).toBe("unclear");
    expect(res.findings.some((f) => f.label === "confirmed" && f.category === "feature")).toBe(
      false
    );
    expect(res.findings.some((f) => f.label === "confirmed" && f.category === "exclusion")).toBe(
      true
    );
    expect(res.meta?.engineDisagreements).toBeGreaterThanOrEqual(4);
  });

  it("preserves hasNonEnglishNotice behavior and does not false-flag clean English requests", () => {
    expect(hasNonEnglishNotice("Build a 5-page website with contact form.", 3)).toBe(false);
    expect(hasNonEnglishNotice("वेबसाइट बनानी है और संपर्क फ़ॉर्म चाहिए।", 0)).toBe(true);

    const clean = analyze("Build a 5-page website with contact form, due 2027-04-01, budget $2,000.");
    expect(clean.findings.filter((f) => f.label === "confirmed").length).toBeGreaterThanOrEqual(4);
    expect(clean.languageNotice).toBeUndefined();
  });
});
