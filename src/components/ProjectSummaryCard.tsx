import { FileText, RotateCw } from "lucide-react";
import type { SummaryOrigin, SummaryStatus } from "@/hooks/useSummary";

type ProjectSummaryCardProps = {
  summaryText: string;
  summaryStatus: SummaryStatus;
  summaryOrigin: SummaryOrigin;
  hasPendingBriefChanges: boolean;
  rows?: number;
  onChange: (nextText: string) => void;
  onRegenerate: () => void;
};

function getSummaryCaption(
  summaryStatus: SummaryStatus,
  summaryOrigin: SummaryOrigin
): string | null {
  if (summaryStatus === "generating") {
    return "Updating summary…";
  }
  if (summaryOrigin === "manual") {
    return "Edited manually";
  }
  if (summaryOrigin === "fallback") {
    return "Offline summary";
  }
  return null;
}

export function ProjectSummaryCard({
  summaryText,
  summaryStatus,
  summaryOrigin,
  hasPendingBriefChanges,
  rows = 3,
  onChange,
  onRegenerate,
}: ProjectSummaryCardProps) {
  const isGenerating = summaryStatus === "generating";
  const caption = getSummaryCaption(summaryStatus, summaryOrigin);
  const showRegenerate =
    summaryOrigin === "manual" ||
    summaryOrigin === "fallback" ||
    hasPendingBriefChanges;

  return (
    <section
      aria-labelledby="project-summary-heading"
      className="rounded-xl border border-[#DDAEAD] bg-white p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText
            className="h-4 w-4 text-[#713B4B]"
            aria-hidden="true"
          />
          <h3
            id="project-summary-heading"
            className="text-xs font-semibold uppercase tracking-wider text-[#713B4B] font-mono"
          >
            Project summary
          </h3>
        </div>

        {(caption || showRegenerate) && (
          <div className="flex items-center gap-2">
            {caption && (
              <span
                id="project-summary-caption"
                aria-live="polite"
                className="text-[11px] text-[#5A3E46]"
              >
                {caption}
              </span>
            )}

            {showRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                disabled={isGenerating}
                className="inline-flex items-center gap-1 rounded-md border border-[#DDAEAD] bg-[#F7EEE5]/60 px-2 py-0.5 text-[11px] font-medium text-[#713B4B] transition-colors hover:bg-[#F7EEE5] disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]/20"
              >
                <RotateCw
                  className={`h-3 w-3 ${isGenerating ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>Regenerate</span>
              </button>
            )}
          </div>
        )}
      </div>

      <label htmlFor="project-summary-textarea" className="sr-only">
        Project summary paragraph
      </label>
      <textarea
        id="project-summary-textarea"
        aria-describedby={caption ? "project-summary-caption" : undefined}
        rows={rows}
        value={summaryText}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Project summary will appear here…"
        className="mt-2.5 w-full resize-y rounded-lg border border-[#DDAEAD]/70 bg-[#F7EEE5]/35 px-3 py-2 text-sm leading-relaxed text-[#221216] transition-colors hover:border-[#A65F70] focus:border-[#713B4B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#713B4B]/20"
      />

      {summaryOrigin === "manual" && hasPendingBriefChanges && (
        <p className="mt-1.5 text-[11px] text-[#5A3E46]">
          Brief fields changed. Your manual edits are preserved — click Regenerate to update from the latest brief.
        </p>
      )}
    </section>
  );
}
