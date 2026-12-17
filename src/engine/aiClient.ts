import { analyze } from "./analyze";
import { buildAnalyzeResultFromAi, type RawAiResponse } from "./aiAdapter";
import type { AnalyzeResult, FallbackReason } from "./types";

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

  let timedOut = false;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);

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
      let structuredReason: FallbackReason =
        response.status === 429
          ? "rate_limited"
          : response.status === 504 || response.status === 408
            ? "timeout"
            : "http_error";
      try {
        const errBody = (await response.json()) as {
          error?: string;
          code?: string;
          fallbackReason?: FallbackReason;
        };
        if (
          errBody.fallbackReason === "timeout" ||
          errBody.fallbackReason === "rate_limited" ||
          errBody.fallbackReason === "no_key" ||
          errBody.fallbackReason === "http_error"
        ) {
          structuredReason = errBody.fallbackReason;
        }
        if (errBody.code === "NO_API_KEY") {
          reason = "Server Groq API key not configured";
          structuredReason = "no_key";
        } else if (response.status === 429 || errBody.code === "RATE_LIMITED") {
          reason = errBody.error || "AI rate limit reached";
          structuredReason = "rate_limited";
        } else if (errBody.error) {
          reason = errBody.error;
        }
      } catch {
        // Ignore non-JSON error body
      }
      const det = analyze(text);
      return {
        ...det,
        mode: "deterministic",
        fallbackReason: reason,
        meta: {
          mode: "deterministic",
          fallbackReason: structuredReason,
          engineDisagreements: 0,
        },
      };
    }

    const raw = (await response.json()) as RawAiResponse;
    const aiResult = buildAnalyzeResultFromAi(text, raw);

    // If AI returned 0 verified quotes while deterministic finds details, fall back to deterministic mode
    const aiVerifiedCount = aiResult.meta?.aiContribution ?? 0;
    const aiQuotedCount = aiResult.findings.filter(
      (f) => f.label !== "missing"
    ).length;
    if (aiVerifiedCount === 0 || aiQuotedCount === 0) {
      const det = analyze(text);
      const detQuotedCount = det.findings.filter(
        (f) => f.label !== "missing"
      ).length;
      if (detQuotedCount > 0) {
        return {
          ...det,
          mode: "deterministic",
          fallbackReason: "AI quotes could not be verified against original text",
          meta: {
            mode: "deterministic",
            fallbackReason: "no_verified_quotes",
            engineDisagreements: 0,
          },
        };
      }
    }

    return aiResult;
  } catch (err) {
    const isAbort =
      timedOut || (err instanceof Error && err.name === "AbortError");
    const structuredReason: FallbackReason = isAbort ? "timeout" : "http_error";
    const det = analyze(text);
    return {
      ...det,
      mode: "deterministic",
      fallbackReason: isAbort
        ? "AI request timed out; ran local deterministic rules"
        : "Offline or network error; ran local deterministic rules",
      meta: {
        mode: "deterministic",
        fallbackReason: structuredReason,
        engineDisagreements: 0,
      },
    };
  }
}
