import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { CardSpotlight } from "@/components/ui/card-spotlight";
import {
  isContradictionFinding,
  isPresentFinding,
  type ConflictFinding,
  type Finding,
  type PresentFinding,
} from "@/engine/types";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { CheckThisCard } from "./CheckThisCard";
import { ConflictCard } from "./ConflictCard";
import { NoteChip } from "./NoteChip";
import { CATEGORY_DISPLAY_NAMES, STATUS_CONFIG } from "./statusStyles";

export type FindingSelection = {
  findingId: string;
  quoteIndex?: 0 | 1;
};

type CategoryFilter = "all" | "confirmed" | "unclear" | "missing";

type FindingsTabProps = {
  findings: Finding[];
  noDetailsFound: boolean;
  selection: FindingSelection | null;
  scrollTrigger: number;
  onSelectFinding: (selection: FindingSelection) => void;
  onJumpToQuestion: (findingId: string) => void;
};

export function FindingsTab({
  findings,
  noDetailsFound,
  selection,
  scrollTrigger,
  onSelectFinding,
  onJumpToQuestion,
}: FindingsTabProps) {
  const reducedMotion = useReducedMotion();
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const [activeFilter, setActiveFilter] = useState<CategoryFilter>("all");

  const contradictions = findings.filter(isContradictionFinding);
  const confirmed = findings.filter(
    (f): f is PresentFinding => f.label === "confirmed"
  );
  const unclearAndChecks = [
    ...contradictions,
    ...findings.filter((f): f is ConflictFinding => f.label === "check"),
    ...findings.filter((f): f is PresentFinding => f.label === "unclear" && isPresentFinding(f)),
  ];
  const missing = findings.filter((f) => f.label === "missing");

  useEffect(() => {
    if (!selection?.findingId || scrollTrigger === 0) return;

    const targetIsConfirmed = confirmed.some((f) => f.id === selection.findingId);
    const targetIsUnclear = unclearAndChecks.some(
      (f) => f.id === selection.findingId
    );
    const targetIsMissing = missing.some((f) => f.id === selection.findingId);

    const hiddenByFilter =
      (activeFilter === "confirmed" && !targetIsConfirmed) ||
      (activeFilter === "unclear" && !targetIsUnclear) ||
      (activeFilter === "missing" && !targetIsMissing);

    if (hiddenByFilter) {
      setActiveFilter("all");
      return;
    }

    const el = cardRefs.current[selection.findingId];
    if (el) {
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "nearest",
      });
    }
  }, [
    selection?.findingId,
    scrollTrigger,
    reducedMotion,
    activeFilter,
    confirmed,
    unclearAndChecks,
    missing,
  ]);

  const toggleFilter = (filter: Exclude<CategoryFilter, "all">) => {
    setActiveFilter((prev) => (prev === filter ? "all" : filter));
  };

  const filterButtons: {
    key: Exclude<CategoryFilter, "all">;
    count: number;
    label: string;
    pillClass: string;
    activeRingClass: string;
  }[] = [
    {
      key: "confirmed",
      count: confirmed.length,
      label: "Confirmed",
      pillClass: STATUS_CONFIG.confirmed.pillClass,
      activeRingClass: "ring-2 ring-[#3B6B4A]/40 border-[#3B6B4A]",
    },
    {
      key: "unclear",
      count: unclearAndChecks.length,
      label: "Unclear",
      pillClass: STATUS_CONFIG.unclear.pillClass,
      activeRingClass: "ring-2 ring-[#A86D28]/40 border-[#A86D28]",
    },
    {
      key: "missing",
      count: missing.length,
      label: "Missing",
      pillClass: STATUS_CONFIG.missing.pillClass,
      activeRingClass: "ring-2 ring-[#713B4B]/40 border-[#713B4B]",
    },
  ];

  const renderPresentCard = (f: PresentFinding) => {
    const status = STATUS_CONFIG[f.label];
    const catLabel = CATEGORY_DISPLAY_NAMES[f.category];
    const isSelected = selection?.findingId === f.id;

    const quoteContent =
      f.quotes && f.quotes.length === 2 ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {f.quotes.map((q, idx) => (
            <span
              key={`${q.span.start}-${q.span.end}-${idx}`}
              className="font-mono text-xs text-[#221216] bg-[#F7EEE5]/50 border border-[#DDAEAD]/60 rounded-lg px-3 py-1.5 inline-block max-w-full break-words"
            >
              &ldquo;{q.text}&rdquo;
            </span>
          ))}
        </div>
      ) : (
        <p className="mt-2 font-mono text-xs text-[#221216] bg-[#F7EEE5]/50 border border-[#DDAEAD]/60 rounded-lg px-3 py-1.5 inline-block max-w-full break-words">
          &ldquo;{f.quote}&rdquo;
        </p>
      );

    return (
      <CardSpotlight key={f.id} selected={isSelected}>
        <button
          ref={(el) => {
            cardRefs.current[f.id] = el;
          }}
          type="button"
          onClick={() => onSelectFinding({ findingId: f.id })}
          aria-pressed={isSelected}
          className={cn(
            "w-full px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#713B4B] cursor-pointer",
            f.label === "unclear" ? "rounded-t-xl" : "rounded-xl"
          )}
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0 flex-1">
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
                  <span className="text-[15px] font-bold text-[#221216]">
                    {catLabel}
                  </span>
                </div>
              </div>

              {quoteContent}

              {f.noteIds && f.noteIds.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {f.noteIds.map((nid) => (
                    <NoteChip key={nid} noteId={nid} />
                  ))}
                </div>
              )}
            </div>

            <p className="text-sm font-medium text-[#5A3E46] sm:max-w-[48%] sm:text-right">
              {f.note}
            </p>
          </div>
        </button>

        {f.label === "unclear" && (
          <div className="flex flex-wrap items-center justify-end border-t border-[#DDAEAD]/45 px-4 py-2">
            <button
              type="button"
              onClick={() => onJumpToQuestion(f.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#713B4B] px-3 py-1.5 text-xs font-bold text-[#FAF8F6] shadow-xs hover:bg-[#5B2D3B] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
            >
              <span>See question</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </CardSpotlight>
    );
  };

  const showConfirmed = activeFilter === "all" || activeFilter === "confirmed";
  const showUnclear = activeFilter === "all" || activeFilter === "unclear";
  const showMissing = activeFilter === "all" || activeFilter === "missing";

  return (
    <div className="space-y-5">
      <div
        role="group"
        aria-label="Filter findings by category"
        className="flex flex-wrap items-center gap-2.5 pt-1"
      >
        {filterButtons.map((btn) => {
          const isSelected = activeFilter === btn.key;
          const isDimmed = activeFilter !== "all" && !isSelected;
          return (
            <button
              key={btn.key}
              type="button"
              aria-pressed={isSelected}
              onClick={() => toggleFilter(btn.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition-all cursor-pointer",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] focus-visible:ring-offset-2",
                btn.pillClass,
                isSelected && btn.activeRingClass,
                isDimmed ? "opacity-60 hover:opacity-100" : "hover:brightness-97"
              )}
            >
              <span className="font-mono font-bold tabular-nums">{btn.count}</span>
              <span className="font-bold">{btn.label}</span>
            </button>
          );
        })}

        {activeFilter !== "all" && (
          <button
            type="button"
            onClick={() => setActiveFilter("all")}
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#713B4B] hover:bg-[#F7EEE5] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
          >
            Show all
          </button>
        )}
      </div>

      {noDetailsFound && activeFilter === "all" && (
        <p
          role="status"
          className="rounded-xl border border-[#E0BE90] bg-[#FBF0E1] px-4 py-3 text-sm font-medium text-[#6B4214]"
        >
          No stated details were found to confirm. Every required project decision is listed as Missing below.
        </p>
      )}

      {!noDetailsFound &&
        activeFilter === "all" &&
        contradictions.length === 0 &&
        confirmed.length >= 4 &&
        missing.length <= 2 && (
          <p
            role="status"
            className="rounded-xl border border-[#A7CBB2] bg-[#E6F1E9] px-4 py-3 text-sm font-medium text-[#1D472B]"
          >
            Detailed request: {confirmed.length} items confirmed and{" "}
            {missing.length === 0
              ? "all required decisions are covered."
              : `only ${missing.length} missing decision${missing.length === 1 ? "" : "s"} left to confirm.`}
          </p>
        )}

      {showConfirmed && (
        <section
          aria-label={`Confirmed (${confirmed.length})`}
          className="space-y-2.5"
        >
          {confirmed.length === 0 ? (
            <p className="rounded-xl border border-[#DDAEAD]/60 bg-white px-4 py-3 text-xs text-[#5A3E46]">
              No explicitly confirmed details found.
            </p>
          ) : (
            <div className="grid gap-2.5">{confirmed.map(renderPresentCard)}</div>
          )}
        </section>
      )}

      {showUnclear && (
        <section
          aria-label={`Unclear (${unclearAndChecks.length})`}
          className="space-y-2.5"
        >
          {unclearAndChecks.length === 0 ? (
            <p className="rounded-xl border border-[#DDAEAD]/60 bg-white px-4 py-3 text-xs text-[#5A3E46]">
              No vague or hedged phrases flagged.
            </p>
          ) : (
            <div className="grid gap-2.5">
              {unclearAndChecks.map((item) => {
                if (isPresentFinding(item)) {
                  return renderPresentCard(item);
                }
                const isSelected = selection?.findingId === item.id;
                if (isContradictionFinding(item)) {
                  return (
                    <div
                      key={item.id}
                      ref={(el) => {
                        cardRefs.current[item.id] = el;
                      }}
                    >
                      <ConflictCard
                        finding={item}
                        isSelected={isSelected}
                        selectedQuoteIndex={isSelected ? selection?.quoteIndex : undefined}
                        onHighlightBoth={() => onSelectFinding({ findingId: item.id })}
                        onLocateQuote={(quoteIndex) =>
                          onSelectFinding({ findingId: item.id, quoteIndex })
                        }
                        onSeeQuestion={onJumpToQuestion}
                      />
                    </div>
                  );
                }
                return (
                  <div
                    key={item.id}
                    ref={(el) => {
                      cardRefs.current[item.id] = el;
                    }}
                  >
                    <CheckThisCard
                      finding={item}
                      isSelected={isSelected}
                      selectedQuoteIndex={
                        isSelected ? selection?.quoteIndex : undefined
                      }
                      onHighlightBoth={() =>
                        onSelectFinding({ findingId: item.id })
                      }
                      onLocateQuote={(quoteIndex) =>
                        onSelectFinding({ findingId: item.id, quoteIndex })
                      }
                      onSeeQuestion={onJumpToQuestion}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {showMissing && (
        <section
          aria-label={`Missing (${missing.length})`}
          className="space-y-2.5"
        >
          {missing.length === 0 ? (
            <p className="rounded-xl border border-[#DDAEAD]/60 bg-white px-4 py-3 text-xs text-[#5A3E46]">
              No missing required decisions.
            </p>
          ) : (
            <div className="grid gap-2.5">
              {missing.map((f) => {
                const status = STATUS_CONFIG.missing;
                const catLabel = CATEGORY_DISPLAY_NAMES[f.category];
                return (
                  <div
                    key={f.id}
                    className="rounded-xl border border-[#DDAEAD]/75 bg-white"
                  >
                    <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={cn(
                            "inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold shrink-0",
                            status.pillClass
                          )}
                        >
                          {status.label}
                        </span>
                        <span className="text-[15px] font-bold text-[#221216]">
                          {catLabel}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#5A3E46] sm:max-w-[48%] sm:text-right">
                        {f.note}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end border-t border-[#DDAEAD]/45 px-4 py-2">
                      <button
                        type="button"
                        onClick={() => onJumpToQuestion(f.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#713B4B] px-3 py-1.5 text-xs font-bold text-[#FAF8F6] shadow-xs hover:bg-[#5B2D3B] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                      >
                        <span>See question</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
