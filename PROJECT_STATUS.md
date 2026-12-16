# BriefReady — Project Status, Readiness Audit & General-Request Analysis

**Snapshot Date:** 2026-12-16  
**Workspace Branch:** `feat/contradictions-and-guarded-ai` (branched from `origin/main` at `8d27fb4`)  
**Target Milestone:** Round 3 Production Release ([PRD_v3.md](./PRD_v3.md), [PLAN.md](./PLAN.md), [FINAL_IMPLEMENTATION_PLAN.md](./FINAL_IMPLEMENTATION_PLAN.md))

---

## 0. Current Progress Update (2026-12-16)

**Completed & Verified on `feat/contradictions-and-guarded-ai` (Phases 0–4 of `FINAL_IMPLEMENTATION_PLAN.md` DONE):**
- **Phase 0 (Foundation — DONE):** Synced `origin/main` (`8d27fb4`), froze 22-sample JSON baseline ([`baseline.test.ts`](src/engine/__tests__/baseline.test.ts)), centralized limits in [`src/config.ts`](src/config.ts), added GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)), and added secret/storage scan ([`noNetwork.test.ts`](src/engine/__tests__/noNetwork.test.ts)).
- **Phase 1 (Multi-Quote Contract, `N1`/`N4` Numbers & UI Resilience — DONE):** Extended [`types.ts`](src/engine/types.ts) & [`guard.ts`](src/engine/guard.ts), built [`numbers.ts`](src/engine/numbers.ts) (`5 hundred`, `2 lakh`, `3 crore`, `1.5 million`, unreadable fallback, `"two thousand pounds"`), [`NoteChip.tsx`](src/components/NoteChip.tsx), [`useCopy.ts`](src/hooks/useCopy.ts) + failure `role="alert"`, and [`ErrorBoundary.tsx`](src/components/ErrorBoundary.tsx) + analysis error banner.
- **Phases 2 & 3 (`R3-1` Contradiction Detection, `D10` Language Notice, Judge Examples — DONE):** `C1` (scope, deadline, budget + `laterMayBeCorrection`), `C2` (include vs. exclude), `C3` (`"Check this"` tension), `D3` budget ranges, `D4` role-aware budgets, `D7`/`D9` login & members area, `Q5` duplicate merge, Conflict-aware Brief/Checklist/Questions, [`ConflictCard.tsx`](src/components/ConflictCard.tsx), [`CheckThisCard.tsx`](src/components/CheckThisCard.tsx), [`QuotePair.tsx`](src/components/QuotePair.tsx), 4-tile [`SummaryBar.tsx`](src/components/SummaryBar.tsx), dual-quote highlighting + `Escape` clear, [`language.ts`](src/engine/language.ts) + [`LanguageNotice.tsx`](src/components/LanguageNotice.tsx), and 3 judge-ready examples in [`InputView.tsx`](src/components/InputView.tsx).
- **Phase 4 (`R3-2` Traceable Summary, `N2`/`N3` Number Ambiguity, Self-Hosted Fonts & A11y — DONE):**
  - `N2` & `N3`: Shipped cleanly with 0 false flags (`BARE_BUDGET_THRESHOLD = 1000`, `sharedFigure` dual-quote highlight + targeted currency question in [`numbers.ts`](src/engine/numbers.ts) & [`generators.ts`](src/engine/generators.ts)).
  - Traceable Summary: [`summary.ts`](src/engine/summary.ts) (`formatConfirmedList`, `formatRoleAwareBudgets`, `buildProjectSummary`, `verifySummaryTraceability`), [`summary.test.ts`](src/engine/__tests__/summary.test.ts), `Summary traceability` check in [`report.ts`](src/engine/__tests__/report.ts), and editable [`ProjectSummaryCard.tsx`](src/components/ProjectSummaryCard.tsx) + copy prepend in [`BriefTab.tsx`](src/components/BriefTab.tsx) & [`App.tsx`](src/App.tsx).
  - Self-hosted fonts & A11y: `@fontsource/plus-jakarta-sans`, `@fontsource/bricolage-grotesque`, `@fontsource/ibm-plex-mono` imported in [`src/main.tsx`](src/main.tsx), Google Fonts links removed from [`index.html`](index.html), and keyboard/ARIA/360px checklist recorded in [`docs/A11Y_CHECKLIST.md`](docs/A11Y_CHECKLIST.md).
- **Guarded Groq AI (`/api/analyze` — DONE):** Server-side Groq serverless route (`GROQ_API_KEY` never exposed to browser), automatic model discovery/fallback, [`aiAdapter.ts`](src/engine/aiAdapter.ts) verbatim offset resolution + deterministic hedge safety + `guard()`, and [`aiClient.ts`](src/engine/aiClient.ts) automatic rule-based fallback.
- **Remaining Phase (Still `[ ]`):** Phase 5 (`40+` samples evaluation, `LICENSE`, screenshots, `README.md` rewrite, 5-user usability QA, Gate 6 live Vercel check).

---

## 1. Historical Baseline Audit (2026-12-15 Snapshot) & General-Request Analysis

**Your intuition is right.** As built today, BriefReady is a **strong deterministic MVP for standard web/digital freelance briefs**, **not** a general-request classifier.

Specifically, regarding **Round 3 Phase 1** (*Contradiction Detection + Opt-In Guarded AI `/api/analyze` + Offline Fallback*):

1. **Neither half of Phase 1 exists in the codebase yet.** There is no contradiction detector, no `conflict` finding type, and no `/api/analyze` serverless AI route on `main` or `dynamic-questions`.
2. **Even if rule-based Contradiction Detection is added first, the offline engine still cannot classify general requests reliably.** Its extractors use closed regex allowlists (16 deliverables, 20 features, 16 tech names, 12 hosting providers, 15 scope units) heavily biased toward web/app agency work. Any request outside those patterns—or phrased conversationally—gets missed, triggers `noDetailsFound`, or leaks false `Missing` items.
3. **Phase 1's Guarded AI Brain (`/api/analyze`) is the mechanism that unlocks general requests**, because an LLM can semantically interpret arbitrary domains, implicit requirements, and non-numeric contradictions while still passing every quote through `guard()` in [`src/engine/guard.ts`](src/engine/guard.ts).
4. **However, three structural bottlenecks in the shared schema will still limit general requests unless addressed alongside Phase 1:**
   - The closed 12-category union (`Category` in [`src/engine/types.ts`](src/engine/types.ts)) and 11 mandatory categories (`REQUIRED_DECISION_CATEGORIES` in [`src/engine/requiredDecisions.ts`](src/engine/requiredDecisions.ts)) force `hosting` and `technology` onto non-technical requests (addressed partially in Phase 2, but already affects general requests in Phase 1).
   - Several offline regex gaps actively misclassify natural-language general phrasing (for example, budget caps like `"under $500"` or `"up to ₹20k"` match `$500`/`₹20k` as **Confirmed** instead of **Unclear**).
   - There is no classification/triage layer for **out-of-scope or non-project general messages** (e.g., meeting invites, support tickets, open-ended consulting inquiries, or multi-thread forwards) vs. buildable project briefs.

---

## 2. Current Project State (What Actually Exists Today)

### 2.1 Architecture Overview (MVP / Version 1)

BriefReady is currently a **100% client-side React + TypeScript + Vite SPA** with zero backend routes, zero AI calls, zero persistence (`localStorage`/cookies), and zero file upload/export features:

- **Deterministic Pipeline** ([`src/engine/analyze.ts`](src/engine/analyze.ts)):
  1. `segmentClauses` ([`src/engine/segment.ts`](src/engine/segment.ts)) — splits sentences/clauses while preserving exact `[start, end)` character offsets.
  2. `extractAllCandidates` ([`src/engine/extractors.ts`](src/engine/extractors.ts)) + `VAGUE_LEXICON` ([`src/engine/lexicons.ts`](src/engine/lexicons.ts)) — regex extraction across 12 categories.
  3. `classifyText` ([`src/engine/classify.ts`](src/engine/classify.ts)) — clause-level negation-to-exclusion flipping, clause/adjacent hedge downgrades (`Confirmed -> Unclear`), and longest/most-cautious overlap resolution.
  4. `buildMissingFindings` ([`src/engine/requiredDecisions.ts`](src/engine/requiredDecisions.ts)) — checks 11 required categories and emits `MissingFinding` entries when neither `PresentFinding` nor an exclusion settles the category.
  5. `guard` ([`src/engine/guard.ts`](src/engine/guard.ts)) — enforces exact verbatim integrity: `text.slice(start, end) === quote`, non-empty quote, valid integer bounds.
- **Output Generators** ([`src/engine/generators.ts`](src/engine/generators.ts)):
  - `buildBrief`: 12 fixed `BriefField` entries; unconfirmed fields strictly stay `"To be confirmed"` (with UI-only `unclearHints`).
  - `buildChecklist`: confirmed `deliverable`/`scope`/`feature`/`content`/`revisions` items + `"To be confirmed: <topic>"` items for unresolved categories.
  - `buildQuestions`: at most 1 question per unresolved category, ordered `first -> next -> later`, using randomized/deterministic template variations (see branch drift below).
- **UI** ([`src/App.tsx`](src/App.tsx), [`src/components/`](src/components/)):
  - `InputView` (paste box, 5,000-char limit, 15-char min, 3 presets, landing explainer) -> `ResultsView` (`SummaryBar` with `N of N quotes verified` badge, sticky `OriginalPanel` with clickable bi-directional highlights, and 4 tabs: `FindingsTab`, `BriefTab` editable, `ChecklistTab` editable/checkable/add/remove, `QuestionsTab` selectable/editable).

### 2.2 Verification & Branch Hygiene Snapshot

Commands run directly on the current workspace (`dynamic-questions` at `a4f8b4c`):

| Check | Result | Notes |
| :--- | :--- | :--- |
| `npm test` | **1 failed, 16 passed** (4 files, 17 tests) | Fails in [`src/engine/__tests__/generators.test.ts`](src/engine/__tests__/generators.test.ts#L95-L96) because `a4f8b4c` introduced `Math.random()` question variations while the test asserts fixed substrings (`"2 reference"`, `"specific calendar date"`). |
| `npm run test:report` | **Passed** | 22 samples, `121/121` (100%) quote integrity, `0` span overlaps, `116/116` expectation accuracy, `0/30` hedged false-Confirmed, `264/264` brief safety, `2/2` adversarial guard drops (~43 ms). |
| `npm run build` | **Passed** | `tsc -b && vite build` clean (`dist/assets/index-BwGmGjLH.js`, 461.17 kB). |

**Critical Git Branch Drift Observed:**
- `origin/main` is ahead of local `main` (`bf1a06e`) and `dynamic-questions` (`a4f8b4c`) with commits `fc360ac` (*make question and greeting variations deterministic*) and `8d27fb4` (*handle budget ranges with prefix and 'with maybe' clause splits*).
- An older branch `feature/dynamic-questions-groq-llm` (`fb8f8c0`, `582cd92`) experimented with Groq only for question phrasing and was superseded before `main` converged.
- **Immediate hygiene action before Phase 1 coding:** Sync `main` with `origin/main` and branch fresh Phase 1/2/3 feature branches from `origin/main` so you don't build on stale code with a failing test.

---

## 3. Deep Audit: Can It Handle & Classify General Requests?

### 3.1 What General Requests Actually Look Like in Production

Outside curated MVP samples, client requests arrive as:
1. **Non-web / non-software freelance & agency work** (SEO audit, HubSpot/CRM setup, pitch deck, copywriting, podcast/video editing, Notion/Airtable automation, UI/UX audit, packaging design, data migration).
2. **Conversational, noisy, or forwarded emails/WhatsApp dumps** (greetings, backstory, implicit requirements like *"customers should be able to pay online and book slots without calling us"*, multi-person threads).
3. **Indirect/natural constraints** (*"launch by Q2"*, *"mid-May"*, *"under $1,500"*, *"max 25k"*, *"monthly retainer"*, *"around fifty thousand"*).
4. **General non-build inquiries** (*"Can we hop on a call tomorrow to discuss a partnership?"*, *"Our site is down, help!"*, *"Looking for ongoing consulting 10 hrs/week"*).

### 3.2 Exact Failure Modes in the Current Codebase

| Area | What Current Code Does | Why General Requests Fail |
| :--- | :--- | :--- |
| **Deliverables** ([`extractors.ts`](src/engine/extractors.ts#L74-L141)) | Matches only 16 hardcoded nouns (`website`, `landing page`, `web app`, `mobile app`, `e-commerce store/shop`, `brand identity`, `social media posts`, `dashboard`, `portfolio`, `brochure`, `poster`, `video`, `logo`, `app`, `blog`, `newsletter`). | Requests like *"SEO audit"*, *"CRM migration"*, *"pitch deck"*, *"Shopify speed optimization"*, *"AI chatbot"*, *"copywriting"* produce **Missing Deliverable** or `noDetailsFound = true`. |
| **Features** ([`extractors.ts`](src/engine/extractors.ts#L425-L461)) | Matches 20 hardcoded regexes (`contact form`, `booking`, `payment`, `checkout`, `cart`, `login`, `sign up`, `admin panel`, `gallery`, `search`, `chat`, `whatsapp button`, `map`, `multi-language`, `dark mode`, `ordering`, `reviews`). | Anything else—*analytics, Stripe/Razorpay, user roles, notifications, CSV export, API/webhooks, CMS, calendar sync, SEO, file upload, reporting*—is silently ignored. |
| **Scope Units** ([`extractors.ts`](src/engine/extractors.ts#L146-L180)) | Matches 15 unit words (`pages`, `screens`, `views`, `sections`, `videos`, `posters`, `brochures`, `posts`, `logo concepts`, `concepts`, `items`, `products`, `modules`). | Misses *slides, decks, articles, words, hours/week, months, endpoints, workflows, emails, reels, minutes*. |
| **Budget Cap False-Confirmed Bug** ([`extractors.ts`](src/engine/extractors.ts#L298-L354) + [`lexicons.ts`](src/engine/lexicons.ts#L91-L124)) | `symbolBudgetRe` matches `$500` / `₹20k`; `lexicons.ts` hedges do **not** include `"under"`, `"max"`, `"up to"`, `"below"`, `"less than"`, `"at most"`, `"budget cap"`, `"starting at"`. | `"Budget under $500"` or `"max ₹20k"` is wrongly marked **Confirmed: `$500`** instead of **Unclear** (an upper bound is not an agreed fixed budget). Also misses `"50k"` without currency word, `"2 lakhs"`, word numbers (`"five hundred dollars"`). |
| **Deadlines** ([`extractors.ts`](src/engine/extractors.ts#L188-L293)) | Handles `DD Month`, `Month DD`, `YYYY-MM-DD`, `DD/MM/YYYY`, weekdays, `next/this week|month`, `in N days|weeks`. | Misses `"by Q2"`, `"end of Q1"`, `"mid-May"`, `"early June"`, `"first week of March"`, `"before Diwali"`, `"ASAP"` works via lexicon, `"2026-Q3"` fails. Note also `"on Mon"` without preposition vs `"Monday"` behaves differently, and `"20/01/2027"` vs US `"01/20/2027"` isn't disambiguated. |
| **Tech & Hosting** ([`extractors.ts`](src/engine/extractors.ts#L466-L550)) | Fixed lists of 16 tech terms and 12 hosting providers; bare `"hosting"`/`"domain"` is Unclear. | Misses Python, TypeScript, Supabase, Firebase (listed only under hosting!), Postgres, Stripe, Zapier, HubSpot, Framer, Bubble, Render, Railway, Azure, GCP. Also treats Firebase solely as `hosting` even when meant as backend/auth/DB. |
| **Negation Edge Cases** ([`classify.ts`](src/engine/classify.ts#L21-L68)) | Only flips `feature`, `deliverable`, `hosting`, `revisions` when preceded in the same clause by negation triggers. | Cannot flip negated `technology` (*"no WordPress"*), `content` (*"don't need copywriting"*), or cross-clause exclusions; `extractExplicitExclusions` only checks 21 hardcoded target nouns. |
| **Required Decisions** ([`requiredDecisions.ts`](src/engine/requiredDecisions.ts#L3-L15)) | Hardcodes 11 mandatory categories for **every** input regardless of domain. | Asking a logo designer, video editor, or copywriter about `Hosting and domain` and `Technology` makes the output feel broken on non-web requests. |
| **No General Request Triage** ([`analyze.ts`](src/engine/analyze.ts)) | Assumes every non-empty string >= 15 chars is a freelance project brief. | Cannot distinguish a **project brief** from a **support/bug report**, **retainer/hiring inquiry**, **meeting/scheduling ping**, or **non-project general text**, beyond `noDetailsFound`. |
| **Input Length Cap** ([`InputView.tsx`](src/components/InputView.tsx#L5)) | `MAX_INPUT_CHARS = 5000`. | Too tight once Phase 2 adds multi-page client RFP PDFs or long email threads. |

### 3.3 Verdict for Phase 1

- **Rule-only Phase 1 (Contradiction Detection without AI):** Can only detect numeric/date/budget conflicts on phrases the regexes already recognize. **Not enough for general requests.**
- **Full Phase 1 (Contradiction Detection + Opt-In Guarded AI `/api/analyze` + Offline Fallback):**
  - **In AI mode:** **Yes**, an LLM behind `/api/analyze` can classify general requests, extract domain-agnostic deliverables/features/constraints, and detect semantic contradictions—*provided* the AI prompt returns exact verbatim substrings + character offsets (or the server resolves offsets deterministically via exact substring matching before `guard()` runs) AND `BriefReady` avoids forcing irrelevant web-only `Missing` items.
  - **In Offline fallback mode:** It remains **limited to the deterministic rules** unless you also harden the offline extractors (fix budget cap hedges, expand deliverable/scope/date patterns, add general action-noun fallback extraction, and add request-kind detection).

---

## 4. Problem Statement & Round 3 Readiness Matrix

### 4.1 Core Problem Statement ([`BriefReady_Problem_Statement.md`](BriefReady_Problem_Statement.md))

| Requirement | Status | Evidence / Gap |
| :--- | :---: | :--- |
| Accept one pasted request & display original alongside review | **Done** | [`InputView.tsx`](src/components/InputView.tsx), [`OriginalPanel.tsx`](src/components/OriginalPanel.tsx) |
| Extract deliverables, features, constraints, dates, responsibilities | **Partial** | Works well for standard web/app/print/video patterns; fails on general/unlisted domains |
| Label Confirmed / Unclear / Missing with verbatim quotes | **Done (for matched patterns)** | [`guard.ts`](src/engine/guard.ts) enforces 100% verbatim slice integrity |
| Flag vague terms & unsettled decisions | **Done** | [`lexicons.ts`](src/engine/lexicons.ts), [`requiredDecisions.ts`](src/engine/requiredDecisions.ts) |
| Editable brief & checklist using only Confirmed details (`To be confirmed` otherwise) | **Done** | [`generators.ts`](src/engine/generators.ts), [`BriefTab.tsx`](src/components/BriefTab.tsx), [`ChecklistTab.tsx`](src/components/ChecklistTab.tsx) |
| Prioritized, copyable client questions | **Done (test drift)** | [`QuestionsTab.tsx`](src/components/QuestionsTab.tsx); `generators.test.ts` failing on `dynamic-questions` branch |

### 4.2 Round 3 Build Plan ([`Round3.md`](Round3.md))

| Phase | Deliverable | Current Status | What Needs to Be Built |
| :--- | :--- | :---: | :--- |
| **Phase 1** | **1A. Contradiction Detection** (scope, deadline, budget, semantic conflicts with both verbatim quotes & offsets) | **Not Started (0%)** | Add `ConflictFinding` (or `conflicts: Conflict[]`) in `types.ts`, guard both quotes in `guard.ts`, detect rule-based + AI conflicts, render in `SummaryBar`, `OriginalPanel`, `FindingsTab`, `BriefTab` (mark conflicted category unresolved, not Confirmed!), and `QuestionsTab`. |
| **Phase 1** | **1B. Opt-In Guarded AI (`/api/analyze`) + Offline Fallback** | **Not Started (0%)** | Create Vercel serverless endpoint `api/analyze.ts` (key strictly server-side), add AI toggle in UI, normalize/verify exact `[start, end)` offsets before `guard()`, auto-fallback to `analyze()` on toggle-off / offline / rate-limit / missing key. |
| **Phase 1** | **1C. General Request Classification Hardening** *(recommended addition)* | **Gap Identified** | Fix budget-cap false Confirmed (`under`, `max`, `up to`), expand date/scope/deliverable extractors, handle multi-category/general requests cleanly in both AI schema and offline fallback. |
| **Phase 2** | **2A. Dynamic Context-Aware Questions & Impact Ranking** | **Not Started (0%)** | Detect project/deliverable domain (`website`, `logo_brand`, `mobile_app`, `video`, `general`), skip irrelevant categories (`hosting`/`technology` for logo/video), adapt `buildQuestions()` & `buildMissingFindings()` & AI prompt, rank by price/timeline impact. |
| **Phase 2** | **2B. Browser-Side Input PDF Upload** | **Not Started (0%)** | Add client-side PDF text extraction (e.g., `pdfjs-dist`), raise or adapt `MAX_INPUT_CHARS` for multi-page PDFs, preserve exact character offsets on extracted text for `OriginalPanel` & `guard()`. |
| **Phase 3** | **3A. Browser-Side Output PDF Export** | **Not Started (0%)** | Add Download PDF on `ResultsView` (e.g., `jspdf` + `jspdf-autotable` or clean print/PDF builder) reflecting **live edits** across Summary, Conflicts, Findings, Brief, Checklist, and Questions. |
| **Phase 3** | **3B. Real Freelancer QA, Accessibility & Round 3 Docs** | **Not Started (0%)** | Usability log (before/after edits), cross-device/keyboard QA, Round 3 report, privacy/security/responsible-design disclosure, known limitations & roadmap. |

---

## 5. Recommended Production Upgrade Path

### Step 0 — Repository & Test Baseline Cleanup (Before Feature Work)
1. Sync local `main` with `origin/main` (`fc360ac` + `8d27fb4`) so `npm test`, `npm run test:report`, and `npm run build` are all 100% green on `main`.
2. Archive or delete stale local branches (`dynamic-questions`, `feature/dynamic-questions-groq-llm`) once merged/verified.
3. Follow `Round3.md` branch naming (`feat/phase1-contradictions-ai`, `feat/phase2-dynamic-pdf-input`, `feat/phase3-pdf-export-qa`).

### Step 1 — Phase 1 Production Readiness (Contradictions + Guarded AI + General Requests)
1. **Types & Guard first (`src/engine/types.ts`, `src/engine/guard.ts`):**
   - Introduce `ConflictFinding` (carrying `quoteA`, `startA`, `endA`, `quoteB`, `startB`, `endB`, `category`, `conflictType`, `note`).
   - Update `guard()` so both spans of every conflict are verbatim-checked (`text.slice(startA, endA) === quoteA` and `text.slice(startB, endB) === quoteB`).
   - Enforce the safety rule: **a conflicted category must NEVER appear as Confirmed in `buildBrief()`** — keep it `"To be confirmed"` with conflict warning hints and generate a high-priority clarification question.
2. **Offline Contradiction Detector (`src/engine/conflicts.ts`):**
   - Flag multiple distinct `scope` quantities (unless clearly sub-components), multiple distinct `deadline` dates, multiple distinct `budget` figures, and feature/exclusion contradictions (e.g., `"blog"` confirmed + `"no blog"` excluded in the same message).
3. **Offline General-Request Hardening (`src/engine/lexicons.ts`, `extractors.ts`):**
   - Add upper/lower bound hedges (`under`, `up to`, `max`, `maximum`, `at most`, `below`, `less than`, `minimum`, `at least`, `starting at`) as adjacent hedges so `"under $500"` becomes `Unclear`, never `Confirmed`.
   - Expand deliverable, feature, scope-unit, and date patterns (`Q1`–`Q4`, `mid-<Month>`, `early/late <Month>`, `lakhs`, hourly/monthly retainers, consulting/audit/migration/design deliverables).
4. **Serverless Guarded AI (`api/analyze.ts` + client `src/engine/analyzeWithAI.ts`):**
   - Accept `{ text, mode }` on `/api/analyze` using server-only env vars (never `VITE_*`).
   - Return structured findings + conflicts with exact verbatim quotes; resolve `[start, end)` safely on raw `text` if the model omits/miscounts indices, then run `guard()` on the final result (non-matching quotes are dropped cleanly).
   - Wrap with deterministic offline fallback (`analyze(text)`) whenever AI is disabled, offline, unconfigured, times out, or rate-limited.

### Step 2 — Phase 2 & Phase 3 Execution
- **Phase 2:** Deliverable-domain classification (`classifyDomain`) that drives `requiredDecisions.ts`, `generators.ts`, and AI prompts so non-web requests skip `hosting`/`technology`, plus browser-side PDF extraction (`pdfjs-dist`) and higher character cap for PDFs.
- **Phase 3:** Browser-side PDF export reflecting React state (live user edits in Brief/Checklist/Questions) + documented freelancer usability sessions + Round 3 submission package.
