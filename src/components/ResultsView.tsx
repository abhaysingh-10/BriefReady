import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BackToTopButton } from "@/components/BackToTopButton";
import { BrandLogo } from "@/components/BrandLogo";
import { AnimatedTabs, type TabItem } from "@/components/ui/animated-tabs";
import type {
  AnalyzeResult,
  BriefField,
  BriefFieldKey,
  ChecklistItem,
} from "@/engine/types";
import type { SummaryOrigin, SummaryStatus } from "@/hooks/useSummary";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { BriefSummaryPanel } from "./BriefSummaryPanel";
import { BriefTab } from "./BriefTab";
import { ChecklistTab } from "./ChecklistTab";
import { FindingsTab, type FindingSelection } from "./FindingsTab";
import { LanguageNotice } from "./LanguageNotice";
import { OriginalPanel } from "./OriginalPanel";
import { QuestionsTab, type EditableQuestion } from "./QuestionsTab";

export type ResultTabId = "findings" | "brief" | "checklist" | "questions";

type ResultsViewProps = {
  text: string;
  analysis: AnalyzeResult;
  summaryText: string;
  summaryStatus: SummaryStatus;
  summaryOrigin: SummaryOrigin;
  hasPendingBriefChanges: boolean;
  briefFields: BriefField[];
  editedBriefKeys: ReadonlySet<BriefFieldKey>;
  checklistItems: ChecklistItem[];
  questions: EditableQuestion[];
  onUpdateSummaryText: (nextText: string) => void;
  onRegenerateSummary: () => void;
  onUpdateBriefField: (key: BriefField["key"], value: string) => void;
  onToggleChecklistItem: (id: string) => void;
  onUpdateChecklistItemText: (id: string, text: string) => void;
  onAddChecklistItem: (text: string) => void;
  onDeleteChecklistItem: (id: string) => void;
  onUpdateQuestionText: (id: string, text: string) => void;
  onRemoveQuestion: (id: string) => void;
  onEditRequest: () => void;
  onStartOver: () => void;
};

export function ResultsView({
  text,
  analysis,
  summaryText,
  summaryStatus,
  summaryOrigin,
  hasPendingBriefChanges,
  briefFields,
  editedBriefKeys,
  checklistItems,
  questions,
  onUpdateSummaryText,
  onRegenerateSummary,
  onUpdateBriefField,
  onToggleChecklistItem,
  onUpdateChecklistItemText,
  onAddChecklistItem,
  onDeleteChecklistItem,
  onUpdateQuestionText,
  onRemoveQuestion,
  onEditRequest,
  onStartOver,
}: ResultsViewProps) {
  const [activeTab, setActiveTab] = useState<ResultTabId>("findings");
  const [selection, setSelection] = useState<FindingSelection | null>(null);
  const [originalScrollTrigger, setOriginalScrollTrigger] = useState(0);
  const [cardScrollTrigger, setCardScrollTrigger] = useState(0);
  const [focusedQuestionFindingId, setFocusedQuestionFindingId] = useState<string | null>(null);
  const [questionScrollTrigger, setQuestionScrollTrigger] = useState(0);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useReducedMotion();
  const isBriefTab = activeTab === "brief";
  const containerWidthClass = isBriefTab ? "max-w-[88rem]" : "max-w-6xl";
  const containerTransitionClass = reducedMotion
    ? ""
    : "transition-[max-width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]";

  useEffect(() => {
    if (analysis.guard.dropped.length > 0) {
      console.warn(
        "Evidence Guard dropped unverified findings:",
        analysis.guard.dropped
      );
    }
  }, [analysis.guard.dropped]);

  useEffect(() => {
    if (!selection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelection(null);
        lastTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selection]);

  const captureFocusTrigger = () => {
    if (document.activeElement instanceof HTMLElement) {
      lastTriggerRef.current = document.activeElement;
    }
  };

  const handleSelectFromOriginal = (next: FindingSelection) => {
    captureFocusTrigger();
    setSelection(next);
    setActiveTab("findings");
    setCardScrollTrigger((c) => c + 1);
  };

  const handleSelectFromFindings = (next: FindingSelection) => {
    captureFocusTrigger();
    setSelection(next);
    setOriginalScrollTrigger((c) => c + 1);
  };

  const handleJumpToQuestion = (findingId: string) => {
    captureFocusTrigger();
    setFocusedQuestionFindingId(findingId);
    setQuestionScrollTrigger((c) => c + 1);
    setActiveTab("questions");
  };

  const tabs: TabItem<ResultTabId>[] = [
    { id: "findings", label: "Findings", badge: analysis.findings.length },
    { id: "brief", label: "Brief" },
    { id: "checklist", label: "Checklist", badge: checklistItems.length },
    { id: "questions", label: "Questions", badge: questions.length },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFFFF] text-[#221216] overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-[#DDAEAD]/60 bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div
          className={`mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8 ${containerWidthClass} ${containerTransitionClass}`}
        >
          <button
            type="button"
            onClick={onEditRequest}
            aria-label="BriefReady — go to home page"
            className="shrink-0 inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-[#713B4B] select-none cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] hover:opacity-85 transition-opacity"
          >
            <BrandLogo />
            <span>BriefReady</span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            {selection && (
              <button
                type="button"
                onClick={() => setSelection(null)}
                className="whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold text-[#5A3E46] hover:text-[#713B4B] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
              >
                Clear selection
              </button>
            )}

            <button
              type="button"
              onClick={onEditRequest}
              className="whitespace-nowrap rounded-lg border border-[#A65F70] bg-white px-3.5 py-2 text-xs font-semibold text-[#713B4B] hover:bg-[#F7EEE5] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
            >
              Edit request
            </button>

            <button
              type="button"
              onClick={onStartOver}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold text-[#5A3E46] hover:text-[#713B4B] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
            >
              Start over
            </button>
          </div>
        </div>
      </header>

      <main
        className={`mx-auto w-full flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 space-y-6 ${containerWidthClass} ${containerTransitionClass}`}
      >
        {analysis.languageNotice && <LanguageNotice />}

        <div
          className={`grid gap-6 lg:items-start ${
            isBriefTab
              ? "lg:grid-cols-[minmax(0,4.5fr)_minmax(0,7.5fr)]"
              : "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
          } ${
            reducedMotion
              ? ""
              : "lg:transition-[grid-template-columns] lg:duration-700 lg:ease-[cubic-bezier(0.22,1,0.36,1)]"
          }`}
        >
          <div className="min-w-0 relative lg:sticky lg:top-[5.25rem]">
            <AnimatePresence mode="popLayout" initial={false}>
              {isBriefTab ? (
                <motion.div
                  key="brief-summary-panel"
                  initial={reducedMotion ? false : { opacity: 0, x: 44, scale: 0.94 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={
                    reducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, x: 36, scale: 0.94 }
                  }
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : { duration: 0.72, ease: [0.22, 1, 0.36, 1] }
                  }
                  style={{ transformOrigin: "left top" }}
                  className="w-full"
                >
                  <BriefSummaryPanel
                    fields={briefFields}
                    findings={analysis.findings}
                    editedKeys={editedBriefKeys}
                    guard={analysis.guard}
                    checklistItems={checklistItems}
                    questions={questions}
                    summaryText={summaryText}
                    summaryStatus={summaryStatus}
                    summaryOrigin={summaryOrigin}
                    hasPendingBriefChanges={hasPendingBriefChanges}
                    onUpdateSummaryText={onUpdateSummaryText}
                    onRegenerateSummary={onRegenerateSummary}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="original-message-panel"
                  initial={reducedMotion ? false : { opacity: 0, x: -40, scale: 0.92 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={
                    reducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, x: -52, scale: 0.88 }
                  }
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : { duration: 0.64, ease: [0.4, 0, 0.2, 1] }
                  }
                  style={{ transformOrigin: "left center" }}
                  className="w-full"
                >
                  <OriginalPanel
                    text={text}
                    findings={analysis.findings}
                    selection={selection}
                    scrollTrigger={originalScrollTrigger}
                    onSelectFinding={handleSelectFromOriginal}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <section className="space-y-5 min-w-0">
            <AnimatedTabs
              tabs={tabs}
              activeTab={activeTab}
              onChange={setActiveTab}
            />

            <div
              role="tabpanel"
              id={`tabpanel-${activeTab}`}
              aria-labelledby={`tab-${activeTab}`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {activeTab === "findings" && (
                  <motion.div
                    key="findings"
                    initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.4, ease: "easeOut" }
                    }
                  >
                    <FindingsTab
                      findings={analysis.findings}
                      noDetailsFound={analysis.noDetailsFound}
                      selection={selection}
                      scrollTrigger={cardScrollTrigger}
                      onSelectFinding={handleSelectFromFindings}
                      onJumpToQuestion={handleJumpToQuestion}
                    />
                  </motion.div>
                )}

                {activeTab === "brief" && (
                  <motion.div
                    key="brief"
                    initial={reducedMotion ? false : { opacity: 0, y: 36 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.72, delay: 0.08, ease: [0.22, 1, 0.36, 1] }
                    }
                  >
                    <BriefTab
                      fields={briefFields}
                      findings={analysis.findings}
                      editedKeys={editedBriefKeys}
                      onUpdateField={onUpdateBriefField}
                    />
                  </motion.div>
                )}

                {activeTab === "checklist" && (
                  <motion.div
                    key="checklist"
                    initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.4, ease: "easeOut" }
                    }
                  >
                    <ChecklistTab
                      items={checklistItems}
                      onToggleItem={onToggleChecklistItem}
                      onUpdateItemText={onUpdateChecklistItemText}
                      onAddItem={onAddChecklistItem}
                      onDeleteItem={onDeleteChecklistItem}
                    />
                  </motion.div>
                )}

                {activeTab === "questions" && (
                  <motion.div
                    key="questions"
                    initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.4, ease: "easeOut" }
                    }
                  >
                    <QuestionsTab
                      questions={questions}
                      findings={analysis.findings}
                      focusedFindingId={focusedQuestionFindingId}
                      focusTrigger={questionScrollTrigger}
                      onUpdateText={onUpdateQuestionText}
                      onRemoveQuestion={onRemoveQuestion}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>
        </div>
      </main>
      <BackToTopButton />
    </div>
  );
}
