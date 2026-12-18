import { analyze } from "./analyze";
import { buildAnalyzeResultFromAi, type RawAiResponse } from "./aiAdapter";
import {
  buildBriefFallbackSummary,
  buildStructuredBriefFields,
  validateAiSummaryResponse,
  type StructuredSummaryPayload,
} from "./briefSummary";
import { buildProjectSummary } from "./summary";
import type { AnalyzeResult, BriefField } from "./types";

/**
 * Runs Groq-assisted semantic analysis via the server-side /api/analyze endpoint
 * when `useAi` is enabled, verifies every quote with the Evidence Guard, and
 * automatically falls back to the deterministic offline engine on any error,
 * missing server key, timeout, or unparseable response.
 */
export async function analyzeWithFallback(
  text: string,
  useAi: boolean = true
): Promise<AnalyzeResult> {
  if (!useAi) {
    return analyze(text);
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);

    let response: Response;
    try {
      response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timer);
    }

    if (!response.ok) {
      let reason = `AI endpoint unavailable (${response.status})`;
      try {
        const errBody = (await response.json()) as { error?: string; code?: string };
        if (errBody.code === "NO_API_KEY") {
          reason = "Server Groq API key not configured";
        } else if (errBody.error) {
          reason = errBody.error;
        }
      } catch {
        // Ignore non-JSON error body
      }
      return {
        ...analyze(text),
        mode: "deterministic",
        fallbackReason: reason,
      };
    }

    const raw = (await response.json()) as RawAiResponse;
    const aiResult = buildAnalyzeResultFromAi(text, raw);

    // If AI yielded zero verified quoted findings while deterministic finds details, fall back safely
    const aiQuotedCount = aiResult.findings.filter(
      (f) => f.label !== "missing"
    ).length;
    if (aiQuotedCount === 0) {
      const det = analyze(text);
      const detQuotedCount = det.findings.filter(
        (f) => f.label !== "missing"
      ).length;
      if (detQuotedCount > 0) {
        return {
          ...det,
          mode: "deterministic",
          fallbackReason: "AI quotes could not be verified against original text",
        };
      }
    }

    return aiResult;
  } catch {
    return {
      ...analyze(text),
      mode: "deterministic",
      fallbackReason: "Offline or network timeout; ran local deterministic rules",
    };
  }
}

/**
 * Calls /api/summarize to generate a professional AI-written project summary
 * from the current structured Brief fields (with optional supporting context and
 * removed-item exclusions). Returns null when the endpoint is unavailable,
 * unconfigured, aborted, times out, or fails response validation.
 *
 * Only this file (aiClient.ts) is permitted to call fetch() in src/.
 */
export async function generateSummaryWithFallback(
  input: StructuredSummaryPayload | BriefField[],
  signal?: AbortSignal
): Promise<string | null> {
  const payload: StructuredSummaryPayload = Array.isArray(input)
    ? {
        fields: buildStructuredBriefFields(input),
        removedItems: [],
      }
    : input;

  try {
    const response = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: payload.fields,
        ...(payload.supportingContext
          ? { supportingContext: payload.supportingContext }
          : {}),
        ...(payload.removedItems.length > 0
          ? { removedItems: payload.removedItems }
          : {}),
      }),
      signal,
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as { summary?: string };
    const validation = validateAiSummaryResponse(data.summary, payload);
    if (!validation.valid) {
      return null;
    }

    return validation.cleaned;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return null;
    }
    return null;
  }
}

/**
 * Builds a dynamic fallback summary from the current Brief fields (or findings).
 * Used synchronously on initial render and whenever /api/summarize is unavailable.
 */
export function buildTemplateSummary(
  input: AnalyzeResult["findings"] | BriefField[]
): string {
  if (input.length === 0) {
    return buildBriefFallbackSummary([]);
  }
  const first = input[0] as { key?: unknown };
  if (typeof first.key === "string") {
    return buildBriefFallbackSummary(buildStructuredBriefFields(input as BriefField[]));
  }
  return buildProjectSummary(input as AnalyzeResult["findings"]).text;
}
