import { useEffect, useRef } from "react";
import type { Finding, Question } from "@/engine/types";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { cn } from "@/lib/utils";
import { CATEGORY_DISPLAY_NAMES, STATUS_CONFIG } from "./statusStyles";
import { CopyButton } from "./CopyButton";

export type EditableQuestion = Question & {
  selected: boolean;
};

type QuestionsTabProps = {
  questions: EditableQuestion[];
  findings?: Finding[];
  focusedFindingId?: string | null;
  focusTrigger?: number;
  onUpdateText: (id: string, text: string) => void;
  onRemoveQuestion: (id: string) => void;
};

type StatusGroupKey = "unclear" | "missing";

const STATUS_GROUPS: {
  key: StatusGroupKey;
  heading: string;
  description: string;
}[] = [
  {
    key: "unclear",
    heading: "Unclear",
    description: "Stated details that are vague, hedged, or conflicting",
  },
  {
    key: "missing",
    heading: "Missing",
    description: "Required project details not yet stated",
  },
];

function getQuestionGroup(
  q: Question,
  missingIds: ReadonlySet<string>
): StatusGroupKey {
  if (missingIds.has(q.triggeredBy)) return "missing";
  if (missingIds.size === 0 && q.triggeredBy.startsWith("m-")) return "missing";
  return "unclear";
}

function formatGroupedQuestionsForCopy(
  questions: Question[],
  missingIds: ReadonlySet<string>
): string {
  const sections: string[] = [];
  let num = 1;
  for (const g of STATUS_GROUPS) {
    const items = questions.filter((q) => getQuestionGroup(q, missingIds) === g.key);
    if (items.length === 0) continue;
    const lines = items.map((q) => `${num++}. ${q.text}`);
    sections.push(`${g.heading}:\n${lines.join("\n")}`);
  }
  return sections.join("\n\n");
}

export function QuestionsTab({
  questions,
  findings = [],
  focusedFindingId,
  focusTrigger = 0,
  onUpdateText,
  onRemoveQuestion,
}: QuestionsTabProps) {
  const reducedMotion = useReducedMotion();
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const missingIds = new Set<string>(
    findings.filter((f) => f.label === "missing").map((f) => f.id)
  );

  useEffect(() => {
    if (!focusedFindingId || focusTrigger === 0) return;
    const el = cardRefs.current[focusedFindingId];
    if (el) {
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "center",
      });
    }
    const ta = textareaRefs.current[focusedFindingId];
    if (ta) {
      ta.focus({ preventScroll: true });
    }
  }, [focusedFindingId, focusTrigger, reducedMotion]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#5A3E46]">
          {questions.length} {questions.length === 1 ? "question" : "questions"} ready to copy. Edit wording or remove any item.
        </p>
        <CopyButton
          label="Copy questions"
          disabled={questions.length === 0}
          getText={() => formatGroupedQuestionsForCopy(questions, missingIds)}
        />
      </div>

      {questions.length === 0 ? (
        <p className="rounded-xl border border-[#DDAEAD] bg-white px-4 py-8 text-center text-xs text-[#5A3E46]">
          No open questions left; all required project decisions were confirmed.
        </p>
      ) : (
        <div className="space-y-6">
          {STATUS_GROUPS.map((group) => {
            const groupItems = questions.filter(
              (q) => getQuestionGroup(q, missingIds) === group.key
            );
            if (groupItems.length === 0) return null;

            return (
              <section key={group.key} className="space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[#713B4B]">
                    {group.heading} ({groupItems.length})
                  </h3>
                  <span className="text-xs text-[#5A3E46]">
                    {group.description}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {groupItems.map((q) => {
                    const isFocused = Boolean(
                      focusedFindingId && q.triggeredBy === focusedFindingId
                    );
                    const badgeKey =
                      q.kind === "check" ? "check" : group.key;
                    return (
                    <div
                      key={q.id}
                      ref={(el) => {
                        cardRefs.current[q.triggeredBy] = el;
                      }}
                      aria-current={isFocused ? "true" : undefined}
                      className={cn(
                        "rounded-xl border bg-white p-3.5 transition-all",
                        isFocused
                          ? "border-[#713B4B] bg-[#F7EEE5]/45 ring-2 ring-[#713B4B]/25"
                          : "border-[#DDAEAD]"
                      )}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold",
                                STATUS_CONFIG[badgeKey].pillClass
                              )}
                            >
                              {STATUS_CONFIG[badgeKey].label}
                            </span>
                            <span className="text-xs font-semibold text-[#221216]">
                              {CATEGORY_DISPLAY_NAMES[q.category]}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveQuestion(q.id)}
                            aria-label={`Remove ${CATEGORY_DISPLAY_NAMES[q.category]} question`}
                            className="rounded px-2 py-0.5 text-xs font-semibold text-[#713B4B] hover:bg-[#F7EEE5] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                          >
                            Remove
                          </button>
                        </div>

                        <textarea
                          ref={(el) => {
                            textareaRefs.current[q.triggeredBy] = el;
                          }}
                          rows={2}
                          value={q.text}
                          aria-label={`${CATEGORY_DISPLAY_NAMES[q.category]} question text`}
                          onChange={(e) => onUpdateText(q.id, e.target.value)}
                          className="w-full rounded-lg border border-[#DDAEAD]/70 bg-[#F7EEE5]/35 px-3 py-2 text-sm text-[#221216] focus:border-[#713B4B] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]/20"
                        />
                      </div>
                    </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
