import { formatQuestionsForCopy } from "@/engine/generators";
import type { Question } from "@/engine/types";
import { cn } from "@/lib/utils";
import { CATEGORY_DISPLAY_NAMES, STATUS_CONFIG } from "./statusStyles";
import { CopyButton } from "./CopyButton";

export type EditableQuestion = Question & {
  selected: boolean;
};

type QuestionsTabProps = {
  greeting: string;
  onGreetingChange: (next: string) => void;
  questions: EditableQuestion[];
  onToggleSelect: (id: string) => void;
  onUpdateText: (id: string, text: string) => void;
  onRemoveQuestion: (id: string) => void;
};

const PRIORITY_GROUPS: {
  key: Question["priority"];
  heading: string;
  description: string;
}[] = [
  {
    key: "first",
    heading: "Ask first",
    description: "Core scope, timeline, and budget blockers",
  },
  {
    key: "next",
    heading: "Ask next",
    description: "Content, design references, stack, and sign-off",
  },
  {
    key: "later",
    heading: "Can wait",
    description: "Revision terms and secondary details",
  },
];

export function QuestionsTab({
  greeting,
  onGreetingChange,
  questions,
  onToggleSelect,
  onUpdateText,
  onRemoveQuestion,
}: QuestionsTabProps) {
  const selectedQuestions = questions.filter((q) => q.selected);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#5A3E46]">
          {selectedQuestions.length} of {questions.length} selected to copy. Edit wording or uncheck any item.
        </p>
        <CopyButton
          label="Copy questions"
          disabled={selectedQuestions.length === 0}
          getText={() => formatQuestionsForCopy(selectedQuestions, greeting)}
        />
      </div>

      <div className="space-y-2 rounded-xl border border-[#DDAEAD] bg-white p-4">
        <label
          htmlFor="questions-greeting"
          className="block text-xs font-semibold text-[#5A3E46]"
        >
          Opening greeting
        </label>
        <textarea
          id="questions-greeting"
          rows={2}
          value={greeting}
          onChange={(e) => onGreetingChange(e.target.value)}
          className="w-full rounded-lg border border-[#DDAEAD]/70 bg-[#F7EEE5]/35 px-3.5 py-2 text-sm text-[#221216] focus:border-[#713B4B] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]/20"
        />
      </div>

      {questions.length === 0 ? (
        <p className="rounded-xl border border-[#DDAEAD] bg-white px-4 py-8 text-center text-xs text-[#5A3E46]">
          No open questions left; all required project decisions were confirmed.
        </p>
      ) : (
        <div className="space-y-6">
          {PRIORITY_GROUPS.map((group) => {
            const groupItems = questions.filter((q) => q.priority === group.key);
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
                  {groupItems.map((q) => (
                    <div
                      key={q.id}
                      className={cn(
                        "rounded-xl border bg-white p-3.5 transition-opacity",
                        q.selected
                          ? "border-[#DDAEAD]"
                          : "border-[#DDAEAD]/50 opacity-60"
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={q.selected}
                          onChange={() => onToggleSelect(q.id)}
                          aria-label={`Include ${CATEGORY_DISPLAY_NAMES[q.category]} question`}
                          className="mt-1.5 h-4 w-4 shrink-0 rounded border-[#A65F70] accent-[#713B4B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                        />

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-[#713B4B]">
                                {CATEGORY_DISPLAY_NAMES[q.category]}
                              </span>
                              {q.kind && (
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                                    STATUS_CONFIG[q.kind === "conflict" ? "unclear" : q.kind].pillClass
                                  )}
                                >
                                  {STATUS_CONFIG[q.kind === "conflict" ? "unclear" : q.kind].label}
                                </span>
                              )}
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
                            rows={2}
                            value={q.text}
                            aria-label={`${CATEGORY_DISPLAY_NAMES[q.category]} question text`}
                            onChange={(e) => onUpdateText(q.id, e.target.value)}
                            className="w-full rounded-lg border border-[#DDAEAD]/70 bg-[#F7EEE5]/35 px-3 py-2 text-sm text-[#221216] focus:border-[#713B4B] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]/20"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
