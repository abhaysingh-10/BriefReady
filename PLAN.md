# PLAN.md: BriefReady Round 3 implementation roadmap

| | |
|---|---|
| Product | BriefReady (team Thehood: Suhrid Sinha, Abhay Singh, Tushar Sinha) |
| Written | 15 December 2026 |
| Built from | `PRD.md` (PRD v3), `ARCHITECTURE.md` v2.0, `DATABASE.md` v1.0, `API.md` v1.0, `AGENTS.md` |
| Baseline | commit `8d27fb4`: 18 tests, 22 samples, build passing |
| Round 3 deadline | **Not known** (PRD open question 1). Task 0.1 settles it. Until then protect the cut line (PRD 4.4) |

## How to read this plan

**No Auth, Database or Client-Side Secrets (Updated 2026-12-16).** PRD v3 (amended 16 Dec 2026) keeps zero database, zero accounts, zero `localStorage`, and zero `VITE_*` secrets, while adding an **opt-in Vercel serverless route (`/api/analyze`) powered by Groq (`GROQ_API_KEY` server-only)** wrapped by the deterministic Evidence Guard (`guard()`) and automatic offline fallback (`analyze()`). `DATABASE.md` and `API.md` remain *design only, not part of the Round 3 build*, appearing once as **Phase 9 (parked)**.

**Vertical slices.** Every phase ends with the app running and shippable. Each feature goes from engine to brief, checklist, questions and UI in the same phase, so a judge could open the live link after any phase and see a working product.

### Task format

```
- [ ] **N.M Title** · ~time · Needs: <task ids> · Tag
  - Build: what to do
  - Files: where (ARCHITECTURE.md section 3 names; names marked (verify) may differ in the repo, task 0.2 records the real ones)
  - Verify: how to prove it works
```

### Tags (from the PRD cut line, 4.4)

| Tag | Meaning |
|---|---|
| `MUST` | Never cut (C1, C2, N1, N4, summary layer, evidence guard, regression gates, expanded evaluation) |
| `SHIP-IF-GREEN` | Ships only if the measured false-flag rate stays 0 (C3, N2, N3). Cut order: C3 first, then N2/N3 |
| `ASK` | Needs the owner's approval first (new dependency, licence choice). `AGENTS.md`: do not add a dependency without asking |
| `V2` | Only after every gate is green |

### Rules that apply to every task (from AGENTS.md)

- Read the relevant source-of-truth file before changing anything; plan in a few lines, then code in small steps, then summarise.
- Small Conventional Commits from your own account (for example `feat(engine): add C1 conflict rule`). Branch name `type/short-name`.
- `engine/` stays pure: no React, DOM, network, randomness or `Date`.
- Every rule change gets a test, including a "must not flag" case where relevant.
- UI uses only DESIGN.md tokens (no arbitrary Tailwind values). Status is icon + text + shape, never colour alone. Fixed vocabulary: Confirmed, Unclear, Missing, Conflict, Check this, To be confirmed; tiers Ask first, Ask next, Can wait.
- Before a task is "done": typecheck, `npm test`, `npm run build`. If the engine was touched, also `npm run test:report`.
- If a task conflicts with a source-of-truth file, **stop and ask** naming the file, section and conflict. If code and docs disagree, report it; do not silently fix either.

### Phase overview

| Phase | Goal | PRD step | App after the phase |
|---|---|---|---|
| 0 Foundation | Safety net: baseline frozen, CI green, config in one place | 1 | Unchanged app, now protected |
| 1 Numbers | "5 hundred" and "2 lakh" read correctly; spelled-out budgets found | 2, 3 | Budget findings correct end to end |
| 2 Conflicts, slice 1 | "5 pages / actually 12 pages" flagged end to end | 4, 5, 6 | First Conflict card, brief, checklist, question |
| 3 Conflicts, breadth | Deadlines, budgets, include/exclude, "Check this" | 2, 4 | All Conflict classes working |
| 4 Summary layer | Readable fields, role-aware figures, project summary | 5, 6 | Brief tab opens with a traceable summary |
| 5 Number ambiguity | N2 and N3 (only if measured clean) | 3 | Risky bare numbers flagged with a question |
| 6 Trust and polish | Language notice, copy failure, examples, fonts, accessibility | 6, 8 | Judge-ready on one click |
| 7 Evaluation | 40+ samples, full metrics report, performance | 7 | Measured numbers for the write-up |
| 8 Launch | README, licence, screenshots, usability test, live-link check, submission pack | 8 | Submitted |
| 9 Parked | DATABASE.md and API.md: not built | n/a | No change |

### Critical path

`0.4 baseline → 1.x numbers → 2.x first conflict → 3.x conflict breadth → 4.x summary → 7.x evaluation → 8.x launch`

Phase 5 and Phase 6 can run in parallel with Phase 4 once Phase 3 is done. After task 2.5, engine work (Suhrid, Tushar) and UI work (Abhay) can proceed in parallel lanes. Owners follow the PRD 5.1 proposal and must be confirmed by the team.

---

## Phase 0: Foundation (baseline, CI, config)

Owner proposal: Tushar (baseline), Suhrid (decisions), Abhay (CI).

- [ ] **0.1 Settle the deadline and open decisions** · ~30 min · Needs: none · `MUST`
  - Build: get answers to PRD open questions 1 (deadline and what to submit), 2 (rebuilt Improvement 3 acceptable), 3 (keep 5,000 limit). Record them in the Decisions log at the bottom of this file.
  - Files: `PLAN.md` only.
  - Verify: three answers written down with a name and date. If the deadline is short, mark which phases fall below the cut line.

- [ ] **0.2 Map the real repository to ARCHITECTURE.md section 3** · ~1 h · Needs: none · `MUST`
  - Build: list the real tree and fill the "Repo map" table at the bottom. Mark every *(verify)* name as confirmed or different. Check which test runner `npm test` uses, whether `lucide-react`, ESLint `jsx-a11y` and Prettier are present, and whether `AGENTS.md`'s `PRD.md` is the file called `PRD_v3.md` in the upload. Do not rename files; update the doc instead.
  - Files: `PLAN.md` (Repo map); `ARCHITECTURE.md` only if the team agrees.
  - Verify: every file path used in later tasks exists or is explicitly marked `(new)`.

- [ ] **0.3 Reproduce the baseline numbers** · ~45 min · Needs: none · `MUST`
  - Build: on commit `8d27fb4` run typecheck, `npm test`, `npm run test:report`, `npm run build`.
  - Files: none (notes in Decisions log).
  - Verify: numbers match PRD 1.1 (18 tests, 22 samples, 121/121 quotes, 264/264 brief safety, about 67 ms). Any difference is reported before moving on.

- [ ] **0.4 Freeze baseline outputs of the 22 samples** · ~1.5 h · Needs: 0.3 · `MUST`
  - Build: a script writes `review()` output for each original sample to JSON. A test compares current output with the frozen files and reads an explicit allowlist of intentional differences (empty at first).
  - Files: `tests/samples/baseline/*.json` (new), `tests/engine/baseline.test.ts` (new).
  - Verify: passes on the untouched engine; temporarily change one rule and the test fails with a readable diff; revert. This is regression gate 4.

- [ ] **0.5 Put limits in `config.ts`** · ~45 min · Needs: 0.2 · `MUST`
  - Build: `MAX_INPUT_CHARS = 5000`, `MIN_INPUT_CHARS` (keep existing), `COUNTER_WARN_RATIO = 0.9`, `BARE_BUDGET_THRESHOLD = 1000`. Replace any magic numbers.
  - Files: `src/config.ts`, the files that used literals.
  - Verify: `grep` finds no stray `5000`; baseline test unchanged; app limit still 5,000.

- [ ] **0.6 CI workflow** · ~1 h · Needs: 0.3 · `MUST`
  - Build: on push and pull request: `npm ci`, typecheck, `npm test`, `npm run build`, then `npm run test:report` with its output uploaded as an artifact. No secrets, no environment variables.
  - Files: `.github/workflows/ci.yml` (new).
  - Verify: green run on a branch; push a deliberately failing test and see a red run, then revert.

- [ ] **0.7 Approval list for new dependencies and licences** · ~30 min · Needs: 0.2 · `ASK`
  - Build: one message asking yes/no on each: `@fontsource/inter`, `@fontsource/source-serif-4`, `@fontsource/jetbrains-mono` (task 6.5); `lucide-react` if missing; `@testing-library/react` plus `vitest-axe` or `jest-axe` (task 6.6, optional); LICENSE choice and the Aceternity-adapted components (Phase 8).
  - Files: `PLAN.md` (Decisions log).
  - Verify: each item has an answer. No dependency is added before its answer is recorded.

**Definition of Done, Phase 0**
- [ ] Baseline test and CI both green on `main`.
- [ ] Repo map and decisions log filled in; deadline known or flagged as unknown.
- [ ] App behaviour identical to commit `8d27fb4`.

---

## Phase 1: Numbers slice (N1, N4; fixes D1, D2, D8)

Goal: stop silently Confirming wrong budgets, end to end. Owner proposal: Suhrid.

- [ ] **1.1 Extend the finding type (no behaviour change)** · ~1 h · Needs: 0.4 · `MUST`
  - Build: `Finding` gets `kind` values `conflict` and `check`, `quotes: Quote[]` (replacing the single quote; first entry is the old quote), `notes: NoteId[]`, `sourceIds`. Add the fixed note-id to text table from DESIGN 5.3 as a data table (suggested home: `engine/lexicons/`, confirm in 0.2).
  - Files: `engine/types.ts`, every consumer of the old single quote (guard, brief, checklist, questions, UI cards, original-text panel).
  - Verify: typecheck; **baseline test passes with zero output change**; UI looks identical.

- [ ] **1.2 Guard checks every quote of every finding** · ~1 h · Needs: 1.1 · `MUST`
  - Build: loop over `quotes`; a finding with any failing quote is dropped and counted in `droppedCount`.
  - Files: `engine/guard.ts`; `tests/engine/guard.test.ts`.
  - Verify: test with a synthetic finding whose second quote is off by one character is dropped; the 2 existing adversarial inputs still caught 2/2; `test:report` quote integrity stays 100%.

- [ ] **1.3 Read magnitude words (N1)** · ~2 h · Needs: 1.1 · `MUST`
  - Build: lexicon of magnitude words (hundred, thousand, lakh, lac, crore, million); `readNumber` in `numbers.ts` returns the full phrase span and value. The quote is the whole phrase ("5 hundred", "2 lakh"), never the partial "5".
  - Files: `engine/lexicons/magnitude.ts` (new), `engine/numbers.ts` (new), `engine/extractors/budget.ts`.
  - Verify: tests for "budget is 5 hundred", "budget is 2 lakh", "3 crore", "1.5 million", "₹45,000" (unchanged); sample `n1-budget-5-hundred.txt`; no budget ever has value "5" or "2" for these inputs.

- [ ] **1.4 Unreadable numbers go Unclear** · ~1 h · Needs: 1.3 · `MUST`
  - Build: if a figure is followed by a magnitude-looking word the engine cannot read fully, the finding is Unclear with the note "currency or magnitude not stated", never Confirmed with a partial value.
  - Files: `engine/numbers.ts`, `engine/classifier.ts`.
  - Verify: test with an unreadable magnitude case; Confirmed budgets in the 22 baseline samples unchanged.

- [ ] **1.5 Spelled-out budgets (N4, D8)** · ~2 h · Needs: 1.3 · `MUST`
  - Build: word numbers plus magnitude plus a currency word ("two thousand pounds budget") are extracted.
  - Files: `engine/lexicons/numberWords.ts` (new), `engine/extractors/budget.ts`.
  - Verify: "two thousand pounds budget" is Confirmed (was Missing); "I need this done in two weeks for two thousand pounds" gives budget Confirmed and deadline Unclear with no ambiguity flag; "5 pages and 5 days" no flag; "we have 500 for this" is deliberately still not found (V2-9).

- [ ] **1.6 Show notes on Unclear cards** · ~1.5 h · Needs: 1.4 · `MUST`
  - Build: `NoteChip` component with the fixed note texts; render notes on finding cards; the brief shows "To be confirmed" for an Unclear budget (check current behaviour first).
  - Files: `components/NoteChip.tsx` (new), finding card component, `engine/brief.ts` if needed.
  - Verify: in the browser, "need 5 pages, budget is 5 hundred" shows the budget as read or Unclear with its note (PRD Flow C); icon and text present; keyboard focus order unchanged.

- [ ] **1.7 Phase gate: record intentional diffs** · ~1 h · Needs: 1.5, 1.6 · `MUST`
  - Build: run all gates; add each changed baseline sample to the allowlist with a one-line reason.
  - Files: `tests/samples/baseline/` allowlist, notes in Decisions log.
  - Verify: gates 1 to 4 pass; every diff has a reason.

**Note on N1 and N2.** Until N2 ships (Phase 5), "budget is 5 hundred" becomes Confirmed 500 with the full phrase quoted. Once N2 ships, a bare 500 with no currency becomes Unclear ("currency or magnitude not stated"). Both satisfy PRD R3-3 (never "5"). Update the expected test result when N2 lands.

**Definition of Done, Phase 1**
- [ ] D1, D2, D8 fixed and covered by tests and samples; no Confirmed budget carries a partly read number.
- [ ] Guard checks all quotes; quote integrity 100%, hedge false-Confirmed 0, brief safety 100%.
- [ ] App runs; baseline diffs are all intentional and listed.

---

## Phase 2: Conflicts, slice 1 (C1 for pages), end to end

Goal: "I need a 5 page website. Actually make it 12 pages." works from engine to screen (PRD Flow B). Owners: Suhrid (engine), Tushar (derivations), Abhay (UI).

- [ ] **2.1 Align Tailwind `@theme` tokens with DESIGN 4.8** · ~1 h · Needs: 0.2 · `MUST`
  - Build: add or confirm the Conflict and warning colour tokens exactly as DESIGN.md defines them. Read DESIGN.md sections 2, 4.8 and 5.4 first.
  - Files: `src/index.css`.
  - Verify: build passes; `grep` finds no arbitrary Tailwind values (`[#`, `text-[`).

- [ ] **2.2 Conflict pipeline step (pass-through)** · ~1.5 h · Needs: 1.1 · `MUST`
  - Build: `detectConflicts(findings, text)` between decisions and guard, returning findings unchanged for now. Wire it into `review()`.
  - Files: `engine/conflicts.ts` (new), `engine/index.ts`.
  - Verify: baseline test unchanged; `review()` still returns `{ ok, result | error }`.

- [ ] **2.3 C1 for scope counts plus correction wording** · ~2 h · Needs: 2.2, 1.2 · `MUST`
  - Build: two Confirmed scope findings with different values in the same unit family (pages with pages, sections with sections, screens with screens) become one Conflict with both quotes, a plain reason, `sourceIds`, and the note "later statement may be a correction" when correction words appear (actually, instead, change that to, make it, scrap that, updated).
  - Files: `engine/conflicts.ts`, `engine/lexicons/correction.ts` (new).
  - Verify: tests for the acceptance row (1 Conflict, correction note); **must not flag**: "3 pages and 8 screens", "one page site with 5 sections", repeated identical value, "about 10" hedge. Sample `c1-pages-actually-12.txt`.

- [ ] **2.4 A failed quote drops the Conflict, not its sources** · ~1 h · Needs: 2.3 · `MUST`
  - Build: guard drops a Conflict if either quote fails; the two source findings stay as they were.
  - Files: `engine/guard.ts`, `tests/engine/guard.test.ts`.
  - Verify: synthetic bad quote test; adversarial 2/2 still passes.

- [ ] **2.5 Counts and "quotes verified"** · ~1 h · Needs: 2.3 · `MUST`
  - Build: `counts.conflict`; source findings stop counting as Confirmed; "Check this" counts as Unclear; `quotesVerified` counts every quote including both Conflict quotes.
  - Files: `engine/index.ts`, `engine/types.ts`.
  - Verify: unit test on counts for the pages sample (Conflict 1, Confirmed excludes both sources).

- [ ] **2.6 Conflict-aware brief and copy text** · ~2 h · Needs: 2.5 · `MUST`
  - Build: the conflicted field reads "To be confirmed" plus the note "Client gave conflicting details: X and Y". `format.ts` includes that note on copy, for conflicted fields only.
  - Files: `engine/brief.ts`, `engine/format.ts`.
  - Verify: brief test for the sample; extend the brief-safety check so no value from a Conflict's source findings appears as a fact; copied text contains the note.

- [ ] **2.7 Conflict-aware checklist and questions** · ~2 h · Needs: 2.5 · `MUST`
  - Build: checklist row "To be confirmed: Size and scope (conflicting)", no row listing either value as confirmed scope. One choice question under Ask first: "You wrote X and also Y. Which one should we go with?" The generic scope question for the same category is suppressed.
  - Files: `engine/checklist.ts`, `engine/questions.ts`.
  - Verify: tests: exactly one scope question; determinism (same input, same text twice).

- [ ] **2.8 Conflict card, quote pair and four-tile summary bar** · ~2 h · Needs: 2.1, 2.5 · `MUST`
  - Build: `QuotePair` (side by side from `sm` up), `ConflictCard` (`role="group"` with a button per quote and "Highlight both"), a Conflict group on S2, a Conflict tile that is always rendered (even at 0), polite live-region announcement of counts. Read DESIGN 5.4 first.
  - Files: `components/QuotePair.tsx`, `ConflictCard.tsx` (new), `SummaryBar` (changed), review feature.
  - Verify: browser check of the pages sample on 360 px and desktop widths; Tab reaches each button; status shown with icon and text.

- [ ] **2.9 Selection model: dual highlight and Escape** · ~2 h · Needs: 2.8 · `MUST`
  - Build: `selection: { findingId, quoteIndex? }`; `SELECT_QUOTE`; selecting the card highlights both phrases, "Locate" highlights one; `CLEAR_SELECTION` bound to Escape with focus returned to the selected element.
  - Files: `state/` reducer, review feature, original-text panel.
  - Verify: reducer unit tests; manual: card click highlights both `<mark>` spans, Escape clears and focus returns. Closes the "Escape" claim in PRD 1.2.

- [ ] **2.10 Brief, Checklist and Questions tabs show the conflict** · ~1.5 h · Needs: 2.6, 2.7, 2.8 · `MUST`
  - Build: render "To be confirmed" with its note, the new checklist row and the choice question; editing and "Replace your edits" still work.
  - Files: Brief, Checklist, Questions tab components.
  - Verify: walk PRD Flow B steps 1 to 7 by hand on the dev server.

- [ ] **2.11 Phase gate** · ~1 h · Needs: 2.10 · `MUST`
  - Build: run all gates; confirm zero baseline diffs (none of the original 22 samples is contradictory).
  - Verify: 0 false conflicts on the 22 samples; report line for conflicts added (full metrics come in Phase 7).

**Definition of Done, Phase 2**
- [ ] The pages contradiction works across Findings, Brief, Checklist, Questions, copy text and highlighting.
- [ ] Guard checks both Conflict quotes; quote integrity 100%.
- [ ] 0 false conflicts on every existing sample; all gates pass; the app runs from a clean `npm ci && npm run build`.

---

## Phase 3: Conflicts, breadth (budgets, deadlines, include/exclude, "Check this")

Owner proposal: Suhrid (engine), Abhay (card variants).

- [ ] **3.1 Ranges and role words for budgets (D3, D4)** · ~2 h · Needs: 2.11 · `MUST`
  - Build: range wording (to, up to, between, from, a dash) makes one Unclear budget with the note "budget range". Role words (deposit, advance, upfront, milestone, balance, retainer, monthly, per month, first payment) keep figures separate and labelled instead of competing as totals.
  - Files: `engine/lexicons/roles.ts` (new), `engine/extractors/budget.ts`, `engine/classifier.ts`.
  - Verify: "Budget is ₹45,000. We can go up to ₹80,000." gives no Conflict and Unclear "budget range"; "deposit of ₹10,000 and total budget of ₹50,000" gives two labelled values; "₹30,000 to ₹40,000" still Unclear as in baseline.

- [ ] **3.2 Duplicate merge across categories (Q5, D6)** · ~1 h · Needs: 2.11 · `MUST`
  - Build: confirm a repeated date or figure stays one finding; two different absolute dates stay two Confirmed findings so C1 can see them.
  - Files: `engine/classifier.ts`.
  - Verify: "Launch by 20 January. We need it live by 20 January." gives one deadline (protected baseline behaviour); "20 January" with "5 January" gives two.

- [ ] **3.3 C1 for deadlines and budgets** · ~2 h · Needs: 3.1, 3.2 · `MUST`
  - Build: extend `detectConflicts` to two different absolute dates and two budget totals without role words or range wording.
  - Files: `engine/conflicts.ts`.
  - Verify: "Need it by 20 January. Launch must be by 5 January." gives 1 Conflict; every "must not flag" row of PRD 4.1 (repeats, ranges, deposits, different unit families, hedges) has its own test.

- [ ] **3.4 Login features (Q2, D7)** · ~1.5 h · Needs: 2.11 · `MUST`
  - Build: "log in", "sign in", "sign up", "register" are recognised as a login feature.
  - Files: `engine/extractors/features.ts`, feature lexicon.
  - Verify: "Users must be able to log in." gives a Confirmed feature; "No login" still gives an exclusion; no change in baseline samples.

- [ ] **3.5 C2: include versus exclude** · ~2 h · Needs: 3.4, 2.3 · `MUST`
  - Build: a Confirmed feature or deliverable and a Confirmed exclusion naming the same item become one Conflict.
  - Files: `engine/conflicts.ts`.
  - Verify: "No login. Users must be able to log in." gives 1 Conflict; add a must-not-flag test where the exclusion names a different item.

- [ ] **3.6 Conflict output for the new categories** · ~1.5 h · Needs: 3.3, 3.5 · `MUST`
  - Build: check that brief, checklist, questions and card reasons work per category (deadline, budget, feature) and adjust the templates where wording is wrong.
  - Files: `engine/brief.ts`, `checklist.ts`, `questions.ts`, `ConflictCard`.
  - Verify: one test per category; manual browser check of a deadline and an include/exclude example.

- [ ] **3.7 Members-area feature (Q2, D9)** · ~1 h · Needs: 2.11 · `MUST`
  - Build: "members area" and "membership" recognised as features.
  - Files: `engine/extractors/features.ts`.
  - Verify: "We want an online shop and a members area" finds both.

- [ ] **3.8 C3: "Check this" for one page plus shop, members area or blog** · ~2 h · Needs: 3.7 · `SHIP-IF-GREEN`
  - Build: a one-page claim alongside an item from the fixed list (data table) gives one `check` finding, counted as Unclear, with the note "A single page may not fit these; confirm". `CheckThisCard` with warning styling, labelled "Check this", never "Conflict".
  - Files: `engine/conflicts.ts`, `lexicons/` (C3 list), `components/CheckThisCard.tsx` (new).
  - Verify: "Just a simple one-page site with an online shop and a members area" gives 1 Check this; "One page site with 5 sections" gives none. If extractors cannot support it, cut it and record that in the Decisions log (PRD ship rule).

- [ ] **3.9 Phase gate** · ~1.5 h · Needs: 3.6, 3.8 · `MUST`
  - Build: one sample per PRD 4.1 acceptance row plus the must-not-flag cases.
  - Verify: conflicts caught at least 90% of contradictory samples; 0 false conflicts; gates 1 to 4 pass; baseline diffs listed.

**Definition of Done, Phase 3**
- [ ] C1 (scope, deadline, budget) and C2 ship; C3 ships or is documented as cut.
- [ ] Every item in the PRD "must not be flagged" table has a passing test.
- [ ] 0 false conflicts on all samples; app runs; gates pass.

---

## Phase 4: Summary layer (Improvement 2)

Owner proposal: Tushar.

- [ ] **4.1 Per-field sentences** · ~1.5 h · Needs: 3.9 · `MUST`
  - Build: values joined as "A and B" or "A, B and C" using only Confirmed normalised values.
  - Files: `engine/summary.ts` (new), `engine/brief.ts`.
  - Verify: "Contact form and gallery" for the PRD example; single-value fields unchanged in meaning; same output on repeat runs.

- [ ] **4.2 Role-aware figures** · ~1 h · Needs: 3.1 · `MUST`
  - Build: "Deposit ₹10,000; total ₹50,000".
  - Files: `engine/brief.ts`, `engine/summary.ts`.
  - Verify: test on the deposit sample.

- [ ] **4.3 Project summary paragraph with clause sources** · ~2 h · Needs: 4.1 · `MUST`
  - Build: "Confirmed so far: deliverable, <value>; size, <value>; features, <values>; deadline, <value>. N decisions still need confirming." plus "N conflicting details need a decision." when applicable, and a plain nothing-confirmed sentence. Each clause carries the ids of its Confirmed source findings.
  - Files: `engine/summary.ts`, `engine/types.ts`.
  - Verify: tests for the three PRD cases; nothing-confirmed input invents no content.

- [ ] **4.4 Traceability check** · ~1 h · Needs: 4.3 · `MUST`
  - Build: automated check that every clause maps to at least one live Confirmed finding and never to Unclear, Missing or Conflict. Run it over all samples and add it to `test:report`.
  - Files: `tests/engine/summary.test.ts`, `tests/report/`.
  - Verify: passes 100%; flip one clause source to an Unclear id and the test fails.

- [ ] **4.5 Project summary card in the Brief tab** · ~2 h · Needs: 4.3 · `MUST`
  - Build: `ProjectSummaryCard` at the top of the Brief tab; `EDIT_SUMMARY` writes to `draft`; the summary is included when copying; the keep-or-replace prompt covers it.
  - Files: `components/ProjectSummaryCard.tsx` (new), `state/`, `engine/format.ts`.
  - Verify: manual Flow D: edit the summary, press Review again, see the prompt; copied text includes the summary.

- [ ] **4.6 Phase gate** · ~45 min · Needs: 4.5 · `MUST`
  - Verify: PRD R3-2 acceptance rows pass; the "blog section is classed as a deliverable" limit is written in the Decisions log for the final report.

**Definition of Done, Phase 4**
- [ ] Summary is deterministic and 100% traceable to Confirmed findings.
- [ ] Brief tab opens with the summary; copy and edit still work.
- [ ] All gates pass; app runs.

---

## Phase 5: Number ambiguity (N2, N3), only if measured clean

Owner proposal: Suhrid. Can run in parallel with Phase 4.

- [ ] **5.1 N2: bare small budget is Unclear** · ~1.5 h · Needs: 3.9 · `SHIP-IF-GREEN`
  - Build: a budget with no currency symbol, code or word and a value under `BARE_BUDGET_THRESHOLD` becomes Unclear with "currency or magnitude not stated".
  - Files: `engine/numbers.ts`, `config.ts`.
  - Verify: "budget is 5" and "budget is 500" Unclear; "budget is ₹500" and "budget is 5k" Confirmed; run on all samples and count false flags (target 0).

- [ ] **5.2 N3: one figure claimed by two roles** · ~2 h · Needs: 5.1 · `SHIP-IF-GREEN`
  - Build: a bare number shared by two findings in different categories makes the one without a unit or currency Unclear, with both occurrences shown (reuse `QuotePair`) and the note "Same figure as another detail; unit or currency missing".
  - Files: `engine/numbers.ts`, finding card.
  - Verify: "need 5 pages, budget is 5" gives budget Unclear, pages Confirmed; "5 pages and 5 days" no flag; "£2,000 budget, two weeks" no flag.

- [ ] **5.3 Number question wording** · ~1 h · Needs: 5.2 · `SHIP-IF-GREEN`
  - Build: "You wrote '5 pages' and 'budget is 5'. Which amount did you mean for the budget, and in which currency?"; the generic budget question is not shown twice.
  - Files: `engine/questions.ts`.
  - Verify: test on the shared-figure sample; deterministic text.

- [ ] **5.4 Ship-or-narrow decision** · ~45 min · Needs: 5.3 · `MUST`
  - Build: record measured false flags. If any appear, narrow the rule or leave it out and say so (PRD ship rule). N1 and N4 are already shipped regardless.
  - Files: Decisions log.
  - Verify: "every well-specified sample has 0 ambiguity flags" is true, or the narrower rule is written down.

**Definition of Done, Phase 5**
- [ ] N2 and N3 either ship with 0 false flags or are explicitly cut with the measurement recorded.
- [ ] Baseline diffs listed; gates pass; app runs.

---

## Phase 6: Trust, accessibility and polish

Owner proposal: Abhay. Tasks 6.1 to 6.4 have no dependency on each other and can be done in any order.

- [ ] **6.1 Language notice (Q3, D10)** · ~2 h · Needs: 2.11 · `MUST`
  - Build: `language.ts` computes the non-Latin share; `ReviewResult.languageNotice`; `LanguageNotice` with the exact DESIGN 5.4 text. The standard review still runs.
  - Files: `engine/language.ts`, `components/LanguageNotice.tsx` (new), review screen.
  - Verify: Hindi-script sample shows the notice; an English "nothing recognisable" input does not.

- [ ] **6.2 Copy failure message** · ~1 h · Needs: 0.2 · `MUST`
  - Build: `useCopy` tracks `idle | copied | failed` per button; when both clipboard methods fail, show an inline `role="alert"` notice under the button.
  - Files: `hooks/useCopy.ts`, copy buttons.
  - Verify: unit test with the clipboard mocked to fail; manual check that "Copied" still shows for 2 s on success.

- [ ] **6.3 Three built-in examples** · ~1.5 h · Needs: 3.9, 1.7 · `MUST`
  - Build: contradiction, misread-number and multi-feature examples. A button fills the textarea and moves focus to "Review request"; it does not auto-run.
  - Files: `features/home/examples.ts` (new), home screen.
  - Verify: each button leads to the expected result in one more click; works by keyboard.

- [ ] **6.4 Error paths** · ~1.5 h · Needs: 2.2 · `MUST`
  - Build: confirm the `{ ok: false, error }` banner with "Try again" and add the root error boundary text from ARCHITECTURE 7.2.
  - Files: `App.tsx`, review screen.
  - Verify: a test forces a rule to throw and checks the banner; the text stays unchanged.

- [ ] **6.5 Self-host fonts, fix `index.html`** · ~1.5 h · Needs: 0.7 · `ASK`
  - Build: import the three Fontsource packages in `main.tsx` with only the weights DESIGN.md lists; remove the Google Fonts link; set `lang="en"` and a zoom-friendly viewport. If not approved, reword the privacy claim to "your request text never leaves your browser" and drop any offline claim.
  - Files: `index.html`, `src/main.tsx`, `package.json`.
  - Verify: Network tab on a hard reload shows **zero third-party requests**; the app still works with the network disabled after first load.

- [ ] **6.6 Accessibility checks** · ~2 h · Needs: 2.10, 0.7 · `SHIP-IF-GREEN` (cut line 4)
  - Build: if approved, a small automated axe test on S1, S2 and S3 using the existing runner. Always do the manual pass: keyboard only, visible focus, tab arrows, Escape, Conflict card buttons, no colour-only status, announcements.
  - Files: `tests/ui/a11y.test.tsx` (new, optional), a checklist in the Decisions log.
  - Verify: no axe violations on the three screens, or the manual checklist is complete and the unbuilt axe claim is removed from the write-up.

- [ ] **6.7 Lint rules** · ~45 min · Needs: 0.2 · `MUST`
  - Build: make sure `jsx-a11y` is on and `dangerouslySetInnerHTML` is banned (use what exists; add only what is missing and approved).
  - Files: ESLint config.
  - Verify: a throwaway use of `dangerouslySetInnerHTML` fails lint.

- [ ] **6.8 Source-scan test for network and storage (gate 5)** · ~1 h · Needs: 0.6 · `MUST`
  - Build: a test that scans `src/` for `fetch`, `XMLHttpRequest`, `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, `console.log` of request text and analytics names.
  - Files: `tests/engine/noNetwork.test.ts` (new).
  - Verify: passes today; add a temporary `fetch(` and it fails.

- [ ] **6.9 Phase gate** · ~1 h · Needs: 6.1 to 6.8 · `MUST`
  - Verify: gates 1 to 5 pass; a judge-style click-through from the home page examples works on desktop and on a 360 px viewport.

**Definition of Done, Phase 6**
- [ ] Language notice, copy-failure notice, Escape, examples and error banner work.
- [ ] Privacy wording matches what the page does (self-hosted fonts or reworded claim).
- [ ] Accessibility is backed by an automated check or by an honest manual checklist.

---

## Phase 7: Evaluation and hardening (R3-6)

Owner proposal: Tushar.

- [ ] **7.1 Contradiction and number samples** · ~2 h · Needs: 3.9, 5.4 · `MUST`
  - Build: collect and name samples (`c1-...`, `c2-...`, `c3-...`, `n1-...` to `n4-...`) including every must-not-flag case from PRD 4.1 and the "explicitly not flagged" number cases.
  - Files: `tests/samples/conflicts/`, `tests/samples/numbers/`.
  - Verify: samples load in the report; no sample duplicates another.

- [ ] **7.2 Edge and adversarial samples** · ~1.5 h · Needs: 6.1 · `MUST`
  - Build: non-Latin script, a very long input (over 5,000 characters), adversarial inputs for the guard, a very detailed request that must produce no invented conflict, a nothing-recognisable input.
  - Files: `tests/samples/edge/`.
  - Verify: total samples at least 40; the very long input shows the truncation notice and divider.

- [ ] **7.3 Extend the report** · ~2 h · Needs: 7.1, 7.2, 4.4 · `MUST`
  - Build: print quote integrity including Conflict quotes, conflicts caught and false conflicts, summary traceability, ambiguity cases caught and false flags, hedge accuracy, and an engine timing line.
  - Files: `tests/report/`.
  - Verify: matches the PRD 7.2 table rows; numbers are measured, not typed.

- [ ] **7.4 Triage failures** · ~2 h (time-boxed, repeat as needed) · Needs: 7.3 · `MUST`
  - Build: for each miss in the report, one small fix with a test, or a documented limit.
  - Verify: targets met: quote integrity 100%, hedge false-Confirmed 0, brief safety 100%, adversarial 100%, conflicts caught at least 90%, false conflicts 0, ambiguity caught at least 80%.

- [ ] **7.5 Performance check** · ~1 h · Needs: 7.2 · `MUST`
  - Build: time a 5,000-character worst case; review regexes for nested quantifiers.
  - Files: `engine/` regexes if needed.
  - Verify: well under 100 ms; the UI stays responsive at the limit.

- [ ] **7.6 Final baseline diff** · ~1 h · Needs: 7.4 · `MUST`
  - Build: list every intentional difference from the frozen 22-sample outputs with its reason.
  - Verify: no unexplained difference.

**Definition of Done, Phase 7**
- [ ] At least 40 samples; `npm run test:report` prints every PRD R3-6 metric.
- [ ] All regression gates 1 to 4 are green, and the report output is saved as the CI artifact.

---

## Phase 8: Launch (R3-5, R3-7, Q4)

Owners proposed: Abhay and Tushar; each member writes their own contribution statement.

- [ ] **8.1 LICENSE** · ~30 min · Needs: 0.7 · `ASK`
  - Build: add the chosen licence.
  - Files: `LICENSE` (new).
  - Verify: file present and referenced in README.

- [ ] **8.2 Adapted Aceternity components** · ~1.5 h · Needs: 0.7 · `ASK`
  - Build: confirm each component's licence allows reuse, restyle to tokens, list them in README; or replace with plain components.
  - Files: affected components, README.
  - Verify: written yes/no per component.

- [ ] **8.3 README rewrite from verified facts** · ~2 h · Needs: 7.4 · `MUST`
  - Build: real test count, 5,000 limit, Tailwind v4, command table, contradiction detection moved to delivered, AI disclosure naming Kiro and Claude, and removal of the claims PRD 1.2 lists (dark mode, toasts, privacy pill, fallback modal, offline unless fonts are self-hosted, axe unless built). A "does not work yet" list from verified facts only.
  - Files: `README.md`.
  - Verify: every claim has a matching file, test or screenshot; nothing describes an unbuilt feature.

- [ ] **8.4 Real screenshots** · ~1 h · Needs: 6.3 · `MUST`
  - Build: findings with a Conflict, brief, questions.
  - Files: `docs/screenshots/findings-conflict.png`, `brief.png`, `questions.png` (new); README links.
  - Verify: images render on GitHub after pushing.

- [ ] **8.5 Usability test with five outside testers** · ~2 h · Needs: 6.9 · `MUST`
  - Build: a short script: paste, review, copy unaided; then a task to notice and explain a Conflict card. Record notes.
  - Verify: at least 4 of 5 complete the workflow, at least 4 of 5 understand a Conflict card; notes saved for the submission pack.

- [ ] **8.6 Fix the top usability issues** · ~2 h (time-boxed) · Needs: 8.5 · `MUST`
  - Build: small fixes only; each with a test or manual check.
  - Verify: gates still pass.

- [ ] **8.7 Private-window live-link check (gate 6)** · ~45 min · Needs: 8.3, 6.5 · `MUST`
  - Build: open the Vercel link in a private window, run a built-in example, inspect the Network tab for third-party, fetch and storage calls, and compare with the privacy note on S1.
  - Verify: workflow completes without help and privacy wording is literally true.

- [ ] **8.8 Commit-history and ownership check** · ~45 min · Needs: none · `MUST`
  - Build: confirm who "Neev190" is, disclose any outside help, make sure each member's own work is committed from their own account (Suhrid currently has no commits), and that each member can explain their parts.
  - Verify: contribution statements match `git log`.

- [ ] **8.9 Submission pack** · ~3 h · Needs: 7.6, 8.4, 8.5, 8.7 · `MUST`
  - Build: link and repository; final report or presentation; saved `test:report` output and test results; usability notes; accessibility and privacy statement; limitations and roadmap; changes from the original plan; "what does not work yet"; one contribution statement per member; AI and tool disclosure (React, Vite, TypeScript, Tailwind v4, Lucide, Fontsource, Aceternity patterns, test tooling, GitHub Actions, Vercel, Kiro, Claude).
  - Verify: every number in the pack is measured; deliver whatever extra the Round 3 form asks for (known after task 0.1).

- [ ] **8.10 Final gate and tag** · ~45 min · Needs: 8.9 · `MUST`
  - Build: run gates 1 to 6 once more from a clean `npm ci`; tag the release.
  - Verify: CI green on the tagged commit; Vercel deployment matches it.

**Definition of Done, Phase 8**
- [ ] All six regression gates pass on the tagged commit.
- [ ] README, screenshots, LICENSE and submission pack are complete and use only measured numbers.
- [ ] Live link verified in a private window.

---

## Phase 9: Parked (not built): saved history, `DATABASE.md` and `API.md`

These files are design only. `AGENTS.md`: do not build or wire them unless the team says so. There are **no build tasks** here, only guard rails.

- [ ] **9.1 Doc parity check (read only)** · ~1 h · Needs: 7.6 · `MUST`
  - Build: compare the final engine vocabulary with `DATABASE.md`: finding kinds (confirmed, unclear, missing, conflict, check), note ids (later_may_be_correction, budget_range, currency_or_magnitude_not_stated, shared_figure, single_page_may_not_fit), tiers, `MAX_INPUT_CHARS` and the 5,000 text cap. List any drift in the Decisions log.
  - Files: none changed. If a drift needs a doc edit, ask first (`AGENTS.md`: tell me, do not silently fix).
  - Verify: a short written list: "no drift" or the specific differences.

- [ ] **9.2 Record the go/no-go conditions** · ~15 min · Needs: 8.10 · `MUST`
  - Build: note that starting this phase requires a PRD decision, explicit opt-in, a new privacy notice and a changed S1 privacy statement (DATABASE.md 1.2), and that Round 3 ships without it.
  - Verify: written in the Decisions log. No code, no new dependency, no storage call.

### V2 backlog (only if every gate is green; not scheduled)

V2-1 dark mode, V2-2 client-reply loop, V2-3 project-type packs, V2-4 export, V2-5 question ranking, V2-6 raise input limit, V2-7 leave-warning for unsaved edits, V2-8 reclassify "blog section", V2-9 "we have 500 for this" budget phrasing. Each becomes its own plan, with a PRD update first.

---

## Decisions log (fill in as you go)

| # | Decision | Owner | Date |
|---|---|---|---|
| 1 | Round 3 deadline and what to submit | Suhrid | |
| 2 | Rebuilt Improvement 3 accepted | Suhrid | |
| 3 | Input limit stays 5,000 | Abhay | |
| 4 | N2 threshold 1,000 (adjust after measuring) | Tushar | |
| 5 | Automated accessibility check feasible? | Abhay | |
| 6 | Dependency approvals (0.7) | | |
| 7 | Licence choice and Aceternity components (8.1, 8.2) | | |

## Repo map (fill in during 0.2)

| ARCHITECTURE.md name | Real path in the repo | Notes |
|---|---|---|
| `PRD.md` (AGENTS.md) vs `PRD_v3.md` | | |
| `engine/splitter.ts` | | |
| `engine/extractors/` | | |
| `engine/lexicons/` | | |
| `state/` | | |
| `features/` or `screens/` | | |
| `tests/` or `src/**/*.test.ts` | | |

## Top risks to watch while building

| Risk | Where it bites | Defence in this plan |
|---|---|---|
| Extractor changes break existing behaviour | Phases 1, 3 | Frozen baseline (0.4), allowlist of intentional diffs |
| False conflicts destroy trust | Phases 2, 3 | A test per "must not flag" row; 0 false conflicts as a gate |
| New code weakens the evidence guard | Phases 1, 2 | Guard generalised first (1.2), Conflict drop test (2.4) |
| Summary adds something the client did not say | Phase 4 | Clause-to-Confirmed traceability check (4.4) |
| Privacy claim not literally true | Phases 6, 8 | Fonts self-hosted or claim reworded; source scan (6.8); private-window check (8.7) |
| Write-up overstates what exists | Phase 8 | README built from verified facts (8.3); measured numbers only |
