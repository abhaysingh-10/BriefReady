import { useState } from "react";
import {
  analyzeWithFallback,
  buildBrief,
  buildChecklist,
  buildProjectSummary,
  buildQuestions,
  DEFAULT_QUESTIONS_GREETING,
  getQuestionsGreeting,
  type AnalyzeResult,
  type BriefField,
  type ChecklistItem,
} from "@/engine/index";
import { InputView } from "@/components/InputView";
import { ResultsView } from "@/components/ResultsView";
import type { EditableQuestion } from "@/components/QuestionsTab";

export function App() {
  const [view, setView] = useState<"input" | "results">("input");
  const [inputText, setInputText] = useState("");
  const [wasTruncated, setWasTruncated] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [summaryText, setSummaryText] = useState("");
  const [initialSummaryText, setInitialSummaryText] = useState("");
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

  const handleRunReview = async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setAnalysisError(null);
    try {
      const res = await analyzeWithFallback(inputText);
      const nextSummary = (
        res.summary ?? buildProjectSummary(res.findings)
      ).text;
      setAnalysis(res);
      setSummaryText(nextSummary);
      setInitialSummaryText(nextSummary);
      setBriefFields(buildBrief(res.findings));
      setChecklistItems(buildChecklist(res.findings));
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
    setInputText("");
    setWasTruncated(false);
    setAnalysis(null);
    setSummaryText("");
    setInitialSummaryText("");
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
    setSummaryText(nextText);
  };

  const handleUpdateBriefField = (key: BriefField["key"], nextValue: string) => {
    setHasUnsavedEdits(true);
    setBriefFields((prev) =>
      prev.map((f) => (f.key === key ? { ...f, value: nextValue } : f))
    );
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
        initialSummaryText={initialSummaryText}
        briefFields={briefFields}
        checklistItems={checklistItems}
        questionsGreeting={questionsGreeting}
        questions={questions}
        onUpdateSummaryText={handleUpdateSummaryText}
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
