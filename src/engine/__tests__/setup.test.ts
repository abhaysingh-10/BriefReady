import { describe, expect, it } from "vitest";
import type {
  AnalyzeResult,
  BriefField,
  ChecklistItem,
  Finding,
  GuardResult,
  Question,
} from "../types";

describe("Phase 1 contract & test runner sanity check", () => {
  it("supports the core Finding, GuardResult, BriefField, ChecklistItem, and Question contracts", () => {
    const confirmed: Finding = {
      id: "f-1",
      label: "confirmed",
      category: "scope",
      quote: "5 pages",
      start: 10,
      end: 17,
      value: "5 pages",
      note: "Explicit page count",
    };

    const missing: Finding = {
      id: "f-2",
      label: "missing",
      category: "budget",
      note: "No budget stated",
    };

    const guard: GuardResult = {
      valid: [confirmed, missing],
      dropped: [],
    };

    const result: AnalyzeResult = {
      findings: guard.valid,
      guard,
      noDetailsFound: false,
    };

    const briefField: BriefField = {
      key: "scope",
      label: "Size and scope",
      value: "5 pages",
      isConfirmed: true,
    };

    const checklistItem: ChecklistItem = {
      id: "c-1",
      text: "5 pages",
      checked: false,
      isConfirmed: true,
      category: "scope",
    };

    const question: Question = {
      id: "q-1",
      category: "budget",
      text: "What budget range do you have in mind for this project?",
      priority: "first",
      triggeredBy: "f-2",
    };

    expect(result.findings).toHaveLength(2);
    expect(briefField.isConfirmed).toBe(true);
    expect(checklistItem.checked).toBe(false);
    expect(question.priority).toBe("first");
  });
});
