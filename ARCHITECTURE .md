# BriefReady: ARCHITECTURE.md (Round 3, The Finish)

| | |
|---|---|
| Product | BriefReady |
| Team | Thehood (Suhrid Sinha, Abhay Singh, Tushar Sinha) |
| Sources of truth | `PRD_v3.md` (Final PRD v3, 15 Dec 2026, baseline commit `8d27fb4`) and `DESIGN.md` v2.0. IDs (R3-1 to R3-7, Q1 to Q5, D1 to D11, N1 to N4, C1 to C3, V2-x, S1 to S8) refer to them |
| Replaces | The Round 2 ARCHITECTURE.md |
| Status | v2.0, for Round 3 |
| Nature of this file | The repository already exists. This file records the architecture **as it is** (from PRD section 1) and the **changes Round 3 needs**. Nothing here is a rewrite. |

> **Guiding decision.** PRD v3 fixes the shape: static site, deterministic rule-based engine, all processing in the browser, nothing stored, no server-side or third-party AI (PRD 3.2, 7.3, 10). So BriefReady still has **no backend and no database**. This file says so plainly instead of inventing components to fill the slots.

### Assumption to verify

This file was written from the PRD and DESIGN.md, **not from the source code**. File names marked *(verify)* are the target layout; if the repository names something differently, keep the repository's name and update this file once. Never let the two drift. Do not rename existing files only to match this document.

---

## 0. What changes from the Round 2 architecture, and why

| Round 2 ARCHITECTURE.md said | Repository reality (PRD 1.2) | This file |
|---|---|---|
| Plain CSS Modules | **Tailwind CSS v4** | Tailwind v4 with the `@theme` token block from DESIGN.md 4.8 |
| Vitest + React Testing Library + axe in CI | 18 tests in 4 files; no axe, no Testing Library, no CI | Build CI; add a small accessibility check or state honestly that it was done by hand (R3-5) |
| Fonts via Fontsource | `index.html` loads **Google Fonts** | Self-host the fonts so the privacy claim is literally true (R3-5, DESIGN 3.1) |
| Dark mode, toasts, privacy pill, fallback modal | None of these exist | Not part of the architecture. Dark mode is V2-1, toasts are reserved for V2 |
| 8,000-character limit, "keep in one constant" | 5,000 | `MAX_INPUT_CHARS = 5000` in one place |
| Engine: extract, classify, missing, guard, derive | Clause splitter, extractors and lexicons, classifier, required-decisions check, guard, generators | Same pipeline, **plus** number rules, conflict detection, summary layer and language detection (section 4) |
| Evidence guard checks one quote per finding | Same | Guard checks **both** quotes of a Conflict and drops the Conflict if either fails (R3-1) |

---

## 1. Architecture at a glance

```
 Browser tab (the whole product)
+------------------------------------------------------------------+
|  UI layer: React + Tailwind v4 (DESIGN.md tokens)                |
|     S1 Home   S2 Findings   S3 Brief   S4 Checklist   S5 Qs     |
|        | actions                          ^ state                 |
|        v                                  |                       |
|  App state (in memory only; no storage, no cookies)               |
|        | review(text)                     ^ ReviewResult          |
|        v                                  |                       |
|  Review engine: pure TypeScript, deterministic, no DOM, no net    |
|   clause split > extract > N1-N4 numbers > classify (hedge/neg)   |
|   > required decisions > C1-C3 conflicts > EVIDENCE GUARD         |
|   > summary layer > brief / checklist / questions                 |
+------------------------------------------------------------------+
        ^ static files only: HTML, JS, CSS, self-hosted WOFF2 fonts
        |
  Vercel static hosting  <- the only server in the system
```

Four properties that every Round 3 change must keep:

1. **Privacy by construction.** No endpoint exists that the text could be sent to. After the font fix, the page makes **zero third-party requests**.
2. **Deterministic and testable.** Same input, same output, including question wording and summary text (PRD 7.3).
3. **Evidence only.** Every quote shown is an exact slice of the original text, verified by the guard before display.
4. **Judge-proof deployment.** Static hosting, nothing to fail at judging time.

---

## 2. Recommended tech stack

| Layer | Choice | Status | One-line reason |
|---|---|---|---|
| Frontend framework | **React + TypeScript** | Existing | Popular, well documented, and types keep the engine's data model honest across three contributors |
| Build tool | **Vite** | Existing | Zero-config, fast, outputs plain static files; `npm run build` already does typecheck plus bundle |
| Styling | **Tailwind CSS v4** with the `@theme` block from DESIGN.md 4.8 | Existing (tokens to align) | Already in the repo; the token reset (`--color-*: initial`) makes it impossible to use a color DESIGN.md does not define |
| UI patterns | Small custom components, some **adapted from Aceternity UI patterns** | Existing | Already used; each adapted component must be restyled to the tokens and its licence confirmed (R3-5) |
| Icons | **lucide-react** | Existing or add (verify) | Mandated by DESIGN.md 4.7; bundled, so no CDN |
| Fonts | **@fontsource** packages for Inter, Source Serif 4, JetBrains Mono | **New** | Self-hosts WOFF2 from npm with only the listed weights; removes the Google Fonts request |
| Review engine | **Hand-written TypeScript modules plus lexicon/rule tables** | Existing | The PRD rejects any model-based approach; plain functions are the easiest thing to test and to explain to judges |
| State management | **React `useReducer` + Context** (or the existing equivalent) | Existing (verify) | The state is one session object; a state library adds weight for no gain |
| Backend | **None** | n/a | PRD: static site, browser-only processing |
| Database | **None** | n/a | PRD: no accounts, no history, no server-side storage; nothing persists past a refresh by design |
| Third-party services at runtime | **None** | n/a | No analytics, no CDN fonts, no AI API; keeps "nothing is uploaded" literally true |
| Hosting | **Vercel static hosting** (already live) | Existing | Already deployed from GitHub, HTTPS by default; re-verify in a private window before submitting |
| Unit tests and evaluation | **The existing test runner** (`npm test`) and the evaluation script (`npm run test:report`) | Existing | The 22-sample report already measures quote integrity, hedge accuracy and brief safety; Round 3 extends it rather than replacing it |
| Component and accessibility tests | **React Testing Library + `jest-axe` or `vitest-axe`**, matching the existing runner | **New, optional** | Small, well-known way to back the accessibility claim; if there is no time, state that checks were done by hand (R3-5, cut line 4.4) |
| CI | **GitHub Actions**: typecheck, tests, build | **New** | Free, required by R3-5, and shows commits and green runs from the whole team |
| Lint and format | **ESLint + Prettier** (verify what is present) | Existing or add | Standard; `jsx-a11y` rules catch missing labels and keyboard handlers |

Disclosure list (R3-5, section 10 of the PRD): React, Vite, TypeScript, Tailwind CSS v4, Lucide, Fontsource (Inter, Source Serif 4, JetBrains Mono; all SIL OFL), Aceternity UI patterns (licence to confirm), the test tooling, GitHub Actions, Vercel, and the AI tools used across Rounds 2 and 3 (Kiro and Claude named in the README).

### Deliberately not used

| Not used | Why |
|---|---|
| Database | No database or accounts (in-memory session only) |
| Serverless AI endpoint (`api/analyze.ts`) | **Updated 2026-12-16:** Opt-in Groq AI via Vercel serverless function (`GROQ_API_KEY` server-only, zero `VITE_` keys), verified by `guard()` with automatic offline fallback to deterministic `analyze()` |
| Next.js or any SSR framework | One page, no data fetching, needs a server runtime |
| Redux, Zustand, MobX | One in-memory session object |
| A router library | Two views (Home, Review) and nothing stored, so there is nothing to deep-link |
| localStorage, IndexedDB, cookies | The privacy note says none are used. Regression gate 5 enforces it |
| An analytics or error-tracking service | Would break the privacy claim |
| A Web Worker | Target is under 100 ms for a typical request, and the measured time for all 22 samples is about 67 ms in total |
| An additional component library | Disclosure and licence burden; DESIGN.md says do not add one |

---

## 3. Folder and file structure

`(new)` = created in Round 3. `(changed)` = exists and changes. Everything else exists and must not be touched except to keep tests green. Names marked *(verify)* may differ in the repository.

```
BriefReady/
├── ARCHITECTURE.md              (changed) this file
├── DESIGN.md                    (changed) v2.0
├── PRD.md                       (changed) PRD v3
├── README.md                    (changed) accurate numbers, screenshots, AI disclosure, command table
├── LICENSE                      (new) required by R3-5
├── package.json                 scripts: dev, build, test, test:report (verify)
├── tsconfig.json
├── vite.config.ts               uses the Tailwind v4 Vite plugin (verify)
├── index.html                   (changed) remove the Google Fonts <link>; lang="en"; viewport allows zoom
├── .github/
│   └── workflows/
│       └── ci.yml               (new) typecheck, test, build on every push
├── docs/
│   └── screenshots/             (new) findings-conflict.png, brief.png, questions.png (DESIGN S8)
├── public/
│   └── fonts/                   (new, or served via @fontsource) WOFF2 files for the three families
├── src/
│   ├── main.tsx                 (changed) imports the font packages and index.css
│   ├── index.css                (changed) @import "tailwindcss" + @theme tokens (DESIGN 4.8)
│   ├── App.tsx
│   ├── config.ts                (new or changed) MAX_INPUT_CHARS = 5000, MIN_INPUT_CHARS, N2 threshold (1000)
│   │
│   ├── engine/                  PURE TypeScript. No React, no DOM, no network, no randomness.
│   │   ├── index.ts             review(text) -> ReviewResult  (the only public entry)
│   │   ├── types.ts             (changed) Finding gains kind "conflict" | "check", quotes[], notes[]
│   │   ├── splitter.ts          clause splitter                                   (verify)
│   │   ├── extractors/          one file per category                             (verify)
│   │   │   ├── scope.ts         pages, sections, screens
│   │   │   ├── deadline.ts
│   │   │   ├── budget.ts        (changed) magnitude words, spelled-out budgets, role words
│   │   │   ├── features.ts      (changed) add log in / sign in / register, members area
│   │   │   ├── exclusions.ts
│   │   │   └── ...              existing extractors stay as they are
│   │   ├── lexicons/            vague terms, hedges, negations, magnitude words, role words, currencies (verify)
│   │   ├── numbers.ts           (new) N1 to N4: read full number, bare-budget flag, shared figure, spelled-out
│   │   ├── classifier.ts        negation and hedge handling, overlap resolution
│   │   ├── decisions.ts         required-decisions check (Missing findings)
│   │   ├── conflicts.ts         (new) C1, C2, C3 detection; correction wording; non-conflict exclusions
│   │   ├── guard.ts             (changed) checks every quote of every finding, both quotes of a Conflict
│   │   ├── language.ts          (new) non-Latin share check for the language notice (Q3)
│   │   ├── summary.ts           (new) project summary paragraph and per-field sentences from templates
│   │   ├── brief.ts             (changed) conflict-aware fields, role-aware figures, uses summary.ts
│   │   ├── checklist.ts         (changed) "To be confirmed: <topic> (conflicting)" rows
│   │   ├── questions.ts         (changed) choice question for conflicts, number questions, no duplicates
│   │   └── format.ts            plain-text output for copy (brief now includes summary and conflict notes)
│   │
│   ├── state/                   reducer + context (verify); in memory only
│   │
│   ├── components/              reusable UI pieces, styled with DESIGN.md tokens
│   │   ├── Button, Badge, Card, Notice, Tabs, Checkbox, EditableField, TextArea, Modal, Spinner, Skeleton, EmptyState
│   │   ├── ConflictCard         (new) role="group", "Highlight both", quote pair
│   │   ├── CheckThisCard        (new) same structure, warning styling
│   │   ├── QuotePair            (new) two quote blocks, side by side from sm up
│   │   ├── NoteChip             (new) fixed note texts from DESIGN 5.3
│   │   ├── SummaryBar           (changed) four tiles, Conflict tile always shown
│   │   ├── ProjectSummaryCard   (new) top of the Brief tab
│   │   └── LanguageNotice       (new) exact text from DESIGN 5.4 (10)
│   │
│   ├── features/ (or screens/)  S1 Home, S2 Findings, S3 Brief, S4 Checklist, S5 Questions   (verify)
│   │   ├── home/                (changed) three example buttons; examples data
│   │   │   └── examples.ts      (new) contradiction, misread-number, multi-feature samples
│   │   ├── review/              (changed) selection model for conflicts; Escape clears selection
│   │   └── ...
│   │
│   └── hooks/                   useCopy (Copied 2s + visible failure notice), useFocusOnMount, useLiveAnnounce
│
├── tests/  (or src/**/*.test.ts, verify)
│   ├── samples/                 (changed) 22 existing samples frozen as baseline + 18 or more new (R3-6)
│   │   ├── baseline/            (new) recorded outputs of the original 22 for regression gate 4
│   │   ├── conflicts/           C1, C2, C3 cases and every "must not flag" case from PRD 4.1
│   │   ├── numbers/             N1 to N4 cases and "not flagged" cases
│   │   └── edge/                non-Latin script, very long, adversarial, very detailed, nothing recognisable
│   ├── engine/                  (changed) tests for numbers, conflicts, summary traceability, guard on both quotes
│   ├── ui/                      (new, optional) keyboard and a11y tests: tab arrows, Escape, Conflict card
│   └── report/                  evaluation report script (test:report) printing the PRD R3-6 metrics
```

Structure rules:

- `engine/` imports nothing from React, the DOM, `state/`, `components/` or `features/`. It stays testable on its own and could later move into a Worker unchanged.
- Rule data (lexicons, role words, magnitude words, correction words, the C3 feature list) lives in data tables, so growing coverage from the sample set means editing a list, not logic.
- Numeric limits live in `config.ts` only.
- Adapted third-party UI components are restyled to the tokens and listed in the README.

---

## 4. Review engine design (the heart of the product)

### 4.1 Pipeline

```
text
 1. prepare        cap at MAX_INPUT_CHARS (5,000), record where the text was cut
 2. split          clause/sentence splitter, keeps character offsets into the ORIGINAL text
 3. extract        candidates with {category, value, start, end}
 4. numbers        N1 read magnitude words (hundred, thousand, lakh, lac, crore, million)
                   N4 read spelled-out budgets ("two thousand pounds")
                   N2 bare budget under 1,000 -> Unclear + note   (ship only if false flags = 0)
                   N3 shared bare figure -> Unclear + note        (ship only if false flags = 0)
 5. classify       Confirmed / Unclear (hedges, vague terms, negation, overlap, duplicate merge)
 6. decisions      standard decisions not settled -> Missing findings
 7. conflicts      C1 same attribute, different value, same unit family
                   C2 include vs exclude of the same item
                   C3 "Check this": one-page claim + online shop / members area / blog
                   applies the "must not flag" list: repeats, ranges, deposit/advance/etc., one page + sections,
                   different unit families, hedges
                   each Conflict REPLACES its two source Confirmed findings in the counts
 8. GUARD          every quote of every finding must equal original.slice(start, end);
                   a finding with any failing quote is dropped and counted;
                   a Conflict with either quote failing is dropped and its source findings stay as they were
 9. language       non-Latin share check -> languageNotice flag
10. derive         summary (R3-2), brief, checklist, questions, all deterministic templates
```

Step order matters: the guard runs **after** conflicts so it sees the Conflict quotes, and **before** derivation so nothing unverified can reach the brief, checklist, questions or summary.

### 4.2 Data model (shape only, not code)

| Type | Key fields |
|---|---|
| `Span` | `start`, `end` (offsets into the original text) |
| `Quote` | `span`, `text` (always an exact slice) |
| `Finding` | `id`, `kind` (`confirmed`, `unclear`, `missing`, `conflict`, `check`), `category`, `title`, `value` (normalised, for the brief), `quotes: Quote[]` (0 for Missing, 1 for most, 2 for Conflict, Check this and shared-figure), `notes: NoteId[]` (fixed note ids from DESIGN 5.3), `reason`, `sourceIds` (for a Conflict: the two findings it replaced) |
| `ReviewResult` | `findings`, `counts` (confirmed, unclear, missing, conflict; "Check this" counts as Unclear), `quotesVerified` (every quote), `droppedCount`, `truncatedAt`, `languageNotice`, `summary`, `brief`, `checklist`, `questions` |

Traceability rule (PRD R3-2): every clause of the summary carries the ids of the Confirmed findings it came from. The automated check fails if a clause has no Confirmed source.

### 4.3 Why this stays simple

Conflict, number and summary logic are three small modules added to an existing pipeline. They use the same finding objects, the same guard and the same templates approach. No new framework, no new runtime dependency.

---

## 5. Data flow

### 5.1 Systems involved

| System | Role | Involved at use time? |
|---|---|---|
| Frontend (browser) | UI, state and the review engine | Yes, all of it |
| Backend | none | No |
| Database | none | No |
| Third-party services | none (after fonts are self-hosted) | No |
| Vercel static host | Serves the same static files to every visitor | Only at page load; never receives user text |
| GitHub and GitHub Actions | Source, CI, deploy trigger | Build time only |

After first load the app works with the network off, **but only once the fonts are self-hosted**. If they are not self-hosted by submission, the write-up must not claim offline use (DESIGN 3.1).

### 5.2 Flow A: paste, review, verify

```
User pastes text or presses an example button (button fills textarea, focus -> Review request; no auto-run)
   |
Review pressed -> validate (config.ts): empty / too short -> inline error, stay on S1
   |
REVIEW_START (S2 shows original text + skeletons)
   |
engine.review(text)  [synchronous, pure]  -> { ok: true, result } | { ok: false, error }
   |
REVIEW_SUCCESS(result)
   |
S2 renders: summary bar (4 counts + "All N quotes verified"), language notice if set,
            Conflict group, Confirmed, Unclear (incl. Check this), Missing,
            original text with <mark> spans.  Focus -> h1. Polite live region announces counts.
```

### 5.3 Selection and click-to-highlight (including conflicts)

Selection state is `selectedFindingId` plus an optional `selectedQuoteIndex`.

```
finding card / mark click ----> SELECT(findingId)          both phrases of a Conflict highlight
"Locate" on one quote --------> SELECT(findingId, quote 0|1)   only that phrase highlights; card stays selected
Escape ------------------------> CLEAR_SELECTION               focus returns to the selected element (R3-5)
```

A Conflict card is a `role="group"` containing buttons, not a single button (DESIGN 5.4 item 3). The original panel splits the text at known offsets and renders text nodes inside `<mark>` elements; React escapes text nodes, so pasted text is never inserted as HTML.

### 5.4 Flow B: resolve a contradiction (new)

```
"I need a 5 page website. Actually make it 12 pages."
 -> two Confirmed scope findings -> C1 -> one Conflict (quotes "5 page", "12 pages"), correction note
 -> counts: Conflict 1; the two sources no longer counted as Confirmed
 -> Brief: Size and scope = "To be confirmed" + conflict note (included when copied)
 -> Checklist: "To be confirmed: Size and scope (conflicting)"
 -> Questions: one choice question under Ask first; the generic scope gap question is suppressed
 -> user copies questions
```

### 5.5 Edit, copy and re-run

```
Edit brief field / summary / checklist row / question  -> state.draft, hasEdits = true
Copy (brief | checklist | questions)
   format.ts builds plain text from the CURRENT draft (brief includes summary paragraph and conflict notes)
   clipboard write (modern API, then older method)
     success -> label "Copied" with check icon for 2 s; polite announcement
     both fail -> visible inline error notice under the button (role="alert"); no modal
Review pressed again with hasEdits -> "Replace your edits?" (alertdialog) -> Keep (default focus) | Replace and review again
```

### 5.6 What is and is not persisted

| Data | Where | Lifetime |
|---|---|---|
| Request, findings, brief, checklist, questions | In-memory state | Until the tab is closed or refreshed |
| Anything else | Nowhere | n/a |

No cookies, no localStorage or sessionStorage, no IndexedDB, no analytics. Regression gate 5 checks the source for `fetch`, XHR, storage and analytics calls, and the privacy note on S1 must stay literally true.

---

## 6. State management

One reducer and one context, in memory, matching what exists. Round 3 adds a few fields and actions rather than a new approach.

```
AppState (shape only)
  screen: "home" | "review"
  input, inputError
  status: idle | loading | ready | error
  result: ReviewResult | null           immutable engine output (the evidence)
  draft: { brief, summary, checklist, questions } | null     user-editable copies
  hasEdits
  selection: { findingId, quoteIndex? } | null
  activeTab
  originalVisible                       mobile Show/Hide toggle
  copyStatus: per button { idle | copied | failed }
  openModal: null | "replaceEdits"
```

Decisions:
- `result` is never mutated. Edits go to `draft`, so "Replace your edits" and a future change history (V2-2) need no redesign.
- Derived values are selectors: counts per label, open checklist items, selected-question count, "All N quotes verified" text.
- Screen switching is a state value, not a router (nothing is stored, so there is nothing to deep-link).
- Purely visual state (hover, focus, expanded sections) stays local to components.
- Dark mode state (`theme`) is **not added** until V2-1 is built (DESIGN 2.1).

New actions for Round 3: `SELECT_QUOTE`, `CLEAR_SELECTION` (now bound to Escape), `SET_COPY_STATUS`, `TOGGLE_ORIGINAL`, `EDIT_SUMMARY`. Existing actions stay.

---

## 7. Error-handling strategy

Principle: **fail safe and fail visibly.** When unsure, the product flags and asks. It never hides a problem and never shows a guess as a fact.

### 7.1 Engine (safe failure)

| Situation | Behaviour |
|---|---|
| Phrase not recognised | Becomes Missing and generates a question. Never an invented Confirmed point |
| A quote does not exactly match the original | Guard drops the finding and increments `droppedCount`; Summary bar shows the removal line |
| A Conflict quote fails the guard | The whole Conflict is dropped; the two source findings stay as they were |
| Number cannot be fully read (N1) | Finding is Unclear, never Confirmed with a partial value ("5" for "5 hundred") |
| Hedge, negation or vague term near a value | Downgrade to Unclear (precision over recall) |
| Repeated value, range, deposit/advance role, one page with sections, different unit families | Explicitly **not** flagged as a conflict (PRD 4.1 list), each covered by a test |
| Input over 5,000 characters | Only the first 5,000 reviewed; `truncatedAt` set; warning notice and "Not reviewed" divider |
| Non-Latin text | `languageNotice` set; the standard review still runs |
| A rule throws | `review()` catches it and returns `{ ok: false, error }`; the UI shows the analysis error banner with "Try again"; no partial result is shown |

The engine returns a result object instead of throwing across its boundary, so the UI has one place to handle failure.

### 7.2 UI

| Situation | Behaviour | DESIGN.md |
|---|---|---|
| Empty or too-short input | Inline field error with icon and text; stay on S1 | 5.2, S1 |
| Analysis error | Error banner in the right panel with a Secondary "Try again"; text unchanged | S2 |
| Copy fails by both methods | Inline error notice under the button, `role="alert"`; stays until the next successful copy or tab change | 5.1 |
| Uncaught render error | One React error boundary at the app root with a plain message ("Something went wrong. Your text has not left this browser. Reload to start again.") | n/a |
| Refresh or close | Work is lost; the privacy note says so. No leave warning in Round 3 (V2-7) | S6 |

### 7.3 Developer rules

1. Never log user text. No `console.log` of request content.
2. No silent `catch`. Every catch changes state or shows a notice.
3. UI error text follows the voice rules in DESIGN.md 1.1: short, direct, no exclamation marks, never says the client is wrong.
4. Claims in the write-up and README are limited to what is built (PRD 1.2). If a feature is not built (dark mode, toasts), it is not described.

---

## 8. Naming conventions and code style

### 8.1 Naming

| Thing | Convention | Example |
|---|---|---|
| React components and files | `PascalCase` | `ConflictCard.tsx` |
| Hooks | `camelCase`, prefix `use` | `useCopy.ts` |
| Engine modules and utilities | `camelCase` files | `conflicts.ts`, `numbers.ts` |
| Functions, variables | `camelCase`, verb first for functions | `detectConflicts`, `selectedFindingId` |
| Types | `PascalCase`, no `I` prefix | `Finding`, `ReviewResult` |
| Constants | `UPPER_SNAKE_CASE` | `MAX_INPUT_CHARS` |
| Reducer actions | `UPPER_SNAKE_CASE` strings | `SELECT_QUOTE` |
| Note ids (fixed texts) | `camelCase` keys mapping to the exact strings in DESIGN 5.3 | `laterMayBeCorrection`, `budgetRange` |
| Test files | `<name>.test.ts(x)` | `conflicts.test.ts` |
| Sample files | `kebab-case`, named by case | `c1-pages-actually-12.txt`, `n1-budget-5-hundred.txt` |
| Branches | `type/short-name` | `feat/conflict-detection` |
| Commits | Conventional Commits, each member from their own account | `feat(engine): add C1 conflict rule` |
| Tailwind | Only utilities that map to DESIGN.md tokens; **no arbitrary values** (`bg-[#123456]`, `text-[13px]`) | `bg-conflict-subtle text-conflict` |

Fixed vocabulary, never renamed in code or UI: **Confirmed, Unclear, Missing, Conflict, Check this, To be confirmed**; tiers **Ask first, Ask next, Can wait**.

### 8.2 Code style

- TypeScript strict mode. No `any` without a comment saying why.
- Prettier defaults and ESLint with `@typescript-eslint`, `react-hooks`, `jsx-a11y`. Keep whatever is already configured; add only what is missing.
- Function components, named exports.
- Engine functions are **pure**: no module-level mutable state, no `Date`, no randomness, ids derived from content or a per-call counter, so results are reproducible and the baseline comparison is meaningful.
- Rule data in tables with a one-line comment per group saying what it catches (and what it deliberately does not).
- Never use `dangerouslySetInnerHTML`; ban it in lint.
- No raw HEX, no arbitrary pixel values, no new font names in any style (DESIGN binding rule).
- Comments explain why, not what.
- Each member must be able to explain every part they commit (PRD 8.2). Small commits from your own account.

### 8.3 Definition of done for a change

1. Typecheck, `npm test`, `npm run build` pass (and CI is green).
2. Engine changes include a sample and a test for the rule, including a "must not flag" case where relevant.
3. `npm run test:report` shows 100% quote integrity (Conflict quotes included), 0 hedged false-Confirmed, brief safety 100%, adversarial 100%.
4. Every difference from the frozen baseline outputs is intentional and listed.
5. UI changes were checked by keyboard (tab arrows, Escape, Conflict card buttons).
6. No new token, color, font or dependency without updating DESIGN.md or the disclosure list first.

---

## 9. Environment variables

The app has no server and no secrets. It needs **no environment variables to build or run**. All limits are constants in `config.ts` so they appear in code review and in one place.

| Variable | Needed? | Notes |
|---|---|---|
| (none) | n/a | Default and recommended. The app builds from a clean checkout |
| `VITE_BASE_PATH` | Only if the host serves from a sub-path | Default `/`; Vercel root deployment does not need it |

Rules:
- Never put a key, token or secret in any `VITE_` variable: everything with that prefix is shipped to every visitor.
- No analytics, error-tracking or AI-provider variables exist, intentionally. If guarded AI is ever built, its keys belong on a server, not in the bundle.
- Deployment is connected through Vercel's GitHub integration; any token lives in Vercel or GitHub secrets, never in the repository.
- CI needs no secrets: it runs typecheck, tests and build only.

The only configurable values are in `config.ts`:

| Constant | Value | Source |
|---|---|---|
| `MAX_INPUT_CHARS` | 5000 | PRD 1.1, open question 3 |
| `MIN_INPUT_CHARS` | small value (verify existing) | DESIGN 5.2 |
| `COUNTER_WARN_RATIO` | 0.9 | DESIGN 5.2 |
| `BARE_BUDGET_THRESHOLD` | 1000 | PRD N2, open question 4 |

---

## 10. CI, deployment and reliability

### 10.1 CI (R3-5)

`.github/workflows/ci.yml` on every push and pull request: install from the lockfile, typecheck, `npm test`, `npm run build`. Optionally run `npm run test:report` and upload its output as an artifact, which doubles as the evidence file for the submission pack. A failing step blocks merging.

### 10.2 Deployment

Vercel builds from the GitHub repository and serves the static output. Before submitting (regression gate 6):

1. Open the live link in a private window and complete the workflow with a built-in example.
2. Check the Network tab: **no third-party request** on load, no fetch or storage call.
3. Confirm the privacy note on S1 matches what the page actually does.

### 10.3 Reliability

- Pin dependencies via the lockfile; CI builds from it.
- The built-in examples (contradiction, misread number, multi-feature) double as a smoke test for judges and for you.
- Keep the 22 original samples frozen as a baseline; a regression is any unintended change in their output.

---

## 11. Scalability and performance notes

### 11.1 What scale means here

Each user's work happens in their own browser and the host serves static files, so more users add almost no load: the CDN absorbs traffic. The limits that matter are input size and engine speed.

### 11.2 Targets and how they are met

| Target | Approach |
|---|---|
| Engine under 100 ms on a typical request (PRD 7.3) | Measured baseline is about 67 ms for all 22 samples combined, under 5 ms per request. The added conflict step compares only already-extracted Confirmed findings, so it is small relative to extraction |
| Responsive at 5,000 characters | Hard cap in `prepare`; regexes written without nested quantifiers to avoid catastrophic backtracking; conflict comparison is pairwise over a handful of findings, not over the text |
| Smooth highlighting | One `<mark>` per quoted span, tens of nodes at most; selection changes re-render the panel and cards only (memoise finding cards) |
| Fast first load | No router, no state library, no component library beyond what exists; self-hosted WOFF2 with `font-display: swap`, only the listed weights |
| No layout shift | Skeletons keep final dimensions; the Conflict summary tile is always rendered, even at 0 |
| Reduced motion | Durations set to 0 and instant scroll under `prefers-reduced-motion` |
| Determinism | No `Date`, randomness or locale-dependent formatting in the engine; question and summary text come from templates |

Add a timing line to `test:report` (the PRD report already measures engine time) so the number in the write-up is measured, not estimated.

### 11.3 Where the design would need to grow

| Trigger | Change | Privacy kept? |
|---|---|---|
| Typical engine time approaches 100 ms | Run `engine.review` in a Web Worker (it is already pure and DOM-free) | Yes |
| V2-6 raise the limit to 8,000 | Change one constant; re-run timing | Yes |
| V2-4 Export (Markdown, PDF) | Markdown is string building; PDF via a client-side library loaded lazily | Yes |
| V2-1 Dark mode | Add the dark token block from DESIGN 2.3 and a session-only toggle; update the write-up at that moment, not before | Yes (stores nothing) |
| V2-2 Client-reply loop | Re-run review on original plus reply and compare findings by id; supported because `result` is immutable | Yes |
| V2-3 Project-type packs | New files in the lexicon folder; no logic change | Yes |
| V2-7 Warn before leaving with unsaved edits | A `beforeunload` handler when `hasEdits` | Yes |
| Guarded AI assistance (roadmap) | Needs a server or edge function, explicit opt-in, a new privacy notice and a PRD decision; output must pass the **same evidence guard** | **No by default** (text leaves the browser) |
| Accounts, shared workspace, saved history | A different architecture phase with a database; not an extension of this one | Needs redesign |

---

## 12. Mapping PRD v3 requirements to architecture

| Requirement | Where it lives |
|---|---|
| R3-1 Conflict detection (C1, C2, C3), both-quote guard, counts, brief, checklist, question | `engine/conflicts.ts`, `engine/guard.ts`, `brief.ts`, `checklist.ts`, `questions.ts`; `ConflictCard`, `CheckThisCard`, `QuotePair`, `SummaryBar` |
| R3-2 Summary layer, per-field sentences, role-aware figures | `engine/summary.ts`, `brief.ts`; `ProjectSummaryCard` |
| R3-3 Number rules N1 to N4 | `engine/numbers.ts`, `extractors/budget.ts`; `NoteChip` |
| Q2 login and members-area features | `extractors/features.ts` |
| Q3 Language notice | `engine/language.ts`; `LanguageNotice` |
| Q4 README screenshots | `docs/screenshots/` (DESIGN S8) |
| Q5 Duplicate merge | `classifier.ts` (existing behaviour, protected by test) |
| R3-5 CI, honest accessibility, self-hosted fonts, Escape, copy-failure message, LICENSE | `.github/workflows/ci.yml`, `index.html` + `main.tsx`, selection model, `useCopy`, `LICENSE` |
| R3-6 40+ samples and the metrics report | `tests/samples/`, `tests/report/` |
| R3-7 Examples, live link, submission pack | `features/home/examples.ts`; Vercel; README and write-up |
| Regression gates 1 to 6 | CI plus the Definition of done in 8.3 |

---

## 13. Build order (follows PRD 5.1 and the cut line 4.4)

1. Freeze the baseline outputs for the original 22 samples (`tests/samples/baseline/`). Add the CI workflow now so every later step is checked.
2. Extractor fixes: magnitude words (D1, D2), spelled-out budgets (D8), login and members-area features (D7, D9).
3. `numbers.ts`: N1 and N4 first (they must ship); N2 and N3 only if measured false flags stay 0.
4. `conflicts.ts`: C1 and C2 (must ship), then C3 if the extractors support it; extend the guard to both quotes.
5. `summary.ts`, role-aware figures, conflict-aware brief, checklist and questions.
6. UI: Conflict card, four-tile summary bar, dual-quote highlighting, language notice, brief notes, Escape, copy-failure notice, three example buttons.
7. Expand samples to at least 40 and extend the report metrics.
8. Self-host fonts, LICENSE, README with real screenshots and corrected numbers, private-window live-link check, submission pack.

If time runs short, cut in this order: all V2 items; C3 "Check this"; N2 and N3 (keep N1 and N4); accessibility automation (state hand checks honestly); screenshot polish. **Never cut** C1, C2, N1, N4, the summary layer, the evidence guard, the regression gates or the expanded evaluation.

---

## 14. Decisions that need the team's confirmation

1. **Repository layout.** Compare section 3 with the real tree and correct the *(verify)* names. Do not rename existing files to match this file.
2. **Test runner.** Confirm which runner is used by `npm test` and add the accessibility check with the matching library, or drop that claim and state hand checks.
3. **Fonts.** Self-host with Fontsource (recommended) or reword the privacy claim to "your request text never leaves your browser" and drop the offline claim.
4. **Adapted Aceternity components.** Confirm each component's licence allows reuse before submission, or replace them with plain components.
5. **Owners.** Section 13 follows PRD 5.1; confirm who owns each step and commit from your own accounts.

---

## 15. Change log

| Version | Date | Change |
|---|---|---|
| 1.0 | 10 Dec 2026 | Round 2 architecture (replaced by this file) |
| 2.0 | 15 Dec 2026 | Round 3: aligned to the real stack (Tailwind v4, existing tests, Vercel); added number rules, conflict detection, summary layer, language notice; guard checks both Conflict quotes; self-hosted fonts; CI; removed claims for dark mode, toasts, privacy pill and fallback modal; limit corrected to 5,000 |
