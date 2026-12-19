import { ArrowRight } from "lucide-react";
import { CardSpotlight } from "@/components/ui/card-spotlight";
import type { ConflictFinding } from "@/engine/types";
import { cn } from "@/lib/utils";
import { NoteChip } from "./NoteChip";
import { CATEGORY_DISPLAY_NAMES, STATUS_CONFIG } from "./statusStyles";

type ConflictCardProps = {
  finding: ConflictFinding;
  isSelected: boolean;
  selectedQuoteIndex?: 0 | 1;
  onHighlightBoth: () => void;
  onLocateQuote: (quoteIndex: 0 | 1) => void;
  onSeeQuestion: (findingId: string) => void;
};

export function ConflictCard({
  finding,
  isSelected,
  selectedQuoteIndex,
  onHighlightBoth,
  onLocateQuote,
  onSeeQuestion,
}: ConflictCardProps) {
  const status = STATUS_CONFIG.unclear;
  const catLabel = CATEGORY_DISPLAY_NAMES[finding.category];
  const titleId = `conflict-title-${finding.id}`;
  const [q1, q2] = finding.quotes;

  return (
    <CardSpotlight selected={isSelected}>
      <div role="group" aria-labelledby={titleId}>
        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <button
              type="button"
              onClick={onHighlightBoth}
              aria-pressed={isSelected && selectedQuoteIndex === undefined}
              className="w-full text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] cursor-pointer"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold",
                      status.pillClass
                    )}
                  >
                    {status.label}
                  </span>
                  <span id={titleId} className="text-[15px] font-bold text-[#221216]">
                    {catLabel}
                  </span>
                </div>
              </div>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {[q1, q2].map((q, idx) => {
                const quoteIndex = idx as 0 | 1;
                const isQuoteFocused = isSelected && selectedQuoteIndex === quoteIndex;
                return (
                  <button
                    key={`${q.span.start}-${q.span.end}-${idx}`}
                    type="button"
                    onClick={() => onLocateQuote(quoteIndex)}
                    aria-pressed={isQuoteFocused}
                    title="Locate quote in original message"
                    className={cn(
                      "font-mono text-xs text-[#221216] bg-[#F7EEE5]/50 border rounded-lg px-3 py-1.5 inline-block max-w-full break-words text-left cursor-pointer transition-colors hover:bg-[#F7EEE5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]",
                      isQuoteFocused
                        ? "border-[#713B4B] ring-1 ring-[#713B4B]/25"
                        : "border-[#DDAEAD]/60"
                    )}
                  >
                    &ldquo;{q.text}&rdquo;
                  </button>
                );
              })}
            </div>

            {finding.noteIds && finding.noteIds.length > 0 && (
              <div className="pt-0.5 flex flex-wrap gap-1.5">
                {finding.noteIds.map((nid) => (
                  <NoteChip key={nid} noteId={nid} />
                ))}
              </div>
            )}
          </div>

          <p className="text-sm font-medium text-[#5A3E46] sm:max-w-[48%] sm:text-right">
            {finding.reason}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end border-t border-[#DDAEAD]/45 px-4 py-2">
          <button
            type="button"
            onClick={() => onSeeQuestion(finding.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#713B4B] px-3 py-1.5 text-xs font-bold text-[#FAF8F6] shadow-xs hover:bg-[#5B2D3B] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            <span>See question</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </CardSpotlight>
  );
}
