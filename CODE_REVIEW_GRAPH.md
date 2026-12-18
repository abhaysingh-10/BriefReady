# BriefReady — Code Review Graph

> **Purpose:** Fast architectural lookup and blast-radius map for AI agents and human reviewers.  
> Read this file **before** scanning `src/` so you only open the exact modules your task touches.  
> Whenever you add, delete, rename, or change imports/exports in `src/` or `api/`, run `npm run graph:update`. Verify freshness with `npm run graph:check`.

---

## 1. End-to-End Runtime Data Flow

```mermaid
flowchart TD
  Input["InputView.tsx<br/>(raw text, 15..5000 chars, AI toggle)"] -->|"analyzeWithFallback()"| Client["engine/aiClient.ts"]
  Client -->|"AI ON: POST /api/analyze"| Api["api/analyze.ts<br/>(Vercel / Groq server-side GROQ_API_KEY)"]
  Api -->|"RawAiResponse"| Adapter["engine/aiAdapter.ts<br/>(verbatim spans + hedge safety)"]
  Client -->|"AI OFF or fallback"| Analyze["engine/analyze.ts"]

  subgraph Pipeline["Deterministic Analysis Pipeline"]
    Analyze --> Segment["engine/segment.ts<br/>segmentClauses() -> [start, end)"]
    Analyze --> Extract["engine/extractors.ts + lexicons.ts<br/>extractAllCandidates()"]
    Segment --> Classify["engine/classify.ts<br/>negation + hedge + roles + ranges + dedupe"]
    Extract --> Classify
    Classify --> Required["engine/requiredDecisions.ts"]
    Required --> Conflicts["engine/conflicts.ts<br/>C1 / C2 / C3"]
    Conflicts --> Guard["engine/guard.ts<br/>checks every quote"]
  end

  Adapter --> Guard
  Guard -->|"AnalyzeResult (valid, dropped, mode)"| App["App.tsx<br/>(state owner)"]
  App -->|"buildBrief / buildChecklist / buildQuestions"| Gen["engine/generators.ts"]
  Gen --> Results["ResultsView.tsx"]

  Results --> Summary["SummaryBar.tsx (4 tiles + mode + N of M verified)"]
  Results --> Original["OriginalPanel.tsx (dual/single highlights)"]
  Results --> Findings["FindingsTab.tsx (ConflictCard, CheckThisCard, NoteChip)"]
  Results --> Brief["BriefTab.tsx (editable 12-field brief + conflict notes)"]
  Results --> Checklist["ChecklistTab.tsx (editable/checkable)"]
  Results --> Questions["QuestionsTab.tsx (selectable/editable, priority groups)"]
```

---

## 2. Non-Negotiable Code Review Invariants

Every PR / code review must verify these invariants:

1. **Verbatim Evidence Guard (`src/engine/guard.ts`):**
   - Every `PresentFinding` (and future `ConflictFinding`) returned to the UI **must** pass `text.slice(start, end) === quote` with integer bounds `0 <= start < end <= text.length` and non-empty `quote`.
   - Unverified findings (whether from offline rules or future `/api/analyze` AI) must be dropped into `guard.dropped`, never rendered as Confirmed/Unclear.
2. **No Silent Assumptions (`src/engine/generators.ts` & `classify.ts`):**
   - `buildBrief()` may populate `BriefField.value` **only** from `Confirmed` findings. Unresolved/conflicted fields must remain `"To be confirmed"` (with optional UI-only `unclearHints` excluded from `formatBriefForCopy()`).
   - Hedged quantities/features/dates and relative timeframes must never become `Confirmed`.
   - Negated features/deliverables flip to `Confirmed` `exclusion` (never `Confirmed` wanted feature).
3. **Zero Overlap in `OriginalPanel` (`src/engine/classify.ts` & `OriginalPanel.tsx`):**
   - `resolveOverlaps()` guarantees strictly non-overlapping `[start, end)` spans sorted ascending so `buildHighlightSegments()` renders every finding without skipping spans.
4. **Zero Client-Side Secrets (`Round3.md` Rule):**
   - Any LLM/AI API keys belong strictly in server environment variables inside `api/` (never `VITE_*`, never `localStorage`, never browser bundles).

---

## 3. Change-Impact Matrix ("If You Touch X, Review & Test Y")

| If you modify... | Downstream modules to inspect | Verification required |
| :--- | :--- | :--- |
| `src/engine/types.ts` | `guard.ts`, `classify.ts`, `requiredDecisions.ts`, `generators.ts`, `FindingsTab.tsx`, `OriginalPanel.tsx`, `SummaryBar.tsx`, `setup.test.ts` | `npm test`, `npm run build`, `npm run graph:update` |
| `src/engine/segment.ts` or `lexicons.ts` | `extractors.ts`, `classify.ts`, `samples.ts` | `npm test`, `npm run test:report` |
| `src/engine/extractors.ts` or `classify.ts` | `analyze.ts`, `requiredDecisions.ts`, `engine.test.ts`, `samples.ts` | `npm test`, `npm run test:report` (watch `Expectation accuracy` & `Hedged false-Confirmed`) |
| `src/engine/guard.ts` | `analyze.ts`, `SummaryBar.tsx`, `guard.test.ts`, `report.ts` | `npm test`, `npm run test:report` |
| `src/engine/generators.ts` | `App.tsx`, `BriefTab.tsx`, `ChecklistTab.tsx`, `QuestionsTab.tsx`, `generators.test.ts` | `npm test`, `npm run test:report` |
| `src/components/*` or `src/App.tsx` | `ResultsView.tsx` prop contracts, `statusStyles.ts`, mobile/responsive & keyboard focus rings | `npm run build`, manual/UI check |
| `api/analyze.ts` & `src/engine/aiAdapter.ts` | `aiClient.ts`, `guard.ts`, `SummaryBar.tsx`, `.env.example`, `aiAdapter.test.ts` | `npm test`, `npm run build`, check zero `VITE_` secrets |

---

## 4. Machine-Readable & Auto-Updated Graph

- **JSON index:** [`code-review-graph.json`](code-review-graph.json) (compact module list, exports, internal/external imports, reverse `importedBy` edges).
- **Regenerate:** `npm run graph:update`
- **Verify freshness:** `npm run graph:check`

<!-- GRAPH:START -->
<!-- Auto-generated by scripts/update-review-graph.ts (63 modules). Do not edit manually. -->

### Live Module Dependency Graph

```mermaid
flowchart LR
  subgraph App_Entry[App Entry]
    src_App_tsx["App.tsx"]
    src_config_ts["config.ts"]
    src_hooks_useCopy_ts["hooks/useCopy.ts"]
    src_hooks_useSummary_ts["hooks/useSummary.ts"]
    src_main_tsx["main.tsx"]
  end
  subgraph UI_Components[UI Components]
    src_components_BrandLogo_tsx["components/BrandLogo.tsx"]
    src_components_BriefTab_tsx["components/BriefTab.tsx"]
    src_components_ChecklistTab_tsx["components/ChecklistTab.tsx"]
    src_components_CheckThisCard_tsx["components/CheckThisCard.tsx"]
    src_components_ConflictCard_tsx["components/ConflictCard.tsx"]
    src_components_CopyButton_tsx["components/CopyButton.tsx"]
    src_components_ErrorBoundary_tsx["components/ErrorBoundary.tsx"]
    src_components_FindingsTab_tsx["components/FindingsTab.tsx"]
    src_components_InputView_tsx["components/InputView.tsx"]
    src_components_LanguageNotice_tsx["components/LanguageNotice.tsx"]
    src_components_NoteChip_tsx["components/NoteChip.tsx"]
    src_components_OriginalPanel_tsx["components/OriginalPanel.tsx"]
    src_components_ProjectSummaryCard_tsx["components/ProjectSummaryCard.tsx"]
    src_components_QuestionsTab_tsx["components/QuestionsTab.tsx"]
    src_components_QuotePair_tsx["components/QuotePair.tsx"]
    src_components_ResultsView_tsx["components/ResultsView.tsx"]
    src_components_statusStyles_ts["components/statusStyles.ts"]
    src_components_SummaryBar_tsx["components/SummaryBar.tsx"]
    src_components_ui_animated_tabs_tsx["components/ui/animated-tabs.tsx"]
    src_components_ui_card_spotlight_tsx["components/ui/card-spotlight.tsx"]
    src_components_ui_text_generate_effect_tsx["components/ui/text-generate-effect.tsx"]
  end
  subgraph Analysis_Engine[Analysis Engine]
    src_engine_aiAdapter_ts["engine/aiAdapter.ts"]
    src_engine_aiClient_ts["engine/aiClient.ts"]
    src_engine_analyze_ts["engine/analyze.ts"]
    src_engine_briefSummary_ts["engine/briefSummary.ts"]
    src_engine_classify_ts["engine/classify.ts"]
    src_engine_conflicts_ts["engine/conflicts.ts"]
    src_engine_extractors_ts["engine/extractors.ts"]
    src_engine_generators_ts["engine/generators.ts"]
    src_engine_guard_ts["engine/guard.ts"]
    src_engine_index_ts["engine/index.ts"]
    src_engine_language_ts["engine/language.ts"]
    src_engine_lexicons_ts["engine/lexicons.ts"]
    src_engine_numbers_ts["engine/numbers.ts"]
    src_engine_requiredDecisions_ts["engine/requiredDecisions.ts"]
    src_engine_samples_ts["engine/samples.ts"]
    src_engine_segment_ts["engine/segment.ts"]
    src_engine_summary_ts["engine/summary.ts"]
    src_engine_types_ts["engine/types.ts"]
  end
  subgraph Utilities_&_API[Utilities & API]
    api_analyze_ts["api/analyze.ts"]
    api_summarize_ts["api/summarize.ts"]
    src_lib_useReducedMotion_ts["lib/useReducedMotion.ts"]
    src_lib_utils_ts["lib/utils.ts"]
  end
  src_App_tsx --> src_components_InputView_tsx
  src_App_tsx --> src_components_QuestionsTab_tsx
  src_App_tsx --> src_components_ResultsView_tsx
  src_App_tsx --> src_engine_index_ts
  src_App_tsx --> src_hooks_useSummary_ts
  src_components_BrandLogo_tsx --> src_lib_useReducedMotion_ts
  src_components_BrandLogo_tsx --> src_lib_utils_ts
  src_components_BriefTab_tsx --> src_components_CopyButton_tsx
  src_components_BriefTab_tsx --> src_components_ProjectSummaryCard_tsx
  src_components_BriefTab_tsx --> src_engine_generators_ts
  src_components_BriefTab_tsx --> src_engine_types_ts
  src_components_BriefTab_tsx --> src_hooks_useSummary_ts
  src_components_BriefTab_tsx --> src_lib_utils_ts
  src_components_ChecklistTab_tsx --> src_components_CopyButton_tsx
  src_components_ChecklistTab_tsx --> src_engine_generators_ts
  src_components_ChecklistTab_tsx --> src_engine_types_ts
  src_components_ChecklistTab_tsx --> src_lib_utils_ts
  src_components_CheckThisCard_tsx --> src_components_NoteChip_tsx
  src_components_CheckThisCard_tsx --> src_components_QuotePair_tsx
  src_components_CheckThisCard_tsx --> src_components_statusStyles_ts
  src_components_CheckThisCard_tsx --> src_engine_types_ts
  src_components_CheckThisCard_tsx --> src_lib_utils_ts
  src_components_ConflictCard_tsx --> src_components_NoteChip_tsx
  src_components_ConflictCard_tsx --> src_components_QuotePair_tsx
  src_components_ConflictCard_tsx --> src_components_statusStyles_ts
  src_components_ConflictCard_tsx --> src_engine_types_ts
  src_components_ConflictCard_tsx --> src_lib_utils_ts
  src_components_CopyButton_tsx --> src_hooks_useCopy_ts
  src_components_CopyButton_tsx --> src_lib_utils_ts
  src_components_FindingsTab_tsx --> src_components_CheckThisCard_tsx
  src_components_FindingsTab_tsx --> src_components_ConflictCard_tsx
  src_components_FindingsTab_tsx --> src_components_NoteChip_tsx
  src_components_FindingsTab_tsx --> src_components_statusStyles_ts
  src_components_FindingsTab_tsx --> src_components_ui_card_spotlight_tsx
  src_components_FindingsTab_tsx --> src_engine_types_ts
  src_components_FindingsTab_tsx --> src_lib_useReducedMotion_ts
  src_components_FindingsTab_tsx --> src_lib_utils_ts
  src_components_InputView_tsx --> src_components_BrandLogo_tsx
  src_components_InputView_tsx --> src_components_ui_text_generate_effect_tsx
  src_components_InputView_tsx --> src_config_ts
  src_components_NoteChip_tsx --> src_engine_index_ts
  src_components_NoteChip_tsx --> src_engine_types_ts
  src_components_OriginalPanel_tsx --> src_components_FindingsTab_tsx
  src_components_OriginalPanel_tsx --> src_components_statusStyles_ts
  src_components_OriginalPanel_tsx --> src_engine_types_ts
  src_components_OriginalPanel_tsx --> src_lib_useReducedMotion_ts
  src_components_OriginalPanel_tsx --> src_lib_utils_ts
  src_components_ProjectSummaryCard_tsx --> src_hooks_useSummary_ts
  src_components_QuestionsTab_tsx --> src_components_CopyButton_tsx
  src_components_QuestionsTab_tsx --> src_components_statusStyles_ts
  src_components_QuestionsTab_tsx --> src_engine_generators_ts
  src_components_QuestionsTab_tsx --> src_engine_types_ts
  src_components_QuestionsTab_tsx --> src_lib_utils_ts
  src_components_QuotePair_tsx --> src_engine_types_ts
  src_components_QuotePair_tsx --> src_lib_utils_ts
  src_components_ResultsView_tsx --> src_components_BrandLogo_tsx
  src_components_ResultsView_tsx --> src_components_BriefTab_tsx
  src_components_ResultsView_tsx --> src_components_ChecklistTab_tsx
  src_components_ResultsView_tsx --> src_components_FindingsTab_tsx
  src_components_ResultsView_tsx --> src_components_LanguageNotice_tsx
  src_components_ResultsView_tsx --> src_components_OriginalPanel_tsx
  src_components_ResultsView_tsx --> src_components_QuestionsTab_tsx
  src_components_ResultsView_tsx --> src_components_SummaryBar_tsx
  src_components_ResultsView_tsx --> src_components_ui_animated_tabs_tsx
  src_components_ResultsView_tsx --> src_engine_types_ts
  src_components_ResultsView_tsx --> src_hooks_useSummary_ts
  src_components_statusStyles_ts --> src_engine_types_ts
  src_components_SummaryBar_tsx --> src_components_statusStyles_ts
  src_components_SummaryBar_tsx --> src_engine_types_ts
  src_components_ui_animated_tabs_tsx --> src_lib_useReducedMotion_ts
  src_components_ui_animated_tabs_tsx --> src_lib_utils_ts
  src_components_ui_card_spotlight_tsx --> src_lib_utils_ts
  src_components_ui_text_generate_effect_tsx --> src_lib_useReducedMotion_ts
  src_components_ui_text_generate_effect_tsx --> src_lib_utils_ts
  src_engine_aiAdapter_ts --> src_engine_analyze_ts
  src_engine_aiAdapter_ts --> src_engine_guard_ts
  src_engine_aiAdapter_ts --> src_engine_language_ts
  src_engine_aiAdapter_ts --> src_engine_lexicons_ts
  src_engine_aiAdapter_ts --> src_engine_requiredDecisions_ts
  src_engine_aiAdapter_ts --> src_engine_segment_ts
  src_engine_aiAdapter_ts --> src_engine_summary_ts
  src_engine_aiAdapter_ts --> src_engine_types_ts
  src_engine_aiClient_ts --> src_engine_aiAdapter_ts
  src_engine_aiClient_ts --> src_engine_analyze_ts
  src_engine_aiClient_ts --> src_engine_briefSummary_ts
  src_engine_aiClient_ts --> src_engine_summary_ts
  src_engine_aiClient_ts --> src_engine_types_ts
  src_engine_analyze_ts --> src_engine_classify_ts
  src_engine_analyze_ts --> src_engine_conflicts_ts
  src_engine_analyze_ts --> src_engine_guard_ts
  src_engine_analyze_ts --> src_engine_language_ts
  src_engine_analyze_ts --> src_engine_requiredDecisions_ts
  src_engine_analyze_ts --> src_engine_summary_ts
  src_engine_analyze_ts --> src_engine_types_ts
  src_engine_briefSummary_ts --> src_engine_lexicons_ts
  src_engine_briefSummary_ts --> src_engine_types_ts
  src_engine_classify_ts --> src_engine_extractors_ts
  src_engine_classify_ts --> src_engine_lexicons_ts
  src_engine_classify_ts --> src_engine_numbers_ts
  src_engine_classify_ts --> src_engine_segment_ts
  src_engine_classify_ts --> src_engine_types_ts
  src_engine_conflicts_ts --> src_engine_lexicons_ts
  src_engine_conflicts_ts --> src_engine_types_ts
  src_engine_extractors_ts --> src_engine_lexicons_ts
  src_engine_extractors_ts --> src_engine_numbers_ts
  src_engine_extractors_ts --> src_engine_types_ts
  src_engine_generators_ts --> src_engine_requiredDecisions_ts
  src_engine_generators_ts --> src_engine_summary_ts
  src_engine_generators_ts --> src_engine_types_ts
  src_engine_guard_ts --> src_engine_types_ts
  src_engine_index_ts --> src_engine_aiAdapter_ts
  src_engine_index_ts --> src_engine_aiClient_ts
  src_engine_index_ts --> src_engine_analyze_ts
  src_engine_index_ts --> src_engine_briefSummary_ts
  src_engine_index_ts --> src_engine_generators_ts
  src_engine_index_ts --> src_engine_lexicons_ts
  src_engine_index_ts --> src_engine_summary_ts
  src_engine_index_ts --> src_engine_types_ts
  src_engine_lexicons_ts --> src_engine_types_ts
  src_engine_numbers_ts --> src_config_ts
  src_engine_numbers_ts --> src_engine_extractors_ts
  src_engine_numbers_ts --> src_engine_lexicons_ts
  src_engine_numbers_ts --> src_engine_types_ts
  src_engine_requiredDecisions_ts --> src_engine_types_ts
  src_engine_samples_ts --> src_engine_types_ts
  src_engine_summary_ts --> src_engine_requiredDecisions_ts
  src_engine_summary_ts --> src_engine_types_ts
  src_hooks_useSummary_ts --> src_engine_aiClient_ts
  src_hooks_useSummary_ts --> src_engine_briefSummary_ts
  src_hooks_useSummary_ts --> src_engine_types_ts
  src_main_tsx --> src_App_tsx
  src_main_tsx --> src_components_ErrorBoundary_tsx
```

### Live File, Export & Edge Index

| File | Role | Lines | Exports | Imports | Imported By |
| :--- | :--- | ---: | :--- | :--- | :--- |
| [`api/analyze.ts`](api/analyze.ts) | api | 314 | `RawAiFinding`, `RawAiConflict`, `RawAiResponse`, `analyzeWithGroqServer`, `handler` | — | — |
| [`api/summarize.ts`](api/summarize.ts) | api | 424 | `SummarizeFieldStatus`, `SummarizeFieldInput`, `SummarizeRequest`, `normalizeSummarizeFields`, `buildSummaryUserMessage`, `cleanAndValidateSummaryOutput`, `generateSummary`, `handler` | — | `engine/__tests__/briefSummary.test.ts` |
| [`src/App.tsx`](src/App.tsx) | app-entry | 276 | `App`, `default` | `components/InputView.tsx`, `components/QuestionsTab.tsx`, `components/ResultsView.tsx`, `engine/index.ts`, `hooks/useSummary.ts` | `main.tsx` |
| [`src/components/BrandLogo.tsx`](src/components/BrandLogo.tsx) | ui-component | 120 | `BrandLogo` | `lib/useReducedMotion.ts`, `lib/utils.ts` | `components/InputView.tsx`, `components/ResultsView.tsx` |
| [`src/components/BriefTab.tsx`](src/components/BriefTab.tsx) | ui-component | 212 | `BriefTab` | `components/CopyButton.tsx`, `components/ProjectSummaryCard.tsx`, `engine/generators.ts`, `engine/types.ts`, `hooks/useSummary.ts`, `lib/utils.ts` | `components/ResultsView.tsx` |
| [`src/components/ChecklistTab.tsx`](src/components/ChecklistTab.tsx) | ui-component | 126 | `ChecklistTab` | `components/CopyButton.tsx`, `engine/generators.ts`, `engine/types.ts`, `lib/utils.ts` | `components/ResultsView.tsx` |
| [`src/components/CheckThisCard.tsx`](src/components/CheckThisCard.tsx) | ui-component | 96 | `CheckThisCard` | `components/NoteChip.tsx`, `components/QuotePair.tsx`, `components/statusStyles.ts`, `engine/types.ts`, `lib/utils.ts` | `components/FindingsTab.tsx` |
| [`src/components/ConflictCard.tsx`](src/components/ConflictCard.tsx) | ui-component | 99 | `ConflictCard` | `components/NoteChip.tsx`, `components/QuotePair.tsx`, `components/statusStyles.ts`, `engine/types.ts`, `lib/utils.ts` | `components/FindingsTab.tsx` |
| [`src/components/CopyButton.tsx`](src/components/CopyButton.tsx) | ui-component | 57 | `CopyButton` | `hooks/useCopy.ts`, `lib/utils.ts` | `components/BriefTab.tsx`, `components/ChecklistTab.tsx`, `components/QuestionsTab.tsx` |
| [`src/components/ErrorBoundary.tsx`](src/components/ErrorBoundary.tsx) | ui-component | 54 | `ErrorBoundary` | — | `main.tsx` |
| [`src/components/FindingsTab.tsx`](src/components/FindingsTab.tsx) | ui-component | 285 | `FindingSelection`, `FindingsTab` | `components/CheckThisCard.tsx`, `components/ConflictCard.tsx`, `components/NoteChip.tsx`, `components/statusStyles.ts`, `components/ui/card-spotlight.tsx`, `engine/types.ts`, `lib/useReducedMotion.ts`, `lib/utils.ts` | `components/OriginalPanel.tsx`, `components/ResultsView.tsx` |
| [`src/components/InputView.tsx`](src/components/InputView.tsx) | ui-component | 471 | `MAX_INPUT_CHARS`, `MIN_INPUT_CHARS`, `EXAMPLE_REQUEST`, `InputView` | `components/BrandLogo.tsx`, `components/ui/text-generate-effect.tsx`, `config.ts` | `App.tsx` |
| [`src/components/LanguageNotice.tsx`](src/components/LanguageNotice.tsx) | ui-component | 16 | `LanguageNotice` | — | `components/ResultsView.tsx` |
| [`src/components/NoteChip.tsx`](src/components/NoteChip.tsx) | ui-component | 20 | `NoteChip` | `engine/index.ts`, `engine/types.ts` | `components/CheckThisCard.tsx`, `components/ConflictCard.tsx`, `components/FindingsTab.tsx` |
| [`src/components/OriginalPanel.tsx`](src/components/OriginalPanel.tsx) | ui-component | 266 | `OriginalPanel` | `components/FindingsTab.tsx`, `components/statusStyles.ts`, `engine/types.ts`, `lib/useReducedMotion.ts`, `lib/utils.ts` | `components/ResultsView.tsx` |
| [`src/components/ProjectSummaryCard.tsx`](src/components/ProjectSummaryCard.tsx) | ui-component | 114 | `ProjectSummaryCard` | `hooks/useSummary.ts` | `components/BriefTab.tsx` |
| [`src/components/QuestionsTab.tsx`](src/components/QuestionsTab.tsx) | ui-component | 169 | `EditableQuestion`, `QuestionsTab` | `components/CopyButton.tsx`, `components/statusStyles.ts`, `engine/generators.ts`, `engine/types.ts`, `lib/utils.ts` | `App.tsx`, `components/ResultsView.tsx` |
| [`src/components/QuotePair.tsx`](src/components/QuotePair.tsx) | ui-component | 63 | `QuotePair` | `engine/types.ts`, `lib/utils.ts` | `components/CheckThisCard.tsx`, `components/ConflictCard.tsx` |
| [`src/components/ResultsView.tsx`](src/components/ResultsView.tsx) | ui-component | 252 | `ResultTabId`, `ResultsView` | `components/BrandLogo.tsx`, `components/BriefTab.tsx`, `components/ChecklistTab.tsx`, `components/FindingsTab.tsx`, `components/LanguageNotice.tsx`, `components/OriginalPanel.tsx`, `components/QuestionsTab.tsx`, `components/SummaryBar.tsx`, `components/ui/animated-tabs.tsx`, `engine/types.ts`, `hooks/useSummary.ts` | `App.tsx` |
| [`src/components/statusStyles.ts`](src/components/statusStyles.ts) | ui-component | 62 | `CATEGORY_DISPLAY_NAMES`, `STATUS_CONFIG` | `engine/types.ts` | `components/CheckThisCard.tsx`, `components/ConflictCard.tsx`, `components/FindingsTab.tsx`, `components/OriginalPanel.tsx`, `components/QuestionsTab.tsx`, `components/SummaryBar.tsx` |
| [`src/components/SummaryBar.tsx`](src/components/SummaryBar.tsx) | ui-component | 129 | `SummaryBar` | `components/statusStyles.ts`, `engine/types.ts` | `components/ResultsView.tsx` |
| [`src/components/ui/animated-tabs.tsx`](src/components/ui/animated-tabs.tsx) | ui-primitive | 104 | `TabItem`, `AnimatedTabs` | `lib/useReducedMotion.ts`, `lib/utils.ts` | `components/ResultsView.tsx` |
| [`src/components/ui/card-spotlight.tsx`](src/components/ui/card-spotlight.tsx) | ui-primitive | 32 | `CardSpotlight` | `lib/utils.ts` | `components/FindingsTab.tsx` |
| [`src/components/ui/text-generate-effect.tsx`](src/components/ui/text-generate-effect.tsx) | ui-primitive | 42 | `TextGenerateEffect` | `lib/useReducedMotion.ts`, `lib/utils.ts` | `components/InputView.tsx` |
| [`src/config.ts`](src/config.ts) | app-entry | 5 | `MAX_INPUT_CHARS`, `MIN_INPUT_CHARS`, `COUNTER_WARN_RATIO`, `BARE_BUDGET_THRESHOLD` | — | `components/InputView.tsx`, `engine/numbers.ts` |
| [`src/engine/__tests__/aiAdapter.test.ts`](src/engine/__tests__/aiAdapter.test.ts) | test | 210 | — | `engine/aiAdapter.ts`, `engine/aiClient.ts`, `engine/generators.ts` | — |
| [`src/engine/__tests__/baseline.test.ts`](src/engine/__tests__/baseline.test.ts) | test | 85 | — | `engine/index.ts`, `engine/samples.ts` | — |
| [`src/engine/__tests__/briefSummary.test.ts`](src/engine/__tests__/briefSummary.test.ts) | test | 539 | — | `api/summarize.ts`, `engine/index.ts`, `engine/types.ts` | — |
| [`src/engine/__tests__/conflicts.test.ts`](src/engine/__tests__/conflicts.test.ts) | test | 122 | — | `engine/analyze.ts`, `engine/samples.ts` | — |
| [`src/engine/__tests__/engine.test.ts`](src/engine/__tests__/engine.test.ts) | test | 176 | — | `engine/analyze.ts`, `engine/samples.ts`, `engine/types.ts` | — |
| [`src/engine/__tests__/generators.test.ts`](src/engine/__tests__/generators.test.ts) | test | 260 | — | `engine/index.ts`, `engine/samples.ts`, `engine/types.ts` | — |
| [`src/engine/__tests__/guard.test.ts`](src/engine/__tests__/guard.test.ts) | test | 158 | — | `engine/guard.ts`, `engine/types.ts` | — |
| [`src/engine/__tests__/language.test.ts`](src/engine/__tests__/language.test.ts) | test | 26 | — | `engine/analyze.ts`, `engine/language.ts` | — |
| [`src/engine/__tests__/noNetwork.test.ts`](src/engine/__tests__/noNetwork.test.ts) | test | 60 | — | — | — |
| [`src/engine/__tests__/numbers.test.ts`](src/engine/__tests__/numbers.test.ts) | test | 137 | — | `engine/analyze.ts`, `engine/generators.ts`, `engine/numbers.ts`, `engine/types.ts` | — |
| [`src/engine/__tests__/report.ts`](src/engine/__tests__/report.ts) | test | 229 | — | `engine/guard.ts`, `engine/index.ts`, `engine/samples.ts`, `engine/types.ts` | — |
| [`src/engine/__tests__/setup.test.ts`](src/engine/__tests__/setup.test.ts) | test | 71 | — | `engine/types.ts` | — |
| [`src/engine/__tests__/summary.test.ts`](src/engine/__tests__/summary.test.ts) | test | 106 | — | `engine/analyze.ts`, `engine/generators.ts`, `engine/samples.ts`, `engine/summary.ts`, `engine/types.ts` | — |
| [`src/engine/aiAdapter.ts`](src/engine/aiAdapter.ts) | engine | 347 | `RawAiFinding`, `RawAiConflict`, `RawAiResponse`, `buildAnalyzeResultFromAi` | `engine/analyze.ts`, `engine/guard.ts`, `engine/language.ts`, `engine/lexicons.ts`, `engine/requiredDecisions.ts`, `engine/segment.ts`, `engine/summary.ts`, `engine/types.ts` | `engine/__tests__/aiAdapter.test.ts`, `engine/aiClient.ts`, `engine/index.ts` |
| [`src/engine/aiClient.ts`](src/engine/aiClient.ts) | engine | 162 | `analyzeWithFallback`, `generateSummaryWithFallback`, `buildTemplateSummary` | `engine/aiAdapter.ts`, `engine/analyze.ts`, `engine/briefSummary.ts`, `engine/summary.ts`, `engine/types.ts` | `engine/__tests__/aiAdapter.test.ts`, `engine/index.ts`, `hooks/useSummary.ts` |
| [`src/engine/analyze.ts`](src/engine/analyze.ts) | engine | 83 | `computeCounts`, `analyze` | `engine/classify.ts`, `engine/conflicts.ts`, `engine/guard.ts`, `engine/language.ts`, `engine/requiredDecisions.ts`, `engine/summary.ts`, `engine/types.ts` | `engine/__tests__/conflicts.test.ts`, `engine/__tests__/engine.test.ts`, `engine/__tests__/language.test.ts`, `engine/__tests__/numbers.test.ts`, `engine/__tests__/summary.test.ts`, `engine/aiAdapter.ts`, `engine/aiClient.ts`, `engine/index.ts` |
| [`src/engine/briefSummary.ts`](src/engine/briefSummary.ts) | engine | 869 | `BriefFieldStatus`, `StructuredBriefField`, `StructuredSummaryPayload`, `isPlaceholderBriefValue`, `updateBriefFieldValue`, `buildStructuredBriefFields`, `computeRemovedBriefItems`, `computeBriefSignature`, `buildBriefFallbackSummary`, `validateAiSummaryResponse` | `engine/lexicons.ts`, `engine/types.ts` | `engine/aiClient.ts`, `engine/index.ts`, `hooks/useSummary.ts` |
| [`src/engine/classify.ts`](src/engine/classify.ts) | engine | 380 | `resolveOverlaps`, `ClassifyOutput`, `classifyText` | `engine/extractors.ts`, `engine/lexicons.ts`, `engine/numbers.ts`, `engine/segment.ts`, `engine/types.ts` | `engine/analyze.ts` |
| [`src/engine/conflicts.ts`](src/engine/conflicts.ts) | engine | 381 | `DetectConflictsResult`, `detectConflicts` | `engine/lexicons.ts`, `engine/types.ts` | `engine/analyze.ts` |
| [`src/engine/extractors.ts`](src/engine/extractors.ts) | engine | 774 | `RawCandidate`, `extractDeliverables`, `extractScope`, `extractDeadlines`, `extractBudget`, `extractContentResponsibilities`, `extractFeatures`, `extractTechAndHosting`, `extractRevisions`, `extractDefinitionOfDone`, `extractExplicitExclusions`, `extractVagueTerms`, `extractAllCandidates` | `engine/lexicons.ts`, `engine/numbers.ts`, `engine/types.ts` | `engine/classify.ts`, `engine/numbers.ts` |
| [`src/engine/generators.ts`](src/engine/generators.ts) | engine | 867 | `buildBrief`, `formatBriefForCopy`, `buildChecklist`, `formatChecklistForCopy`, `DynamicChecklistOptions`, `buildDynamicChecklist`, `buildQuestions`, `QUESTIONS_GREETING_VARIATIONS`, `DEFAULT_QUESTIONS_GREETING`, `getQuestionsGreeting`, `formatQuestionsForCopy` | `engine/requiredDecisions.ts`, `engine/summary.ts`, `engine/types.ts` | `components/BriefTab.tsx`, `components/ChecklistTab.tsx`, `components/QuestionsTab.tsx`, `engine/__tests__/aiAdapter.test.ts`, `engine/__tests__/numbers.test.ts`, `engine/__tests__/summary.test.ts`, `engine/index.ts` |
| [`src/engine/guard.ts`](src/engine/guard.ts) | engine | 99 | `guard` | `engine/types.ts` | `engine/__tests__/guard.test.ts`, `engine/__tests__/report.ts`, `engine/aiAdapter.ts`, `engine/analyze.ts` |
| [`src/engine/index.ts`](src/engine/index.ts) | engine | 56 | `analyze`, `buildAnalyzeResultFromAi`, `analyzeWithFallback`, `generateSummaryWithFallback`, `buildTemplateSummary`, `buildBriefFallbackSummary`, `buildStructuredBriefFields`, `computeBriefSignature`, `computeRemovedBriefItems`, `isPlaceholderBriefValue`, `updateBriefFieldValue`, `validateAiSummaryResponse`, `BriefFieldStatus`, `StructuredBriefField`, `StructuredSummaryPayload`, `isConflictOrCheckFinding`, `isPresentFinding`, `buildBrief`, `buildChecklist`, `buildDynamicChecklist`, `buildQuestions`, `DEFAULT_QUESTIONS_GREETING`, `formatBriefForCopy`, `formatChecklistForCopy`, `formatQuestionsForCopy`, `getQuestionsGreeting`, `DynamicChecklistOptions`, `buildProjectSummary`, `formatConfirmedList`, `formatRoleAwareBudgets`, `verifySummaryTraceability`, `NOTE_TEXTS`, `AnalyzeCounts`, `AnalyzeResult`, `BriefField`, `BriefFieldKey`, `Category`, `ChecklistItem`, `ConflictFinding`, `Finding`, `GuardResult`, `Label`, `MissingFinding`, `NoteId`, `PresentFinding`, `ProjectSummary`, `Question`, `Quote`, `Span`, `SummaryClause` | `engine/aiAdapter.ts`, `engine/aiClient.ts`, `engine/analyze.ts`, `engine/briefSummary.ts`, `engine/generators.ts`, `engine/lexicons.ts`, `engine/summary.ts`, `engine/types.ts` | `App.tsx`, `components/NoteChip.tsx`, `engine/__tests__/baseline.test.ts`, `engine/__tests__/briefSummary.test.ts`, `engine/__tests__/generators.test.ts`, `engine/__tests__/report.ts`, `hooks/__tests__/useSummary.test.ts` |
| [`src/engine/language.ts`](src/engine/language.ts) | engine | 20 | `hasNonEnglishNotice` | — | `engine/__tests__/language.test.ts`, `engine/aiAdapter.ts`, `engine/analyze.ts` |
| [`src/engine/lexicons.ts`](src/engine/lexicons.ts) | engine | 300 | `NOTE_TEXTS`, `CORRECTION_TRIGGERS_RE`, `BUDGET_ROLE_PATTERNS`, `BUDGET_RANGE_PREFIX_RE`, `SINGLE_PAGE_TENSION_ITEMS`, `MAGNITUDE_MULTIPLIERS`, `EXTENDED_NUMBER_WORDS`, `CURRENCY_WORD_SYMBOLS`, `UNREADABLE_MAGNITUDE_RE`, `NUMBER_WORDS`, `VagueLexiconEntry`, `VAGUE_LEXICON`, `HedgeMatch`, `findHedgesInClause`, `findLikeBrandMatches`, `NEGATION_PREFIX_TRIGGERS` | `engine/types.ts` | `engine/aiAdapter.ts`, `engine/briefSummary.ts`, `engine/classify.ts`, `engine/conflicts.ts`, `engine/extractors.ts`, `engine/index.ts`, `engine/numbers.ts` |
| [`src/engine/numbers.ts`](src/engine/numbers.ts) | engine | 313 | `parseNumericMagnitude`, `parseSpelledNumber`, `extractBudgetNumbers`, `extractBareBudgetFigure`, `applyNumberAmbiguityChecks` | `config.ts`, `engine/extractors.ts`, `engine/lexicons.ts`, `engine/types.ts` | `engine/__tests__/numbers.test.ts`, `engine/classify.ts`, `engine/extractors.ts` |
| [`src/engine/requiredDecisions.ts`](src/engine/requiredDecisions.ts) | engine | 79 | `REQUIRED_DECISION_CATEGORIES`, `buildMissingFindings`, `combineFindings` | `engine/types.ts` | `engine/aiAdapter.ts`, `engine/analyze.ts`, `engine/generators.ts`, `engine/summary.ts` |
| [`src/engine/samples.ts`](src/engine/samples.ts) | engine | 430 | `SampleExpectation`, `SampleRequest`, `SAMPLE_REQUESTS` | `engine/types.ts` | `engine/__tests__/baseline.test.ts`, `engine/__tests__/conflicts.test.ts`, `engine/__tests__/engine.test.ts`, `engine/__tests__/generators.test.ts`, `engine/__tests__/report.ts`, `engine/__tests__/summary.test.ts` |
| [`src/engine/segment.ts`](src/engine/segment.ts) | engine | 185 | `Clause`, `segmentClauses` | — | `engine/aiAdapter.ts`, `engine/classify.ts` |
| [`src/engine/summary.ts`](src/engine/summary.ts) | engine | 232 | `formatConfirmedList`, `formatRoleAwareBudgets`, `buildProjectSummary`, `verifySummaryTraceability` | `engine/requiredDecisions.ts`, `engine/types.ts` | `engine/__tests__/summary.test.ts`, `engine/aiAdapter.ts`, `engine/aiClient.ts`, `engine/analyze.ts`, `engine/generators.ts`, `engine/index.ts` |
| [`src/engine/types.ts`](src/engine/types.ts) | engine | 154 | `Label`, `Span`, `Quote`, `NoteId`, `Category`, `PresentFinding`, `MissingFinding`, `ConflictFinding`, `Finding`, `isPresentFinding`, `isConflictOrCheckFinding`, `GuardResult`, `AnalyzeCounts`, `SummaryClause`, `ProjectSummary`, `AnalyzeResult`, `Question`, `BriefFieldKey`, `BriefField`, `ChecklistItem` | — | `components/BriefTab.tsx`, `components/ChecklistTab.tsx`, `components/CheckThisCard.tsx`, `components/ConflictCard.tsx`, `components/FindingsTab.tsx`, `components/NoteChip.tsx`, `components/OriginalPanel.tsx`, `components/QuestionsTab.tsx`, `components/QuotePair.tsx`, `components/ResultsView.tsx`, `components/statusStyles.ts`, `components/SummaryBar.tsx`, `engine/__tests__/briefSummary.test.ts`, `engine/__tests__/engine.test.ts`, `engine/__tests__/generators.test.ts`, `engine/__tests__/guard.test.ts`, `engine/__tests__/numbers.test.ts`, `engine/__tests__/report.ts`, `engine/__tests__/setup.test.ts`, `engine/__tests__/summary.test.ts`, `engine/aiAdapter.ts`, `engine/aiClient.ts`, `engine/analyze.ts`, `engine/briefSummary.ts`, `engine/classify.ts`, `engine/conflicts.ts`, `engine/extractors.ts`, `engine/generators.ts`, `engine/guard.ts`, `engine/index.ts`, `engine/lexicons.ts`, `engine/numbers.ts`, `engine/requiredDecisions.ts`, `engine/samples.ts`, `engine/summary.ts`, `hooks/__tests__/useSummary.test.ts`, `hooks/useSummary.ts` |
| [`src/hooks/__tests__/useCopy.test.ts`](src/hooks/__tests__/useCopy.test.ts) | test | 32 | — | `hooks/useCopy.ts` | — |
| [`src/hooks/__tests__/useSummary.test.ts`](src/hooks/__tests__/useSummary.test.ts) | test | 236 | — | `engine/index.ts`, `engine/types.ts`, `hooks/useSummary.ts` | — |
| [`src/hooks/useCopy.ts`](src/hooks/useCopy.ts) | app-entry | 56 | `CopyStatus`, `copyTextToClipboard`, `useCopy` | — | `components/CopyButton.tsx`, `hooks/__tests__/useCopy.test.ts` |
| [`src/hooks/useSummary.ts`](src/hooks/useSummary.ts) | app-entry | 342 | `SummaryStatus`, `SummaryOrigin`, `SummarySyncContext`, `SummaryStateSnapshot`, `SUMMARY_DEBOUNCE_MS`, `buildPayloadFromContext`, `createSummarySyncController`, `useSummary` | `engine/aiClient.ts`, `engine/briefSummary.ts`, `engine/types.ts` | `App.tsx`, `components/BriefTab.tsx`, `components/ProjectSummaryCard.tsx`, `components/ResultsView.tsx`, `hooks/__tests__/useSummary.test.ts` |
| [`src/lib/useReducedMotion.ts`](src/lib/useReducedMotion.ts) | lib | 19 | `useReducedMotion` | — | `components/BrandLogo.tsx`, `components/FindingsTab.tsx`, `components/OriginalPanel.tsx`, `components/ui/animated-tabs.tsx`, `components/ui/text-generate-effect.tsx` |
| [`src/lib/utils.ts`](src/lib/utils.ts) | lib | 7 | `cn` | — | `components/BrandLogo.tsx`, `components/BriefTab.tsx`, `components/ChecklistTab.tsx`, `components/CheckThisCard.tsx`, `components/ConflictCard.tsx`, `components/CopyButton.tsx`, `components/FindingsTab.tsx`, `components/OriginalPanel.tsx`, `components/QuestionsTab.tsx`, `components/QuotePair.tsx`, `components/ui/animated-tabs.tsx`, `components/ui/card-spotlight.tsx`, `components/ui/text-generate-effect.tsx` |
| [`src/main.tsx`](src/main.tsx) | app-entry | 24 | — | `App.tsx`, `components/ErrorBoundary.tsx`, `index.css` | — |

<!-- GRAPH:END -->
