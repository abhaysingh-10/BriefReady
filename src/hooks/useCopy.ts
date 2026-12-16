import { useCallback, useEffect, useState } from "react";

export type CopyStatus = "idle" | "copied" | "failed";

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document === "undefined") {
    return false;
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function useCopy(resetDelayMs: number = 2000) {
  const [status, setStatus] = useState<CopyStatus>("idle");

  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), resetDelayMs);
    return () => window.clearTimeout(timer);
  }, [status, resetDelayMs]);

  const copy = useCallback(async (text: string) => {
    if (!text) return;
    const ok = await copyTextToClipboard(text);
    setStatus(ok ? "copied" : "failed");
  }, []);

  const reset = useCallback(() => setStatus("idle"), []);

  return { status, copy, reset };
}
