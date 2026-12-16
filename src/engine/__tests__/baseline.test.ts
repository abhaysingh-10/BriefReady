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
const INTENTIONAL_DIFFS: Record<string, string> = {};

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

      if (INTENTIONAL_DIFFS[sample.id]) {
        continue;
      }

      expect(actual, `Unexpected baseline diff in sample "${sample.id}"`).toEqual(
        expected
      );
    }
  });
});
