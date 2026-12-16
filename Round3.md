# **BriefReady -- Round 3 Build Plan** 

Simple, shared guide for Team Thehood covering the 3 implementation phases, existing codebase map, and branch rules. 

## **1. How to Work Together (Branches & Any AI Tool)** 

This plan works whether all three teammates build the phases on separate branches to compare and merge the best version into main, or each teammate builds one phase and merges sequentially. 

- **Branching:** Keep main clean. Work on separate branches per teammate or per phase (e.g., feat/phase1-contradictions-ai, feat/phase2-dynamic-pdf-input, feat/phase3-pdf-export-qa). 

- **Model-agnostic guide:** Each requirement explains what the app must do and which existing files to plug into, so any teammate using any AI assistant writes compatible code. 

- **Keep the same UI format:** Preserve the current Results layout: Original message on the left with clickable highlights + Findings, Brief, Checklist, and Questions tabs on the right + the N of N quotes verified badge. 

### **Non-Negotiable Rules (Must Stay True in Every Branch)** 

- No silent assumptions: Never turn guesses or vague words into Confirmed. Unresolved Brief fields stay To be confirmed. 

- Evidence Guard (src/engine/guard.ts): Every quote (from offline rules OR AI) must pass text.slice(start, end) === quote. Unverified quotes are dropped. 

- Zero exposed API keys: Any AI key stays on the server (e.g., Vercel /api/analyze), never in browser code or localStorage. 

- Checks before merge: npm test, npm run test:report, and npm run build must all pass with zero errors. 

## **2. Current Project Map** **<u>(What Already Exists)</u>** 

Read these existing files before editing so new code connects to the current types and functions: 

|**Module / File**|**What It Already Does Today**|
|---|---|
|`src/engine/types.ts`|Defines Finding (Confirmed / Unclear / Missing), GuardResult, BriefField,<br>ChecklistItem, and Question.|
|`src/engine/segment.ts &`<br>`extractors.ts`|Splits clauses with exact [start, end) offsets and extracts deliverables,<br>scope, dates, budgets, features, tech, hosting, revisions, and sign-off.|
|`src/engine/lexicons.ts &`<br>`classify.ts`|Applies vague-term lexicon, hedge downgrades, negation-to-exclusion<br>flipping, and overlap resolution.|
|`src/engine/guard.ts & analyze.ts`|Runs the pipeline and enforces Evidence Guard verbatim checks before<br>returning findings.|
|`src/engine/generators.ts`|Builds the 12-field Brief, Deliverables Checklist, deterministic Question<br>variations, and plain-text copy outputs.|
|`src/components/* & src/App.tsx`|InputView, ResultsView, OriginalPanel (clickable highlights),<br>SummaryBar, FindingsTab, BriefTab, ChecklistTab, and QuestionsTab.|



## **3. Phase 1: Contradiction Detection + Guarded AI Brain** 

Goal: Detect conflicting statements in a request and add an opt-in AI brain with automatic offline fallback, protected by the Evidence Guard. 

BriefReady -- Round 3 Build Plan (Team Thehood) 

Page 1 of 3 

### **3.1 Contradiction Detection (Round 3 Promise #1)** 

- **Detect conflicts across clauses:** Flag when two parts of the same message or document disagree: 

   - **Scope conflicts:** e.g., "one-page landing page" alongside "10 screens and an e-commerce store". 

   - **Deadline conflicts:** e.g., "by Friday" alongside "by 20 January", or two different target dates. 

   - **Budget conflicts:** e.g., two different budget amounts stated in separate sentences. 

- **Show both exact quotes:** Display both verbatim quotes as a clear conflict warning in the UI (Findings, Brief, and Questions) instead of silently picking one. 

- **Preserve offsets:** Add a conflict type in src/engine/types.ts where both quotes carry [start, end) offsets so both pass guard() and highlight in OriginalPanel. 

### **3.2 Opt-In Guarded AI Analysis + Offline Fallback** 

- **Serverless AI route (/api/analyze):** Call an AI model (such as Gemini) through a Vercel serverless endpoint using server environment variables so no API key is exposed in the browser. 

- **Aligned structured output:** AI reads the input, classifies points into Confirmed, Unclear, and Missing with exact quotes, and returns aligned Brief, Checklist, and Questions. 

- **Evidence Guard stays mandatory:** Verify [start, end) against the raw text and run guard(). Any AI quote that does not match character-for-character is dropped automatically. 

- **Automatic offline fallback:** If AI is toggled off, offline, hits a rate limit, or has no key configured, automatically run the offline deterministic engine (analyze()). 

### **3.3 Phase 1 Done Checklist** 

- **Contradiction tests:** Automated regression tests pass on contradictory multi-clause sample requests. 

- **Guard & fallback tests:** Unit tests prove unverified AI quotes are dropped and offline fallback works cleanly. 

- **All checks green:** npm test, npm run test:report, and npm run build pass. 

## **4. Phase 2: Dynamic Context-Aware Outputs + Input PDF Upload** 

Goal: Align Findings, Brief, Checklist, and Questions to the specific project type, and support uploading client PDFs directly in the browser. 

### **4.1 Dynamic Context-Aware Question Ranking (Round 3 Promise #2)** 

- **Keep all 4 tabs aligned:** Ensure Findings, Brief, Checklist, and Questions stay 100% synchronized--every Unclear or Missing gap maps to open checklist items and follow-up questions. 

- **Adapt questions to the deliverable:** Upgrade buildQuestions() (and AI prompts) so phrasing fits the project: 

   - **Website / Web App:** Ask about pages/sections, features, tech stack, and domain/hosting. 

   - **Logo / Brand Identity:** Ask about logo concepts, style direction, and file formats (SVG, PNG, print). 

   - **Mobile App:** Ask about platforms (iOS / Android / both), number of screens, and backend needs. 

   - **Video Production:** Ask about video length, aspect ratio, footage/script ownership, and voiceover. 

- **Skip irrelevant topics:** Do not ask Logo or Video clients about web hosting, domains, or web frameworks. 

- **Rank by price & timeline impact:** Put high-impact quoting/scheduling blockers first, even inside partially confirmed categories. 

### **4.2 Input PDF Upload (Browser-Side, Zero API Cost)** 

- **Upload button on InputView:** Add an Upload PDF option next to the text box (accepts client briefs, RFPs, and specification PDFs). 

- **Extract text in browser:** Extract PDF text locally in JavaScript (zero AI quota or API calls used to read the PDF). 

- **Keep exact offsets:** Preserve exact [start, end) character positions on the extracted text so OriginalPanel click-to-highlight and guard() work identically on PDFs and pasted text. 

### **4.3 Phase 2 Done Checklist** 

- **Deliverable comparison tests:** Unit tests compare tailored Logo, Video, Mobile App, and Website outputs (adapted wording, skipped topics, and ranking). 

- **End-to-end PDF input:** Uploading a sample PDF extracts text cleanly, passes guard(), and renders all 4 Results tabs. 

BriefReady -- Round 3 Build Plan (Team Thehood) 

Page 2 of 3 

## **5. Phase 3: Formatted Output PDF Export + Real Freelancer QA** 

Goal: Let users export a clean, structured PDF report filled with dynamic project results, and test the live app with real freelancers. 

### **5.1 Download Output PDF (Browser-Side, Zero API Limits)** 

- **One clean template, dynamic content:** Add a Download PDF button on ResultsView (generated 100% in the browser--free and unlimited). 

- **Required sections in the output PDF:** Include all sections clearly in tables and structured lists: 

   - **Summary Header:** Confirmed, Unclear, Missing, Conflict counts, and verified quotes badge. 

   - **Conflict Warnings (if any):** Side-by-side table showing both conflicting verbatim quotes. 

   - **Findings Table:** Status (Confirmed / Unclear / Missing), Category, Exact Quote, and Notes. 

   - **Draft Brief Table:** All Brief fields showing Confirmed facts or To be confirmed. 

   - **Checklist & Client Questions:** Grouped cleanly (Ask first / Ask next / Can wait) and reflecting any manual edits made by the user in the UI. 

### **5.2 Real Freelancer Feedback & Visual QA (Round 3 Promise #3)** 

- **Usability sessions:** Test BriefReady with working freelancers using real client WhatsApp/email messages and PDFs. 

- **Before-and-after edit log:** Record what the tool generated vs. what freelancers edited before sending to clients. 

- **Cross-device & privacy QA:** Verify desktop, tablet, and mobile viewports across browsers, keyboard navigation, and zero API key/data leaks. 

### **5.3 Phase 3 Done Checklist** 

- **Clean PDF output:** Exported PDF renders crisp tables and includes live user edits. 

- **Documented QA log:** Freelancer feedback log and before/after benchmark notes are ready for the Round 3 submission. 

- **Final merge & deploy green:** npm test, npm run test:report, and npm run build pass on main and the live Vercel deployment. 

## **6. Quick Summary Table (For Branch Assignment & Merge Review)** 

|**Phase**|**Core Deliverables**|**Proof Required Before Merge**|
|---|---|---|
|Phase 1|Contradiction detection + Opt-in Guarded AI<br>(/api/analyze) + Offline fallback|Contradiction tests + Guard drop tests + verified<br>offline fallback|
|Phase 2|Context-aware deliverable questions + impact ranking<br>+ Browser PDF upload|Logo / Video / App / Web unit tests +<br>end-to-end PDF upload check|
|Phase 3|Clean Output PDF export (tables + live edits) +<br>Freelancer feedback & visual QA|Crisp exported PDF + freelancer edit log + green<br>live Vercel build|



BriefReady -- Round 3 Build Plan (Team Thehood) 

Page 3 of 3 

