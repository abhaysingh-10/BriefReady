# BriefReady

**Turn messy client messages into clear, verified project briefs.**

Freelancers and agencies often receive project requests as casual WhatsApp chats, emails, or short notes where requirements are hedged, numbers conflict, and key decisions are missing.

BriefReady breaks a pasted client message (up to 5,000 characters) into four structured, source-backed outputs:

1. **Verified Findings** — Extracts project details labelled **Confirmed**, **Unclear**, or **Missing** across 12 categories (`deliverable`, `scope`, `feature`, `deadline`, `budget`, `content`, `design`, `technology`, `hosting`, `revisions`, `definition_of_done`, `exclusion`). Contradictions (conflicting page counts, budgets, deadlines, or include-vs-exclude pairs) and ambiguous bare numbers are surfaced as **Unclear** cards with highlighted source quotes, alongside `"Check this"` tension prompts.
2. **Draft Brief** — A 12-field project brief paired with a Confirmed-only **Project Summary**. Unconfirmed, conflicted, or omitted items stay `To be confirmed`.
3. **Deliverables Checklist** — Confirmed deliverables and features plus `(conflicting)` and follow-up action items for open questions.
4. **Client Questions** — Polite clarification questions grouped by priority (**Ask first**, **Ask next**, **Can wait**), including contradiction choices, ambiguous-number checks, and unmatched request clauses.

---

## Core Principle: No Silent Assumptions & Evidence Guard

Every quoted finding and brief entry obeys strict safety invariants:

- **Verbatim Evidence Guard (`src/engine/guard.ts`):** Nothing enters `result.findings` unless `text.slice(start, end) === quote` character-for-character within bounds. In `analyze()` and `analyzeWithFallback()`, unverified quotes are dropped and counted in `guard.dropped`.
- **Contradiction & Number Ambiguity Detection (`src/engine/conflicts.ts`, `src/engine/numbers.ts`):** Detects conflicting page counts, deadlines, and budgets (while ignoring budget ranges, deposit-vs-total roles, and per-unit/percentage rates), include-vs-exclude contradictions (`no login` vs `users must be able to log in`), tense tensions (single-page + shop/members/blog), and ambiguous bare numbers (`budget is 5`, `need 5 pages, budget is 5`).
- **Confirmed-Only Brief & Traceable Summary (`src/engine/summary.ts`, `src/engine/generators.ts`):** Brief fields and `ProjectSummary` clauses include only non-conflicted **Confirmed** findings, maintaining 100% clause-to-finding traceability.
- **No Persistent Storage:** No database, user accounts, cookies, or `localStorage`/`sessionStorage` (`src/engine/__tests__/noNetwork.test.ts` enforces this on every `npm test` run).
- **Self-Hosted Fonts:** Bundled locally via `@fontsource/plus-jakarta-sans`, `@fontsource/bricolage-grotesque`, and `@fontsource/ibm-plex-mono` (`src/main.tsx`), with zero external Google Fonts requests in `index.html`.

---

## Analysis Modes (`/api/analyze` + Deterministic Engine)

By default, clicking **Review request** calls `analyzeWithFallback()` (`src/engine/aiClient.ts`):

1. **Server-Side Guarded Groq AI (`api/analyze.ts`, `api/summarize.ts`):** Sends the message to the stateless serverless route `POST /api/analyze` (which reads `GROQ_API_KEY` from server environment variables, enforces rate/size/content-type/CORS guards, validates/normalizes quotes against the original text in `src/engine/aiValidation.ts`, and merges them with deterministic rules in `src/engine/aiAdapter.ts` where the **more cautious (`Unclear`) label wins**). Structured brief edits and summary regeneration can also call `POST /api/summarize` via `generateSummaryWithFallback()` (`src/engine/briefSummary.ts`, `src/hooks/useSummary.ts`) with validated fallback summaries (`buildTemplateSummary`).
2. **Automatic Deterministic Fallback (`src/engine/analyze.ts`, `src/engine/briefSummary.ts`):** If `/api/analyze` or `/api/summarize` is unavailable (for example, static preview without server keys, timeout, HTTP error, rate limit, or unverified output), BriefReady automatically falls back to the pure in-browser deterministic engine and template summary builder.

---

## Getting Started

```bash
npm install
npm run dev
```

For server-side Groq analysis in local serverless or Vercel deployments, set `GROQ_API_KEY` in the server environment (without `VITE_`). Running without `GROQ_API_KEY` falls back cleanly to deterministic analysis.

### Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite local development server |
| `npm run build` | Type-check (`tsc -b`) and build static assets into `dist/` |
| `npm run preview` | Preview the production static build locally |
| `npm run lint` | Run ESLint with `eslint-plugin-jsx-a11y` and banned `dangerouslySetInnerHTML` checks |
| `npx tsc --noEmit` | Run strict TypeScript type checking across frontend, engine, and API |
| `npm test` | Run the Vitest unit, property-fuzzing (`fast-check`), hostile-LLM, baseline, and network-isolation suites |
| `npm run test:report` | Run the 62-sample evaluation suite and print precision, recall, conflict, ambiguity, and timing metrics |
| `npm run graph:update` | Regenerate `CODE_REVIEW_GRAPH.md` and `code-review-graph.json` |
| `npm run graph:check` | Verify the Code Review Graph is up to date |

---

## Verification & Measured Results

Measured on commit `b523f3f` (`npm test`, `npm run test:report`, `npm run lint`, `npm run build`, `npm run graph:check`):

- **Unit & Contract Suite (`npm test`):** `23` test files, `163` tests passing (including 22-sample frozen baseline regression check with 11 allowlisted `4A.2` list-formatting diffs in `src/engine/__tests__/baseline.test.ts`, dynamic brief summary & `useSummary` suites, metamorphic tests, `fast-check` fuzzing, hostile-LLM fixtures, API handler tests, and static network/storage isolation checks).
- **Evaluation Report (`npm run test:report` — 62 samples: 46 primary, 16 held-out):**
  - Quote integrity: `355 / 355` (**100.0%**)
  - Span overlap violations: `0`
  - Primary expectations: `180 / 180` (**100.0%**)
  - Held-out expectations: `67 / 68` (**98.5%**, CI gate `>= 90%`; 1 deliberate ambiguous slash-date `01/04/2027` downgraded to `Unclear`)
  - False-Confirmed violations on hedged/unsafe items: `0 / 71` (**0.0%**)
  - N1–N4 number ambiguity recall: `6 / 6` (**100.0%**), false flags: `0`
  - Conflicts caught: `9 / 9` (**100.0%**), false conflicts: `0`
  - Brief safety invariant: `744 / 744` (**100.0%**)
  - Summary traceability: `62 / 62` (**100.0%**)
  - Adversarial Evidence Guard drops: `3 / 3`
  - Worst-case `5,000`-char runtime: `12.10 ms`
- **Lint & Typecheck:** `npx tsc --noEmit` and `npm run lint` (`eslint-plugin-jsx-a11y` + banned `dangerouslySetInnerHTML`) exit cleanly with 0 errors and 0 warnings.
- **UI Accessibility Audit:** Documented manually in [`docs/A11Y_CHECKLIST.md`](docs/A11Y_CHECKLIST.md).

---

## Known Limitations & What Does Not Work Yet

- **5,000-character input limit (`MAX_INPUT_CHARS = 5000`):** Longer pasted threads are truncated cleanly with a notice rather than chunked across requests.
- **Single-turn stateless review:** No saved history, accounts, database (`DATABASE.md` and `API.md` are parked design specs only), multi-round reply diffing, or PDF/DOCX export yet.
- **Ambiguous numeric slash dates:** Dates like `01/04/2027` where both day and month parts are `<= 12` are intentionally treated as `Unclear` rather than guessing `dd/mm` vs `mm/dd`.
- **Single-user / non-persisted edits:** Refreshing the browser clears edits (`window.history` / state is in memory only).
- **Automated accessibility tests:** Accessibility checks are covered by ESLint `jsx-a11y` and the manual checklist in [`docs/A11Y_CHECKLIST.md`](docs/A11Y_CHECKLIST.md); automated DOM `axe` runtime tests and dark mode are not implemented.
- **Landing-page privacy copy nuance:** On `InputView.tsx`, the landing card still describes checks as strictly local in-browser; when `/api/analyze` is configured with `GROQ_API_KEY`, requests are posted statelessly to BriefReady's `/api/analyze` proxy for Groq extraction before local verification.

---

## Libraries, Components & Tooling Disclosure

- **Runtime & UI:** `react` (`^19`), `react-dom` (`^19`), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `motion`, `clsx`, `tailwind-merge`, `@fontsource/plus-jakarta-sans`, `@fontsource/bricolage-grotesque`, `@fontsource/ibm-plex-mono`.
- **Local UI Primitives (`src/components/ui/`):**
  - `AnimatedTabs` (`src/components/ui/animated-tabs.tsx`) — custom ARIA tablist using `motion/react` and `useReducedMotion` (adapted from Aceternity tab animation pattern, MIT-compatible).
  - `CardSpotlight` (`src/components/ui/card-spotlight.tsx`) — plain token-styled card container (no third-party shader/spotlight script).
  - `TextGenerateEffect` (`src/components/ui/text-generate-effect.tsx`) — custom 180ms `motion.span` word fade-in honoring `useReducedMotion`.
- **Tooling & Testing:** `vite`, `typescript`, `vitest`, `tsx`, `fast-check`, `eslint`, `typescript-eslint`, `eslint-plugin-jsx-a11y`, GitHub Actions CI, Vercel serverless runtime (`@groq` HTTPS API).
- **AI Assistance Disclosure:** AI coding assistants (Kiro, Claude, and Antigravity / Gemini) were used alongside human authorship to scaffold TypeScript modules, expand test fixtures, and refine documentation. All engine outputs and README metrics above are backed by executed `npm test`, `npm run test:report`, `npm run lint`, and `npm run build` runs.

---

## License

Released under the [MIT License](LICENSE).
