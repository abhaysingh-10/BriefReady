import type { Finding, GuardResult } from "@/engine/types";
import { STATUS_CONFIG } from "./statusStyles";

type SummaryBarProps = {
  findings: Finding[];
  guard: GuardResult;
};

export function SummaryBar({ findings, guard }: SummaryBarProps) {
  const confirmedCount = findings.filter((f) => f.label === "confirmed").length;
  const unclearCount = findings.filter((f) => f.label === "unclear").length;
  const missingCount = findings.filter((f) => f.label === "missing").length;

  const presentValidCount = findings.filter((f) => f.label !== "missing").length;
  const droppedPresentCount = guard.dropped.filter(
    (d) => d.finding.label !== "missing"
  ).length;
  const totalQuotesChecked = presentValidCount + droppedPresentCount;

  return (
    <div className="rounded-xl border border-[#DDAEAD] bg-white px-5 py-4 space-y-2.5">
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

          {guard.dropped.length > 0 && (
            <span className="rounded-md border border-[#E0BE90] bg-[#FBF0E1] px-3 py-1.5 text-xs font-semibold text-[#6B4214]">
              {guard.dropped.length}{" "}
              {guard.dropped.length === 1 ? "item" : "items"} removed: could not be verified
            </span>
          )}
        </div>

        <span className="rounded-md bg-[#713B4B] px-3 py-1.5 font-mono text-xs font-medium text-[#FAF8F6]">
          {presentValidCount} of {totalQuotesChecked} quotes verified
        </span>
      </div>

      <p className="text-xs text-[#5A3E46]">
        Labels are suggestions. Please check them against the original message.
      </p>
    </div>
  );
}
