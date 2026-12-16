# BriefReady — Agent Operating Guide (`agent.md`)

This repository is transitioning from the **BriefReady Version 1 MVP** into the **Round 3 Production Release**. Follow this guide on every session to save context, avoid regressions, and keep the code review graph synchronized.

---

## 1. Context-First Rule (Read the Graph, Not the Whole Repo)

Before reading source files or searching broadly:

1. **Read [`CODE_REVIEW_GRAPH.md`](CODE_REVIEW_GRAPH.md)** (and optionally [`code-review-graph.json`](code-review-graph.json) for machine lookup) to infer:
   - Exact module responsibilities, exports, and `importedBy` blast radius.
   - Which downstream components/tests are affected via the **Change-Impact Matrix**.
2. **Read [`FINAL_IMPLEMENTATION_PLAN.md`](FINAL_IMPLEMENTATION_PLAN.md)** and **[`PROJECT_STATUS.md`](PROJECT_STATUS.md)** when starting Phase 0–5 work or checking current gaps.
3. **Read [`PRD_v3.md`](PRD_v3.md)**, **[`ARCHITECTURE .md`](ARCHITECTURE%20.md)**, **[`PLAN.md`](PLAN.md)**, and **[`BriefReady_Problem_Statement.md`](BriefReady_Problem_Statement.md)** for authoritative Round 3 specs and judging criteria (`PRD_v3.md` / `PLAN.md` supersede `Round3.md`: Round 3 is 100% browser-only, deterministic, with zero backend/AI/storage).
4. **Targeted reads only:** Open only the specific files listed in the graph for your task rather than reading all of `src/`.

---

## 2. Mandatory Update & Verification Workflow (On Every Change)

Whenever you create, edit, rename, or delete code in `src/` or `api/`:

1. **Update the Code Review Graph:**
   ```bash
   npm run graph:update
   ```
   This AST-parses `src/` and `api/` via [`scripts/update-review-graph.ts`](scripts/update-review-graph.ts) and refreshes [`CODE_REVIEW_GRAPH.md`](CODE_REVIEW_GRAPH.md) + [`code-review-graph.json`](code-review-graph.json).
   - If you introduce a new architectural invariant, API route, or change-impact rule, also update Sections 1–3 of [`CODE_REVIEW_GRAPH.md`](CODE_REVIEW_GRAPH.md) (outside the `GRAPH:START`/`GRAPH:END` markers).
2. **Run all verification gates before completing work or merging:**
   ```bash
   npm test
   npm run test:report
   npm run build
   npm run graph:check
   ```
   All four must pass with zero errors before merging to `main`.

---

## 3. Non-Negotiable Engineering Rules

1. **Evidence Guard (`src/engine/guard.ts`):**
   - Every Confirmed/Unclear finding and **both quotes** of every Conflict/Check finding **must** satisfy `text.slice(start, end) === quote` with `0 <= start < end <= text.length` and non-empty `quote`.
   - Never bypass `guard()`, and never mutate the raw input `text` before slicing offsets.
2. **No Silent Assumptions (`src/engine/classify.ts`, `src/engine/generators.ts`):**
   - Unresolved, hedged, relative, or conflicted Brief fields **must** stay `"To be confirmed"` in `buildBrief()`.
   - UI-only hints (`unclearHints`) must never leak into `formatBriefForCopy()` (conflict notes may appear only for conflicted fields).
   - Negated items flip to `Confirmed` `exclusion`—never `Confirmed` wanted features.
   - `resolveOverlaps()` must maintain strictly non-overlapping `[start, end)` spans for `OriginalPanel`.
3. **Zero Client-Side Secrets & Guarded AI (`api/analyze.ts`, `src/engine/aiAdapter.ts`):**
   - `GROQ_API_KEY` belongs **strictly** in server environment variables inside Vercel serverless route [`api/analyze.ts`](api/analyze.ts) — never in `VITE_*` variables, browser bundles, or `localStorage`.
   - Every AI finding/conflict must pass [`guard()`](src/engine/guard.ts) verbatim verification and deterministic hedge/vague downgrades in [`aiAdapter.ts`](src/engine/aiAdapter.ts).
   - [`aiClient.ts`](src/engine/aiClient.ts) must always fall back automatically to deterministic `analyze(text)` when AI is toggled off, offline, unconfigured, or rate-limited.
   - `src/engine/` core rules (`analyze.ts`, `classify.ts`, `conflicts.ts`, `guard.ts`, `generators.ts`) stay pure with no `localStorage`, cookies, or analytics.
4. **Preserve UI Layout & Accessibility:**
   - Keep `OriginalPanel` on the left (clickable highlights synced bi-directionally with `FindingsTab`) + `Findings`, `Brief`, `Checklist`, and `Questions` tabs on the right + the `N of N quotes verified` badge in `SummaryBar`.
   - Use fixed vocabulary (`Confirmed`, `Unclear`, `Missing`, `Conflict`, `Check this`, `To be confirmed`; tiers `Ask first`, `Ask next`, `Can wait`) and icon + text (never color alone).
   - Keep keyboard navigation (`focus-visible` rings, `Escape` to clear selection), reduced-motion support (`useReducedMotion`), and mobile responsiveness (360px+) intact.
5. **Branch Discipline (`FINAL_IMPLEMENTATION_PLAN.md`):**
   - Keep `main` clean and synced with `origin/main` (`8d27fb4` baseline).
   - Build tasks on dedicated `type/short-name` branches (`feat/phase0-...`, `feat/phase1-...`, etc.) divided cleanly between Dev A and Dev B.

---

## 4. Quick Command Reference

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Vite dev server |
| `npm test` | Run Vitest unit & contract tests |
| `npm run test:report` | Run 22-sample accuracy & Brief-safety benchmark |
| `npm run build` | TypeScript check (`tsc -b`) + Vite production build |
| `npm run graph:update` | Refresh `CODE_REVIEW_GRAPH.md` and `code-review-graph.json` |
| `npm run graph:check` | Fail if code review graph is out of sync with `src/` / `api/` |
