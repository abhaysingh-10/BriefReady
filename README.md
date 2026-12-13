# BriefReady

**Turn messy client messages into clear, verified project briefs.**

**Live App:** [BriefReady](https://brief-ready-nu-amber.vercel.app/)

Freelancers and agencies often receive project requests as casual WhatsApp chats, short emails, or Slack notes. Important details are left out, timelines are vague, and guesses early on lead to scope creep later.

BriefReady takes a client's raw message and breaks it down into four practical outputs inside your browser:

1. **Verified Findings** — Every detail is labelled **Confirmed**, **Unclear**, or **Missing**, with an exact quote from the client's message for anything confirmed or unclear.
2. **Draft Brief** — A 12-field project brief filled **only** with confirmed facts. Anything unconfirmed stays `To be confirmed`.
3. **Deliverables Checklist** — Confirmed deliverables and features alongside follow-up items for open decisions.
4. **Client Questions** — Polite, plain-English questions grouped by priority (**Ask first**, **Ask next**, **Can wait**) and ready to copy and send.

---

## Core Principle: No Silent Assumptions

BriefReady never turns a guess into a fact:

- **Confirmed** means the client stated a concrete detail (such as `"5 pages"`, `"by 20 January"`, `"₹45,000"`, or `"no blog"`).
- **Unclear** means the wording is vague, hedged, or relative (such as `"modern"`, `"about 5 pages"`, `"maybe a blog"`, or `"by Friday"`).
- **Missing** means a key project decision was not mentioned at all.
- **No hidden network calls:** Everything runs locally in your browser using deterministic rules. Nothing is uploaded, stored in cookies, or saved to `localStorage`. Refreshing the page resets to a clean slate.

---

## Getting Started

```bash
npm install
npm run dev
```

Open the local URL shown in your terminal to use the app.

### Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the local development server |
| `npm test` | Run the automated Vitest suite |
| `npm run test:report` | Run the 22-sample evaluation suite and print accuracy metrics |
| `npm run build` | Type-check (`tsc -b`) and build static files into `dist/` |
| `npm run preview` | Preview the production static build locally |

---

## How It Works

```text
Client Message (kept unmodified to preserve exact character positions)
  │
  ▼
1. Clause Splitter (src/engine/segment.ts)
   Splits sentences and clauses while keeping exact [start, end) offsets.
  │
  ▼
2. Extractors & Lexicons (src/engine/extractors.ts, lexicons.ts)
   Detects deliverables, scope counts, dates, budgets, content ownership,
   features, technology, hosting, revisions, acceptance criteria, exclusions,
   and vague terms.
  │
  ▼
3. Classifier (src/engine/classify.ts)
   - Flips negated features into Confirmed exclusions ("no blog")
   - Downgrades hedged items to Unclear ("about 5 pages", "maybe a blog")
   - Resolves overlapping spans (keeps longer or more cautious match)
  │
  ▼
4. Missing Decision Check (src/engine/requiredDecisions.ts)
   Checks 11 required project areas and adds Missing items for gaps.
  │
  ▼
5. Evidence Guard (src/engine/guard.ts)
   Verifies every quoted finding matches the original text word for word.
  │
  ▼
Generators (src/engine/generators.ts) -> React UI (src/components/)
```

---

## The Evidence Guard

Before any finding appears in the interface or the draft brief, `guard()` in `src/engine/guard.ts` checks every quoted item against three rules:

1. Start and end positions fall strictly within the input message.
2. The quote is non-empty.
3. Extracting `[start, end)` from the original text matches the quote **character for character** (case-sensitive).

Any item that fails these checks is automatically removed and logged rather than shown as fact. The results summary displays the verified count (for example, `12 of 12 quotes verified`).

---

## Verification & Test Results

All engine behaviour is tested deterministically against 22 sample client requests (`src/engine/samples.ts`) covering vague one-liners, detailed briefs, hedged estimates, negations, relative vs. calendar dates, non-web projects, and unrecognisable text:

- **Unit test suite (`npm test`):** 4 test files, 17 tests passing (`setup`, `guard`, `engine`, `generators`)
- **Sample suite (`npm run test:report`):**
  - Samples evaluated: `22`
  - Quote integrity: `121 / 121` (**100.0%**)
  - Span overlap violations: `0`
  - Expectation accuracy: `116 / 116` (**100.0%**)
  - False Confirmed on hedged inputs: `0 / 30` (**0.0%**)
  - Brief safety (zero unconfirmed values leaked into brief fields): `264 / 264` (**100.0%**)
  - Adversarial Evidence Guard drops: `2 / 2`
  - Evaluation runtime: ~35 ms

---

## Version 1 (Current) and Version 2 Roadmap

### Version 1 — Current Release

The current release is **Version 1 (MVP)**. Its scope is deliberately narrow: take a raw client message, apply deterministic rules, and return a verified brief with zero assumptions. Every confirmed detail is backed by a verbatim quote from the original text, and anything not explicitly stated stays `To be confirmed`. There is no AI layer, no backend, and no data leaving the browser.

### Version 2 — Planned Capabilities

If the project advances to a second milestone, Version 2 will extend this workflow with the following additions:

- **PDF & Document Upload:** Accept client briefs, RFPs, or specification PDFs alongside pasted chat and email text, so the full picture of a project can be analysed in one pass.
- **Contradiction Detection:** Automatically flag conflicting details within the same request — for example, two different deadlines or two different budget figures mentioned in separate paragraphs.
- **Client Reply Loop:** Paste the client's follow-up answers back into BriefReady to automatically resolve `To be confirmed` fields and refresh the brief and checklist without starting from scratch.
- **Exportable Briefs & Question Packs:** One-click export of the verified brief, checklist, and client questions as clean PDF, Markdown, or Word files ready to send or archive.
- **Opt-In Guarded AI Layer:** Optional AI assistance for complex, multi-page requests where every extracted claim still passes through the same verbatim Evidence Guard before appearing in the brief.

---

## Deployment

Running `npm run build` compiles a static bundle into `dist/`. Because there is no backend or environment configuration, `dist/` can be hosted on any static provider (Vercel, Netlify, Cloudflare Pages, or GitHub Pages).

---

## Libraries & Tools Disclosure

- **Frontend & styling:** `react`, `react-dom`, `tailwindcss`, `@tailwindcss/vite`, `motion`, `clsx`, `tailwind-merge`
- **UI components:** Local components in `src/components/ui/` (`AnimatedTabs`, `CardSpotlight`, `TextGenerateEffect`) adapted from Aceternity UI patterns
- **Tooling & tests:** `vite`, `typescript` (strict mode), `vitest`, `tsx`
- **AI assistance:** AI coding tools were used during development to assist with TypeScript scaffolding, test cases, UI iteration, and documentation. The application itself contains no AI/LLM calls and runs purely on deterministic TypeScript rules verified by `npm test` and `npm run test:report`.
