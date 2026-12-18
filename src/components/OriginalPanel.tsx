import { useEffect, useMemo, useRef, useState } from "react";
import {
  isPresentFinding,
  type Category,
  type Finding,
  type Label,
} from "@/engine/types";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "@/lib/useReducedMotion";
import type { FindingSelection } from "./FindingsTab";
import { CATEGORY_DISPLAY_NAMES, STATUS_CONFIG } from "./statusStyles";

type HighlightSpan = {
  start: number;
  end: number;
  quote: string;
  findingId: string;
  quoteIndex?: 0 | 1;
  label: Label;
  category: Category;
  note: string;
  priority: number;
};

type Segment =
  | { kind: "text"; key: string; text: string }
  | { kind: "finding"; key: string; span: HighlightSpan };

type OriginalPanelProps = {
  text: string;
  findings: Finding[];
  selection: FindingSelection | null;
  scrollTrigger: number;
  onSelectFinding: (selection: FindingSelection) => void;
};

const LABEL_PRIORITY: Record<Label, number> = {
  missing: 0,
  confirmed: 1,
  unclear: 2,
  check: 3,
  conflict: 4,
};

/**
 * Builds alternating plain-text and highlight segments from verified spans.
 * Conflict and Check spans take visual precedence over overlapping single-finding spans.
 * Rendered via React text/element nodes only (never dangerouslySetInnerHTML).
 */
function buildHighlightSegments(text: string, findings: Finding[]): Segment[] {
  const rawSpans: HighlightSpan[] = [];

  for (const f of findings) {
    if (f.label === "missing") continue;

    if (isPresentFinding(f)) {
      if (f.quotes && f.quotes.length > 0) {
        f.quotes.forEach((q, idx) => {
          rawSpans.push({
            start: q.span.start,
            end: q.span.end,
            quote: q.text,
            findingId: f.id,
            quoteIndex: idx as 0 | 1,
            label: f.label,
            category: f.category,
            note: f.note,
            priority: LABEL_PRIORITY[f.label],
          });
        });
      } else {
        rawSpans.push({
          start: f.start,
          end: f.end,
          quote: f.quote,
          findingId: f.id,
          label: f.label,
          category: f.category,
          note: f.note,
          priority: LABEL_PRIORITY[f.label],
        });
      }
      continue;
    }

    f.quotes.forEach((q, idx) => {
      rawSpans.push({
        start: q.span.start,
        end: q.span.end,
        quote: q.text,
        findingId: f.id,
        quoteIndex: idx as 0 | 1,
        label: f.label,
        category: f.category,
        note: f.reason,
        priority: LABEL_PRIORITY[f.label],
      });
    });
  }

  // Keep highest-priority non-overlapping spans (Conflict/Check > Unclear > Confirmed)
  const sortedByPriority = [...rawSpans].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return a.start - b.start;
  });

  const kept: HighlightSpan[] = [];
  for (const cand of sortedByPriority) {
    if (cand.start < 0 || cand.end > text.length || cand.start >= cand.end) {
      continue;
    }
    const overlaps = kept.some((k) => cand.start < k.end && k.start < cand.end);
    if (!overlaps) {
      kept.push(cand);
    }
  }

  kept.sort((a, b) => a.start - b.start);

  const segments: Segment[] = [];
  let cursor = 0;

  for (const span of kept) {
    if (span.start > cursor) {
      segments.push({
        kind: "text",
        key: `txt-${cursor}-${span.start}`,
        text: text.slice(cursor, span.start),
      });
    }
    segments.push({
      kind: "finding",
      key: `mark-${span.findingId}-${span.quoteIndex ?? 0}-${span.start}`,
      span,
    });
    cursor = span.end;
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
  selection,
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
    if (!selection?.findingId || scrollTrigger === 0) return;
    const targetKey = `${selection.findingId}:${selection.quoteIndex ?? 0}`;
    const el = markRefs.current[targetKey];
    if (el) {
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "center",
      });
    }
  }, [selection, scrollTrigger, reducedMotion]);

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
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold">
            <span className="text-[#1D472B] border-b-2 border-[#3B6B4A] pb-0.5">
              Confirmed
            </span>
            <span className="text-[#6B4214] border-b-2 border-dashed border-[#A86D28] pb-0.5">
              Unclear
            </span>
            <span className="text-conflict underline decoration-conflict decoration-double decoration-2 underline-offset-4 pb-0.5">
              Conflict
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="original-message-body"
          className="lg:hidden cursor-pointer rounded-lg border border-[#A65F70] bg-white px-3 py-1.5 text-xs font-semibold text-[#713B4B] hover:bg-[#F7EEE5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
        >
          {mobileOpen ? "Hide" : "Show"}
        </button>
      </div>

      <div
        id="original-message-body"
        className={cn(
          "overflow-y-auto px-6 py-6 text-[15px] leading-[2.25] text-[#221216] whitespace-pre-wrap break-words",
          mobileOpen ? "block" : "hidden lg:block"
        )}
      >
        {segments.map((seg) => {
          if (seg.kind === "text") {
            return <span key={seg.key}>{seg.text}</span>;
          }

          const s = seg.span;
          const status = STATUS_CONFIG[s.label];
          const isSelected =
            selection?.findingId === s.findingId &&
            (selection.quoteIndex === undefined ||
              selection.quoteIndex === s.quoteIndex);
          const catLabel = CATEGORY_DISPLAY_NAMES[s.category];
          const refKey = `${s.findingId}:${s.quoteIndex ?? 0}`;

          return (
            <button
              key={seg.key}
              ref={(el) => {
                markRefs.current[refKey] = el;
              }}
              type="button"
              onClick={() =>
                onSelectFinding({
                  findingId: s.findingId,
                  quoteIndex: s.quoteIndex,
                })
              }
              title={`${status.label} - ${catLabel}: ${s.note}`}
              aria-label={`${status.label} ${catLabel}: ${s.quote}. ${s.note}`}
              aria-pressed={isSelected}
              className={cn(
                "inline rounded-xs px-1 py-0 text-left font-normal transition-colors duration-150 ease-out cursor-pointer",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]",
                status.markClass,
                isSelected && "ring-2 ring-[#713B4B] ring-offset-1"
              )}
            >
              {s.quote}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
