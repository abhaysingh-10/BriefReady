import { analyze } from "./analyze";
import { buildAnalyzeResultFromAi, type RawAiResponse } from "./aiAdapter";
import type { AnalyzeResult } from "./types";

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
