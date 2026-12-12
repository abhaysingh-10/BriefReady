import { useEffect, useRef } from "react";
import { CardSpotlight } from "@/components/ui/card-spotlight";
import type { Finding, Label } from "@/engine/types";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { CATEGORY_DISPLAY_NAMES, STATUS_CONFIG } from "./statusStyles";

type FindingsTabProps = {
  findings: Finding[];
  noDetailsFound: boolean;
  selectedFindingId: string | null;
  scrollTrigger: number;
  onSelectFinding: (id: string) => void;
};

const GROUP_ORDER: { label: Label; heading: string; emptyText: string }[] = [
  {
    label: "confirmed",
    heading: "Confirmed",
    emptyText: "No explicitly confirmed details found.",
  },
  {
    label: "unclear",
    heading: "Unclear",
    emptyText: "No vague or hedged phrases flagged.",
  },
  {
    label: "missing",
    heading: "Missing",
    emptyText: "No missing required decisions.",
  },
];

export function FindingsTab({
  findings,
  noDetailsFound,
  selectedFindingId,
  scrollTrigger,
  onSelectFinding,
}: FindingsTabProps) {
  const reducedMotion = useReducedMotion();
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!selectedFindingId || scrollTrigger === 0) return;
    const el = cardRefs.current[selectedFindingId];
    if (el) {
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "nearest",
      });
    }
  }, [selectedFindingId, scrollTrigger, reducedMotion]);

  const confirmedCount = findings.filter((f) => f.label === "confirmed").length;
  const missingCount = findings.filter((f) => f.label === "missing").length;

  return (
    <div className="space-y-6">
      {noDetailsFound && (
        <p
          role="status"
          className="rounded-xl border border-[#E0BE90] bg-[#FBF0E1] px-4 py-3 text-sm font-medium text-[#6B4214]"
        >
          No stated details were found to confirm. Every required project decision is listed as Missing below.
        </p>
      )}

      {!noDetailsFound && confirmedCount >= 4 && missingCount <= 2 && (
        <p
          role="status"
          className="rounded-xl border border-[#A7CBB2] bg-[#E6F1E9] px-4 py-3 text-sm font-medium text-[#1D472B]"
        >
          Detailed request: {confirmedCount} items confirmed and{" "}
          {missingCount === 0
            ? "all required decisions are covered."
            : `only ${missingCount} missing decision${missingCount === 1 ? "" : "s"} left to confirm.`}
        </p>
      )}

      {GROUP_ORDER.map((group) => {
        const items = findings.filter((f) => f.label === group.label);
        const status = STATUS_CONFIG[group.label];

        return (
          <section key={group.label} className="space-y-2.5">
            <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[#713B4B]">
              {group.heading} ({items.length})
            </h3>

            {items.length === 0 ? (
              <p className="rounded-xl border border-[#DDAEAD]/60 bg-white px-4 py-3 text-xs text-[#5A3E46]">
                {group.emptyText}
              </p>
            ) : (
              <div className="grid gap-2.5">
                {items.map((f) => {
                  const catLabel = CATEGORY_DISPLAY_NAMES[f.category];
                  const isPresent = f.label !== "missing";
                  const isSelected = f.id === selectedFindingId;

                  if (!isPresent) {
                    return (
                      <div
                        key={f.id}
                        className="rounded-xl border border-[#DDAEAD]/75 bg-white px-4 py-3 space-y-1"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold",
                              status.pillClass
                            )}
                          >
                            {status.label}
                          </span>
                          <span className="text-xs font-semibold text-[#221216]">
                            {catLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[#5A3E46]">{f.note}</p>
                      </div>
                    );
                  }

                  return (
                    <CardSpotlight key={f.id} selected={isSelected}>
                      <button
                        ref={(el) => {
                          cardRefs.current[f.id] = el;
                        }}
                        type="button"
                        onClick={() => onSelectFinding(f.id)}
                        aria-pressed={isSelected}
                        className="w-full px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#713B4B] rounded-xl cursor-pointer"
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
                            <span className="text-xs font-semibold text-[#221216]">
                              {catLabel}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-[#713B4B]">
                            [{f.start}..{f.end}]
                          </span>
                        </div>

                        <p className="mt-2 font-mono text-xs text-[#221216] bg-[#F7EEE5]/50 border border-[#DDAEAD]/60 rounded-lg px-3 py-1.5 inline-block max-w-full break-words">
                          &ldquo;{f.quote}&rdquo;
                        </p>

                        <p className="mt-1.5 text-xs text-[#5A3E46]">{f.note}</p>
                      </button>
                    </CardSpotlight>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
