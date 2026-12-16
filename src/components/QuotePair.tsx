import { Crosshair } from "lucide-react";
import type { Quote } from "@/engine/types";
import { cn } from "@/lib/utils";

type QuotePairProps = {
  quotes: [Quote, Quote];
  selectedQuoteIndex?: 0 | 1;
  onLocateQuote: (quoteIndex: 0 | 1) => void;
};

export function QuotePair({
  quotes,
  selectedQuoteIndex,
  onLocateQuote,
}: QuotePairProps) {
  const labels = ["Earlier in the message", "Later in the message"] as const;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {quotes.map((q, idx) => {
        const quoteIdx = idx as 0 | 1;
        const isQuoteSelected = selectedQuoteIndex === quoteIdx;

        return (
          <div
            key={`${q.span.start}-${q.span.end}`}
            className={cn(
              "flex flex-col justify-between gap-2 rounded-lg border bg-[#F7EEE5]/50 p-3 transition-colors",
              isQuoteSelected
                ? "border-[#713B4B] bg-[#F7EEE5]"
                : "border-[#DDAEAD]/70"
            )}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#5A3E46]">
                  {labels[quoteIdx]}
                </span>
                <span className="font-mono text-[11px] text-[#713B4B]">
                  [{q.span.start}..{q.span.end}]
                </span>
              </div>
              <p className="font-mono text-xs text-[#221216] break-words">
                &ldquo;{q.text}&rdquo;
              </p>
            </div>

            <button
              type="button"
              onClick={() => onLocateQuote(quoteIdx)}
              aria-pressed={isQuoteSelected}
              className="inline-flex w-fit items-center gap-1.5 rounded-md border border-[#DDAEAD] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#713B4B] hover:bg-[#F7EEE5] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
            >
              <Crosshair className="h-3 w-3" aria-hidden="true" />
              <span>Locate</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
