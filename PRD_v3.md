# BriefReady: Product Requirements Document (Round 3, The Finish)

| | |
|---|---|
| **Product** | BriefReady |
| **Team** | Thehood: Suhrid Sinha (leader), Abhay Singh, Tushar Sinha |
| **Status** | Final PRD, version 3. Replaces the Round 2 draft (v1) and the earlier Round 3 draft (v2) |
| **Date** | 15 December 2026 |
| **Repository** | https://github.com/abhaysingh-10/BriefReady, baseline commit `8d27fb4` |
| **Live app** | https://brief-ready-nu-amber.vercel.app/ (re-verify in a private window before submitting) |
| **One line** | Paste a vague client request. Get an editable brief that separates what the client confirmed from what is unclear, missing or self-contradictory, plus the questions to send back. |

---

## 0. Summary

BriefReady is finished enough to demonstrate its core workflow: paste a request, see it beside Confirmed / Unclear / Missing findings with exact quotes, then review a draft brief, a checklist and prioritised client questions, and edit and copy them. Everything runs in the browser with a deterministic rule-based engine and an evidence guard that rejects any quote that does not match the original text.

Round 3 asks for the three improvements we promised in Round 2, a reliable core workflow, fixes to important Round 2 problems, and a clear explanation of changes. This PRD was written after reading the full engine and running it on probe inputs. That investigation changed the plan in four ways, all recorded below:

1. **Two Round 2 problem descriptions were wrong or out of date**, so they are not Round 3 work (section 1.3).
2. **The engine has a real correctness bug** that silently Confirms wrong budget figures ("budget is 5 hundred" is Confirmed as "5"). It breaks the product's core promise and becomes the top fix (section 1.4).
3. **Contradiction detection as described in Round 2 cannot be built honestly as written.** "One-page site with ten sections" is not a contradiction, and "one page versus a shop" requires inference. The PRD defines what can be detected from the client's own words and labels the rest as a check, not a fact (section 4.1).
4. **Improvement 3 is rebuilt around the real number problems** found in the engine, not a blanket "same number twice" rule (section 4.1).

---

## 1. Verified baseline

Everything in this section was produced by running the repository, not copied from earlier write-ups.

### 1.1 What works (measured on commit `8d27fb4`)

| Check | Result |
|---|---|
| Automated tests (`npm test`) | 18 pass, 0 fail, 4 test files |
| Evaluation report (`npm run test:report`), 22 sample requests | 275 findings, 121 quoted |
| Quote integrity | 121 / 121 (100%) |
| Expectation accuracy | 116 / 116 (100%) |
| Hedged statements wrongly left Confirmed | 0 / 30 |
| Brief safety invariant | 264 / 264 |
| Adversarial inputs caught by the guard | 2 / 2 |
| Engine time for all 22 samples | about 67 ms |
| Production build (`npm run build`: typecheck plus bundle) | passes |
| Network or storage calls in app source | none found (no fetch, XHR, localStorage, sessionStorage or analytics). **Caveat:** `index.html` loads fonts from Google Fonts, so the browser contacts Google when the page opens. The request text is never sent, but "nothing sent anywhere" and "works offline" are not strictly true |
| Input limit | 5,000 characters |
| Privacy notice | The input screen says text is processed inside the browser with no uploads, cookies or local storage |
| Interface | Findings, Brief, Checklist and Questions tabs; arrow-key navigation between tabs; a Show/Hide toggle for the original text on small screens; a warning before re-running over unsaved edits; summary bar with Confirmed / Unclear / Missing counts and a "quotes verified" badge; a standing note that labels are suggestions to check; a copy button that shows "Copied" |

The engine pipeline: clause splitter, extractors and lexicons, classifier (negation and hedge handling, overlap resolution), required-decisions check, evidence guard, then generators for brief, checklist and questions.

### 1.2 Where the Round 2 write-up disagrees with the repository

Judges can inspect the repository, so the final submission must describe what is really there.

| Round 2 write-up said | Repository shows | Round 3 action |
|---|---|---|
| 150 tests pass | 18 pass | Correct the number; add tests (section 7.2) |
| 8,000-character limit | 5,000 | Correct to 5,000 (open question 3) |
| Plain CSS Modules, no utility framework | Tailwind CSS v4 | Correct the stack description |
| GitHub Actions CI | No `.github` folder | Build it (R3-5) |
| Axe accessibility tests, React Testing Library | Not installed | Build a check, or remove the claim (R3-5) |
| Toast confirmations | No toast component; copy button shows "Copied" for 2 seconds | Describe it accurately; no new work |
| Light/dark toggle | No dark-mode code | Moved to V2; remove the claim |
| A fixture "written for the conflicting-scope case" | None of the 22 samples is contradictory | Build new contradictory samples (R3-6) |
| One-page site "with 10 sections" is a contradiction | A one-page site can have ten sections | Do not treat as a conflict (section 4.1) |
| Commits from all three members | 6 Abhay, 1 Tushar, 1 Neev190, 0 Suhrid | Team action (section 8.2) |
| Escape key clears the selection | No Escape handling in the code | Build it or drop the claim (R3-5) |
| Clipboard-blocked fallback modal | Copy falls back to an older copy method; no modal | Describe accurately; add a visible failure message (R3-5) |
| A privacy pill in the top bar that opens an explanation | Privacy text appears on the input screen, not as a pill | Describe accurately |
| Works fully offline after first load | Fonts load from Google Fonts | Self-host fonts or correct the claim (R3-5) |
| README: "17 tests", contradiction detection listed as a future Version 2 item | 18 tests; contradiction detection becomes delivered | Update the README (R3-5) |
| License | No LICENSE file; UI components "adapted from Aceternity UI patterns" | Add a licence and check the adapted components' terms (R3-5) |

### 1.3 Round 2 "known bugs" that are wrong or already fixed

These were listed in the Round 2 submission and should not be carried into Round 3 as open bugs.

| Round 2 claim | What testing shows |
|---|---|
| "Only the first Confirmed finding fills the brief field" | False. The brief already joins all distinct confirmed values (for example "Features: Contact form, Gallery"). |
| "The Deliverable field pastes an awkward quote" | Not reproducible. The brief uses a normalised value ("Website"), not the raw quote. The real weakness is the opposite: context such as "for my bakery" is not captured. |
| "The 'by Friday' question is generic" | Already fixed in commits `a4f8b4c` and `fc360ac`. The question now reads: You mentioned "by Friday". Could you specify an exact deadline or launch date? |
| "README screenshots point to missing files" | The README contains no screenshots at all. The task is to add real ones. |
| "No live link" | The README links a Vercel deployment. Verify it. |

### 1.4 Real defects found by probing the engine

These are reproduced on the current code. "Current" means observed output.

| ID | Input | Current behaviour | Why it matters | Priority |
|---|---|---|---|---|
| D1 | "budget is 5 hundred" | Confirmed budget **"5"** | Silently Confirms a wrong figure; violates "no silent assumptions" | **Critical** |
| D2 | "budget is 2 lakh" | Confirmed budget **"2"** | Same, and very common for Indian users | **Critical** |
| D3 | "Budget is ₹45,000. We can go up to ₹80,000." | Two Confirmed budgets; brief shows "₹45,000, ₹80,000" with no signal | Looks like two budgets; is probably a range | High |
| D4 | "Need a deposit of ₹10,000 and total budget of ₹50,000" | Two Confirmed budgets joined in one field | A deposit is not a budget | High |
| D5 | "I need a 5 page website. Actually make it 12 pages." | Both Confirmed; brief shows "5 pages, 12 pages" | The client changed their mind or contradicted themselves; the brief hides which | High |
| D6 | "Need it by 20 January. Launch must be by 5 January." | Both Confirmed; brief shows both dates | Two deadlines, no warning | High |
| D7 | "No login. Users must be able to log in." | Only the exclusion is found; the positive request is lost | A direct contradiction the engine cannot see | High |
| D8 | "two thousand pounds budget" and "we have 500 for this" | No budget found; shown as Missing | Client did state a budget; the engine reports it absent | Medium |
| D9 | "We want an online shop and a members area" | Shop found as deliverable; members area not found | Feeds the one-page tension check | Medium |
| D10 | A request entirely in Hindi script | "No details found", with no mention of language | User cannot tell why nothing appeared | Medium |
| D11 | Brief and refresh: closing or refreshing loses all edits | By design; no warning | First-time users lose work | Low (V2) |

Behaviours confirmed correct and to be protected by regression tests: "Launch by 20 January. We need it live by 20 January." produces one deadline (duplicates are merged); "Budget is ₹30,000 to ₹40,000" is Unclear as a range; hedged values ("about 5 pages") are Unclear; negated features become exclusions; "five pages" parses as 5 pages; "two weeks" is Unclear because the reference date is unknown.

---

## 2. Problem statement and users

### 2.1 Problem

Freelancers and small teams get project requests as short chat messages and emails, such as "Build a modern website quickly." These leave out the number of pages, the features, who supplies content, what "quickly" means and what "done" looks like. When the builder guesses, client and builder expect different results, and the mismatch surfaces late as rework, scope disputes and unpaid revisions.

Gaps are only half of how disputes start. The other half is **mixed signals**: two budgets, two deadlines, a feature requested and also ruled out, or a number that could be a price or a page count. Today the product Confirms both sides, so the brief looks settled when it is not.

**Core principle: no silent assumptions.** The product may never present a guess as a fact. Round 3 extends this: when the client's own words disagree, or a figure could be misread, the brief must not look settled.

### 2.2 Personas (illustrative archetypes)

**Asha, solo freelance web developer (primary).** Takes enquiries by WhatsApp, email and DMs, alone. Pain: underquotes because she missed a gap or a clash, then absorbs extra work. Needs: to see what the client actually committed to and a ready list of questions. Success: one clear clarification message and a quote she can stand behind.

**Rohan, owner of a three-person design studio (secondary).** Reads the enquiry and builds the work. Pain: teammates scope enquiries differently; disputes appear at delivery. Needs: a repeatable first pass anyone can run. Success: a brief he can paste into a shared document and agree on before work begins.

**Meera, final-year student on first paid projects (secondary).** Does not yet know what to ask. Pain: accepts vague work and learns the hard way. Needs: to see what a complete request contains and how clients contradict themselves. Success: she learns the standard questions from real examples.

**Indirect user: the client.** Non-technical, writes short requests, never uses the product. Benefits from one clear question list, including "you said X and also Y; which do you want?"

---

## 3. Goals and non-goals

### 3.1 Goals for Round 3

1. Deliver exactly the three improvements promised in Round 2: contradiction detection, multi-finding summary sentences, and ambiguity detection for critical numbers.
2. Remove the engine's silent-wrong-value defects (D1 to D8) so no Confirmed finding carries a value the client did not state.
3. Keep every existing guarantee: exact quotes, evidence guard, brief built only from Confirmed items, no network or storage.
4. Make the final write-up match the repository exactly.
5. Prove reliability with an expanded sample set and measured results, including contradictory and adversarial requests.
6. Leave every member able to explain and defend the code and an honest commit history.

### 3.2 Non-goals

- Accounts, saved history, teams, or any server storage.
- Browser-exposed API keys (`VITE_*`), `localStorage` secrets, or unguarded LLM outputs (all AI analysis runs strictly through server-side `/api/analyze` using server `GROQ_API_KEY`, passes through `guard()`, and falls back automatically to the deterministic engine).
- Price estimation, quotes, contracts, or messaging the client from the product.
- Integrations with email, chat or project tools.
- Inferring what the client "probably" meant. When wording is uncertain the product flags and asks.
- A visual redesign. Interface changes only where a new feature needs space.

---

## 4. Features

### 4.1 Round 3 MVP (must ship)

The existing workflow stays: paste, review, findings, brief, checklist, questions, edit, copy, click-to-highlight, evidence guard. Nothing below may weaken it.

#### R3-1. Contradiction detection (Improvement 1)

**What it does.** After findings are classified, the engine compares Confirmed findings and flags pairs that cannot both be true. A flagged pair becomes one **Conflict** finding showing both of the client's quotes side by side, a plain reason, and a question that asks the client to choose.

**What counts as a conflict.** Only what the client's own words state. Three classes:

| Class | Rule | Example | Result |
|---|---|---|---|
| C1. Same attribute, different value | Two Confirmed findings in the same category with different values and the same unit family. Applies to scope counts (pages with pages, sections with sections, screens with screens), deadlines (two different absolute dates), and budgets (two figures) | "5 page website. Actually make it 12 pages." | Conflict: "5 page" vs "12 pages" |
| C2. Include versus exclude | A Confirmed feature or deliverable and a Confirmed exclusion that name the same item | "No login. Users must be able to log in." | Conflict: "No login" vs "log in" |
| C3. Possible tension (labelled "Check this", not "Conflict") | A single-page claim alongside a feature from a short fixed list that normally needs its own pages: online shop, members area, blog | "Just a simple one-page site. It needs an online shop and a members area." | "Check this": a single page may not fit these; confirm |

**What must not be flagged.**

| Case | Why |
|---|---|
| The same value stated twice ("by 20 January ... by 20 January") | A repeat, not a conflict. Merge to one. |
| Figures joined by range wording: "to", "up to", "between", "from", a dash | A range, not two budgets |
| Budget figures with role words: deposit, advance, upfront, milestone, balance, retainer, monthly, per month, first payment | Different things, not competing totals |
| "One page" with "5 sections" | A one-page site can have many sections. Not a conflict and not a tension. |
| Different unit families in one category ("3 pages" and "8 screens") | Not comparable without inference. Leave both and do not flag. |
| A value and a hedge about the same value ("about 10") | Already Unclear; no conflict |

**Correction wording.** Words such as "actually", "instead", "change that to", "make it", "scrap that", "updated" suggest the client changed their mind. The product still raises the Conflict, adds the note "the later statement may be a correction", and never picks a side.

**Display and behaviour.**
- The conflict shows as one card with both quotes, each clickable to highlight its phrase in the original text. Both phrases highlight together when the card is selected.
- The summary bar gets a separate **Conflict** count beside Confirmed, Unclear and Missing. A "Check this" item counts as Unclear.
- The two source findings stop counting as Confirmed. They are replaced by the one Conflict in the counts. Their quotes remain visible inside it.
- The brief shows the affected field as **To be confirmed** and adds a note of the form "Client gave conflicting details: X and Y". For conflicted fields only, this note is included when the brief is copied, because it is a statement about the client's words and not an assumption.
- The questions tab gets one choice question, placed under "Ask first": "You wrote X and also Y. Which one should we go with?" The generic gap question for the same category is not shown twice.
- The checklist adds "To be confirmed: <topic> (conflicting)" and does not list either value as confirmed scope.

**Evidence rule.** Both quotes in a Conflict must be exact slices of the original text. The evidence guard checks both, and a Conflict with either quote invalid is dropped, and its original findings remain unchanged.

**Dependencies.** C2 needs D7 fixed ("log in" must be recognised as a feature). C3 needs D9 fixed ("members area" must be recognised). C1 needs D3, D4 and D5 behaviours correct first.

**Acceptance criteria.**

| Input | Expected |
|---|---|
| "I need a 5 page website. Actually make it 12 pages." | 1 Conflict (scope), correction note present, brief "Size and scope" = To be confirmed with the conflict note, 1 choice question |
| "Need it by 20 January. Launch must be by 5 January." | 1 Conflict (deadline) |
| "Budget is ₹45,000. We can go up to ₹80,000." | No Conflict. Treated as a range: Unclear with note "budget range" |
| "Need a deposit of ₹10,000 and total budget of ₹50,000" | No Conflict. Brief shows deposit and total as separate labelled values |
| "Launch by 20 January. We need it live by 20 January." | No Conflict; one deadline |
| "No login. Users must be able to log in." | 1 Conflict (include versus exclude) |
| "One page site with 5 sections" | No Conflict, no "Check this" |
| "Just a simple one-page site with an online shop and a members area" | 1 "Check this" item, not a Conflict |
| Every existing sample that is not contradictory | 0 Conflicts (target: 0 false conflicts) |

**Ship rule.** C1 and C2 must ship. C3 ships if the extractors support it; if not, it is moved to V2 and the final report says so.

---

#### R3-2. Multi-finding summary sentences (Improvement 2)

**Honest framing.** The Round 2 problem ("only the first feature appears") does not exist; the brief already lists every distinct confirmed value. What is missing is readable wording, role awareness and a project-level summary. Improvement 2 is delivered as a deterministic **summary layer**, built from templates and not from a language model.

**What it does.**
1. **Per-field sentences.** A field with several confirmed values reads as one phrase: "Contact form and gallery"; with three or more: "Contact form, gallery and blog". Values keep the client's meaning; no word is added that was not in a Confirmed finding or its normalised value.
2. **Role-aware figures.** Budget values with role words appear labelled: "Deposit ₹10,000; total ₹50,000".
3. **A project summary paragraph** at the top of the Brief tab: "Confirmed so far: deliverable, <value>; size, <value>; features, <values>; deadline, <value>. N decisions still need confirming." If there are conflicts: "N conflicting details need a decision."
4. **Context for nothing-confirmed cases.** If nothing is Confirmed, the paragraph says so plainly and does not invent a description.

**Rules.**
- Every clause in the summary must trace to one or more Confirmed finding ids. Unclear, Missing and Conflict items never appear as facts in it.
- Summaries are deterministic: the same input always produces the same text.
- All fields and the summary remain editable. Edits are not overwritten without the existing keep-or-replace prompt.
- The summary paragraph is included when the brief is copied.

**Acceptance criteria.**

| Input | Expected brief output |
|---|---|
| "I need a contact form. Photo gallery would be great. Also a blog section. 5 pages, by 20 January." | Features: "Contact form and gallery" (as today, now read as a sentence); Size and scope: "5 pages"; Deadline: "20 January"; summary lists these and says how many decisions remain |
| A request with one confirmed value per field | Field text unchanged in meaning; summary lists each |
| Request with nothing recognisable | Summary says no details were confirmed; no invented content |
| Any sample | Traceability check passes: every summary clause maps to a Confirmed finding |

**Known limit (stated in the report).** "Blog section" is currently classed as a deliverable, so it appears under Deliverable and not under Features. The summary reports it where the engine classified it; reclassification is V2.

---

#### R3-3. Ambiguity detection for critical numbers (Improvement 3, rebuilt)

**Why rebuilt.** The Round 2 idea was to flag a number that appears twice. Testing shows ordinary requests such as "two weeks for two thousand pounds" give each number a distinct unit and role, so a literal rule would flag them wrongly and teach users to ignore warnings. The real number problems found in the engine are different and more serious. The improvement keeps its promise (stop the user before a misread number is trusted) and aims at those cases.

**Four rules.**

| Rule | Behaviour | Example |
|---|---|---|
| N1. Never Confirm a partly read number | If a figure is followed by a magnitude word (hundred, thousand, lakh, lac, crore, million), the value includes it. If the engine cannot read it fully, the finding is Unclear, not Confirmed | "budget is 5 hundred" → value 500 (or Unclear if unreadable); "budget is 2 lakh" → 2 lakh. Never "5" or "2" |
| N2. Bare small budget is Unclear | A budget with no currency symbol, code or word and a value under 1,000 is Unclear with the note "currency or magnitude not stated" | "budget is 5", "budget is 500" → Unclear. "budget is ₹500", "budget is 5k" → Confirmed |
| N3. One figure claimed by two roles | If a bare number is shared by two findings in different categories, the one without a unit or currency becomes Unclear: "same figure as the <other>; unit or currency missing" | "need 5 pages, budget is 5" → budget Unclear |
| N4. Read spelled-out budgets | Word numbers with magnitude and a currency word are extracted | "two thousand pounds budget" → Confirmed budget "two thousand pounds" (currently Missing) |

**Explicitly not flagged.** Numbers that each carry their own unit or currency and a distinct role: "5 pages and 5 days", "£2,000 budget, two weeks", "10 pages in 10 days for 10000" (the engine does not currently read "for 10000" as a budget, so it stays as it is; see V2-9).

**Behaviour when flagged.** The finding is Unclear with the note, both occurrences are shown where two numbers are involved, the brief shows To be confirmed for that field, and the question asks which number was meant: "You wrote '5 pages' and 'budget is 5'. Which amount did you mean for the budget, and in which currency?"

**Acceptance criteria.**

| Input | Expected |
|---|---|
| "budget is 5 hundred" | Never Confirmed as "5". Either 500 with the full phrase quoted, or Unclear |
| "budget is 2 lakh" | Never Confirmed as "2" |
| "budget is 5" | Unclear, "currency or magnitude not stated" |
| "budget is ₹45,000" | Confirmed |
| "need 5 pages, budget is 5" | Budget Unclear with the shared-figure note; pages stay Confirmed |
| "I need this done in two weeks for two thousand pounds" | No ambiguity flag. Budget Confirmed (via N4), deadline Unclear as before |
| "5 pages and 5 days" | No flag |
| Every well-specified sample | 0 ambiguity flags (target) |

**Ship rule.** N1 and N4 must ship because they remove silent wrong values and false "Missing" results. N2 and N3 ship only if the measured false-flag rate on the existing samples stays at 0. Otherwise the report states the narrower rule shipped.

---

#### R3-4. Quality fixes

| ID | Fix | Acceptance |
|---|---|---|
| Q1 | Fix D1, D2, D8 (number reading) | Covered by R3-3 |
| Q2 | Fix D7 and D9: recognise "log in / sign in / sign up / register" as a login feature, and "members area / membership" as a feature | "Users must be able to log in" yields a Confirmed feature |
| Q3 | Language notice (D10): when most letters in the input are outside the Latin alphabet, or no findings are found and the text contains non-Latin letters, show "This message may not be in English. The review works best on English text." | The Hindi-script example shows the notice. English no-detail inputs do not |
| Q4 | Real README screenshots (findings with a conflict, brief, questions) and an updated command table | Images exist in the repo and render on GitHub |
| Q5 | Merge duplicate values across the engine so a repeated date or figure stays one finding | Existing duplicate case keeps passing |

#### R3-5. Reliability and honesty of the write-up

- A CI workflow that runs typecheck, tests and build on every push.
- An automated accessibility check on the main screens. If it cannot be finished in time, the report states that accessibility was checked by hand and lists what was checked; the unbuilt claim is removed.
- A README that states what is built, with correct numbers (section 1.2), moves contradiction detection from "planned" to "delivered", and names Kiro and Claude in the AI disclosure.
- Privacy wording that is true: either self-host the fonts so no third-party request is made, or change the claim to "your request text never leaves your browser".
- Build Escape-to-clear for selections, or remove the claim. Show a visible message if copying fails by both methods.
- Add a LICENSE file and confirm that the adapted UI components allow reuse.
- The "does not work yet" list rewritten from verified facts only.

#### R3-6. Expanded evaluation

Grow the sample set from 22 to at least 40, adding: contradictory requests (all C1 and C2 cases above), range and deposit cases, "Check this" cases, number-ambiguity cases (N1 to N4), a non-Latin-script case, a very long case, and adversarial cases. The evaluation report must print: quote integrity (including Conflict quotes), conflicts caught and false conflicts, summary traceability, ambiguity cases caught and false flags, and hedge accuracy.

#### R3-7. Delivery hygiene

Live link verified in a private window; repository public; commit history showing each member's own work; AI and tool use disclosed; final report and write-up using only measured numbers.

**Submission pack.** Prepare, in addition to the link and repository: a final report or presentation; the testing and reliability evidence (saved output of the evaluation report, test results, and notes from at least five outside testers); an accessibility and privacy statement; limitations and roadmap; a short list of changes from the original plan; an honest "what does not work yet" list; one contribution statement per member; and the AI and tool disclosure. If the Round 3 form asks for more, add it.

**Judge-ready examples.** Add built-in examples that show each improvement on one click (a contradiction example, a misread-number example, a multi-feature example), so a judge sees all three without writing anything.

### 4.2 V2 (should-have, only if the MVP is done and green)

| ID | Feature |
|---|---|
| V2-1 | Dark mode following the system setting, with a toggle |
| V2-2 | Client-reply loop: paste the client's answers and watch Unclear, Missing and Conflict items move to Confirmed, with a change history |
| V2-3 | Project-type packs (websites, apps, design, copywriting) |
| V2-4 | Export the brief as Markdown or PDF |
| V2-5 | Question ranking by impact on price or timeline |
| V2-6 | Raise the input limit (for example to 8,000) |
| V2-7 | Warn before the user leaves or refreshes with unsaved edits (D11) |
| V2-8 | Reclassify "blog section" and similar items between deliverable and feature |
| V2-9 | "we have 500 for this" style budget phrasing |

> **Round 3 Amendment (2026-12-16):** Opt-in Guarded Groq AI analysis via server-side `/api/analyze` (`GROQ_API_KEY`) with automatic deterministic offline fallback and mandatory Evidence Guard (`guard()`) verification was promoted into Round 3 so BriefReady also classifies general/outlier requests accurately without exposing any keys or compromising verbatim quote guarantees.

### 4.4 Cut line

If time runs short, cut in this order: all V2 items; C3 "Check this"; N2 and N3 (keep N1 and N4); R3-5 accessibility automation (state hand checks honestly); Q4 screenshots polish. **Never cut:** C1, C2, N1, N4, R3-2, the evidence guard, regression gates (section 5), or the expanded evaluation.

---

## 5. Build order and regression gates

### 5.1 Order and dependencies

| Step | Work | Depends on | Suggested owner |
|---|---|---|---|
| 1 | Freeze a baseline: record current outputs for all 22 samples so changes can be compared | none | Tushar |
| 2 | Extractor fixes: magnitude words (D1, D2), spelled-out budgets (D8), login and members-area features (D7, D9) | 1 | Suhrid |
| 3 | Number rules N1 to N4 | 2 | Suhrid |
| 4 | Conflict detection (C1, C2, then C3), with the guard extended to check both quotes | 2 | Suhrid |
| 5 | Summary layer, role-aware figures, conflict-aware brief, checklist and questions | 3, 4 | Tushar |
| 6 | Interface: Conflict card, summary-bar Conflict count, dual-quote highlighting, language notice, brief notes | 4, 5 | Abhay |
| 7 | New samples and report metrics | 3, 4, 5 | Tushar |
| 8 | CI, README and licence, screenshots, privacy wording, built-in examples, five-person usability test, live-link check, submission pack | all | Abhay, Tushar |

Owners are a proposal for the team to confirm. Each member should commit their own work from their own account.

### 5.2 Regression gates (all must pass before any submission)

1. `npm test` passes, with new tests added for every rule in this PRD.
2. `npm run test:report` shows 100% quote integrity (Conflict quotes included), 0 hedged false-Confirmed, brief safety 100%, adversarial 100%.
3. `npm run build` passes.
4. Baseline comparison: every difference from the frozen outputs of the original 22 samples is intentional and listed (for example N2 downgrading a bare budget).
5. No fetch, XHR, storage or analytics call exists in the source, and the privacy wording matches what the page actually does.
6. The live link works in a private window and completes the workflow on the built-in example.

---

## 6. User stories

Format: *As a [user], I want [action], so that [benefit].*

**Contradictions (R3-1)**
1. As a freelancer, I want the product to flag two statements that cannot both be true, so that I resolve them before I quote.
2. As a freelancer, I want to see both of the client's exact phrases side by side, so that I can judge the conflict myself.
3. As a freelancer, I want a ready question that asks the client to choose, so that I do not have to word the awkward conversation myself.
4. As a cautious user, I want the brief to say "To be confirmed" when the client contradicted themselves, so that I never copy one side as fact.
5. As a studio owner, I want ranges, deposits and repeated values left alone, so that I can trust a flag when it appears.
6. As a freelancer, I want to be told when a "one-page" request includes things that usually need more pages, so that I check before quoting, without being told the client is wrong.

**Summaries (R3-2)**
7. As a freelancer, I want all confirmed values for a field in one readable line, so that I can use it without cleaning it up.
8. As a freelancer, I want a short summary of what the client has actually confirmed, so that I can read the request at a glance.
9. As a cautious user, I want every summary clause traceable to a confirmed finding, so that the summary never adds something the client did not say.
10. As a freelancer, I want deposits and totals labelled separately, so that I do not read a deposit as the budget.

**Numbers (R3-3)**
11. As a freelancer, I want "5 hundred" and "2 lakh" read correctly, so that I never see a wrong figure marked Confirmed.
12. As a freelancer, I want a bare number such as "budget is 5" flagged, so that I ask for the currency and amount.
13. As a freelancer, I want clear numbers like "two weeks" and "£2,000" left alone, so that warnings keep their meaning.
14. As a freelancer, I want one question asking which number meant what, so that I can clear it up in one message.

**Reliability and trust**
15. As a freelancer, I want every quote checked against the original text, including both quotes in a conflict, so that the product can only show what the client wrote.
16. As a freelancer, I want a clear notice when my client wrote in another language, so that I know why nothing was found.
17. As a freelancer handling confidential requests, I want to know the text never leaves my browser, so that I can use real client messages.
18. As a keyboard or screen-reader user, I want conflicts and warnings announced by text, not colour alone, so that I can use the product without a mouse or colour vision.

**Existing workflow (kept)**
19. As a freelancer, I want to paste a request and click any finding to highlight its phrase, so that verification takes one click.
20. As a freelancer, I want to edit the brief, checklist and questions and copy them in one click, so that I can paste them into email or chat.

---

## 7. Key user flows and success metrics

### 7.1 Flows

**Flow A. Review a request (unchanged).** The user opens the app, pastes a message or loads the example, presses Review, sees the original beside the findings, selects a finding to highlight its phrase, and opens the Brief, Checklist and Questions tabs.

**Flow B. Resolve a contradiction (new).**
1. The user pastes "I need a 5 page website. Actually make it 12 pages."
2. The summary bar shows one Conflict.
3. The Findings tab shows a Conflict card with "5 page" and "12 pages" side by side and the note that the later statement may be a correction.
4. Selecting the card highlights both phrases in the original text.
5. The Brief shows "Size and scope: To be confirmed" with the conflict note.
6. The Questions tab shows, under "Ask first", one choice question.
7. The user copies the questions and sends them.

**Flow C. Check a risky number (new).**
1. The user pastes "need 5 pages, budget is 5 hundred".
2. The budget is read as 500 or marked Unclear, never as "5".
3. If Unclear, the card shows "currency or magnitude not stated" and a question asks for the amount and currency.

**Flow D. Read the summary and edit (updated).** The Brief tab opens with the project summary paragraph and per-field sentences. The user edits any field. Pressing Review again with edits asks whether to keep or replace them. Copying shows "Copied".

**Flow E. Edge cases.** Empty or very short input shows an inline error. Input over 5,000 characters is cut with a divider and notice. A request with nothing recognisable shows the standard questions. A non-English request shows the language notice. A very detailed request keeps the Missing list short and invents no conflict. Refreshing loses work, as the privacy note says.

### 7.2 Success metrics

Baselines are measured. Round 3 values are targets until the final run replaces them.

| Metric | Baseline | Target | How measured |
|---|---|---|---|
| Quote integrity (all quoted findings, Conflict quotes included) | 121 / 121 | 100% | Report |
| Hedged statements left Confirmed | 0 / 30 | 0 | Report |
| Brief safety (no unconfirmed fact in the brief) | 264 / 264 | 100% | Report |
| Confirmed budgets that carry a partly read number | at least 2 known (D1, D2) | 0 | Number samples |
| Contradictions caught on contradictory samples | no such samples | at least 90% | New samples |
| False conflicts on non-contradictory samples | no such samples | 0 | All other samples |
| Ambiguous-number cases caught | no such samples | at least 80% | New samples |
| False number flags on well-specified samples | no such samples | 0 | All other samples |
| Summary clauses traceable to Confirmed findings | no summary | 100% | Automated check |
| Sample requests in the evaluation | 22 | at least 40 | Count |
| Automated tests | 18 | substantially more; report the real count | `npm test` |
| CI passing on every push | none | yes | GitHub |
| Engine time per typical request | under 5 ms | under 100 ms | Report |
| First-time user completes paste, review, copy unaided | not measured | at least 4 of 5 testers | Observed sessions |
| Testers who notice and understand a Conflict card | not measured | at least 4 of 5 | Observed task |
| Judge can complete the workflow on the live link without help | unverified | yes | Private-window test |

### 7.3 Non-functional requirements

- **Performance:** analysis completes in under 100 ms on a typical request; the interface stays responsive on 5,000 characters.
- **Privacy:** the request text never leaves the browser; no cookies, storage or analytics. The privacy note stays visible and must be literally true (see the font caveat in section 1.1).
- **Accessibility:** every control reachable by keyboard; visible focus; Conflict and warning states use text and an icon, not colour alone; new cards announced to screen readers.
- **Compatibility:** latest Chrome, Edge, Firefox and Safari; phones from 360 px wide, with the original text panel collapsible.
- **Determinism:** the same input always produces the same output, including question wording.

---

## 8. Risks, assumptions and open questions

### 8.1 Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Conflict rules flag things that are not conflicts | Users stop trusting flags | Conservative rules; non-conflict list in section 4.1; 0 false conflicts as a target |
| Number rules N2, N3 downgrade valid budgets | Existing samples change; warning fatigue | Measure on all samples; ship only if false flags stay 0; N1 and N4 ship regardless |
| New code weakens the evidence guard | Core promise broken | Guard checks both Conflict quotes; Conflict dropped if either fails; report must stay at 100% integrity |
| Summary sounds fluent but adds something | Breaks "no silent assumptions" | Template-only generation; traceability check; no language model |
| Extractor changes cause regressions in existing behaviour | Previously correct outputs break | Frozen baseline; regression gate 4 |
| Write-up overstates what exists | Credibility loss with judges | Section 1.2; final report uses measured numbers only |
| Commit history does not match stated contributions | Rule and fairness issues; judges may quiz anyone | Each member commits their own work; honest contribution statements |
| Round 2 code came from Kiro and Round 3 work is AI-assisted | Disclosure breach | State both in the technology details; each member reads and can explain what they commit |
| Deployed link fails during judging | Product cannot be tested | Static hosting; private-window test before submitting |
| Unknown Round 3 deadline | Scope may not fit | Cut line (section 4.4) |
| Privacy claim overstated (fonts load from Google) | A judge checking the network tab finds a third-party request | Self-host fonts or reword the claim |
| Missing licence or unchecked adapted components | Rule breach on licences | Add LICENSE; check the components' terms |
| Rule-based engine misses unusual phrasing | Missed points | Safe failure: unrecognised content becomes Missing and generates a question |
| Romanised non-English text (for example Hindi in Latin letters) is not detected | No language notice | State as a limit; later work |

### 8.2 Team and process points

- **Suhrid has no commits** and one commit comes from "Neev190", who is not on the team list. Confirm who that is, disclose any outside help, and make sure Suhrid's work (engine rules and evaluation) is committed from his own account.
- The ownership in section 5.1 is a proposal. Each member should be able to explain every part they own.

### 8.3 Assumptions

- The engine stays deterministic and browser-only; no AI model is added.
- Most requests are English, short and under 5,000 characters.
- Judges weigh the three promised improvements and reliability above extra features.
- The three improvements judged are those in the Round 2 submission, not the Round 1 plan.
- "Lakh" and "crore" are in scope because the team and likely users are in India.

### 8.4 Open questions and decision owners

| # | Question | Owner | Needed by |
|---|---|---|---|
| 1 | When does Round 3 close, and what exactly must be submitted? | Suhrid | Before starting step 2 |
| 2 | Is the rebuilt Improvement 3 acceptable, in place of the literal "same number twice" rule? Assumed yes, with the change explained | Suhrid | Before step 3 |
| 3 | Keep the 5,000-character limit, or raise to 8,000? Assumed keep | Abhay | Before step 6 |
| 4 | Is the N2 threshold (bare budgets under 1,000) right? Assumed yes, adjustable after measuring | Tushar | After step 7 |
| 5 | Is an automated accessibility check feasible in the time left? | Abhay | Mid-build |
| 6 | After the event, a real product, a portfolio project, or both? | Team | After submission |

---

## 9. Changes from earlier plans, and why

| Change | Why |
|---|---|
| Round 1 named different improvements (evidence guard, click-to-highlight, contradiction check with question ranking); Round 3 delivers the three named in Round 2 | The evidence guard and click-to-highlight became core in Round 2. Round 3 is judged on the Round 2 promise. Contradiction detection appears in both; question ranking moved to V2 |
| Improvement 1 limited to explicit conflicts plus a labelled "Check this" tier | A one-page site can have many sections; "one page versus a shop" needs inference. Flagging only what the client wrote keeps the product honest |
| Improvement 2 reframed from "show all features" to a summary layer | The brief already showed every confirmed value |
| Improvement 3 rebuilt around real number defects | "Same number twice" would flag ordinary requests; the real defects silently Confirm wrong values |
| Round 2 bug list corrected | Four listed problems were wrong or already fixed (section 1.3) |
| Round 2 claims corrected (tests, limit, styling, CI, axe, toasts, dark mode, fixture) | The repository differs; we build the missing pieces that matter and correct the rest |
| Dark mode, client-reply loop, packs, export, ranking moved to V2 | Round 3 rewards the three promised improvements and reliability first |
| Carried over from Round 2: hedges scoped to the same sentence; "should/could/would" removed from hedge words; shorter vague-term list; four extra decision categories | Raised precision during the build |

---

## 10. Constraints

- **Timeline:** the Round 3 deadline was not supplied; assume it is short and protect the cut line.
- **Team:** three members, so scope stays at the MVP in section 4.1.
- **Hosting:** static site, no backend, so judges always get a working link.
- **Disclosure:** AI tools, templates and external services used in Rounds 2 and 3 must be disclosed, and each member must describe their own contribution accurately.
- **Judging focus:** a complete, reliable workflow; all three promised improvements delivered; stronger technical implementation; better usability; fixed Round 2 problems; and a clear explanation of changes.
