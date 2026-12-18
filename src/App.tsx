import { useRef, useState } from "react";
import {
  analyzeWithFallback,
  buildBrief,
  buildDynamicChecklist,
  buildQuestions,
  DEFAULT_QUESTIONS_GREETING,
  getQuestionsGreeting,
  updateBriefFieldValue,
  type AnalyzeResult,
  type BriefField,
  type BriefFieldKey,
  type ChecklistItem,
} from "@/engine/index";
import { InputView } from "@/components/InputView";
import { ResultsView } from "@/components/ResultsView";
import { useSummary } from "@/hooks/useSummary";
import type { EditableQuestion } from "@/components/QuestionsTab";

export function App() {
  const [view, setView] = useState<"input" | "results">("input");
  const [inputText, setInputText] = useState("");
  const [wasTruncated, setWasTruncated] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [briefFields, setBriefFields] = useState<BriefField[]>([]);
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);
  const [questionsGreeting, setQuestionsGreeting] = useState(
    DEFAULT_QUESTIONS_GREETING
  );
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);

  const scrollToTop = () => {
    window.scrollTo({ top: 0 });
  };

  const initialBriefFieldsRef = useRef<BriefField[]>([]);
  const editedChecklistIdsRef = useRef<Set<string>>(new Set());
  const deletedChecklistIdsRef = useRef<Set<string>>(new Set());
  const [editedBriefKeys, setEditedBriefKeys] = useState<Set<BriefFieldKey>>(
    () => new Set()
  );

  const {
    summaryText,
    summaryStatus,
    summaryOrigin,
    hasPendingBriefChanges,
    seedInitialSummary,
    syncWithBrief,
    setManualSummaryText,
    regenerateNow,
    resetSummary,
  } = useSummary();

  const handleRunReview = async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setAnalysisError(null);
    try {
      const res = await analyzeWithFallback(inputText);
      const nextBriefFields = buildBrief(res.findings);
      const emptyEdited = new Set<BriefFieldKey>();

      initialBriefFieldsRef.current = nextBriefFields;
      editedChecklistIdsRef.current = new Set();
      deletedChecklistIdsRef.current = new Set();
      setEditedBriefKeys(emptyEdited);

      setAnalysis(res);
      setBriefFields(nextBriefFields);
      setChecklistItems(
        buildDynamicChecklist(nextBriefFields, {
          findings: res.findings,
          editedBriefKeys: emptyEdited,
        })
      );
      setQuestionsGreeting(getQuestionsGreeting(res.findings));
      setQuestions(
        buildQuestions(res.findings, res.unmatchedClauses).map((q) => ({
          ...q,
          selected: true,
        }))
      );
      setHasUnsavedEdits(false);
      setView("results");
      scrollToTop();

      seedInitialSummary({
        fields: nextBriefFields,
        initialFields: nextBriefFields,
        editedKeys: emptyEdited,
        findings: res.findings,
        supportingContext: inputText,
      });
    } catch {
      setAnalysisError(
        "Could not complete the review right now. Your pasted request is safe below."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleEditRequest = () => {
    setView("input");
    scrollToTop();
  };

  const handleStartOver = () => {
    resetSummary();
    initialBriefFieldsRef.current = [];
    editedChecklistIdsRef.current = new Set();
    deletedChecklistIdsRef.current = new Set();
    setEditedBriefKeys(new Set());
    setInputText("");
    setWasTruncated(false);
    setAnalysis(null);
    setBriefFields([]);
    setChecklistItems([]);
    setQuestionsGreeting(DEFAULT_QUESTIONS_GREETING);
    setQuestions([]);
    setHasUnsavedEdits(false);
    setView("input");
    scrollToTop();
  };

  const handleUpdateSummaryText = (nextText: string) => {
    setHasUnsavedEdits(true);
    setManualSummaryText(nextText);
  };

  const handleRegenerateSummary = () => {
    regenerateNow({
      fields: briefFields,
      initialFields: initialBriefFieldsRef.current,
      editedKeys: editedBriefKeys,
      findings: analysis?.findings,
      supportingContext: inputText,
    });
  };

  const handleUpdateBriefField = (key: BriefField["key"], nextValue: string) => {
    setHasUnsavedEdits(true);
    const nextEditedKeys = new Set(editedBriefKeys);
    nextEditedKeys.add(key);
    setEditedBriefKeys(nextEditedKeys);

    const nextFields = briefFields.map((f) =>
      f.key === key ? updateBriefFieldValue(f, nextValue) : f
    );
    setBriefFields(nextFields);

    // Clear deleted flag for this field if user actively re-populated it in Brief
    deletedChecklistIdsRef.current.delete(`brief-${key}`);
    setChecklistItems((prev) =>
      buildDynamicChecklist(nextFields, {
        findings: analysis?.findings,
        editedBriefKeys: nextEditedKeys,
        previousItems: prev,
        changedBriefKey: key,
        editedChecklistIds: editedChecklistIdsRef.current,
        deletedChecklistIds: deletedChecklistIdsRef.current,
      })
    );

    syncWithBrief({
      fields: nextFields,
      initialFields: initialBriefFieldsRef.current,
      editedKeys: nextEditedKeys,
      findings: analysis?.findings,
      supportingContext: inputText,
    });
  };

  const handleToggleChecklistItem = (id: string) => {
    setHasUnsavedEdits(true);
    setChecklistItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item
      )
    );
  };

  const handleUpdateChecklistItemText = (id: string, text: string) => {
    setHasUnsavedEdits(true);
    editedChecklistIdsRef.current.add(id);
    setChecklistItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text } : item))
    );
  };

  const handleAddChecklistItem = (text: string) => {
    setHasUnsavedEdits(true);
    setChecklistItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        text,
        checked: false,
        isConfirmed: false,
      },
    ]);
  };

  const handleDeleteChecklistItem = (id: string) => {
    setHasUnsavedEdits(true);
    deletedChecklistIdsRef.current.add(id);
    setChecklistItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleQuestionsGreetingChange = (greeting: string) => {
    setHasUnsavedEdits(true);
    setQuestionsGreeting(greeting);
  };

  const handleToggleQuestionSelect = (id: string) => {
    setHasUnsavedEdits(true);
    setQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, selected: !q.selected } : q))
    );
  };

  const handleUpdateQuestionText = (id: string, text: string) => {
    setHasUnsavedEdits(true);
    setQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, text } : q))
    );
  };

  const handleRemoveQuestion = (id: string) => {
    setHasUnsavedEdits(true);
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  if (view === "results" && analysis) {
    return (
      <ResultsView
        text={inputText}
        analysis={analysis}
        summaryText={summaryText}
        summaryStatus={summaryStatus}
        summaryOrigin={summaryOrigin}
        hasPendingBriefChanges={hasPendingBriefChanges}
        briefFields={briefFields}
        editedBriefKeys={editedBriefKeys}
        checklistItems={checklistItems}
        questionsGreeting={questionsGreeting}
        questions={questions}
        onUpdateSummaryText={handleUpdateSummaryText}
        onRegenerateSummary={handleRegenerateSummary}
        onUpdateBriefField={handleUpdateBriefField}
        onToggleChecklistItem={handleToggleChecklistItem}
        onUpdateChecklistItemText={handleUpdateChecklistItemText}
        onAddChecklistItem={handleAddChecklistItem}
        onDeleteChecklistItem={handleDeleteChecklistItem}
        onQuestionsGreetingChange={handleQuestionsGreetingChange}
        onToggleQuestionSelect={handleToggleQuestionSelect}
        onUpdateQuestionText={handleUpdateQuestionText}
        onRemoveQuestion={handleRemoveQuestion}
        onEditRequest={handleEditRequest}
        onStartOver={handleStartOver}
      />
    );
  }

  return (
    <InputView
      text={inputText}
      onTextChange={setInputText}
      onSubmitReview={handleRunReview}
      hasUnsavedEdits={hasUnsavedEdits}
      wasTruncated={wasTruncated}
      onTruncatedChange={setWasTruncated}
      isAnalyzing={isAnalyzing}
      analysisError={analysisError}
      onDismissAnalysisError={() => setAnalysisError(null)}
    />
  );
}

export default App;
