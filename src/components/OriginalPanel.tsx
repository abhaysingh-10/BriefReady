import { useEffect, useMemo, useRef, useState } from "react";
import type { Finding, PresentFinding } from "@/engine/types";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { CATEGORY_DISPLAY_NAMES, STATUS_CONFIG } from "./statusStyles";

type Segment =
  | { kind: "text"; key: string; text: string }
  | { kind: "finding"; key: string; finding: PresentFinding };

type OriginalPanelProps = {
  text: string;
  findings: Finding[];
  selectedFindingId: string | null;
  scrollTrigger: number;
  onSelectFinding: (id: string) => void;
};

/**
 * Builds alternating plain-text and finding segments strictly from non-overlapping
 * [start, end) spans. Rendered via React text/element nodes only (never dangerouslySetInnerHTML).
 */
function buildHighlightSegments(text: string, findings: Finding[]): Segment[] {
  const present = findings
    .filter((f): f is PresentFinding => f.label !== "missing")
    .sort((a, b) => a.start - b.start);

  const segments: Segment[] = [];
  let cursor = 0;

  for (const f of present) {
    if (f.start < cursor || f.start < 0 || f.end > text.length || f.start >= f.end) {
      continue;
    }
    if (f.start > cursor) {
      segments.push({
        kind: "text",
        key: `txt-${cursor}-${f.start}`,
        text: text.slice(cursor, f.start),
      });
    }
    segments.push({
      kind: "finding",
      key: `mark-${f.id}`,
      finding: f,
    });
    cursor = f.end;
  }

  if (cursor < text.length) {
    segments.push({
      kind: "text",
      key: `txt-${cursor}-${text.length}`,
      text: text.slice(cursor),
    });
  }

  return segments;
}

export function OriginalPanel({
  text,
  findings,
  selectedFindingId,
  scrollTrigger,
  onSelectFinding,
}: OriginalPanelProps) {
  const [mobileOpen, setMobileOpen] = useState(true);
  const reducedMotion = useReducedMotion();
  const markRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const segments = useMemo(
    () => buildHighlightSegments(text, findings),
    [text, findings]
  );

  useEffect(() => {
    if (!selectedFindingId || scrollTrigger === 0) return;
    const el = markRefs.current[selectedFindingId];
    if (el) {
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "center",
      });
    }
  }, [selectedFindingId, scrollTrigger, reducedMotion]);

  return (
    <aside
      aria-label="Original client message"
      className="rounded-2xl border border-[#DDAEAD] bg-white flex flex-col lg:sticky lg:top-[5.25rem] lg:max-h-[calc(100vh-6.75rem)]"
    >
      <div className="flex items-center justify-between border-b border-[#DDAEAD]/60 bg-[#F7EEE5]/55 px-6 py-4 rounded-t-2xl">
        <div className="space-y-1.5">
          <h2 className="font-display text-lg font-bold text-[#221216]">
            Original message
          </h2>
          <div className="flex items-center gap-5 text-[11px] font-semibold">
            <span className="text-[#1D472B] border-b-2 border-[#3B6B4A] pb-0.5">
              Confirmed
            </span>
            <span className="text-[#6B4214] border-b-2 border-[#A86D28] pb-0.5">
              Unclear
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="lg:hidden rounded-lg border border-[#A65F70] bg-white px-3 py-1.5 text-xs font-semibold text-[#713B4B] hover:bg-[#F7EEE5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
        >
          {mobileOpen ? "Hide" : "Show"}
        </button>
      </div>

      <div
        className={cn(
          "overflow-y-auto px-6 py-6 text-[15px] leading-[2.25] text-[#221216] whitespace-pre-wrap break-words",
          mobileOpen ? "block" : "hidden lg:block"
        )}
      >
        {segments.map((seg) => {
          if (seg.kind === "text") {
            return <span key={seg.key}>{seg.text}</span>;
          }

          const f = seg.finding;
          const status = STATUS_CONFIG[f.label];
          const isSelected = f.id === selectedFindingId;
          const catLabel = CATEGORY_DISPLAY_NAMES[f.category];

          return (
            <button
              key={seg.key}
              ref={(el) => {
                markRefs.current[f.id] = el;
              }}
              type="button"
              onClick={() => onSelectFinding(f.id)}
              title={`${status.label} - ${catLabel}: ${f.note}`}
              aria-label={`${status.label} ${catLabel}: ${f.quote}. ${f.note}`}
              aria-pressed={isSelected}
              className={cn(
                "inline rounded-xs px-1 py-0 text-left font-normal transition-colors duration-150 ease-out cursor-pointer",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]",
                status.markClass,
                isSelected && "ring-2 ring-[#713B4B] ring-offset-1"
              )}
            >
              {f.quote}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
