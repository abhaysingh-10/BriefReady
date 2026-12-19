import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyze,
  buildBrief,
  buildDynamicChecklist,
  buildQuestions,
} from "@/engine/index";
import { isContradictionFinding, type BriefFieldKey } from "@/engine/types";
import {
  buildBriefPdfModel,
  exportBriefPdf,
  toPdfSafeText,
} from "@/lib/exportBriefPdf";

const mockSave = vi.fn();
const mockAddPageSpy = vi.fn();

vi.mock("jspdf", async () => {
  const actual = await vi.importActual<typeof import("jspdf")>("jspdf");
  const RealJsPDF = actual.jsPDF;
  function WrappedJsPDF(...args: ConstructorParameters<typeof RealJsPDF>) {
    const instance = new RealJsPDF(...args);
    const origAddPage = instance.addPage.bind(instance);
    instance.addPage = ((...addArgs: Parameters<typeof origAddPage>) => {
      mockAddPageSpy(...addArgs);
      return origAddPage(...addArgs);
    }) as typeof instance.addPage;
    instance.save = ((filename?: string) => {
      mockSave(filename);
      return instance;
    }) as typeof instance.save;
    return instance;
  }
  return { ...actual, jsPDF: WrappedJsPDF };
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("toPdfSafeText", () => {
  it("converts unsupported Rupee/arrow glyphs cleanly while keeping WinAnsi punctuation", () => {
    expect(toPdfSafeText("Budget is ₹45,000 → launch by 20 Jan — clean · crisp")).toBe(
      "Budget is Rs. 45,000 -> launch by 20 Jan — clean · crisp"
    );
    expect(toPdfSafeText("$1,200 / £900 / €850")).toBe("$1,200 / £900 / €850");
  });
});

describe("buildBriefPdfModel", () => {
  it("folds conflicts into Unclear across counts, findings, checklist, and questions", () => {
    const input =
      "I need a 5 page website with a contact form, no login. Actually make it 12 pages, and users must be able to log in. Budget is ₹45,000, deadline 2027-01-20.";
    const res = analyze(input);
    const fields = buildBrief(res.findings);
    const checklist = buildDynamicChecklist(fields, {
      findings: res.findings,
    });
    const questions = buildQuestions(res.findings).map((q, idx) => ({
      ...q,
      selected: idx !== 1, // unselect 1 question to verify filtering
    }));

    const model = buildBriefPdfModel({
      fields,
      findings: res.findings,
      editedKeys: new Set<BriefFieldKey>(),
      summaryText:
        "Confirmed website deliverable with contact form, ₹45,000 budget, and 2027-01-20 deadline.",
      guard: res.guard,
      checklistItems: checklist,
      questions,
      exportDate: new Date("2026-12-19T00:00:00Z"),
    });

    const rawConflicts = res.findings.filter(isContradictionFinding).length;
    const rawUnclearAndCheck = res.findings.filter(
      (f) =>
        (f.label === "unclear" && !isContradictionFinding(f)) ||
        f.label === "check"
    ).length;

    expect(rawConflicts).toBeGreaterThan(0);
    expect(model.unclearCount).toBe(rawConflicts + rawUnclearAndCheck);
    expect(model.verifiedQuotes).toBeGreaterThan(0);
    expect(model.verifiedQuotes).toBe(model.totalQuotesChecked);

    // Conflicts appear inside unclearItems, not separately
    expect(model.unclearItems.some((item) => item.kind === "conflict")).toBe(
      true
    );
    const scopeConflict = model.unclearItems.find(
      (item) =>
        item.kind === "conflict" &&
        item.categoryLabel.includes("Size and scope")
    );
    expect(scopeConflict?.quoteLine).toContain('Earlier: "');
    expect(scopeConflict?.quoteLine).toContain('vs. Later: "');
    expect(scopeConflict?.quoteLine).not.toMatch(/\[\d+\.\.\d+\]/);
    expect(scopeConflict?.correctionNote).toContain("Later statement may be a correction");

    // Brief rows preserve To be confirmed for conflicted scope
    const scopeRow = model.briefRows.find((r) => r.label === "Size and scope");
    expect(scopeRow?.value).toBe("To be confirmed");
    expect(scopeRow?.isUnresolved).toBe(true);
    expect(scopeRow?.unclearNote).toBeTruthy();

    // Checklist marks conflicting items as Unclear rather than Conflicting
    expect(
      model.checklistEntries.some((entry) => entry.statusTag === "Unclear")
    ).toBe(true);

    // Questions use "Ask First (Unclear & Blockers)" and "[Unclear · ...]" tags
    const askFirst = model.questionGroups.find((g) => g.priority === "first");
    expect(askFirst?.heading).toBe("Ask First (Unclear & Blockers)");
    expect(
      askFirst?.items.some((q) => q.tag.startsWith("[Unclear · "))
    ).toBe(true);
    expect(
      askFirst?.items.some((q) => q.tag.includes("Conflict"))
    ).toBe(false);

    // Unselected question is excluded
    const totalRenderedQuestions = model.questionGroups.reduce(
      (sum, g) => sum + g.items.length,
      0
    );
    expect(totalRenderedQuestions).toBe(
      questions.filter((q) => q.selected).length
    );
  });

  it("omits unclearNote from briefRows once a field is manually edited", () => {
    const input =
      "I need a 5 page website. Actually make it 12 pages. Budget is $2,000.";
    const res = analyze(input);
    const fields = buildBrief(res.findings).map((f) =>
      f.key === "scope" ? { ...f, value: "12 pages", isConfirmed: true } : f
    );

    const model = buildBriefPdfModel({
      fields,
      findings: res.findings,
      editedKeys: new Set<BriefFieldKey>(["scope"]),
      summaryText: "12 page website with $2,000 budget.",
      guard: res.guard,
    });

    const scopeRow = model.briefRows.find((r) => r.label === "Size and scope");
    expect(scopeRow?.value).toBe("12 pages");
    expect(scopeRow?.isUnresolved).toBe(false);
    expect(scopeRow?.unclearNote).toBeNull();
  });
});

describe("exportBriefPdf", () => {
  it("generates a multi-page Client Requirement Memo PDF via jsPDF", async () => {
    const input =
      "Hi, we need a modern, clean website for our dental clinic with about 5 pages and a contact form. Maybe an appointment booking option too, no blog needed. Can you launch it by Friday or asap? Budget is around ₹25,000. I'll send all photos and clinic text.";
    const res = analyze(input);
    const fields = buildBrief(res.findings);
    const checklistItems = buildDynamicChecklist(fields, {
      findings: res.findings,
    });
    const questions = buildQuestions(res.findings).map((q) => ({
      ...q,
      selected: true,
    }));

    await exportBriefPdf({
      fields,
      findings: res.findings,
      summaryText:
        "Confirmed website deliverable, contact form, clinic-supplied photos/text, and excluded blog.",
      guard: res.guard,
      checklistItems,
      questions,
      exportDate: new Date("2026-12-19T00:00:00Z"),
    });

    expect(mockAddPageSpy).toHaveBeenCalled();
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockSave).toHaveBeenCalledWith("briefready-client-memo-2026-12-19.pdf");
  });
});
