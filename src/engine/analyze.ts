import { classifyText } from "./classify";
import { guard } from "./guard";
import { buildMissingFindings, combineFindings } from "./requiredDecisions";
import type { AnalyzeResult } from "./types";

/**
 * Pure deterministic analysis entrypoint.
 * Always passes findings through the Evidence Guard before returning.
 */
export function analyze(text: string): AnalyzeResult {
  const { findings: present, settledCategories } = classifyText(text);
  const { missing, noDetailsFound } = buildMissingFindings(present, settledCategories);
  const combined = combineFindings(present, missing);
  const guardResult = guard(text, combined);

  return {
    findings: guardResult.valid,
    guard: guardResult,
    noDetailsFound,
  };
}
