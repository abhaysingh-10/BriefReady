# BriefReady — Final Round 3 Implementation Plan (2-Developer Parallel Edition)

**Date:** 2026-12-16  
**Sources of Truth (in precedence order):**
1. [`PRD_v3.md`](PRD_v3.md) (Final PRD v3, 15 Dec 2026) — **Authoritative requirements & cut line**
2. [`ARCHITECTURE .md`](ARCHITECTURE%20.md) (v2.0) & [`PLAN.md`](PLAN.md) — **Authoritative static-only architecture & build order**
3. [`CODE_REVIEW_GRAPH.md`](CODE_REVIEW_GRAPH.md) & [`agent.md`](agent.md) — **Real repository map & invariants**
4. [`PROJECT_STATUS.md`](PROJECT_STATUS.md) — **Verified gap & defect audit**

> **CRITICAL SPEC RECONCILIATION (Updated 2026-12-16):**  
> - **Guarded Groq AI Promoted to Round 3:** To handle general and outlier requests accurately alongside `R3-1`–`R3-3`, BriefReady uses an **opt-in Vercel serverless endpoint (`/api/analyze`) powered by Groq (`GROQ_API_KEY` strictly server-side, zero `VITE_*` keys or `localStorage`)**, backed by `aiAdapter.ts` (verbatim offset resolution + deterministic hedge safety) -> `guard()` -> **automatic deterministic `analyze(text)` offline fallback**.
> - **Round 3 delivers:**
>   1. **R3-1 Contradiction Detection** (`C1`, `C2`, `C3` "Check this") + multi-quote Evidence Guard (implemented).
>   2. **Guarded Groq AI + Offline Fallback** (`api/analyze.ts`, `aiAdapter.ts`, `aiClient.ts`) for general & outlier requests (implemented).
>   3. **R3-2 Multi-Finding Summary Layer** (readable per-field sentences, role-aware budget figures, traceable project summary paragraph).
>   4. **R3-3 Rebuilt Number Ambiguity** (`N1` magnitude words, `N4` spelled-out budgets, `N2` bare small budget, `N3` shared bare figure) + **R3-4/R3-5/R3-6/R3-7** quality, privacy, CI, 40+ samples, and launch hygiene.

---

## 1. Real Repository Map & Baseline Reality

`ARCHITECTURE .md` §3 lists target module names marked `*(verify)*`. **Do not rename existing files to match `ARCHITECTURE .md`.** Use this verified mapping from [`CODE_REVIEW_GRAPH.md`](CODE_REVIEW_GRAPH.md):

| `ARCHITECTURE .md` Target Name | Actual Repo Path | Current Status / Notes |
| :--- | :--- | :--- |
| `PRD.md` | [`PRD_v3.md`](PRD_v3.md) | Present in root |
| `DESIGN.md` | *(Not in repo)* | Current tokens live in [`src/index.css`](src/index.css) & [`src/components/statusStyles.ts`](src/components/statusStyles.ts) |
| `src/config.ts` | *(Missing — create in Phase 0)* | Constants currently inside [`src/components/InputView.tsx`](src/components/InputView.tsx) (`MAX_INPUT_CHARS=5000`, `MIN_INPUT_CHARS=15`) |
| `engine/index.ts` (`review()`) | [`src/engine/analyze.ts`](src/engine/analyze.ts) + [`src/engine/index.ts`](src/engine/index.ts) | Public entrypoint is `analyze(text)` |
| `engine/splitter.ts` | [`src/engine/segment.ts`](src/engine/segment.ts) | `segmentClauses(text)` |
| `engine/extractors/*.ts` | [`src/engine/extractors.ts`](src/engine/extractors.ts) | Single 757-line module (keep modular helpers inside or split cleanly without breaking exports) |
| `engine/lexicons/*.ts` | [`src/engine/lexicons.ts`](src/engine/lexicons.ts) | Single 203-line module |
| `engine/classifier.ts` | [`src/engine/classify.ts`](src/engine/classify.ts) | `classifyText(text)`, `resolveOverlaps()` |
| `engine/decisions.ts` | [`src/engine/requiredDecisions.ts`](src/engine/requiredDecisions.ts) | `buildMissingFindings()` |
| `engine/brief.ts`, `checklist.ts`, `questions.ts`, `format.ts` | [`src/engine/generators.ts`](src/engine/generators.ts) | All 4 builders + `format*ForCopy` live here (549 lines) |
| `state/` | [`src/App.tsx`](src/App.tsx) | React `useState` handlers inside `App.tsx` |
| `features/` / `screens/` | [`src/components/InputView.tsx`](src/components/InputView.tsx), [`ResultsView.tsx`](src/components/ResultsView.tsx), `*Tab.tsx` | All UI views live under `src/components/` |
| `tests/samples/`, `tests/engine/`, `tests/report/` | [`src/engine/samples.ts`](src/engine/samples.ts), [`src/engine/__tests__/`](src/engine/__tests__/) | Vitest (`npm test`) + `tsx` report (`npm run test:report`) |
| ESLint / Prettier | *(Not installed)* | `tsconfig.app.json` runs strict TS (`noUnusedLocals`, `noUnusedParameters`) |

**Current Branch Drift Warning (Fix in Task 0.1):**
- Workspace is on `dynamic-questions` (`a4f8b4c`), which is **behind `origin/main` (`8d27fb4`)** and has 1 failing test in `generators.test.ts` (fixed on `origin/main` by `fc360ac`).
- **Commit `8d27fb4` (`origin/main`)** is the true baseline: **18 tests passing, 22 samples, 121/121 quotes, 264/264 brief safety, `npm run build` green**.

---

## 2. Technical Capabilities & Specifications Required

Every task below must adhere strictly to these technical specifications:

### 2.1 Stack & Runtime Constraints
- **Frontend:** React `^19.0.0`, TypeScript `~5.7.2` (`strict: true`), Vite `^6.2.2`, Tailwind CSS v4 (`@tailwindcss/vite` `^4.0.14`), `lucide-react` `^0.475.0`, `motion` `^12.4.7`.
- **Fonts:** Current app uses `Plus Jakarta Sans`, `Bricolage Grotesque`, `IBM Plex Mono` via Google Fonts in [`index.html`](index.html). Round 3 either self-hosts `@fontsource/plus-jakarta-sans`, `@fontsource/bricolage-grotesque`, `@fontsource/ibm-plex-mono` (or the Fontsource family approved in Task 0.6) to eliminate third-party network requests, OR updates the privacy copy honestly (`PRD_v3.md` §4.1 R3-5).
- **Zero-Network & Zero-Storage Guarantee:** Zero `fetch`, `XMLHttpRequest`, `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, or analytics in `src/`.
- **Pure Engine Boundary (`src/engine/`):** Zero imports from `react`, `react-dom`, DOM APIs, `window`, `Date`, `Math.random()`, or network APIs. Every engine call must be 100% deterministic (`analyze(x) === analyze(x)`).
- **Performance Target:** `< 100 ms` per typical request (and on worst-case 5,000-char input). Avoid nested regex quantifiers (`(a+)+`) that cause catastrophic backtracking.

### 2.2 Target Data Contracts (Incremental, Backwards-Compatible)
Keep existing fields working while adding Round 3 fields in `src/engine/types.ts`:

```ts
export type FindingKind = "confirmed" | "unclear" | "missing" | "conflict" | "check";

export type Span = { start: number; end: number };
export type Quote = { span: Span; text: string };

export type NoteId =
  | "laterMayBeCorrection"       // "Later statement may be a correction"
  | "budgetRange"                // "Budget range"
  | "currencyOrMagnitudeMissing" // "Currency or magnitude not stated"
  | "sharedFigure"               // "Same figure as another detail; unit or currency missing"
  | "singlePageMayNotFit";       // "A single page may not fit these; confirm"

// PresentFinding keeps top-level quote/start/end (Quote[0]) for existing consumers,
// plus optional quotes?: Quote[], notes?: NoteId[], sourceIds?: string[], reason?: string.
// Conflict / Check findings use label: "conflict" | "check" (or unified Finding discriminated union).
```

> **Anti-Hallucination Rule on Types:** In Phase 1, keep `quote`, `start`, `end` on `PresentFinding` (derived from `quotes[0]`) OR migrate consumers in one atomic task (Task 1.0) so no file breaks mid-flight. Never rename existing public vocabulary: **Confirmed, Unclear, Missing, Conflict, Check this, To be confirmed**; question tiers: **Ask first, Ask next, Can wait**.

### 2.3 Six Mandatory Regression Gates (`PRD_v3.md` §5.2)
1. `npm test` — 100% pass, covering every new rule + every "must-not-flag" case.
2. `npm run test:report` — 100% quote integrity (including both quotes of every Conflict), 0% hedged false-Confirmed, 100% brief safety (no conflicted/unclear/missing value leaked into Brief), 100% adversarial guard drops, `>= 90%` conflict recall, `0` false conflicts, `>= 80%` number-ambiguity recall, `0` false number flags, `100%` summary traceability.
3. `npm run build` — `tsc -b && vite build` passes with zero errors.
4. **Frozen Baseline Diff Check** (`baseline.test.ts`) — every change from the 22 frozen `8d27fb4` outputs is explicitly allowlisted with a 1-line reason.
5. **Zero-Network Source Scan** (`noNetwork.test.ts`) — zero network/storage/analytics APIs in `src/`.
6. **Live Private-Window Check** — Vercel deploy completes built-in examples with 0 unexpected third-party requests.
7. **Graph Sync Gate** (`npm run graph:check`) — run `npm run graph:update` after every `src/` edit.

---

## 3. Two-Developer Parallel Execution Model

To let **Dev A** and **Dev B** work **simultaneously** without merge conflicts or stepping on each other's files:

- **Dev A — Engine Core, Numbers, Conflicts & Evaluation Lead**
  - Owns: `src/engine/types.ts` (contract leads), `lexicons.ts`, `numbers.ts`, `extractors.ts`, `classify.ts`, `conflicts.ts`, `guard.ts`, `language.ts`, `summary.ts`, `samples.ts`, `report.ts`.
- **Dev B — Derivations, UI Components, State/A11y, CI & Launch Lead**
  - Owns: `src/config.ts`, `.github/workflows/ci.yml`, `src/index.css`, `index.html`, `src/engine/generators.ts`, `src/components/*`, `src/App.tsx`, `README.md`, `LICENSE`, `docs/screenshots/`.

### Parallel Sync Rules
1. **Contract-First Handoff:** Whenever a phase adds fields to `types.ts` (Tasks `0.1`, `1.0`, `2.0`), **Dev A** merges the tiny type-only PR first (with no logic change), or both branch from it immediately.
2. **Never edit the other dev's owned files in the same phase.** Any shared file (`analyze.ts`, `generators.ts`) has only one designated owner per task.
3. **Small Atomic Commits:** Each numbered task below is designed to fit **one single focused session (< 90 min, 1–3 files)** so neither a human nor an AI coding model hallucinates or loses context.
4. **Graph Update Rule:** Before pushing any PR, run:
   ```bash
   npm run graph:update
   npm test
   npm run test:report
   npm run build
   npm run graph:check
   ```

### Cut Line (`PRD_v3.md` §4.4)
If time runs short, cut in this exact order:
1. All V2 items (`Round3.md` AI/PDF items remain out of scope)
2. `C3` "Check this" (Task `3A.4` / `3B.2`)
3. `N2` & `N3` number ambiguity (Task `4A.1` / `4A.2` — **keep `N1` & `N4`**)
4. Automated axe test (keep manual keyboard checklist)
5. Screenshot polish

**Never cut:** `C1`, `C2`, `N1`, `N4`, `R3-2` Summary layer, Evidence Guard (`guard.ts`), Gates 1–6.

---

## 4. Phase-by-Phase Feature-Wise Task Breakdown

---

### PHASE 0 — Foundation, Baseline Sync, Config & CI
**Goal:** Align both developers on `origin/main` (`8d27fb4`), freeze the 22-sample baseline outputs, centralize config constants, and enforce automated checks via GitHub Actions.  
**Parallel Split:** Dev A freezes the engine baseline; Dev B sets up `config.ts`, CI, and the zero-network source scan.

#### Dev A (Engine Baseline Lane)
- [x] **0A.1 Sync `main` with `origin/main` (`8d27fb4`) & verify baseline metrics** · `MUST` · Needs: none  
  - **Files:** Git branches only (no source edits).  
  - **WHAT:** Fast-forward local `main` to `origin/main` (`8d27fb4`), confirm `npm test` (18/18), `npm run test:report` (22 samples, 121/121 quotes, 264/264 brief safety), and `npm run build` pass. Archive/drop stale `dynamic-questions` and `feature/dynamic-questions-groq-llm`.  
  - **WHY:** Current `dynamic-questions` branch has a broken test in `generators.test.ts` that was already fixed in `fc360ac` on `origin/main`. Both devs must start from `8d27fb4`.  
  - **HOW:** `git checkout main; git pull origin main; npm test; npm run test:report; npm run build`. Record exact baseline output numbers in `PROJECT_STATUS.md`.  
  - **VERIFY:** `npm test` prints `18 passed` (0 failed); `npm run build` exits 0.

- [x] **0A.2 Freeze 22-sample baseline outputs + regression gate 4 test** · `MUST` · Needs: `0A.1`  
  - **Files:** `scripts/freeze-baseline.ts` (new), `src/engine/__tests__/baseline/*.json` (new, 22 files), `src/engine/__tests__/baseline.test.ts` (new).  
  - **WHAT:** Create a script to snapshot `analyze(sample.text)` + `buildBrief` + `buildChecklist` + `buildQuestions` for all 22 `SAMPLE_REQUESTS` into JSON, plus a Vitest suite comparing live output against snapshots with an explicit `INTENTIONAL_DIFFS: Record<string, string>` allowlist (empty initially).  
  - **WHY:** Protects against silent regressions when extractors and number rules change in Phases 1–4 (`PRD_v3.md` Gate 4).  
  - **HOW:** Use deterministic `getQuestionsGreeting(findings)` from `origin/main` so snapshots have zero randomness. Ignore nothing except allowlisted sample IDs.  
  - **VERIFY:** `npm test` passes; temporarily alter one rule in `extractors.ts`, confirm `baseline.test.ts` fails with a clear diff, revert.

#### Dev B (Config, CI & Security Gate Lane)
- [x] **0B.1 Centralize limits in `src/config.ts`** · `MUST` · Needs: `0A.1`  
  - **Files:** `src/config.ts` (new), [`src/components/InputView.tsx`](src/components/InputView.tsx), [`src/engine/samples.ts`](src/engine/samples.ts) (if referenced).  
  - **WHAT:** Create `src/config.ts` exporting `MAX_INPUT_CHARS = 5000`, `MIN_INPUT_CHARS = 15`, `COUNTER_WARN_RATIO = 0.9`, `BARE_BUDGET_THRESHOLD = 1000`. Replace hardcoded `5000` and `15` in `InputView.tsx`. Also add a near-limit counter warning style when `text.length >= MAX_INPUT_CHARS * COUNTER_WARN_RATIO`.  
  - **WHY:** Keeps all numeric thresholds in one auditable file (`ARCHITECTURE .md` §9, `PLAN.md` 0.5).  
  - **HOW:** Import constants via `@/config`. Keep `export const MAX_INPUT_CHARS` re-exported or updated cleanly in `InputView.tsx` if any tests import it.  
  - **VERIFY:** Search `src/` for literal `5000` (only `src/config.ts` should define it); `npm run build` & `npm test` pass; `npm run graph:update`.

- [x] **0B.2 Add GitHub Actions CI workflow & `noNetwork.test.ts` (Gate 5)** · `MUST` · Needs: `0A.1`  
  - **Files:** `.github/workflows/ci.yml` (new), `src/engine/__tests__/noNetwork.test.ts` (new).  
  - **WHAT:**  
    1. `.github/workflows/ci.yml`: trigger on `push` & `pull_request` to `main` and `feat/**`; run `npm ci`, `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run graph:check`, `npm run test:report` (upload stdout as CI artifact).  
    2. `noNetwork.test.ts`: scan all non-test `.ts`/`.tsx` files in `src/` and fail if any contain `fetch(`, `XMLHttpRequest`, `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, or `console.log(` of user text.  
  - **WHY:** Enforces `PRD_v3.md` Gate 5 (privacy by construction) and `R3-5` CI evidence on every commit.  
  - **HOW:** Walk `src/` with `node:fs` in `noNetwork.test.ts` excluding `__tests__/`.  
  - **VERIFY:** `npm test` passes; temporarily add `fetch("https://x")` in a file, run `npm test` to confirm failure, revert.

- [x] **0B.3 Dependency & Design Token Audit (`@fontsource`, Tailwind `@theme`)** · `ASK` / `MUST` · Needs: `0A.1` *(semantic tokens added in `src/index.css`; `@fontsource` install remains pending team approval in Phase 4)*  
  - **Files:** [`src/index.css`](src/index.css), [`src/components/statusStyles.ts`](src/components/statusStyles.ts).  
  - **WHAT:**  
    1. Add semantic `@theme` color tokens in `src/index.css` for `confirmed`, `unclear`, `missing`, `conflict`, and `check` (warning amber/plum contrast >= 4.5:1) matching the existing palette (`#713B4B`, `#A65F70`, `#DDAEAD`, `#F7EEE5`, `#221216`, `#3B6B4A`, `#A86D28`).  
    2. Record team approval in `PLAN.md` Decisions log for installing `@fontsource/plus-jakarta-sans`, `@fontsource/bricolage-grotesque`, `@fontsource/ibm-plex-mono` (matching `src/index.css` fonts) so fonts are self-hosted in Phase 4.  
  - **WHY:** Prepares consistent tokens for `ConflictCard` and `CheckThisCard` without breaking current styling (`PLAN.md` 0.7, 2.1).  
  - **HOW:** Define `--color-conflict-*` and `--color-warning-*` variables inside `@theme` in `src/index.css` so Tailwind v4 utility classes work natively.  
  - **VERIFY:** `npm run build` passes cleanly; `npm run graph:check` passes.

**Phase 0 Merge Gate:** Both devs merge to `main`. `ci.yml` runs green. Baseline frozen at 22 samples.

---

### PHASE 1 — Multi-Quote Contract + Number Correctness (`N1`, `N4`; Fixes `D1`, `D2`, `D8`) + UI Note & Resilience Infrastructure
**Goal:** Eliminate silent wrong-budget confirmations (`"5 hundred"` -> `"5"`, `"2 lakh"` -> `"2"`), extract spelled-out budgets (`"two thousand pounds"`), and build reusable UI infrastructure (`NoteChip`, copy-failure alert, error boundary) in parallel.

#### Sync Step 1.0 (Dev A — Merge First, ~45 min)
- [x] **1.0 Extend `Finding` contract & `NoteId` table (zero behaviour change)** · `MUST` · Needs: `0A.2`  
  - **Files:** [`src/engine/types.ts`](src/engine/types.ts), [`src/engine/lexicons.ts`](src/engine/lexicons.ts), [`src/engine/guard.ts`](src/engine/guard.ts), [`src/engine/classify.ts`](src/engine/classify.ts).  
  - **WHAT:**  
    - Add `FindingKind = "confirmed" | "unclear" | "missing" | "conflict" | "check"`, `Span`, `Quote`, `NoteId`, `NOTE_TEXTS: Record<NoteId, string>`.  
    - Extend `PresentFinding` with optional `quotes?: Quote[]` (where `quotes[0]` mirrors `{ span: { start, end }, text: quote }`), `noteIds?: NoteId[]`, `sourceIds?: string[]`, `reason?: string`.  
    - Add `ConflictFinding` (`label: "conflict" | "check"`, `category`, `quotes: [Quote, Quote]`, `noteIds?: NoteId[]`, `reason`, `sourceIds: [string, string]`). Update `Finding = PresentFinding | MissingFinding | ConflictFinding` and add `counts` helper in `AnalyzeResult` (keeping `findings`, `guard`, `noDetailsFound` intact).  
    - Update `guard.ts` to verify **every** entry in `f.quotes` (if present) alongside `start/end/quote`.  
  - **WHY:** Unlocks Phase 1B/1A UI & Phase 2 Conflict features simultaneously without breaking any existing consumer or test.  
  - **HOW:** Keep `quote`, `start`, `end` required on `PresentFinding` so existing UI and tests stay compiling untouched until Phase 2 switches Conflict cards to `quotes[]`.  
  - **VERIFY:** `npm test` (`baseline.test.ts` shows **0 diffs**), `npm run test:report` (100% integrity), `npm run build`, `npm run graph:update`.

#### Dev A (Numbers Engine Lane — `N1`, `N4`)
- [x] **1A.1 Add magnitude & number-word lexicons** · `MUST` · Needs: `1.0`  
  - **Files:** [`src/engine/lexicons.ts`](src/engine/lexicons.ts) (or `src/engine/numberLexicon.ts` imported by `lexicons.ts`).  
  - **WHAT:** Define data tables for:  
    - `MAGNITUDE_MULTIPLIERS`: `hundred` (100), `thousand` (1_000), `k` (1_000), `lakh`/`lakhs`/`lac`/`lacs` (100_000), `crore`/`crores` (10_000_000), `million`/`m` (1_000_000).  
    - `EXTENDED_NUMBER_WORDS`: extend `NUMBER_WORDS` with `thirty`..`ninety`, compound tens (e.g. `twenty five`, `two hundred`), and `CURRENCY_WORDS`: `rupees`, `inr`, `rs`, `dollars`, `usd`, `pounds`, `gbp`, `euros`, `eur`.  
    - `UNREADABLE_MAGNITUDE_WORDS`: suspicious numeric suffixes engine cannot parse cleanly (e.g. `gazillion`, `ish`, malformed `lakh+crore` chains).  
  - **WHY:** Isolates rule data into tables (`ARCHITECTURE .md` §3) so growing coverage never complicates parser logic.  
  - **HOW:** Pure exported `Record` / `Set` constants with zero side effects.  
  - **VERIFY:** `npx tsc --noEmit`, `npm run graph:update`.

- [x] **1A.2 Build `src/engine/numbers.ts` (`readNumber` for `N1` & `N4`)** · `MUST` · Needs: `1A.1`  
  - **Files:** `src/engine/numbers.ts` (new), `src/engine/__tests__/numbers.test.ts` (new).  
  - **WHAT:** Export pure `parseBudgetPhrase(text, matchStart)` and `extractSpelledOutBudgets(text)` that:  
    1. **N1:** When a digit/decimal (`5`, `1.5`, `2`) is followed by a magnitude word (`5 hundred`, `2 lakh`, `3 crore`, `1.5 million`), returns the **full phrase span `[start, end)`** and normalized value (`500` or `2 lakh` / `₹2 lakh`), **never** partial `"5"` or `"2"`.  
    2. **N1 Unreadable fallback:** If a figure is followed by an unreadable magnitude-like token, emit `Unclear` with `noteId: "currencyOrMagnitudeMissing"`, never `Confirmed`.  
    3. **N4:** Extract word-number + magnitude + currency word phrases (`"two thousand pounds"`, `"fifty thousand rupees"`) as `Confirmed` `budget` with full verbatim span.  
  - **WHY:** Fixes Critical defects `D1`, `D2` (`"budget is 5 hundred"` -> `"5"`) and Medium defect `D8` (`"two thousand pounds budget"` -> `Missing`).  
  - **HOW:** Match currency/keyword prefix + numeric/word core + optional magnitude suffix as one contiguous span so `text.slice(start, end)` equals the exact phrase.  
  - **VERIFY:** Unit tests in `numbers.test.ts`: `"budget is 5 hundred"` (never `"5"`), `"budget is 2 lakh"` (never `"2"`), `"3 crore"`, `"1.5 million"`, `"two thousand pounds budget"` (`Confirmed`), `"I need this done in two weeks for two thousand pounds"` (`budget` Confirmed, `deadline` Unclear), `"5 pages and 5 days"` (no budget flag), `"we have 500 for this"` (still not matched per `V2-9`).

- [x] **1A.3 Wire `numbers.ts` into `extractBudget()` + guard multi-quote test** · `MUST` · Needs: `1A.2`  
  - **Files:** [`src/engine/extractors.ts`](src/engine/extractors.ts), [`src/engine/__tests__/guard.test.ts`](src/engine/__tests__/guard.test.ts), [`src/engine/samples.ts`](src/engine/samples.ts).  
  - **WHAT:** Update `extractBudget()` to delegate magnitude/spelled-out parsing to `numbers.ts` (preventing `keywordBudgetRe` from capturing only `"5"` ahead of `"hundred"` or `"2"` ahead of `"lakh"`). Add samples `n1-budget-5-hundred`, `n1-budget-2-lakh`, `n4-spelled-out-budget` and multi-quote guard test (2nd quote off by 1 char drops finding).  
  - **WHY:** Prevents `keywordBudgetRe` regex in `extractors.ts` line 340 from greedily matching `\d+` without the trailing magnitude word.  
  - **HOW:** Extend `keywordBudgetRe` / `symbolBudgetRe` / `unitBudgetRe` or let `numbers.ts` produce higher-span candidates so `resolveOverlaps()` keeps the full phrase and never the partial prefix.  
  - **VERIFY:** `npm test` (`baseline.test.ts` still 0 diffs on original 22 samples), `npm run test:report` 100% quote integrity, `npm run graph:update`.

#### Dev B (UI Notes, Error Resilience & Copy Alert Lane)
- [x] **1B.1 Build `NoteChip.tsx` & show fixed note badges on `FindingsTab.tsx`** · `MUST` · Needs: `1.0`  
  - **Files:** `src/components/NoteChip.tsx` (new), [`src/components/FindingsTab.tsx`](src/components/FindingsTab.tsx), [`src/components/statusStyles.ts`](src/components/statusStyles.ts).  
  - **WHAT:** Render accessible `NoteChip` pills (icon via `lucide-react` + text from `NOTE_TEXTS[noteId]`, never color alone) on `FindingsTab` cards whenever `finding.noteIds?.length` > 0. Ensure `BriefTab` keeps `"To be confirmed"` for `Unclear` budgets.  
  - **WHY:** Needed by `N1` unreadable numbers, `N2`/`N3` ambiguity notes, `C1` correction note, and `C3` check note (`PRD_v3.md` §4.1, `PLAN.md` 1.6).  
  - **HOW:** Pure presentational component using `@theme` tokens and `aria-label` clarity; keep keyboard focus order unchanged.  
  - **VERIFY:** Component renders note chip cleanly; `npm run build` passes; `npm run graph:update`.

- [x] **1B.2 Add Copy-Failure `role="alert"` notice in `CopyButton.tsx`** · `MUST` · Needs: `0B.1`  
  - **Files:** `src/hooks/useCopy.ts` (new), [`src/components/CopyButton.tsx`](src/components/CopyButton.tsx).  
  - **WHAT:** Extract `useCopy` hook tracking `status: "idle" | "copied" | "failed"`. Keep `navigator.clipboard.writeText` + `execCommand("copy")` fallback; if both fail, set `"failed"` and show an inline `role="alert"` message beneath/beside the button (`"Could not copy automatically. Select the text and copy manually."`), clearing on next successful copy or unmount.  
  - **WHY:** `PRD_v3.md` §4.1 R3-5 requires honest visible failure handling instead of silent failure.  
  - **HOW:** Add a Vitest unit test (`src/components/__tests__/useCopy.test.ts` or mocking clipboard failure) verifying `"failed"` state triggers.  
  - **VERIFY:** `npm test`, `npm run build`, `npm run graph:update`.

- [x] **1B.3 Add Root Error Boundary & Safe Analysis Error Banner** · `MUST` · Needs: `0B.1`  
  - **Files:** `src/components/ErrorBoundary.tsx` (new), [`src/main.tsx`](src/main.tsx), [`src/App.tsx`](src/App.tsx), [`src/components/ResultsView.tsx`](src/components/ResultsView.tsx).  
  - **WHAT:**  
    1. Wrap `<App />` in `ErrorBoundary` displaying `"Something went wrong. Your text has not left this browser. Reload to start again."` (`ARCHITECTURE .md` §7.2).  
    2. Wrap `analyze(inputText)` call in `App.tsx` inside `try/catch`; on unexpected throw, show an inline `role="alert"` banner with `"Try again"` while preserving `inputText` intact.  
  - **WHY:** Prevents blank white screens on malformed input or edge-case crashes (`PRD_v3.md` R3-5).  
  - **HOW:** Class component for `ErrorBoundary` (`componentDidCatch` without logging `inputText`!).  
  - **VERIFY:** Unit test forcing an error confirms fallback UI renders and `inputText` is preserved; `npm run build` & `npm run graph:update`.

**Phase 1 Merge Gate:** Merge Dev A + Dev B. Verify `npm test`, `npm run test:report`, `npm run build`, `npm run graph:check`. Update `baseline.test.ts` allowlist if any new sample diffs exist (original 22 samples should have 0 diffs!).

---

### PHASE 2 — Contradiction Detection Vertical Slice (`C1` Scope Counts, End-to-End)
**Goal:** Make `"I need a 5 page website. Actually make it 12 pages."` work completely from engine -> guard -> brief -> checklist -> questions -> ConflictCard -> dual-quote highlighting -> Escape clear (`PRD_v3.md` Flow B).

#### Dev A (Conflict Engine + Multi-Quote Guard + Counts)
- [x] **2A.1 Add `conflicts.ts` pipeline step + `C1` Scope Conflict + Correction Lexicon** · `MUST` · Needs: `1A.3`  
  - **Files:** `src/engine/conflicts.ts` (new), [`src/engine/lexicons.ts`](src/engine/lexicons.ts) (add `CORRECTION_TRIGGERS`), [`src/engine/analyze.ts`](src/engine/analyze.ts), `src/engine/__tests__/conflicts.test.ts` (new).  
  - **WHAT:**  
    1. Add `CORRECTION_TRIGGERS` (`actually`, `instead`, `change that to`, `make it`, `scrap that`, `updated`, `wait,`) in `lexicons.ts`.  
    2. Create `detectConflicts(findings, text)` running **after** `classifyText` & `buildMissingFindings` and **before** `guard()`.  
    3. Implement **C1 (Scope):** Group `Confirmed` `scope` findings by normalized unit family (`page/pages`, `section/sections`, `screen/screens`, `video/videos`, `poster/posters`, `concept/concepts`, etc.). If two Confirmed findings in the **same unit family** have different numbers:  
       - Replace both source Confirmed findings in the active findings list with **one `ConflictFinding`** (`label: "conflict"`, `category: "scope"`, `quotes: [q1, q2]`, `sourceIds: [f1.id, f2.id]`, `reason: 'Conflicting scope counts ("X" vs "Y")'`).  
       - If a correction trigger appears near/before the later quote (in its clause or immediately preceding clause), attach `noteIds: ["laterMayBeCorrection"]`. **Never pick a winner.**  
    4. **Must-not-flag rules:** Do NOT flag `"3 pages and 8 screens"` (different unit families), `"one page site with 5 sections"` (different unit families), repeated identical values (`"5 pages ... 5 pages"`), or hedged values (`"about 10 pages"` is `Unclear`, not `Confirmed`).  
  - **WHY:** Delivers `R3-1` Flow B core detection without breaking any non-contradictory sample.  
  - **HOW:** Normalize `5-page` -> `{ count: 5, family: "page" }` cleanly using a helper rather than fragile string slicing.  
  - **VERIFY:** `conflicts.test.ts` tests `"I need a 5 page website. Actually make it 12 pages."` (1 Conflict, `laterMayBeCorrection` note, 0 Confirmed scope) + all 4 must-not-flag cases. `baseline.test.ts` passes with **0 diffs** on the 22 original samples.

- [x] **2A.2 Guard Conflict Both-Quotes Rule + Engine Counts & `quotesVerified`** · `MUST` · Needs: `2A.1`  
  - **Files:** [`src/engine/guard.ts`](src/engine/guard.ts), [`src/engine/analyze.ts`](src/engine/analyze.ts), [`src/engine/__tests__/guard.test.ts`](src/engine/__tests__/guard.test.ts).  
  - **WHAT:**  
    1. In `guard.ts`: when a `ConflictFinding` (or `check`) fails verification on **either** `quotes[0]` or `quotes[1]`, drop the Conflict into `guard.dropped` AND restore its two `sourceIds` findings from the pre-conflict snapshot (if those sources themselves pass `guard()`).  
    2. Compute `counts` on `AnalyzeResult`: `confirmed`, `unclear` (includes `"check"`), `missing`, `conflict`, and `quotesVerified` (counting every verified quote including both quotes of each valid Conflict).  
  - **WHY:** Guarantees a broken conflict never deletes valid source evidence (`PRD_v3.md` §4.1 Evidence rule, `PLAN.md` 2.4–2.5).  
  - **HOW:** Pass `preConflictFindings` or attach `preservedSources` internally before `guard()` strips them if needed.  
  - **VERIFY:** `guard.test.ts` verifies: bad 2nd quote drops Conflict and restores both valid source findings; adversarial 2/2 drops unchanged.

#### Dev B (Conflict Derivations + ConflictCard + Dual Selection + Escape)
- [x] **2B.1 Conflict-aware Brief, Checklist, Questions & Copy Formatting** · `MUST` · Needs: `1.0`  
  - **Files:** [`src/engine/generators.ts`](src/engine/generators.ts), [`src/engine/__tests__/generators.test.ts`](src/engine/__tests__/generators.test.ts).  
  - **WHAT:**  
    1. `buildBrief()`: Any category with a `label === "conflict"` finding **must** stay `value: "To be confirmed"`, `isConfirmed: false`, and attach `conflictNote: 'Client gave conflicting details: "X" and "Y"'`. `formatBriefForCopy()` includes this conflict note **only** for conflicted fields (never `unclearHints`).  
    2. `buildChecklist()`: Emit `"To be confirmed: <Topic> (conflicting)"` and never list either conflicting value as Confirmed.  
    3. `buildQuestions()`: For a conflicted category, emit **one** deterministic choice question under `"Ask first"`: `'You wrote "<quote1>" and also "<quote2>". Which one should we go with?'` and **suppress** any generic missing/unclear question for that same category.  
  - **WHY:** Ensures Brief, Checklist, Questions, and Copy output never leak one side of a contradiction as fact (`PRD_v3.md` §4.1).  
  - **HOW:** Track `conflictByCategory` map in `generators.ts` before looping over `REQUIRED_DECISION_CATEGORIES`.  
  - **VERIFY:** `generators.test.ts` proves: brief safety invariant holds on conflicts; copied brief includes conflict note; exactly 1 scope question emitted; deterministic on repeat calls.

- [x] **2B.2 Build `QuotePair.tsx`, `ConflictCard.tsx`, and 4-Tile `SummaryBar.tsx`** · `MUST` · Needs: `1B.1`, `2B.1`  
  - **Files:** `src/components/QuotePair.tsx` (new), `src/components/ConflictCard.tsx` (new), [`src/components/SummaryBar.tsx`](src/components/SummaryBar.tsx), [`src/components/FindingsTab.tsx`](src/components/FindingsTab.tsx), [`src/components/statusStyles.ts`](src/components/statusStyles.ts).  
  - **WHAT:**  
    1. `QuotePair`: renders two exact quotes side-by-side (`sm:grid-cols-2`, stacked on mobile) with individual `"Locate"` buttons (`onLocateQuote(0 | 1)`).  
    2. `ConflictCard`: `role="group"` (never nested clickable `<button>` inside `<button>`!), Conflict badge (icon + `"Conflict"` text), reason, `NoteChip` if `laterMayBeCorrection`, `QuotePair`, and `"Highlight both"` button.  
    3. `SummaryBar`: always render all 4 tiles (**Confirmed**, **Unclear**, **Missing**, **Conflict** — even when Conflict is `0` to avoid layout shift), polite `aria-live="polite"` count announcement, and updated `N of N quotes verified` count including Conflict quotes.  
    4. `FindingsTab`: add **Conflict** section at the top of `GROUP_ORDER` when `conflicts.length > 0` (or always visible/top).  
  - **WHY:** `PLAN.md` 2.8 & `PRD_v3.md` §7.3 accessibility rules (no nested buttons, text + icon, zero layout shift).  
  - **HOW:** Use `lucide-react` icons (`AlertTriangle`, `CheckCircle2`, `HelpCircle`, `MinusCircle`) paired with text labels.  
  - **VERIFY:** `npm run build`; render check at 360px and desktop widths; keyboard Tab reaches `"Highlight both"` and each `"Locate"` button.

- [x] **2B.3 Dual-Quote Selection Model & `Escape` to Clear Selection** · `MUST` · Needs: `2B.2`  
  - **Files:** [`src/components/ResultsView.tsx`](src/components/ResultsView.tsx), [`src/components/OriginalPanel.tsx`](src/components/OriginalPanel.tsx), [`src/components/BriefTab.tsx`](src/components/BriefTab.tsx).  
  - **WHAT:**  
    1. Replace `selectedFindingId: string | null` with `selection: { findingId: string; quoteIndex?: 0 | 1 } | null`.  
    2. When a `ConflictCard` `"Highlight both"` is clicked, highlight **both** quote spans in `OriginalPanel` and scroll to the first span. When `"Locate"` on quote `0` or `1` is clicked, highlight only that quote span while keeping the card selected.  
    3. Bind `Escape` keydown in `ResultsView` to clear `selection` and return focus to the last focused trigger element (`lastTriggerRef`).  
    4. Render `field.conflictNote` in `BriefTab.tsx` when present.  
  - **WHY:** Closes the unbuilt `Escape` claim from Round 2 (`PRD_v3.md` §1.2) and implements dual-quote highlighting (`PLAN.md` 2.9–2.10).  
  - **HOW:** Flatten all verified `Quote` spans from `PresentFinding` and `ConflictFinding` inside `OriginalPanel.buildHighlightSegments()`, tagging each `<mark>`/`<button>` with `{ findingId, quoteIndex }` and checking overlap safety.  
  - **VERIFY:** Click Conflict card -> both spans highlight; click `"Locate"` on quote 2 -> only quote 2 highlights; press `Escape` -> selection clears and focus returns. Walk `PRD_v3.md` Flow B end to end.

**Phase 2 Merge Gate:** Merge Dev A + Dev B. Verify `npm test`, `npm run test:report`, `npm run build`, `npm run graph:check`, and zero false conflicts on all 22 baseline samples.

---

### PHASE 3 — Contradiction Breadth (`C1` Deadlines & Budgets, `C2` Include/Exclude, `C3` Check This) + Quality Fixes (`Q2`, `Q3`, `Q5`)
**Goal:** Cover all contradiction classes, fix remaining defects (`D3`, `D4`, `D7`, `D9`, `D10`), add non-English notice, and ship judge-ready one-click examples.

#### Dev A (Engine Breadth: Ranges, Roles, Duplicate Merge, `C1` Deadlines/Budgets, `C2`, `C3`)
- [x] **3A.1 Range wording & budget role words (`D3`, `D4`)** · `MUST` · Needs: `2A.2`  
  - **Files:** [`src/engine/lexicons.ts`](src/engine/lexicons.ts), [`src/engine/extractors.ts`](src/engine/extractors.ts), [`src/engine/classify.ts`](src/engine/classify.ts).  
  - **WHAT:**  
    1. Add `BUDGET_ROLE_WORDS` (`deposit`, `advance`, `upfront`, `milestone`, `balance`, `retainer`, `monthly`, `per month`, `first payment`) and `RANGE_CONNECTORS` (`to`, `up to`, `between`, `from`, `-`, `–`) in `lexicons.ts`.  
    2. **D3:** When two budget figures in adjacent clauses/same sentence are linked by range wording (e.g., `"Budget is ₹45,000. We can go up to ₹80,000."` or `"up to ₹80,000"`), classify as **one `Unclear` budget** with `noteId: "budgetRange"` instead of two competing `Confirmed` totals.  
    3. **D4:** When a budget figure has a role word nearby in its clause (`"deposit of ₹10,000"`, `"total budget of ₹50,000"`), tag `role?: string` (`"Deposit"`, `"Total"`, etc.) on the finding's `value` / metadata so `conflicts.ts` never treats deposit vs. total as competing totals.  
  - **WHY:** Prevents false budget conflicts on ranges and payment milestones (`PRD_v3.md` §4.1 Must-not-flag table).  
  - **HOW:** Attach `budgetRole` in `extractBudget()` or `classifyText()`, keeping `₹30,000 to ₹40,000` baseline behavior unchanged.  
  - **VERIFY:** Tests for `"Budget is ₹45,000. We can go up to ₹80,000."` (`Unclear`, `budgetRange`, 0 conflicts) and `"deposit of ₹10,000 and total budget of ₹50,000"` (2 labelled Confirmed values, 0 conflicts).

- [x] **3A.2 Duplicate merge (`Q5`) + `C1` for Deadlines & Budgets** · `MUST` · Needs: `3A.1`  
  - **Files:** [`src/engine/classify.ts`](src/engine/classify.ts), [`src/engine/conflicts.ts`](src/engine/conflicts.ts), `src/engine/__tests__/conflicts.test.ts`.  
  - **WHAT:**  
    1. **Q5:** Normalize identical repeated `Confirmed` values (e.g., `"by 20 January ... by 20 January"`) so duplicates merge cleanly into one finding while **distinct** values (`"20 January"` vs `"5 January"`) remain separate for `C1`.  
    2. **C1 Deadlines:** Flag two distinct `Confirmed` absolute dates (`"20 January"` vs `"5 January"`, normalizing date strings so `"20 January"` and `"Jan 20"` are treated as equal, not conflicting!).  
    3. **C1 Budgets:** Flag two `Confirmed` total budgets (without role words and not merged as a range) with different amounts/currencies.  
  - **WHY:** Completes `C1` across scope, deadline, and budget (`PRD_v3.md` §4.1).  
  - **HOW:** Add `normalizeDateKey()` and `parseCurrencyAmount()` pure helpers inside `conflicts.ts`.  
  - **VERIFY:** Tests: `"Need it by 20 January. Launch must be by 5 January."` -> 1 Conflict; `"Launch by 20 January. We need it live by 20 January."` -> 0 Conflicts, 1 deadline; every `PRD_v3.md` §4.1 must-not-flag row has a passing test.

- [x] **3A.3 Login & Members-Area features (`D7`, `D9`, `Q2`) + `C2` Include vs Exclude** · `MUST` · Needs: `3A.2`  
  - **Files:** [`src/engine/extractors.ts`](src/engine/extractors.ts), [`src/engine/conflicts.ts`](src/engine/conflicts.ts), `src/engine/__tests__/conflicts.test.ts`.  
  - **WHAT:**  
    1. **D7/Q2:** In `extractFeatures()`, add patterns for `log in`, `sign in`, `sign up`, `register` -> normalized `value: "Login"`.  
    2. **D9/Q2:** In `extractFeatures()`, add `members area`, `membership` -> normalized `value: "Members area"`.  
    3. **C2:** In `conflicts.ts`, compare every `Confirmed` `feature` or `deliverable` against every `Confirmed` `exclusion` using normalized canonical item names (e.g., `"Login"` vs `"No login"`, `"Blog"` vs `"No blog"`, `"E-commerce store"` vs `"No shop"`). When they match the same item, replace both with **1 `ConflictFinding`** (`reason: 'Feature both requested and excluded'`).  
  - **WHY:** Catches direct include-vs-exclude contradictions (`"No login. Users must be able to log in."`) previously hidden because `"log in"` wasn't extracted (`PRD_v3.md` §1.4 D7/D9).  
  - **HOW:** Note that `extractExplicitExclusions()` produces `"No login"` (`value`); strip leading `"No "` and lowercase/map synonyms (`shop`/`store`/`e-commerce store`, `sign in`/`log in`/`login`) for canonical matching.  
  - **VERIFY:** `"No login. Users must be able to log in."` -> 1 Conflict (`C2`); `"No blog. Users must be able to log in."` -> 0 Conflicts; `"We want an online shop and a members area"` -> both extracted.

- [x] **3A.4 `C3` "Check this" (One-page + Shop / Members Area / Blog)** · `SHIP-IF-GREEN` · Needs: `3A.3`  
  - **Files:** [`src/engine/lexicons.ts`](src/engine/lexicons.ts), [`src/engine/conflicts.ts`](src/engine/conflicts.ts), `src/engine/__tests__/conflicts.test.ts`.  
  - **WHAT:** Add `SINGLE_PAGE_TENSION_ITEMS = new Set(["E-commerce store", "Members area", "Blog"])`. When a `Confirmed` `1 page` / `one-page` scope or `Landing page` co-occurs with one or more items from that set, emit one `check` finding (`label: "check"`, counted as `Unclear` in `counts.unclear`, `noteIds: ["singlePageMayNotFit"]`) linking the single-page quote and first tension item quote. Do **NOT** flag `"One page site with 5 sections"`.  
  - **WHY:** Delivers `C3` cleanly without pretending a tension is a hard contradiction (`PRD_v3.md` §4.1).  
  - **HOW:** Measure false-flag rate across all samples; per cut-line rule, if false flags > 0, cut `C3` and log the decision.  
  - **VERIFY:** `"Just a simple one-page site with an online shop and a members area"` -> 1 `check` item (0 `conflict`); `"One page site with 5 sections"` -> 0 `check`, 0 `conflict`.

#### Dev B (Category Conflict Copy + `CheckThisCard` + Language Notice + Judge Examples)
- [x] **3B.1 Category-specific Conflict output + `CheckThisCard.tsx`** · `MUST` (card) / `SHIP-IF-GREEN` (C3 card) · Needs: `2B.2`, `3A.2`  
  - **Files:** [`src/engine/generators.ts`](src/engine/generators.ts), `src/components/CheckThisCard.tsx` (new), [`src/components/FindingsTab.tsx`](src/components/FindingsTab.tsx), [`src/components/ConflictCard.tsx`](src/components/ConflictCard.tsx).  
  - **WHAT:**  
    1. Ensure `generators.ts` formats clear conflict notes & choice questions for `deadline`, `budget`, `feature`, `deliverable`, and `scope` (e.g., for `C2` include-vs-exclude: `'You asked for "log in" and also wrote "No login". Should this be included or left out?'`), and for `check` findings keeps the category in Unclear/question flow with `"singlePageMayNotFit"` wording.  
    2. Build `CheckThisCard.tsx` (warning amber styling, badge labelled `"Check this"` with icon, never `"Conflict"`, same `QuotePair` + locate buttons as `ConflictCard`), rendered inside the **Unclear** section of `FindingsTab`.  
  - **WHY:** `PLAN.md` 3.6, 3.8 & `PRD_v3.md` §4.1.  
  - **HOW:** Reuse `QuotePair.tsx` inside `CheckThisCard.tsx` so highlight/keyboard logic is zero-duplication.  
  - **VERIFY:** Unit tests per category (`deadline`, `budget`, `feature`); visual check of `CheckThisCard` in Unclear group.

- [x] **3B.2 Non-Latin Language Detection & `LanguageNotice.tsx` (`D10`, `Q3`)** · `MUST` · Needs: `1B.1`  
  - **Files:** `src/engine/language.ts` (new), [`src/engine/analyze.ts`](src/engine/analyze.ts) (add `languageNotice: boolean` on `AnalyzeResult`), `src/components/LanguageNotice.tsx` (new), [`src/components/ResultsView.tsx`](src/components/ResultsView.tsx).  
  - **WHAT:**  
    1. `hasNonEnglishNotice(text, presentFindingsCount)`: returns `true` if `> 50%` of letter characters (`\p{L}`) are outside Latin script (`\p{Script=Latin}`), OR if `presentFindingsCount === 0` and any non-Latin letter is present (`PRD_v3.md` Q3).  
    2. Render `LanguageNotice` above Findings with exact wording: `"This message may not be in English. The review works best on English text."` Standard analysis still runs.  
  - **WHY:** Fixes `D10` where Hindi/non-Latin inputs silently show `"No details found"` with zero explanation.  
  - **HOW:** Pure Unicode property regex (`/\p{L}/gu`, `/\p{Script=Latin}/u`) — zero dependencies.  
  - **VERIFY:** Unit test: Hindi-script input sets `languageNotice: true`; English `"asdf qwerty"` sets `languageNotice: false`.

- [x] **3B.3 Replace Home Presets with 3 Judge-Ready Examples (`R3-7`)** · `MUST` · Needs: `1A.3`, `2B.3`  
  - **Files:** `src/engine/examples.ts` (new, or updated `PRESET_EXAMPLES` in [`src/components/InputView.tsx`](src/components/InputView.tsx)).  
  - **WHAT:** Provide 3 one-click examples showcasing each Round 3 improvement:  
    1. **Contradiction example** (C1/C2 conflict + correction wording)  
    2. **Number ambiguity / magnitude example** (`5 hundred` / `2 lakh` / shared bare figure)  
    3. **Detailed multi-feature brief** (role-aware budget, multiple features, summary showcase)  
    Clicking an example fills the textarea and **moves keyboard focus to the "Review" submit button** (never auto-runs).  
  - **WHY:** Lets judges test all 3 Round 3 improvements in one click (`PRD_v3.md` §4.1 R3-7, `PLAN.md` 6.3).  
  - **HOW:** Attach `reviewButtonRef` in `InputView.tsx` and call `.focus()` inside `applyPreset()`.  
  - **VERIFY:** Keyboard-only walkthrough: Tab to example -> Enter -> focus lands on Review -> Enter -> expected results screen opens.

**Phase 3 Merge Gate:** Merge Dev A + Dev B. Verify `C1`, `C2`, `C3` (or cut log), `Q2`, `Q3`, `Q5`, 0 false conflicts, and all gates pass.

---

### PHASE 4 — Traceable Summary Layer (`R3-2`) + Optional Number Ambiguity (`N2`, `N3`) + Self-Hosted Fonts & A11y
**Goal:** Deliver Improvement 2 (`summary.ts` + `ProjectSummaryCard`), evaluate/ship `N2` & `N3` if clean, and resolve the Google Fonts privacy caveat + keyboard/mobile polish.

#### Dev A (Summary Engine + Optional `N2`/`N3`)
- [ ] **4A.1 Number Ambiguity `N2` (bare small budget) & `N3` (shared bare figure)** · `SHIP-IF-GREEN` · Needs: `3A.4`  
  - **Files:** [`src/engine/numbers.ts`](src/engine/numbers.ts), [`src/engine/classify.ts`](src/engine/classify.ts), [`src/engine/generators.ts`](src/engine/generators.ts) (question wording), `src/engine/__tests__/numbers.test.ts`.  
  - **WHAT:**  
    1. **N2:** A `budget` candidate with **no** currency symbol/code/word and numeric value `< BARE_BUDGET_THRESHOLD` (`1000`) becomes `Unclear` with `noteId: "currencyOrMagnitudeMissing"`.  
    2. **N3:** If a bare number (no unit/currency) matches a numeric value also present in another category (e.g., `"need 5 pages, budget is 5"`), downgrade the bare figure without unit/currency to `Unclear` with `noteId: "sharedFigure"`, preserving both `Quote` spans (`quotes: [otherQuote, budgetQuote]`).  
    3. **Question:** For `sharedFigure`, generate `"You wrote '<q1>' and '<q2>'. Which amount did you mean for the budget, and in which currency?"` and suppress duplicate generic budget question.  
    4. **Ship check:** Run across all samples; if false flags > 0 on any well-specified sample (`"5 pages and 5 days"`, `"£2,000 budget, two weeks"`), narrow or cut `N2`/`N3` and record in `PROJECT_STATUS.md`.  
  - **WHY:** Delivers `R3-3` without annoying users with false positives (`PRD_v3.md` §4.1).  
  - **VERIFY:** `"budget is 5"` -> `Unclear`; `"budget is ₹500"` & `"budget is 5k"` -> `Confirmed`; `"need 5 pages, budget is 5"` -> budget `Unclear` (`sharedFigure`), pages `Confirmed`; `"5 pages and 5 days"` -> 0 flags.

- [ ] **4A.2 Build `src/engine/summary.ts` (Per-Field Sentences, Role-Aware Figures, Project Summary)** · `MUST` · Needs: `3A.4`  
  - **Files:** `src/engine/summary.ts` (new), [`src/engine/types.ts`](src/engine/types.ts) (`ProjectSummary`, `SummaryClause`), [`src/engine/analyze.ts`](src/engine/analyze.ts), [`src/engine/generators.ts`](src/engine/generators.ts).  
  - **WHAT:**  
    1. **Per-field readable list:** Format multi-value Confirmed fields naturally: `["A", "B"]` -> `"A and B"`; `["A", "B", "C"]` -> `"A, B and C"` (preserving exact client-confirmed values, adding no invented words).  
    2. **Role-aware budget figures:** Format role-tagged budgets cleanly: `"Deposit ₹10,000; total ₹50,000"`.  
    3. **Project summary paragraph (`ProjectSummary`):** Deterministic clauses built **strictly from `Confirmed` findings** (`"Confirmed so far: deliverable, Website; size, 5 pages; features, Contact form and gallery; deadline, 20 January. 4 decisions still need confirming."` + `"1 conflicting detail needs a decision."` if conflicts > 0). If 0 Confirmed items, output plain `"No project details were confirmed yet. Use the questions tab to clarify scope with the client."`  
    4. Every `SummaryClause` stores `sourceFindingIds: string[]` pointing strictly to `Confirmed` finding IDs.  
  - **WHY:** Delivers Improvement 2 (`R3-2`) with zero LLM hallucination risk (`PRD_v3.md` §4.1).  
  - **VERIFY:** Unit tests in `src/engine/__tests__/summary.test.ts` covering multi-feature, deposit+total, conflict count, and nothing-confirmed inputs.

- [ ] **4A.3 Automated Summary Traceability Check (in Vitest + `report.ts`)** · `MUST` · Needs: `4A.2`  
  - **Files:** `src/engine/__tests__/summary.test.ts`, [`src/engine/__tests__/report.ts`](src/engine/__tests__/report.ts).  
  - **WHAT:** Assert across all samples that every `SummaryClause.sourceFindingIds` is non-empty and references **only** live `Confirmed` findings in `result.findings` (never `unclear`, `missing`, `conflict`, or `check`).  
  - **WHY:** Enforces `PRD_v3.md` §7.2 `100%` summary traceability metric.  
  - **VERIFY:** Negative test: swap one `sourceFindingId` to an `Unclear` ID and confirm check fails; `npm run test:report` reports `Summary traceability: 100.0%`.

#### Dev B (Summary UI + Self-Hosted Fonts + Accessibility & Mobile Polish)
- [ ] **4B.1 Build `ProjectSummaryCard.tsx` & Wire into `BriefTab.tsx` / `App.tsx`** · `MUST` · Needs: `4A.2`  
  - **Files:** `src/components/ProjectSummaryCard.tsx` (new), [`src/components/BriefTab.tsx`](src/components/BriefTab.tsx), [`src/components/ResultsView.tsx`](src/components/ResultsView.tsx), [`src/App.tsx`](src/App.tsx), [`src/engine/generators.ts`](src/engine/generators.ts).  
  - **WHAT:**  
    1. Render `ProjectSummaryCard` at the top of `BriefTab` with an editable `<textarea>` initialized from `analysis.summary.text`.  
    2. Editing updates `summaryText` state in `App.tsx` and sets `hasUnsavedEdits = true` (triggering the existing `"Re-running will replace your edits."` confirmation if user clicks Review again).  
    3. `formatBriefForCopy(fields, summaryText)` prepends the summary paragraph to copied brief text.  
  - **WHY:** Completes `PRD_v3.md` Flow D.  
  - **HOW:** Keep `analysis.summary` immutable; store user edits in separate `summaryDraft` state in `App.tsx`.  
  - **VERIFY:** Walk Flow D in browser: edit summary -> copy brief contains edited summary -> press Edit request & Review triggers overwrite confirmation.

- [ ] **4B.2 Self-Host Fonts (`@fontsource`) & Fix `index.html` Privacy Leak** · `ASK` / `MUST` · Needs: `0B.3`  
  - **Files:** [`package.json`](package.json), [`index.html`](index.html), [`src/main.tsx`](src/main.tsx), [`src/index.css`](src/index.css).  
  - **WHAT:**  
    - *(If `@fontsource` approved in 0B.3):* Install `@fontsource/plus-jakarta-sans`, `@fontsource/bricolage-grotesque`, `@fontsource/ibm-plex-mono` (weights 400, 500, 600, 700), import in `src/main.tsx`, and **remove** all `fonts.googleapis.com` / `fonts.gstatic.com` `<link>` tags from `index.html`.  
    - *(Fallback if not approved):* Update privacy copy in `InputView.tsx` to `"Your request text never leaves your browser"` and remove any offline claim.  
  - **WHY:** Eliminates the third-party Google Fonts network call discovered in `PRD_v3.md` §1.1 so `"zero server uploads / works locally"` is 100% true in Chrome DevTools Network tab.  
  - **VERIFY:** `npm run build`; run `npm run preview`, open DevTools Network tab on hard reload -> **0 external requests**.

- [ ] **4B.3 Keyboard, Screen-Reader & 360px Mobile Accessibility Pass** · `MUST` (manual) / `SHIP-IF-GREEN` (axe) · Needs: `2B.3`, `4B.1`  
  - **Files:** `tests/a11y-checklist.md` (or section in `PROJECT_STATUS.md`), plus minor ARIA fixes in [`src/components/`](src/components/) if found.  
  - **WHAT:** Audit and verify: (a) Tab order through `InputView`, `SummaryBar`, `OriginalPanel`, `AnimatedTabs` (ArrowLeft/ArrowRight), `ConflictCard` buttons, `Escape` selection clear; (b) no color-only status (`icon + label` everywhere); (c) collapsible `OriginalPanel` + 360px mobile viewport without horizontal overflow (`overflow-x-hidden`); (d) optional `vitest-axe` check if approved in `0B.3`.  
  - **WHY:** `PRD_v3.md` §4.1 R3-5 honest accessibility verification.  
  - **VERIFY:** Checklist signed off with exact findings; `npm test` & `npm run build` pass.

**Phase 4 Merge Gate:** Merge Dev A + Dev B. Verify `npm test`, `npm run test:report`, `npm run build`, `npm run graph:check`, and zero third-party network requests.

---

### PHASE 5 — Expanded Evaluation (40+ Samples), Performance & Round 3 Launch
**Goal:** Reach >= 40 test samples, print all `PRD_v3.md` §7.2 metrics, verify `<100 ms` performance, run usability tests, and finalize docs/screenshots/submission pack.

#### Dev A (Evaluation Corpus, Report Extension & Performance)
- [ ] **5A.1 Expand `samples.ts` from 22 to 40+ samples** · `MUST` · Needs: `4A.3`  
  - **Files:** [`src/engine/samples.ts`](src/engine/samples.ts) (or split sample groups under `src/engine/samples/` imported by `samples.ts`).  
  - **WHAT:** Add >= 18 new non-duplicate samples covering:  
    - Every `C1` (scope, deadline, budget) and `C2` (include vs exclude) acceptance row  
    - Every `PRD_v3.md` §4.1 must-not-flag case (repeats, ranges, deposits, 1-page + 5 sections, different units, hedges)  
    - `C3` tension cases (if shipped)  
    - `N1`–`N4` number cases + explicitly not-flagged cases (`"5 pages and 5 days"`, `"£2,000 budget, two weeks"`)  
    - Edge cases: Hindi/Devanagari script (`D10`), `> 5,000` char input, detailed conflict-free brief, adversarial guard payloads.  
  - **WHY:** Satisfies `PRD_v3.md` R3-6 (`>= 40` samples).  
  - **VERIFY:** `SAMPLE_REQUESTS.length >= 40` and no duplicate IDs/texts.

- [ ] **5A.2 Extend `report.ts` with all Round 3 Metrics & Performance Timing** · `MUST` · Needs: `5A.1`  
  - **Files:** [`src/engine/__tests__/report.ts`](src/engine/__tests__/report.ts).  
  - **WHAT:** Print and assert thresholds for:  
    - Quote integrity (including both Conflict quotes): `100%`  
    - Hedged false-Confirmed: `0%`  
    - Brief safety (including no leaked Conflict values): `100%`  
    - Adversarial guard drops: `100%`  
    - Conflicts caught (`>= 90%`) & false conflicts (`0`)  
    - Ambiguity cases caught (`>= 80%`) & false flags (`0`)  
    - Summary traceability: `100%`  
    - Timing: total corpus ms + **worst-case 5,000-char single-request ms** (`< 100 ms`).  
  - **WHY:** Produces measured, copy-ready proof for the Round 3 submission pack and CI artifacts (`PRD_v3.md` §7.2).  
  - **VERIFY:** `npm run test:report` exits 0 and prints every metric cleanly.

- [ ] **5A.3 Triage report misses, audit regexes & lock final baseline diff list** · `MUST` · Needs: `5A.2`  
  - **Files:** Engine files as needed (small targeted fixes + tests), `src/engine/__tests__/baseline.test.ts`, [`PROJECT_STATUS.md`](PROJECT_STATUS.md).  
  - **WHAT:** Fix any metric below target; audit regexes in `extractors.ts` & `lexicons.ts` for nested quantifiers; verify every intentional diff from the original 22 frozen samples is documented with a 1-line reason.  
  - **VERIFY:** All 40+ samples pass; 5,000-char timing `< 100 ms`; `npm test` & `npm run test:report` green.

#### Dev B (Compliance, Screenshots, Honest README, Usability QA & Live Verification)
- [ ] **5B.1 Add `LICENSE`, audit Aceternity UI components & capture real screenshots** · `ASK` / `MUST` · Needs: `4B.2`, `4B.3`  
  - **Files:** `LICENSE` (new), `docs/screenshots/findings-conflict.png`, `brief-summary.png`, `questions.png` (new), [`src/components/ui/*`](src/components/ui/).  
  - **WHAT:**  
    1. Add team-chosen `LICENSE` (e.g., MIT).  
    2. Confirm license compatibility of adapted `src/components/ui/` components (`animated-tabs.tsx`, `card-spotlight.tsx`, `text-generate-effect.tsx`) and document in `README.md`.  
    3. Capture 3 real desktop screenshots from the running app showing: Findings with a Conflict card, Brief with ProjectSummaryCard, and Questions tab.  
  - **WHY:** Resolves `PRD_v3.md` §1.2 missing-license and missing-screenshot gaps.  
  - **VERIFY:** `LICENSE` present; all 3 PNGs exist and render cleanly.

- [ ] **5B.2 Rewrite `README.md` strictly from verified facts** · `MUST` · Needs: `5A.3`, `5B.1`  
  - **Files:** [`README.md`](README.md).  
  - **WHAT:** Update `README.md` using **only measured numbers and implemented features**:  
    - Exact `npm test` count, `npm run test:report` 40+ sample metrics, `5,000`-char limit, Tailwind v4 stack, `LICENSE` link, embedded `docs/screenshots/*.png`.  
    - Move Contradiction Detection, Summary Layer, and Number Ambiguity Checks to **Delivered**.  
    - Update "What does not work yet / Known limitations" honestly (e.g., romanised Hindi not detected, `"blog section"` classification limit, no saved history).  
    - Explicit AI & tool disclosure (React, Vite, TypeScript, Tailwind v4, Lucide, Fontsource, Aceternity UI patterns, Vitest, GitHub Actions, Vercel, plus Kiro/Claude/AI coding assistance).  
  - **WHY:** Eliminates every Round 2 vs repo discrepancy (`PRD_v3.md` §1.2).  
  - **VERIFY:** Every claim in `README.md` maps 1:1 to an observed file, screenshot, or command output.

- [ ] **5B.3 5-Person Usability Test + Top Fixes + Gate 6 Live Check + Submission Pack** · `MUST` · Needs: `5B.2`  
  - **Files:** `docs/USABILITY_NOTES.md` (new), `docs/ROUND3_SUBMISSION.md` (new).  
  - **WHAT:**  
    1. Run 5 outside testers through: paste/example -> Review -> explain Conflict card -> edit & copy questions. Target: `>= 4/5` complete unaided & understand Conflict card. Time-box small fixes (`<= 2 h`) with tests.  
    2. Deploy to Vercel; open live URL in a **private/incognito window**, run all 3 built-in examples, check DevTools Network tab for **0 third-party requests** and **0 storage entries** (Gate 6).  
    3. Assemble submission pack: commit-history verification (`git log` showing each team member's real commits, clarifying `Neev190`), contribution statements, privacy/accessibility explanation, saved `npm run test:report` output, and final release tag.  
  - **VERIFY:** Gates 1–7 all green on the tagged commit; Vercel live deployment matches tag.

---

## 5. Summary Parallel Schedule (At a Glance)

| Phase | Dev A (Engine & Evaluation) | Dev B (Derivations, UI & Platform) | Sync / Merge Point |
| :--- | :--- | :--- | :--- |
| **Phase 0** | `0A.1` Sync `origin/main` -> `0A.2` Freeze 22-sample baseline | `0B.1` `config.ts` -> `0B.2` CI + `noNetwork.test.ts` -> `0B.3` `@theme` tokens | Merge to `main` (CI green) |
| **Phase 1** | `1.0` Types/Guard contract -> `1A.1` Lexicons -> `1A.2` `numbers.ts` (`N1`,`N4`) -> `1A.3` `extractBudget` | *(wait 1.0)* `1B.1` `NoteChip` -> `1B.2` `useCopy` alert -> `1B.3` ErrorBoundary | Merge Phase 1 (D1, D2, D8 fixed) |
| **Phase 2** | `2A.1` `conflicts.ts` (`C1` scope) -> `2A.2` Guard both-quotes + counts | `2B.1` Conflict Brief/Checklist/Qs -> `2B.2` `ConflictCard`/`SummaryBar` -> `2B.3` Dual select + `Escape` | Merge Phase 2 (Flow B live) |
| **Phase 3** | `3A.1` Ranges/Roles -> `3A.2` `Q5` + `C1` Dates/Budgets -> `3A.3` `D7`/`D9`/`C2` -> `3A.4` `C3` | `3B.1` Category Conflict copy + `CheckThisCard` -> `3B.2` `LanguageNotice` -> `3B.3` 3 Examples | Merge Phase 3 (All conflicts + Q2/Q3) |
| **Phase 4** | `4A.1` `N2`/`N3` (`SHIP-IF-GREEN`) -> `4A.2` `summary.ts` -> `4A.3` Traceability test | `4B.1` `ProjectSummaryCard` -> `4B.2` Fontsource self-host -> `4B.3` A11y & 360px pass | Merge Phase 4 (Summary + Privacy) |
| **Phase 5** | `5A.1` 40+ Samples -> `5A.2` `report.ts` metrics -> `5A.3` Triage & `<100ms` check | `5B.1` `LICENSE` + Screenshots -> `5B.2` `README.md` -> `5B.3` 5-user QA + Gate 6 + Tag | Final Release Tag & Submit |
