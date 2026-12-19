import { describe, expect, it } from "vitest";
import {
  analyze,
  buildBrief,
  buildChecklist,
  buildDynamicChecklist,
  buildQuestions,
  formatBriefForCopy,
  formatChecklistForCopy,
  formatQuestionsForCopy,
  getQuestionsGreeting,
  updateBriefFieldValue,
} from "../index";
import type { BriefFieldKey } from "../types";
import { getFieldUnclearNote } from "@/lib/briefNotes";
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

  it("generates exactly one linked question for every unclear and missing finding", () => {
    const { findings } = analyze(
      "Build a modern, sleek, clean, minimal, attractive website quickly and asap."
    );
    const questions = buildQuestions(findings);

    const expectedUnresolved = findings.filter(
      (f) => f.label === "unclear" || f.label === "check" || f.label === "missing"
    );
    expect(questions).toHaveLength(expectedUnresolved.length);
    expect(questions.map((q) => q.triggeredBy).sort()).toEqual(
      expectedUnresolved.map((f) => f.id).sort()
    );

    const designQuestions = questions.filter((q) => q.category === "design");
    const deadlineQuestions = questions.filter((q) => q.category === "deadline");
    expect(designQuestions).toHaveLength(5);
    expect(deadlineQuestions).toHaveLength(2);
    for (const q of questions) {
      expect(q.text.endsWith("?")).toBe(true);
    }

    // Verify 1-to-1 parity across all samples
    for (const sample of SAMPLE_REQUESTS) {
      const res = analyze(sample.text);
      const qs = buildQuestions(res.findings);
      const unresolvedIds = res.findings
        .filter((f) => f.label === "unclear" || f.label === "check" || f.label === "missing")
        .map((f) => f.id)
        .sort();
      expect(qs.map((q) => q.triggeredBy).sort()).toEqual(unresolvedIds);
    }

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
    expect(scopeField?.conflictNote).toBe("2 different page counts: 5 page, 12 pages");

    const copiedBrief = formatBriefForCopy(brief);
    expect(copiedBrief).toContain("Size and scope: To be confirmed (2 different page counts: 5 page, 12 pages)");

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

  it("formats blank transient field edits as 'To be confirmed' in formatBriefForCopy", () => {
    const brief = buildBrief(analyze("Need a website.").findings).map((f) =>
      f.key === "budget" ? { ...f, value: "" } : f
    );
    const copied = formatBriefForCopy(brief);
    expect(copied).toContain("Budget: To be confirmed");
  });

  it("buildDynamicChecklist auto-ticks all confirmed Brief items, includes all missing/unclear items, and dynamically auto-ticks newly filled Brief fields", () => {
    const res = analyze(
      "We need a website with about 5 pages and a contact form. Maybe an appointment booking option too, no blog. Budget is ₹25,000, deadline 20 January."
    );
    const initialBrief = buildBrief(res.findings);
    const initialChecklist = buildDynamicChecklist(initialBrief, {
      findings: res.findings,
    });

    // 1. Confirmed items from all Brief categories are present and auto-ticked
    const deliverableItem = initialChecklist.find((i) => i.id === "brief-deliverable");
    const budgetItem = initialChecklist.find((i) => i.id === "brief-budget");
    const deadlineItem = initialChecklist.find((i) => i.id === "brief-deadline");
    const exclusionItem = initialChecklist.find((i) => i.id === "brief-exclusion");
    expect(deliverableItem).toMatchObject({
      text: "Deliverable --> Website",
      checked: true,
      isConfirmed: true,
    });
    expect(budgetItem).toMatchObject({
      text: "Budget --> ₹25,000",
      checked: true,
      isConfirmed: true,
    });
    expect(deadlineItem).toMatchObject({
      text: "Deadline --> 20 January",
      checked: true,
      isConfirmed: true,
    });
    expect(exclusionItem).toMatchObject({
      text: "Not included --> No blog",
      checked: true,
      isConfirmed: true,
    });

    // 2. Includes every unclear & missing item, including unclear feature alongside confirmed Contact form
    const scopeItem = initialChecklist.find((i) => i.id === "brief-scope");
    const extraUnclearFeature = initialChecklist.find(
      (i) => i.id.startsWith("brief-feature-unclear")
    );
    const hostingItem = initialChecklist.find((i) => i.id === "brief-hosting");
    expect(scopeItem).toMatchObject({ checked: false, isConfirmed: false });
    expect(scopeItem?.text).toContain("about 5 pages");
    expect(extraUnclearFeature).toMatchObject({ checked: false, isConfirmed: false });
    expect(extraUnclearFeature?.text).toContain("Maybe an appointment booking");
    expect(hostingItem).toMatchObject({
      text: "To be confirmed --> Hosting and domain",
      checked: false,
      isConfirmed: false,
    });

    // 3. User manually unticks Budget, then fills in Scope ("5 pages") and Hosting ("Approx Vercel?") in Brief
    const afterManualUntick = initialChecklist.map((item) =>
      item.id === "brief-budget" ? { ...item, checked: false } : item
    );
    const editedKeys = new Set<BriefFieldKey>(["scope"]);
    const updatedBrief1 = initialBrief.map((f) =>
      f.key === "scope" ? updateBriefFieldValue(f, "5 pages") : f
    );
    const synced1 = buildDynamicChecklist(updatedBrief1, {
      findings: res.findings,
      editedBriefKeys: editedKeys,
      previousItems: afterManualUntick,
      changedBriefKey: "scope",
    });

    // Newly confirmed Scope auto-ticks; manually unticked Budget stays unticked
    expect(synced1.find((i) => i.id === "brief-scope")).toMatchObject({
      text: "Size and scope --> 5 pages",
      checked: true,
      isConfirmed: true,
    });
    expect(synced1.find((i) => i.id === "brief-budget")?.checked).toBe(false);

    // Uncertain edit in Hosting ("Around AWS") stays unticked with unclear detail
    editedKeys.add("hosting");
    const updatedBrief2 = updatedBrief1.map((f) =>
      f.key === "hosting" ? updateBriefFieldValue(f, "Around AWS") : f
    );
    const synced2 = buildDynamicChecklist(updatedBrief2, {
      findings: res.findings,
      editedBriefKeys: editedKeys,
      previousItems: synced1,
      changedBriefKey: "hosting",
    });
    expect(synced2.find((i) => i.id === "brief-hosting")).toMatchObject({
      text: "To be confirmed --> Hosting and domain (Around AWS)",
      checked: false,
      isConfirmed: false,
    });
  });

  it("preserves non-conflicting Confirmed items in Brief and dynamic checklist when another item in the same category conflicts", () => {
    const res = analyze(
      "I need a 5 page website with a contact form, no login. Actually make it 12 pages, and users must be able to log in. Budget is ₹45,000, deadline 2027-01-20."
    );
    const brief = buildBrief(res.findings);

    const deliverableField = brief.find((f) => f.key === "deliverable");
    const scopeField = brief.find((f) => f.key === "scope");
    const featureField = brief.find((f) => f.key === "feature");
    const budgetField = brief.find((f) => f.key === "budget");
    const deadlineField = brief.find((f) => f.key === "deadline");

    expect(deliverableField).toMatchObject({ isConfirmed: true, value: "Website" });
    expect(scopeField?.isConfirmed).toBe(false);
    expect(scopeField?.value).toBe("To be confirmed");
    expect(featureField?.isConfirmed).toBe(true);
    expect(featureField?.value).toBe("Contact form");
    expect(featureField?.conflictNote).toBe("Conflicting: no login vs. log in");
    expect(budgetField).toMatchObject({ isConfirmed: true, value: "₹45,000" });
    expect(deadlineField).toMatchObject({ isConfirmed: true, value: "2027-01-20" });

    const copied = formatBriefForCopy(brief);
    expect(copied).toContain(
      "Features: Contact form (Conflicting: no login vs. log in)"
    );

    const checklist = buildDynamicChecklist(brief, { findings: res.findings });
    expect(
      checklist.some(
        (i) => i.id === "brief-feature" && i.isConfirmed && i.text === "Features --> Contact form"
      )
    ).toBe(true);
    expect(
      checklist.some(
        (i) =>
          i.id.startsWith("brief-feature-unclear-") &&
          !i.isConfirmed &&
          i.text.includes("Conflicting: no login vs. log in")
      )
    ).toBe(true);
  });

  it("formats 3-way conflicts directly without story prefixes and never leaks unclear items into confirmed Brief values", () => {
    const res = analyze(
      "We need a modern website with about 5 pages. Deadline is 5 jan, wait make it 6 jan, actually 8 jan. Budget around ₹25,000."
    );
    const brief = buildBrief(res.findings);

    const deadlineField = brief.find((f) => f.key === "deadline")!;
    const scopeField = brief.find((f) => f.key === "scope")!;
    const budgetField = brief.find((f) => f.key === "budget")!;
    const designField = brief.find((f) => f.key === "design")!;

    // Unclear / conflicting fields never become confirmed
    expect(deadlineField.isConfirmed).toBe(false);
    expect(deadlineField.value).toBe("To be confirmed");
    expect(deadlineField.conflictNote).toBe(
      "3 different deadline dates: 5 jan, 6 jan, 8 jan"
    );
    expect(getFieldUnclearNote(deadlineField, res.findings, false)).toBe(
      "3 different deadline dates: 5 jan, 6 jan, 8 jan"
    );

    expect(scopeField.isConfirmed).toBe(false);
    expect(scopeField.value).toBe("To be confirmed");
    expect(getFieldUnclearNote(scopeField, res.findings, false)).toBe(
      "Unclear: about 5 pages"
    );

    expect(budgetField.isConfirmed).toBe(false);
    expect(budgetField.value).toBe("To be confirmed");
    expect(getFieldUnclearNote(budgetField, res.findings, false)).toBe(
      "Unclear: around ₹25,000"
    );

    expect(designField.isConfirmed).toBe(false);
    expect(designField.value).toBe("To be confirmed");
    expect(getFieldUnclearNote(designField, res.findings, false)).toBe(
      "Unclear: modern"
    );
  });
});
