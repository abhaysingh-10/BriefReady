import { ArrowRight, Diff, Layers } from "lucide-react";
import type { ConflictFinding } from "@/engine/types";
import { cn } from "@/lib/utils";
import { NoteChip } from "./NoteChip";
import { QuotePair } from "./QuotePair";
import { CATEGORY_DISPLAY_NAMES, STATUS_CONFIG } from "./statusStyles";

type ConflictCardProps = {
  finding: ConflictFinding;
  isSelected: boolean;
  selectedQuoteIndex?: 0 | 1;
  onHighlightBoth: () => void;
  onLocateQuote: (quoteIndex: 0 | 1) => void;
  onSeeQuestion: (category: ConflictFinding["category"]) => void;
};

export function ConflictCard({
  finding,
  isSelected,
  selectedQuoteIndex,
  onHighlightBoth,
  onLocateQuote,
  onSeeQuestion,
}: ConflictCardProps) {
  const status = STATUS_CONFIG.conflict;
  const catLabel = CATEGORY_DISPLAY_NAMES[finding.category];
  const titleId = `conflict-title-${finding.id}`;

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className={cn(
        "rounded-xl border border-l-[6px] border-l-conflict-border border-double bg-white p-4 space-y-3 transition-colors",
        isSelected
          ? "border-[#713B4B] bg-[#F7EEE5]/45 ring-2 ring-[#713B4B]/20"
          : "border-[#DDAEAD]/85"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold",
              status.pillClass
            )}
          >
            <Diff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{status.label}</span>
          </span>
          <span id={titleId} className="text-xs font-semibold text-[#221216]">
            {catLabel}: conflicting details
          </span>
        </div>

        <button
          type="button"
          onClick={onHighlightBoth}
          aria-pressed={isSelected && selectedQuoteIndex === undefined}
          className="inline-flex items-center gap-1.5 rounded-lg border border-conflict-border bg-conflict-subtle px-2.5 py-1 text-[11px] font-semibold text-conflict hover:bg-[#E5D7FA] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Highlight both</span>
        </button>
      </div>

      <p className="text-xs text-[#5A3E46]">{finding.reason}</p>

      <QuotePair
        quotes={finding.quotes}
        selectedQuoteIndex={isSelected ? selectedQuoteIndex : undefined}
        onLocateQuote={onLocateQuote}
      />

      {finding.noteIds && finding.noteIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {finding.noteIds.map((nid) => (
            <NoteChip key={nid} noteId={nid} />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DDAEAD]/45 pt-2.5">
        <span className="text-[11px] text-[#5A3E46]">
          We have not picked a side.
        </span>
        <button
          type="button"
          onClick={() => onSeeQuestion(finding.category)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#713B4B] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded px-1 py-0.5"
        >
          <span>See question for the client</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
