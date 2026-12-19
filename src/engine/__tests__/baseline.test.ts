import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  analyze,
  buildBrief,
  buildChecklist,
  buildQuestions,
  getQuestionsGreeting,
} from "../index";
import { SAMPLE_REQUESTS } from "../samples";

const BASELINE_DIR = path.resolve(__dirname, "baseline");

/**
 * Allowlist of original 22 samples whose outputs intentionally changed after 8d27fb4.
 * Format: { [sampleId]: "1-line reason why the diff is intentional" }
 */
const INTENTIONAL_DIFFS: Record<string, string> = {
  "negated-blog-and-login":
    "4A.2: natural list formatting ('A and B' / 'A, B and C') in confirmed brief fields",
  "detailed-ecommerce":
    "4A.2: natural list formatting ('A and B' / 'A, B and C') in confirmed brief fields",
  "non-web-logo-brand":
    "Phase 2: Domain-aware filtering hides irrelevant categories (technology, hosting, feature) for branding projects",
  "budget-range-and-dod":
    "4A.2: natural list formatting ('A and B' / 'A, B and C') in confirmed brief fields",
  "mobile-app-flutter":
    "Phase 2: Domain-aware filtering hides hosting for mobile app projects",
  "clinic-whatsapp-example":
    "4A.2: natural list formatting ('A and B' / 'A, B and C') in confirmed brief fields",
  "wordpress-godaddy-revisions":
    "4A.2: natural list formatting ('A and B' / 'A, B and C') in confirmed brief fields",
  "brochure-and-poster":
    "4A.2: natural list formatting ('A and B' / 'A, B and C') in confirmed brief fields",
  "vague-scope-etc-and-so-on":
    "4A.2: natural list formatting ('A and B' / 'A, B and C') in confirmed brief fields",
  "restaurant-ordering-multilingual":
    "4A.2: natural list formatting ('A and B' / 'A, B and C') in confirmed brief fields",
  "negated-multiple-list":
    "4A.2: natural list formatting ('A and B' / 'A, B and C') in confirmed brief fields",
};

describe("Frozen 22-Sample Baseline Regression Gate (Gate 4)", () => {
  const originalSamples = SAMPLE_REQUESTS.slice(0, 22);

  it("matches all 22 frozen baseline outputs unless explicitly allowlisted", () => {
    expect(originalSamples).toHaveLength(22);

    for (const sample of originalSamples) {
      const snapPath = path.join(BASELINE_DIR, `${sample.id}.json`);
      expect(
        fs.existsSync(snapPath),
        `Missing frozen snapshot for "${sample.id}". Run tsx scripts/freeze-baseline.ts`
      ).toBe(true);

      const expected = JSON.parse(fs.readFileSync(snapPath, "utf8"));
      const result = analyze(sample.text);
      const actual = {
        id: sample.id,
        findings: result.findings,
        noDetailsFound: result.noDetailsFound,
        brief: buildBrief(result.findings),
        checklist: buildChecklist(result.findings),
        greeting: getQuestionsGreeting(result.findings),
        questions: buildQuestions(result.findings),
      };

      const unresolvedIds = result.findings
        .filter((f) => f.label === "unclear" || f.label === "check" || f.label === "missing")
        .map((f) => f.id)
        .sort();
      expect(actual.questions.map((q) => q.triggeredBy).sort()).toEqual(
        unresolvedIds
      );

      if (INTENTIONAL_DIFFS[sample.id]) {
        // Still enforce zero unintended drift on findings, noDetailsFound, checklist, and greeting
        expect(actual.findings).toEqual(expected.findings);
        expect(actual.noDetailsFound).toEqual(expected.noDetailsFound);
        expect(actual.checklist).toEqual(expected.checklist);
        expect(actual.greeting).toEqual(expected.greeting);
        continue;
      }

      // Questions intentionally changed from 1-per-category to 1-per-unclear/missing finding (checked above)
      const { questions: _actualQs, ...actualCore } = actual;
      const { questions: _expectedQs, ...expectedCore } = expected;
      expect(actualCore, `Unexpected baseline diff in sample "${sample.id}"`).toEqual(
        expectedCore
      );
    }
  });
});
