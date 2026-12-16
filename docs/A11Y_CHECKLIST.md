# BriefReady Phase 4 Accessibility & 360px Mobile Checklist

## 1. Keyboard Navigation & Focus Management (`InputView`, `ResultsView`, `AnimatedTabs`)
- `InputView`:
  - Presets (`applyPreset`) fill the textarea and move focus via `reviewButtonRef` directly to the primary `Review request` button without auto-running analysis (`R3-7`).
  - Form submission, character counter warning (`aria-live="polite"`), and validation errors (`role="alert"`) work cleanly via keyboard.
- `AnimatedTabs`:
  - Implements ARIA `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls="tabpanel-..."`, `tabIndex={isActive ? 0 : -1}`, and arrow keys (`ArrowRight`, `ArrowLeft`, `Home`, `End`).
- Cross-panel highlight & Escape dismissal (`ResultsView`):
  - Selecting any highlighted quote in `OriginalPanel` or any card/Locate button in `FindingsTab`, `ConflictCard`, or `CheckThisCard` stores focus origin in `lastTriggerRef`.
  - Pressing `Escape` clears `selection` and restores focus to `lastTriggerRef.current`.
- All interactive controls expose visible focus rings (`focus-visible:ring-2 focus-visible:ring-[#713B4B]`).

## 2. Screen-Reader Semantics & Landmark Coverage
- Semantic `<header>`, `<main>`, `<aside aria-label="Original client message">`, and `role="tabpanel"` with `aria-labelledby`.
- `ConflictCard` and `CheckThisCard`: wrapped in `role="group"` with `aria-labelledby`, status icons marked `aria-hidden="true"`, non-color text status pills + distinct left borders (`border-double` for Conflict, `border-dashed` for Check).
- `ProjectSummaryCard`: `aria-labelledby="project-summary-heading"`, hidden explicit `<label htmlFor="project-summary-textarea">`, and `aria-describedby="project-summary-caption"`.
- `OriginalPanel`: mobile collapse button carries `aria-expanded` and `aria-controls="original-message-body"`.
- Reduced motion respected across `AnimatedTabs`, `FindingsTab`, and `OriginalPanel` via `useReducedMotion()`.

## 3. 360px Mobile Layout & Privacy Verification
- Root containers in `ResultsView` (`overflow-x-hidden`), `OriginalPanel` (`whitespace-pre-wrap break-words`), `QuotePair` (`grid-cols-1 sm:grid-cols-2`, `break-words`), `BriefTab` (`sm:grid-cols-[175px_1fr]`), and `AnimatedTabs` (`overflow-x-auto no-scrollbar`) prevent horizontal page overflow down to 360px.
- Self-hosted fonts (`@fontsource/plus-jakarta-sans`, `@fontsource/bricolage-grotesque`, `@fontsource/ibm-plex-mono`) imported from `src/main.tsx`; zero external `fonts.googleapis.com` or `fonts.gstatic.com` links remain in `index.html`.
