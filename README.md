# BriefReady

**Turn vague client messages into clear, verified project briefs.**

[![CI](https://github.com/abhaysingh-10/BriefReady/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/abhaysingh-10/BriefReady/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-713B4B.svg)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)

BriefReady helps freelancers, agencies, and product teams turn unstructured client requests—WhatsApp chats, Slack threads, emails, PDFs, Word documents, and screenshots—into **structured, evidence-backed project briefs** without making silent assumptions.

Every confirmed detail must pass the **Evidence Guard**, verifying word-for-word against the client's original message. Anything hedged, ambiguous, contradictory, or missing stays clearly separated so nothing slips into scope by accident.

---

## Table of Contents

- [Key Features](#key-features)
- [Core Guarantees & Safety Invariants](#core-guarantees--safety-invariants)
- [Architecture Overview](#architecture-overview)
- [Project Structure](#project-structure)
- [Serverless API Reference](#serverless-api-reference)
- [Configuration & Environment Variables](#configuration--environment-variables)
- [Getting Started](#getting-started)
- [Commands](#commands)
- [Deployment (Vercel)](#deployment-vercel)
- [Quality Gates & Verified Metrics](#quality-gates--verified-metrics)
- [Privacy & Security Model](#privacy--security-model)
- [CI Pipeline](#ci-pipeline)
- [Known Limitations & Backlog](#known-limitations--backlog)
- [License & Contributors](#license--contributors)

---

## Key Features

### Flexible Input & Browser-Side Extraction
- **Paste directly** from WhatsApp, Slack, Email, or plain notes (up to **15,000 characters**).
- **Upload documents & images** (up to **20 MB**) parsed completely inside the browser:
  - PDFs (`.pdf`) via `pdfjs-dist`, with automatic OCR fallback for scanned pages (up to **15 OCR pages**)
  - Word documents (`.docx`) via `mammoth`
  - Plain text & structured notes (`.txt`, `.md`, `.csv`, `.log`)
  - Screenshots & photos (`.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`) via `tesseract.js`
- Animated landing experience featuring a problem breakdown, 5-step workflow, Evidence Guard illustration, audited reliability metrics, plain-English privacy overview, and an accessible Privacy Policy modal.

### Four Structured, Source-Backed Outputs
1. **Verified Findings**
   - Extracts requirements across **12 categories**: `deliverable`, `scope`, `feature`, `deadline`, `budget`, `content`, `design`, `technology`, `hosting`, `revisions`, `definition_of_done`, and `exclusion`.
   - Labels every detail as **Confirmed**, **Unclear**, or **Missing** with bold category headings and clear reasoning.
   - Detects contradictions (competing page counts, deadlines, budgets, or include-vs-exclude pairs such as *"no login"* vs *"users must log in"*), tension warnings (`Check this`), and ambiguous bare numbers (e.g., *"budget is 5"*).
   - Interactive two-way highlighting links every finding card directly to its exact span in the **Original Message** panel.
   - Category filter pills (`All`, `Confirmed`, `Unclear`, `Missing`) and direct **`See question →`** jump links to the matching follow-up question.
2. **Draft Brief & Animated Project Summary Sidebar**
   - 12-field editable project brief where **only non-conflicted Confirmed facts** populate field values; unresolved items remain `To be confirmed`.
   - Auto-resizing, full-wrapping field slabs ensure long confirmed values and yellow `Unclear:` hints are never clipped.
   - Switching to the **Brief** tab smoothly transitions the layout: the **Original message** panel shrinks and slides left while the editable **Project Summary** card (with **Copy brief** and **Export as PDF** actions directly below it) glides into the sticky left sidebar, and the Brief table widens and moves up into the freed space (respecting `prefers-reduced-motion`).
3. **Deliverables Checklist**
   - Actionable checklist synced with live Brief edits, surfacing confirmed deliverables, open conflicts, and follow-up tasks. Supports inline editing, adding custom items, toggling completion, and deleting items.
4. **1-to-1 Client Questions**
   - Generates one editable follow-up question per `unclear` / `check` / `missing` finding, grouped cleanly into **Unclear** and **Missing** sections with one-click copy.
5. **PDF Memo Export**
   - Client-side PDF generation via `jsPDF` containing the export metadata, Project Summary, Findings, 12-field Brief, Checklist, and Client Questions—no server storage required.

---

## Core Guarantees & Safety Invariants

BriefReady enforces these invariants in code and verifies them automatically on every CI run:

| Invariant | Enforcement |
| :--- | :--- |
| **Verbatim Evidence Guard** | `src/engine/guard.ts` verifies `text.slice(start, end) === quote` character-for-character inside bounds before any finding enters `result.findings`. Unverified quotes are dropped and recorded in `guard.dropped`. |
| **No Silent Assumptions** | Hedged, vague, optional, conditional, relative-date, and Hinglish/Devanagari uncertainty cues are downgraded to `Unclear` rather than promoted to `Confirmed`. |
| **Cautious Hybrid Merge** | When AI and deterministic rules disagree on confidence, `src/engine/aiAdapter.ts` always selects the more cautious (`Unclear`) classification. |
| **Conflict & Ambiguity Safety** | `src/engine/conflicts.ts` and `src/engine/numbers.ts` isolate conflicting counts, dates, budgets, and include/exclude pairs (while respecting budget ranges, deposit-vs-total roles, and per-unit/percentage rates) and flag ambiguous bare numbers (`N1–N4`). |
| **Confirmed-Only Brief** | `src/engine/generators.ts` guarantees unresolved, conflicted, and missing items never leak into `BriefField.value`. |
| **100% Traceable Summary** | `src/engine/summary.ts` links every summary clause to valid source finding IDs. |
| **Zero Browser Persistence** | `src/engine/__tests__/noNetwork.test.ts` (Gate 5) statically scans `src/` to forbid browser storage APIs, `document.cookie`, `XMLHttpRequest`, direct `api.groq.com` calls, and `VITE_*` secret keys. |
| **XSS Prevention** | `eslint.config.js` bans `dangerouslySetInnerHTML` across `src/` and `api/`; all highlights render as React nodes. |
| **Self-Hosted Typography** | `@fontsource/plus-jakarta-sans`, `@fontsource/bricolage-grotesque`, and `@fontsource/ibm-plex-mono` are bundled locally with zero external font CDN calls. |

---

## Architecture Overview

BriefReady uses a **hybrid AI + deterministic architecture**: server-routed LLM analysis adds natural-language nuance, while a pure TypeScript rule engine, quote normalizer, cautious merger, and Evidence Guard keep outputs grounded and provide instant offline fallback.

```mermaid
flowchart TD
    subgraph Browser["Browser Client (React 19 + Vite 6)"]
        A["InputView\nPaste text / Upload PDF, DOCX, TXT, Image"] --> B["extractFileText.ts\npdfjs-dist · mammoth · tesseract.js"]
        B --> C["analyzeWithFallback()\nsrc/engine/aiClient.ts"]
        C --> D{"POST /api/analyze\navailable & valid?"}
        D -- "No (timeout / offline / no key / invalid)" --> E["Deterministic Engine\nsrc/engine/analyze.ts"]
        F["aiValidation.ts\nSchema & span normalization"] --> G["aiAdapter.ts\nCautious hybrid merge"]
        E --> G
        G --> H["Evidence Guard\nsrc/engine/guard.ts"]
        H --> I["Generators\ngenerators.ts · summary.ts"]
        I --> J["ResultsView\nFindings · Brief · Checklist · Questions"]
        J --> K["useSummary()\nLive summary sync"]
        K --> L{"POST /api/summarize"}
        J --> M["exportBriefPdf.ts\nClient-side jsPDF download"]
    end

    subgraph Server["Vercel Serverless Functions (Node 22)"]
        D -- "Yes" --> N["api/analyze.ts\nCORS · Content-Type · Size · Rate Limit"]
        N --> O["Groq Chat Completions\nModel fallback chain"]
        O --> F
        L --> P["api/summarize.ts\nGroq overview writer"]
        P -- "Fallback / offline" --> Q["buildTemplateSummary()\nsrc/engine/briefSummary.ts"]
        Q --> K
    end
```

### Deterministic Pipeline (`src/engine/`)
1. **`preprocess.ts` & `language.ts`** — Preserves original character offsets (never mutates raw input before slicing quotes), normalizes whitespace views, and flags Devanagari / non-Latin scripts.
2. **`segment.ts` & `scopeWindow.ts`** — Splits messages into clauses and scopes adjacent hedges and negations cleanly.
3. **`lexicons.ts`, `extractors.ts`, & `numbers.ts`** — Extracts deliverables, scope counts, features, exclusions, dates, budgets (including Indian `L`/`lakh`, `₹`, `$`, `£`, `€`), hosting, technology, design, content, revisions, and definition of done.
4. **`classify.ts`** — Applies hedge, optionality, urgency, relative-date, and Hinglish safety rules.
5. **`conflicts.ts`** — Detects mutually exclusive values (pages, deadlines, budgets, revisions), include-vs-exclude pairs, and scope tension checks.
6. **`audit.ts`** — Captures residual unmatched request clauses and checks numeric coverage.
7. **`guard.ts`** — Final zero-trust gate guaranteeing verbatim quotes, bounds safety, and non-overlapping spans.
8. **`generators.ts`, `summary.ts`, & `briefSummary.ts`** — Builds the 12-field Draft Brief, Checklist, 1-to-1 Questions, and traceable Project Summary.

---

## Project Structure

```text
BriefReady/
├── .github/workflows/
│   └── ci.yml                       # GitHub Actions verification pipeline
├── api/
│   ├── analyze.ts                   # Stateless serverless Groq analysis endpoint
│   └── summarize.ts                 # Stateless serverless Groq summary endpoint
├── scripts/
│   ├── eval-blind.ts                # Single-pass blind evaluation script
│   ├── eval-live.ts                 # Live Groq evaluation harness
│   ├── freeze-baseline.ts           # Baseline snapshot generator
│   ├── update-review-graph.ts       # Module dependency graph updater & checker
│   └── verify-probes.ts             # Diagnostic probe harness
├── src/
│   ├── App.tsx                      # Top-level state, analysis orchestration, routing
│   ├── config.ts                    # Shared input, upload, and OCR limits
│   ├── index.css                    # Tailwind v4 theme tokens & keyframe animations
│   ├── main.tsx                     # App bootstrap & self-hosted font imports
│   ├── components/
│   │   ├── InputView.tsx            # Hero, paste/upload form, landing composition
│   │   ├── ResultsView.tsx          # Sticky animated sidebar & tabbed workspace
│   │   ├── OriginalPanel.tsx        # Interactive source-quote highlighter
│   │   ├── FindingsTab.tsx          # Filterable Confirmed / Unclear / Missing cards
│   │   ├── ConflictCard.tsx         # Dual-quote conflict card inside Unclear
│   │   ├── CheckThisCard.tsx        # Scope tension warning card inside Unclear
│   │   ├── BriefSummaryPanel.tsx    # Left-sidebar summary card + Copy/Export actions
│   │   ├── BriefTab.tsx             # 12-field auto-resizing editable Brief table
│   │   ├── ProjectSummaryCard.tsx   # Editable summary with Regenerate control
│   │   ├── ChecklistTab.tsx         # Editable Brief-synced checklist
│   │   ├── QuestionsTab.tsx         # 1-to-1 Unclear / Missing questions panel
│   │   ├── SourceIcons.tsx          # WhatsApp, Slack, Email, PDF, DOCX, Image icons
│   │   ├── landing/                 # Modular landing sections, footer & Privacy modal
│   │   └── ui/                      # AnimatedTabs, CardSpotlight, TextGenerateEffect
│   ├── engine/
│   │   ├── analyze.ts               # Deterministic analysis entry point
│   │   ├── aiClient.ts              # Client wrapper with automatic offline fallback
│   │   ├── aiValidation.ts          # AI schema checks & normalized span mapping
│   │   ├── aiAdapter.ts             # Cautious hybrid merge & conflict isolation
│   │   ├── guard.ts                 # Verbatim Evidence Guard
│   │   ├── conflicts.ts             # Contradiction & tension detectors
│   │   ├── numbers.ts               # Numeric magnitude & ambiguity rules (N1–N4)
│   │   ├── generators.ts            # Brief, Checklist, and 1-to-1 Questions builders
│   │   ├── summary.ts               # Traceable deterministic project summary
│   │   ├── briefSummary.ts          # Live summary builder & /api/summarize client
│   │   ├── requiredDecisions.ts     # 12-category completeness checks
│   │   ├── samples.ts               # 62-sample corpus (46 primary + 16 held-out)
│   │   └── __tests__/               # Unit, fuzz, hostile-LLM, baseline & report suites
│   ├── hooks/
│   │   ├── useCopy.ts               # Clipboard helper with accessible feedback
│   │   └── useSummary.ts            # Live summary sync & manual-edit preservation
│   └── lib/
│       ├── extractFileText.ts       # Browser PDF/DOCX/TXT/OCR extraction
│       ├── exportBriefPdf.ts        # Multi-page Client Memo PDF builder (jsPDF)
│       ├── briefNotes.ts            # Field-level unclear hint mapper
│       ├── useReducedMotion.ts      # prefers-reduced-motion hook
│       └── utils.ts                 # Classname utilities
├── eslint.config.js                 # ESLint 9 + jsx-a11y + XSS rule config
├── package.json
├── tsconfig.json                    # Solution config (app + node)
└── vite.config.ts                   # Vite build, Vitest config & local /api middleware
```

---

## Serverless API Reference

In local development, `vite.config.ts` mounts both handlers automatically via middleware. On Vercel, they deploy as stateless Node serverless functions.

### `POST /api/analyze`
- **Purpose:** Runs server-side Groq structured requirement extraction with XML delimiter fencing and model fallback.
- **Guards:** `Content-Type: application/json`, optional `ALLOWED_ORIGINS` CORS enforcement, **32 KB** request body cap, **15,000-char** input slice, **12 s** upstream timeout, and per-IP in-memory rate limiting (**20 req / 60 s** default via `RATE_LIMIT_MAX`).
- **Default model:** `llama-3.3-70b-versatile`
- **Fallback chain:** `llama-3.3-70b-versatile` → `openai/gpt-oss-120b` → `llama-3.1-8b-instant` → `openai/gpt-oss-20b`
- **Optional verifier pass:** Enabled when `GROQ_ENABLE_VERIFIER=true`.
- **Fallback behavior:** On `no_key`, `rate_limited`, timeout, HTTP error, or malformed JSON, the client transparently falls back to `src/engine/analyze.ts`.

### `POST /api/summarize`
- **Purpose:** Generates a concise, factual overview paragraph strictly from the **current** structured Brief fields (ignoring removed/superseded items).
- **Default model:** `llama-3.3-70b-versatile`
- **Fallback chain:** `llama-3.3-70b-versatile` → `llama-3.1-8b-instant` → `openai/gpt-oss-20b` → `openai/gpt-oss-120b`
- **Supporting context cap:** **2,500 chars**
- **Fallback behavior:** Client falls back immediately to `buildTemplateSummary()` while preserving manual user edits until **Regenerate** is clicked.

---

## Configuration & Environment Variables

### Server-Only Environment Variables
Set these in `.env` (local dev) or **Vercel Project Settings → Environment Variables**. Never prefix secrets with `VITE_`.

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GROQ_API_KEY` | Optional | — | Enables Groq-powered `/api/analyze` and `/api/summarize`. Without it, BriefReady runs in deterministic offline mode. |
| `GROQ_MODEL` | Optional | `llama-3.3-70b-versatile` | Preferred Groq model tried first before the fallback chain. |
| `GROQ_ENABLE_VERIFIER` | Optional | `false` | Set `"true"` to enable the secondary AI verifier pass in `api/analyze.ts`. |
| `ALLOWED_ORIGINS` | Optional | — | Comma-separated allowlist for CORS origin checking in `api/analyze.ts`. |
| `RATE_LIMIT_MAX` | Optional | `20` | Max requests per IP per 60-second window on `api/analyze.ts`. |

### Client Limits (`src/config.ts`)

| Constant | Value | Purpose |
| :--- | :--- | :--- |
| `MAX_INPUT_CHARS` | `15,000` | Maximum characters accepted in the analyzer |
| `MIN_INPUT_CHARS` | `15` | Minimum trimmed length to run analysis |
| `COUNTER_WARN_RATIO` | `0.9` | Warns when input reaches 90% of max length |
| `BARE_BUDGET_THRESHOLD` | `1,000` | Flags small bare numeric amounts as ambiguous |
| `MAX_UPLOAD_FILE_BYTES` | `20 MB` | Maximum client-side file upload size |
| `MAX_PDF_OCR_PAGES` | `15` | Maximum scanned PDF pages sent through OCR |

---

## Getting Started

### Prerequisites
- **Node.js** `>= 22.13.0` (required by `pdfjs-dist@6.5.438`; CI uses Node `22`)
- **npm** `>= 10`

### Local Setup

```bash
git clone https://github.com/abhaysingh-10/BriefReady.git
cd BriefReady
npm install
npm run dev
```

To enable live Groq AI analysis locally, create a `.env` file in the repository root (already gitignored):

```env
GROQ_API_KEY=your_groq_api_key_here
# Optional:
# GROQ_MODEL=llama-3.3-70b-versatile
# GROQ_ENABLE_VERIFIER=false
```

Running without `.env` works out of the box using the pure in-browser deterministic engine.

---

## Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server with local `/api/analyze` and `/api/summarize` middleware |
| `npm run build` | Type-check (`tsc -b`) and produce production bundle in `dist/` |
| `npm run preview` | Preview the built static app locally |
| `npx tsc --noEmit` | Run strict TypeScript checking across `src/` |
| `npm run lint` | Run ESLint 9 (`eslint-plugin-jsx-a11y` + banned `dangerouslySetInnerHTML`) |
| `npm test` | Run all Vitest suites (unit, fuzzing, hostile-LLM, baseline, privacy gate) |
| `npm run test:report` | Run the 62-sample evaluation benchmark and print detailed metrics |
| `npm run graph:update` | Refresh `code-review-graph.json` (and local `CODE_REVIEW_GRAPH.md`) |
| `npm run graph:check` | Verify `code-review-graph.json` matches current module structure |
| `npm run eval:live` | Run live evaluation against Groq using `.env` |

---

## Deployment (Vercel)

BriefReady deploys cleanly to Vercel with zero custom `vercel.json` required:

- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Node.js Version:** `22.x` (recommended to satisfy `pdfjs-dist@6.5.438`)
- **Environment Variables:** Add `GROQ_API_KEY` (and optionally `GROQ_MODEL`, `ALLOWED_ORIGINS`, `RATE_LIMIT_MAX`) under **Settings → Environment Variables**.
- **ESLint note:** `eslint` is pinned to `^9.39.5` in `package.json` to stay cleanly compatible with `eslint-plugin-jsx-a11y@6.10.2` under strict `npm ci` / `npm install` (no `--legacy-peer-deps` required).

---

## Quality Gates & Verified Metrics

Measured on clean `main` commit **`ad18993`** (CI run [`50510477712`](https://github.com/abhaysingh-10/BriefReady/actions/runs/50510477712) & clean-worktree evaluation report):

### Test Suite (`npm test`)
- **25 / 25 test files passed · 189 / 189 tests passed**
- Covers: deterministic analysis, Evidence Guard, conflict & N1–N4 ambiguity detectors, AI validation & cautious merge, 22 adversarial hostile-LLM fixtures, property-based fuzzing (`fast-check`), metamorphic filler-invariance, 22-sample frozen baseline regression, dynamic summary & `useSummary`, file/OCR extraction, PDF memo export, API hardening, and Gate 5 static privacy/storage isolation.
- **Code Review Graph:** `91` modules verified fresh.

### 62-Sample Evaluation Benchmark (`npm run test:report`)

| Metric | Result | Gate / Note |
| :--- | :--- | :--- |
| Samples evaluated | **62** (`46` primary, `16` held-out) | — |
| Quote integrity | **359 / 359 (100.0%)** | Exact verbatim span match |
| Span overlap violations | **0** | Strict non-overlapping |
| Primary expectations | **180 / 180 (100.0%)** | — |
| Held-out expectations | **67 / 68 (98.5%)** | CI gate `>= 90%` (1 deliberate miss: `01/04/2027` slash date downgraded safely) |
| False-Confirmed violations | **0 / 71 (0.0%)** | Hedged/unsafe statements |
| N1–N4 number ambiguity recall | **6 / 6 (100.0%)** | `0` false flags |
| Conflicts caught | **9 / 9 (100.0%)** | `0` false conflicts |
| Brief safety invariant | **744 / 744 (100.0%)** | Unresolved items never enter Confirmed Brief values |
| Summary traceability | **62 / 62 (100.0%)** | Every clause maps to source findings |
| Adversarial guard drops | **3 / 3** | Fabricated quotes blocked |
| Corpus execution time | **177.73 ms** | All 62 samples |
| Worst-case 5,000-char runtime | **15.91 ms** | Single pathological brief |

> *These measurements reflect the tested build and corpus; they do not guarantee perfect extraction for every real-world client message. Always review generated briefs and questions before sending them to clients.*

---

## Privacy & Security Model

- **Browser-side document parsing:** Uploaded PDFs, Word files, text files, and screenshots are read and OCR'd directly in your browser. Original uploaded files are never sent to a BriefReady server.
- **Controlled AI routing:** When AI analysis or summary generation is enabled, submitted text (or current brief fields) passes over HTTPS through BriefReady's serverless endpoints (`/api/analyze`, `/api/summarize`) to **Groq**. We do **not** claim all processing is strictly local.
- **Server-side secrets:** `GROQ_API_KEY` stays strictly in server environment variables and is never bundled into frontend code.
- **No persistent storage:** No user accounts, databases, cookies, analytics trackers, or browser storage (`localStorage`, `sessionStorage`, `IndexedDB`). Closing or refreshing the tab clears session data.
- **PDF export:** Built locally inside the browser with `jsPDF` and downloaded straight to your device.
- **Sensitive data guidance:** Avoid submitting passwords, payment card numbers, government IDs, or medical records when AI analysis is enabled.

---

## CI Pipeline

Every push to `main` or `feat/**` and every pull request targeting `main` runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml) on Ubuntu with Node `22`:

1. `npm ci` (strict peer resolution)
2. `npx tsc --noEmit` (TypeScript type check)
3. `npm run lint` (ESLint 9 + `jsx-a11y` + XSS safety)
4. `npm test` (Vitest unit, contract, fuzz, hostile-LLM, baseline & privacy gates)
5. `npm run build` (`tsc -b && vite build`)
6. `npm run graph:check` (Code Review Graph freshness)
7. `npm run test:report` (uploaded as `briefready-evaluation-report` artifact for 30 days)

---

## Known Limitations & Backlog

Tracked transparently from our December 2026 audit:

- **UTF-8 body cap vs character limit:** `api/analyze.ts` enforces a `32 KB` body limit while allowing `15,000` characters, which could reject very long non-ASCII (e.g., Devanagari) briefs with HTTP 413.
- **`api/summarize.ts` hardening parity:** Unlike `api/analyze.ts`, `api/summarize.ts` does not yet apply the full set of rate limiting, strict `Content-Type` / `ALLOWED_ORIGINS` checks, upstream timeout controls, or XML delimiter fencing.
- **PDF question grouping:** `src/lib/exportBriefPdf.ts` still groups exported questions differently from `QuestionsTab.tsx`'s `Unclear` / `Missing` sections.
- **Unmatched clauses visibility:** To preserve strict 1-to-1 parity between Unclear/Missing findings and Questions in the UI, `src/App.tsx` currently omits residual `unmatchedClauses` when generating UI questions.
- **Dead file cleanup:** `src/components/QuotePair.tsx` is currently unused.
- **Bundle size notice:** Vite reports >500 kB chunk warnings due to bundled `pdfjs-dist` and `jspdf` assets (code-splitting candidates).

---

## License & Contributors

Released under the [MIT License](LICENSE).

**Team Thehood** — Suhrid Sinha, Abhay Singh, and Tushar Sinha (2026).
