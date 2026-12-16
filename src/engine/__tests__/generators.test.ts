import { describe, expect, it } from "vitest";
import {
  analyze,
  buildBrief,
  buildChecklist,
  buildQuestions,
  formatBriefForCopy,
  formatChecklistForCopy,
  formatQuestionsForCopy,
  getQuestionsGreeting,
} from "../index";
import { SAMPLE_REQUESTS } from "../samples";

describe("Generators: Brief, Checklist, and Questions", () => {
  it("never leaks Unclear or Missing values into BriefField.value across all samples", () => {
    for (const sample of SAMPLE_REQUESTS) {
      const { findings } = analyze(sample.text);
      const brief = buildBrief(findings);

      expect(brief).toHaveLength(12);

      for (const field of brief) {
        const confirmedInCategory = findings.filter(
          (f) => f.label === "confirmed" && f.category === field.key
        );

        if (confirmedInCategory.length === 0) {
          expect(field.isConfirmed).toBe(false);
          expect(field.value).toBe("To be confirmed");
        } else {
          expect(field.isConfirmed).toBe(true);
          expect(field.value).not.toBe("To be confirmed");
          for (const f of confirmedInCategory) {
            if (f.label === "confirmed") {
              const expected = f.value ?? f.quote;
              expect(field.value.toLowerCase()).toContain(expected.toLowerCase());
            }
          }
        }
      }

      // Copy output must never include UI-only unclearHints
      const copied = formatBriefForCopy(brief);
      expect(copied).not.toContain("Client wrote");
    }
  });

  it("attaches unclearHints for UI display when field is unresolved with Unclear findings", () => {
    const { findings } = analyze("Build a modern website quickly.");
    const brief = buildBrief(findings);

    const designField = brief.find((f) => f.key === "design");
    const deadlineField = brief.find((f) => f.key === "deadline");

    expect(designField?.isConfirmed).toBe(false);
    expect(designField?.value).toBe("To be confirmed");
    expect(designField?.unclearHints).toContain('Client wrote "modern"');

    expect(deadlineField?.isConfirmed).toBe(false);
    expect(deadlineField?.value).toBe("To be confirmed");
    expect(deadlineField?.unclearHints).toContain('Client wrote "quickly"');

    const copied = formatBriefForCopy(brief);
    expect(copied).toContain("Design direction: To be confirmed");
    expect(copied).toContain("Deadline: To be confirmed");
    expect(copied).not.toContain('Client wrote "modern"');
  });

  it("builds checklist with Confirmed items first and 'To be confirmed: ...' for unresolved decisions", () => {
    const { findings } = analyze("Build a 5-page website with contact form.");
    const checklist = buildChecklist(findings);

    expect(checklist.some((c) => c.isConfirmed && c.text === "Website")).toBe(true);
    expect(checklist.some((c) => c.isConfirmed && c.text === "5 pages")).toBe(true);
    expect(checklist.some((c) => c.isConfirmed && c.text === "Contact form")).toBe(true);
    expect(checklist.some((c) => !c.isConfirmed && c.text.startsWith("To be confirmed:"))).toBe(
      true
    );

    const formatted = formatChecklistForCopy(checklist);
    expect(formatted).toContain("[ ] Website");
    expect(formatted).toContain("[ ] To be confirmed:");
  });

  it("deduplicates questions to at most one per topic even with multiple vague terms", () => {
    const { findings } = analyze(
      "Build a modern, sleek, clean, minimal, attractive website quickly and asap."
    );
    const questions = buildQuestions(findings);

    const designQuestions = questions.filter((q) => q.category === "design");
    const deadlineQuestions = questions.filter((q) => q.category === "deadline");

    expect(designQuestions).toHaveLength(1);
    expect(deadlineQuestions).toHaveLength(1);
    expect(designQuestions[0].text).toContain('"modern", "sleek", and "clean"');
    expect(designQuestions[0].text.endsWith("?")).toBe(true);
    expect(deadlineQuestions[0].text).toContain('"quickly" and "asap"');
    expect(deadlineQuestions[0].text.endsWith("?")).toBe(true);

    // Deterministic output for identical findings
    expect(buildQuestions(findings)).toEqual(questions);
    expect(getQuestionsGreeting(findings)).toBe(getQuestionsGreeting(findings));
  });

  it("orders questions strictly by first -> next -> later and formats copy text cleanly", () => {
    const { findings } = analyze("Build a modern website quickly.");
    const questions = buildQuestions(findings);

    const priorities = questions.map((q) => q.priority);
    const rank = { first: 0, next: 1, later: 2 };
    for (let i = 1; i < priorities.length; i++) {
      expect(rank[priorities[i]]).toBeGreaterThanOrEqual(rank[priorities[i - 1]]);
    }

    const copied = formatQuestionsForCopy(questions, "Hi there, quick questions:");
    expect(copied).toContain("Hi there, quick questions:");
    expect(copied).toContain("Ask first:");
    expect(copied).toContain("Ask next:");
    expect(copied).toContain("Can wait:");
    expect(copied).toContain("1. ");
  });

  it("keeps conflicted fields To be confirmed, adds conflictNote to copy, and asks one choice question", () => {
    const res = analyze("I need a 5 page website. Actually make it 12 pages.");
    const brief = buildBrief(res.findings);
    const scopeField = brief.find((f) => f.key === "scope");

    expect(scopeField?.isConfirmed).toBe(false);
    expect(scopeField?.value).toBe("To be confirmed");
    expect(scopeField?.conflictNote).toContain('"5 page"');
    expect(scopeField?.conflictNote).toContain('"12 pages"');

    const copiedBrief = formatBriefForCopy(brief);
    expect(copiedBrief).toContain("Size and scope: To be confirmed");
    expect(copiedBrief).toContain("Client gave conflicting details");

    const checklist = buildChecklist(res.findings);
    expect(
      checklist.some(
        (c) => !c.isConfirmed && c.text === "To be confirmed: Size and scope (conflicting)"
      )
    ).toBe(true);
    expect(
      checklist.some((c) => c.isConfirmed && c.category === "scope")
    ).toBe(false);

    const questions = buildQuestions(res.findings);
    const scopeQuestions = questions.filter((q) => q.category === "scope");
    expect(scopeQuestions).toHaveLength(1);
    expect(scopeQuestions[0].priority).toBe("first");
    expect(scopeQuestions[0].kind).toBe("conflict");
    expect(scopeQuestions[0].text).toContain("Which one should we go with?");
    expect(buildQuestions(res.findings)).toEqual(questions);
  });
});
