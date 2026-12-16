import { Cpu, Info, Sparkles } from "lucide-react";
import { STATUS_CONFIG } from "./statusStyles";
import type { Finding, GuardResult } from "@/engine/types";

type SummaryBarProps = {
  findings: Finding[];
  guard: GuardResult;
  mode?: "ai" | "deterministic";
  fallbackReason?: string;
};

function countFindingQuotes(f: Finding): number {
  if (f.label === "missing") return 0;
  if (f.label === "conflict" || f.label === "check") return f.quotes.length;
  return f.quotes ? f.quotes.length : 1;
}

export function SummaryBar({
  findings,
  guard,
  mode = "deterministic",
  fallbackReason,
}: SummaryBarProps) {
  const confirmedCount = findings.filter((f) => f.label === "confirmed").length;
  const unclearCount = findings.filter(
    (f) => f.label === "unclear" || f.label === "check"
  ).length;
  const missingCount = findings.filter((f) => f.label === "missing").length;
  const conflictCount = findings.filter((f) => f.label === "conflict").length;

  let presentValidQuotes = 0;
  for (const f of findings) {
    presentValidQuotes += countFindingQuotes(f);
  }
  let droppedPresentQuotes = 0;
  for (const d of guard.dropped) {
    droppedPresentQuotes += countFindingQuotes(d.finding);
  }
  const totalQuotesChecked = presentValidQuotes + droppedPresentQuotes;

  return (
    <div className="rounded-xl border border-[#DDAEAD] bg-white px-5 py-4 space-y-2.5">
      <p className="sr-only" aria-live="polite">
        Review summary: {confirmedCount} confirmed, {unclearCount} unclear,{" "}
        {missingCount} missing, {conflictCount} conflicts. {presentValidQuotes} of{" "}
        {totalQuotesChecked} quotes verified.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-semibold ${STATUS_CONFIG.confirmed.pillClass}`}
          >
            <span className="font-mono tabular-nums">{confirmedCount}</span>
            <span>Confirmed</span>
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-semibold ${STATUS_CONFIG.unclear.pillClass}`}
          >
            <span className="font-mono tabular-nums">{unclearCount}</span>
            <span>Unclear</span>
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-semibold ${STATUS_CONFIG.missing.pillClass}`}
          >
            <span className="font-mono tabular-nums">{missingCount}</span>
            <span>Missing</span>
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-semibold ${
              conflictCount > 0
                ? STATUS_CONFIG.conflict.pillClass
                : "border-[#DDAEAD]/60 bg-[#F7EEE5]/40 text-[#5A3E46]"
            }`}
          >
            <span className="font-mono tabular-nums">{conflictCount}</span>
            <span>Conflict</span>
          </span>

          {guard.dropped.length > 0 && (
            <span className="rounded-md border border-[#E0BE90] bg-[#FBF0E1] px-3 py-1.5 text-xs font-semibold text-[#6B4214]">
              {guard.dropped.length}{" "}
              {guard.dropped.length === 1 ? "item" : "items"} removed: could not be verified
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
              mode === "ai"
                ? "border-conflict-border bg-conflict-subtle text-conflict"
                : "border-[#DDAEAD] bg-[#F7EEE5]/60 text-[#5A3E46]"
            }`}
          >
            {mode === "ai" ? (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{mode === "ai" ? "Groq AI · Guarded" : "Local Rules"}</span>
          </span>

          <span className="rounded-md bg-[#713B4B] px-3 py-1.5 font-mono text-xs font-medium text-[#FAF8F6]">
            {presentValidQuotes} of {totalQuotesChecked} quotes verified
          </span>
        </div>
      </div>

      {fallbackReason && (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDAEAD]/75 bg-[#F7EEE5]/60 px-3 py-1.5 text-xs text-[#5A3E46]"
        >
          <Info className="h-3.5 w-3.5 shrink-0 text-[#713B4B]" aria-hidden="true" />
          <span>Using offline deterministic fallback: {fallbackReason}.</span>
        </p>
      )}

      <p className="text-xs text-[#5A3E46]">
        Labels are suggestions. Please check them against the original message.
      </p>
    </div>
  );
}
