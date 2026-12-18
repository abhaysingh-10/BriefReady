export { analyze } from "./analyze";
export { buildAnalyzeResultFromAi } from "./aiAdapter";
export { analyzeWithFallback, generateSummaryWithFallback, buildTemplateSummary } from "./aiClient";
export {
  buildBriefFallbackSummary,
  buildStructuredBriefFields,
  computeBriefSignature,
  computeRemovedBriefItems,
  isPlaceholderBriefValue,
  updateBriefFieldValue,
  validateAiSummaryResponse,
  type BriefFieldStatus,
  type StructuredBriefField,
  type StructuredSummaryPayload,
} from "./briefSummary";
export { isConflictOrCheckFinding, isContradictionFinding, isPresentFinding } from "./types";
export {
  buildBrief,
  buildChecklist,
  buildDynamicChecklist,
  buildQuestions,
  DEFAULT_QUESTIONS_GREETING,
  formatBriefForCopy,
  formatChecklistForCopy,
  formatQuestionsForCopy,
  getQuestionsGreeting,
  type DynamicChecklistOptions,
} from "./generators";
export {
  buildProjectSummary,
  formatConfirmedList,
  formatRoleAwareBudgets,
  verifySummaryTraceability,
} from "./summary";
export { NOTE_TEXTS } from "./lexicons";
export { auditNumericCoverage, findResidualUnmatchedClauses } from "./audit";
export type {
  AnalyzeCounts,
  AnalyzeMeta,
  AnalyzeResult,
  BriefField,
  BriefFieldKey,
  Category,
  ChecklistItem,
  ConflictFinding,
  FallbackReason,
  Finding,
  GuardResult,
  Label,
  MissingFinding,
  NoteId,
  PresentFinding,
  ProjectSummary,
  Question,
  Quote,
  Span,
  SummaryClause,
  UnmatchedClause,
} from "./types";
