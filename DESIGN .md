# BriefReady: DESIGN.md (Round 3, The Finish)

| | |
|---|---|
| Product | BriefReady |
| Team | Thehood (Suhrid Sinha, Abhay Singh, Tushar Sinha) |
| Source of truth | `PRD_v3.md` (Final PRD v3, 15 Dec 2026, baseline commit `8d27fb4`). Requirement IDs (R3-1 to R3-7, Q1 to Q5, V2-x) refer to it |
| Replaces | The Round 2 `DESIGN.md` |
| Status | v2.0, for Round 3 |
| Stack this file targets | React + TypeScript + Vite + **Tailwind CSS v4** (PRD section 1.2) |

> **Binding rule.** Every UI built for BriefReady follows this file strictly. Do not add colors, fonts, font sizes, spacings, radii, shadows or breakpoints that are not defined here. No arbitrary Tailwind values such as `bg-[#123456]` or `text-[13px]`. If something is missing, add it to this file first (with a contrast check), then use it.

---

## 0. What changed from the Round 2 DESIGN.md, and why

PRD v3 section 3.2 says Round 3 is **not a visual redesign**: "interface changes only where a new feature needs space". So this file keeps the Round 2 look (palette, fonts, scales, core components) and changes only what the PRD requires or corrects.

### 0.1 Additions (driven by new features)

| Addition | PRD source | Where |
|---|---|---|
| **Conflict** as a fourth status: new color family, badge, highlight style, summary tile | R3-1 | 2.2, 2.5, 5.3, 5.5 |
| **Quote pair** layout: two exact quotes side by side. Used by Conflict, "Check this" and shared-figure number flags | R3-1, R3-3 | 5.4 |
| **"Check this"** tier (counts as Unclear, never called a conflict) | R3-1 C3 | 2.5, 5.3, 5.4 |
| **Note chips** for number and correction notes ("currency or magnitude not stated", "budget range", "later statement may be a correction") | R3-1, R3-3 | 5.3 |
| Summary bar with **four counts** (Confirmed, Unclear, Missing, Conflict) plus the "quotes verified" badge | R3-1 | 5.4, S2 |
| **Project summary paragraph** at the top of the Brief tab, conflict notes inside fields, role-labelled figures | R3-2, R3-1 | 5.4, S3 |
| Conflict items in the checklist and a choice question under "Ask first" | R3-1 | S4, S5 |
| **Language notice** banner | Q3 | 5.4, S6 |
| **Three one-click built-in examples** (contradiction, misread number, multi-feature) | R3-7 | S1 |
| **Escape clears the selection**; visible **copy-failure message** | R3-5 | 5.5, 5.1, 7.3 |
| Documentation screenshot standard | Q4 | 6.8 |
| Tailwind v4 token block | PRD 1.2 | 4.8 |

### 0.2 Corrections (the Round 2 design described things the repository does not have)

| Round 2 DESIGN.md said | PRD v3 reality | This file |
|---|---|---|
| Light and dark mode shipped | No dark-mode code; moved to V2-1 | Dark palette stays **specified** but is marked **V2-1, not shipped**. Do not claim dark mode in the write-up until it is built |
| Toasts for copy feedback | No toast component; the copy button shows "Copied" for 2 seconds | Copy feedback is the button label. The toast spec is **reserved for V2** (5.7) |
| Privacy pill in the navbar opening a modal | Privacy text is on the input screen | Navbar has no pill. Privacy note lives on S1 (5.4, S1) |
| Clipboard fallback modal | Older copy method fallback, no modal | Visible inline failure message (5.1) |
| Bottom sheet for the original text on phones | A Show/Hide toggle | Show/Hide toggle (S2) |
| 8,000-character limit | 5,000 | 5,000 everywhere |
| Fonts from a CDN were not ruled out | `index.html` loads Google Fonts, which breaks "nothing is sent anywhere" | Fonts are **self-hosted** (3.1). This makes the privacy claim literally true (PRD R3-5) |
| Dismissible "labels are suggestions" notice | A standing note | Standing and not dismissible (5.4) |

### 0.3 Assumption to verify

This file was written from the PRD, not from the source code. Where it describes components that already exist (buttons, tabs, inputs, summary bar), treat it as the target spec. If the code differs, for example in the exact font family, change the code to match this file or update the token in section 4.8 once, in one place. Never let the two drift.

---

## 1. Brand feel and design principles

### 1.1 Brand feel

BriefReady feels like a **careful editor's desk**: calm, precise and trustworthy. It is used in the quiet moment between receiving a client's message and sending a quote, so the interface stays out of the way and lets the client's own words be the most important thing on screen.

| Is | Is not |
|---|---|
| Calm, clear, exact | Playful, loud, gamified |
| Plain-spoken ("To be confirmed") | Jargon-heavy or AI-hype |
| Honest about uncertainty | Confident-sounding when unsure |
| Neutral when the client disagrees with themselves | Accusing ("you contradicted yourself") |

**Voice for UI copy:** short, direct, second person, no exclamation marks. Use the exact words **Confirmed**, **Unclear**, **Missing**, **Conflict**, **Check this** and **To be confirmed**. Never rename them. For conflicts, describe the client's words neutrally ("The client gave two different values"), never pick a side, and never say the client is wrong.

### 1.2 Three design principles

**Principle 1. Evidence before decoration.**
The client's words are the hero. The original request is always visible, quotes are set in their own typeface, and every Confirmed, Unclear, Conflict or "Check this" point is one click away from its source phrase. A conflict shows both quotes at equal weight, so the user judges it themselves.

**Principle 2. Never look more settled than we are.**
The product's rule is "no silent assumptions", and in Round 3 it extends to mixed signals: when the client's words disagree or a figure could be misread, the brief must not look settled. Status is always carried by **text + icon + shape**, never by color alone. Unresolved things look visibly unresolved (dashed outlines, the literal text "To be confirmed"). Nothing unverified ever looks like a fact.

**Principle 3. Calm control.**
The user is in charge. One primary action per view, everything editable, nothing sent anywhere automatically, destructive actions confirmed. The interface is quiet: neutral surfaces, one accent color, and status colors used only for status.

---

## 2. Color

### 2.1 Rules

1. Use **only** the tokens below, by name. Never type a raw HEX in a component.
2. **Primary** is the one main action per view, links, selected states and focus. **Secondary** is for supporting accents and the Secondary button.
3. **Success, Warning, Error and Conflict** are reserved for the labels **Confirmed, Unclear, Missing, Conflict**, and for system feedback (inline notices, form errors). Do not use them decoratively.
4. Status is never shown by color alone. Always pair with label text and the label icon (2.5).
5. **Light mode is the shipped theme.** The dark palette (2.3) is specified for **V2-1** (dark mode following the system setting, with a toggle). Build it only after the MVP is green (PRD 4.2). Until then, the app has no theme toggle and no dark styles.
6. When dark mode is built, it must store nothing (PRD: no cookies or storage); the toggle lasts for the session and the app follows `prefers-color-scheme`.
7. All text/background pairs in 2.4 were checked against WCAG 2.2 AA. New pairs must be checked and added there.

### 2.2 Palette: light mode (shipped)

| Token | HEX | Use |
|---|---|---|
| `--color-primary` | `#1B4DB8` | Primary button, links, selected tab, focus ring |
| `--color-primary-hover` | `#153D93` | Primary hover |
| `--color-primary-active` | `#102F72` | Primary pressed |
| `--color-primary-subtle` | `#E4ECFB` | Selected card or row, info notice fill |
| `--color-on-primary` | `#FFFFFF` | Text and icons on primary |
| `--color-secondary` | `#0B6E7F` | Secondary accents, Secondary button text |
| `--color-bg` | `#F6F7F9` | Page background |
| `--color-surface` | `#FFFFFF` | Cards, panels, inputs, modals, navbar |
| `--color-surface-alt` | `#EDF0F4` | Quote blocks, table headers, hover fills, tab track, disabled fill |
| `--color-border` | `#D3D9E1` | Decorative dividers and card borders |
| `--color-border-strong` | `#7A8594` | Borders of interactive controls |
| `--color-text` | `#131820` | Body and headings |
| `--color-text-muted` | `#475264` | Secondary text, helper text, placeholders |
| `--color-success` | `#12703A` | Confirmed text and icon |
| `--color-success-subtle` | `#E2F4E8` | Confirmed fill |
| `--color-success-border` | `#8FCBA3` | Confirmed outline (decorative) |
| `--color-warning` | `#8A5100` | Unclear and "Check this" text and icon |
| `--color-warning-subtle` | `#FFF1D2` | Unclear and "Check this" fill |
| `--color-warning-border` | `#E3B459` | Unclear outline (decorative) |
| `--color-error` | `#B4232C` | Missing text and icon, form errors, danger |
| `--color-error-subtle` | `#FDE8E8` | Missing fill, error banner fill |
| `--color-error-border` | `#E59A9F` | Missing outline (decorative) |
| `--color-conflict` | `#6A2BBF` | **New.** Conflict text and icon |
| `--color-conflict-subtle` | `#F1EAFC` | **New.** Conflict fill |
| `--color-conflict-border` | `#BFA3EA` | **New.** Conflict outline (decorative) |
| `--color-focus` | `#1B4DB8` | Focus ring (same value as primary) |
| `--color-overlay` | `rgba(19, 24, 32, 0.55)` | Modal backdrop |

Why a new color for Conflict: it is a fourth, distinct category in the summary bar and must not be confused with Missing (red), which means "not said", while Conflict means "said twice, differently". Violet is the only hue not already carrying meaning. Color is still never the only signal (2.5).

### 2.3 Palette: dark mode (V2-1, specified, not shipped in Round 3)

| Token | HEX |
|---|---|
| `--color-primary` | `#8DB0FF` |
| `--color-primary-hover` | `#A9C3FF` |
| `--color-primary-active` | `#C3D5FF` |
| `--color-primary-subtle` | `#1B2A4D` |
| `--color-on-primary` | `#0A1020` |
| `--color-secondary` | `#5CCBDD` |
| `--color-bg` | `#0E1218` |
| `--color-surface` | `#161B23` |
| `--color-surface-alt` | `#1E2530` |
| `--color-border` | `#2C3542` |
| `--color-border-strong` | `#7C8797` |
| `--color-text` | `#E9EDF3` |
| `--color-text-muted` | `#A6B0BE` |
| `--color-success` | `#4FD38A` |
| `--color-success-subtle` | `#12301F` |
| `--color-success-border` | `#2F7A50` |
| `--color-warning` | `#F2B94B` |
| `--color-warning-subtle` | `#33270B` |
| `--color-warning-border` | `#8A6717` |
| `--color-error` | `#FF8A8F` |
| `--color-error-subtle` | `#3A1619` |
| `--color-error-border` | `#9B4247` |
| `--color-conflict` | `#C9ABFF` |
| `--color-conflict-subtle` | `#2B1C4A` |
| `--color-conflict-border` | `#6B4BB0` |
| `--color-focus` | `#8DB0FF` |
| `--color-overlay` | `rgba(0, 0, 0, 0.65)` |

### 2.4 Verified contrast pairs (WCAG 2.2 AA)

Required: normal text 4.5:1; large text and non-text UI 3:1. Ratios were computed from the HEX values above.

| Pair | Light | Dark | Requirement |
|---|---|---|---|
| text on bg / surface / surface-alt | 16.6 / 17.8 / 15.6 | 16.0 / 14.7 / 13.1 | 4.5 |
| text-muted on bg / surface / surface-alt | 7.4 / 7.9 / 6.9 | 8.6 / 7.9 / 7.0 | 4.5 |
| on-primary on primary / hover / active | 7.5 / 9.9 / 12.6 | 8.8 / 10.8 / 12.9 | 4.5 |
| primary on surface (links) | 7.5 | 8.1 | 4.5 |
| secondary on surface | 5.9 | 9.1 | 4.5 |
| success on surface / on success-subtle | 6.2 / 5.4 | 9.1 / 7.5 | 4.5 |
| warning on surface / on warning-subtle | 6.5 / 5.8 | 9.7 / 8.2 | 4.5 |
| error on surface / on error-subtle | 6.5 / 5.6 | 7.6 / 7.1 | 4.5 |
| **conflict on surface / bg / conflict-subtle / surface-alt** | **7.8 / 7.2 / 6.6 / 6.8** | **8.9 / 9.6 / 7.9 / 7.9** | 4.5 |
| text on any subtle fill (success, warning, error, conflict, primary) | 15.0 to 15.9 | 12.0 to 13.7 | 4.5 |
| border-strong on surface / bg (control edges) | 3.7 / 3.5 | 4.8 / 5.2 | 3.0 |
| focus ring on bg / surface | 7.0 / 7.5 | 8.8 / 8.1 | 3.0 |

`--color-border` and every `-border` token are **decorative only** (they do not reach 3:1). They must never be the only thing identifying a control or a status. In particular, the conflict card's identity comes from its badge text, icon and double-underline shape, not from its border color.

### 2.5 Status mapping

| Label | Meaning | Color family | Icon (Lucide) | Shape cue in the original text | Card left border | Quote shown |
|---|---|---|---|---|---|---|
| **Confirmed** | Explicitly stated by the client | success | `check-circle-2` | Solid underline | Solid 4px | Yes, one |
| **Unclear** | Mentioned, but vague, hedged, or a number that could be misread | warning | `circle-help` | Dashed underline | Dashed 4px | Yes, one (or two for a shared figure) |
| **Missing** | An important decision the request does not settle | error | `circle-dashed` | No highlight (nothing to quote) | Dotted 4px | No |
| **Conflict** | Two Confirmed statements that cannot both be true | conflict | `diff` | **Double** underline on **both** phrases | Double 6px | Yes, **two** |
| **Check this** | A possible tension that needs the user's judgment (for example a one-page site with an online shop) | warning | `scan-search` | Dashed underline on both phrases | Dashed 4px | Yes, two |

Rules:
- A badge always contains **icon + label text**. The icon never appears alone, and the label is never shortened.
- **"Check this" counts as Unclear** in the summary bar (PRD R3-1). It is displayed as its own badge text so the user is never told it is a conflict.
- The two source findings of a Conflict **stop counting as Confirmed** and no longer use Confirmed styling; their phrases use Conflict styling.
- Numbers flagged under R3-3 (N1 to N4) are ordinary **Unclear** findings with a note chip (5.3). They do not get a new label.

**Question priority tiers** deliberately avoid the status colors, so a priority is never mistaken for a label:

| Tier | Style |
|---|---|
| Ask first | Filled: `--color-primary` background, `--color-on-primary` text |
| Ask next | Outline: `--color-secondary` text and 1px border |
| Can wait | Neutral: `--color-surface-alt` background, `--color-text-muted` text |

---

## 3. Typography

### 3.1 Font families (only these three)

| Role | Family | Fallback stack | Use |
|---|---|---|---|
| UI | **Inter** | `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` | All interface text, headings, buttons, labels, the product's own words |
| Client's words | **Source Serif 4** | `Georgia, "Times New Roman", serif` | The original request and every verbatim quote |
| Data | **JetBrains Mono** | `ui-monospace, "SF Mono", Menlo, Consolas, monospace` | Counts and the character counter |

Rules:
- **Anything the client wrote, verbatim, is Source Serif 4.** Anything the product wrote is Inter. This is how users tell evidence from interpretation at a glance. Normalised values the engine produced (for example "Website", "500") are Inter; only exact slices of the pasted text are serif.
- **Self-host the fonts** as WOFF2 with `font-display: swap`, and remove the Google Fonts `<link>` from `index.html`. This makes the privacy note literally true and lets the app work offline after first load (PRD R3-5). If the fonts are not self-hosted by submission time, the privacy wording must change to "your request text never leaves your browser", as the PRD allows, and the write-up must not claim offline use.
- Load only the weights listed below. Check each font's licence (all three are SIL OFL) and list them in the disclosure.

### 3.2 Weights

| Family | Weights loaded |
|---|---|
| Inter | 400, 500, 600, 700 |
| Source Serif 4 | 400, 600 (emphasis inside quotes only) |
| JetBrains Mono | 500 |

### 3.3 Size scale

Base 16px; use `rem`. Line heights are unitless.

| Token | Size | Line height | Weight | Letter spacing | Use |
|---|---|---|---|---|---|
| `--text-display` | 36px / 2.25rem | 1.15 | 700 | -0.02em | Home headline (desktop) |
| `--text-h1` | 30px / 1.875rem | 1.2 | 700 | -0.015em | Page title |
| `--text-h2` | 24px / 1.5rem | 1.25 | 600 | -0.01em | Panel titles, summary counts |
| `--text-h3` | 20px / 1.25rem | 1.3 | 600 | 0 | Group headings, modal titles |
| `--text-h4` | 18px / 1.125rem | 1.35 | 600 | 0 | Card titles |
| `--text-body-lg` | 18px / 1.125rem | 1.6 | 400 | 0 | Home intro text |
| `--text-body` | 16px / 1rem | 1.6 | 400 | 0 | Default text, inputs, buttons |
| `--text-body-sm` | 14px / 0.875rem | 1.5 | 400 | 0 | Helper text, notes, table cells |
| `--text-label` | 14px / 0.875rem | 1.4 | 500 | 0 | Form labels, tab labels, badges |
| `--text-caption` | 12px / 0.75rem | 1.4 | 500 | 0.02em | Captions, counters (minimum size in the product) |
| `--text-quote` | 17px / 1.0625rem | 1.65 | 400 | 0 | Original request and quotes (Source Serif 4) |
| `--text-mono` | 13px / 0.8125rem | 1.5 | 500 | 0 | Counts, character counter (JetBrains Mono) |

Below 640px: `--text-display` becomes 30px, `--text-h1` 26px, `--text-h2` 22px. Others unchanged.

### 3.4 Text rules

- Never below 12px. Never a weight below 400.
- Prose containers: `max-width: 68ch`. Left-aligned, never justified. All caps only for `--text-caption` eyebrow labels.
- No italics except the placeholder text "To be confirmed" in editable fields (5.2).
- Links are `--color-primary` and always underlined.
- Typographic quotes “ ” around every quote.

---

## 4. Spacing, radius, shadows, breakpoints, layers

### 4.1 Spacing scale (4px base)

| Token | Value | Tailwind step | Typical use |
|---|---|---|---|
| `--space-0` | 0 | `0` | Reset |
| `--space-1` | 4px | `1` | Icon-to-text gap |
| `--space-2` | 8px | `2` | Related controls, badge padding |
| `--space-3` | 12px | `3` | Input padding (vertical), small card gaps |
| `--space-4` | 16px | `4` | Card padding (mobile), field gaps |
| `--space-5` | 20px | `5` | Card padding (desktop) |
| `--space-6` | 24px | `6` | Section gaps inside a panel |
| `--space-8` | 32px | `8` | Gap between panels, page padding (desktop) |
| `--space-10` | 40px | `10` | Large separations |
| `--space-12` | 48px | `12` | Page top and bottom padding |
| `--space-16` | 64px | `16` | Home hero spacing |
| `--space-20` | 80px | `20` | Maximum vertical spacing |

Only these Tailwind steps may be used for `p-`, `m-`, `gap-`, `space-` utilities. Component heights and widths that are listed in section 5 (for example 40px, 44px, 56px, 240px, 720px) are allowed as stated there.

### 4.2 Border radius

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 4px | Highlights, checkboxes |
| `--radius-md` | 8px | Buttons, inputs, quote blocks, notices |
| `--radius-lg` | 12px | Cards, panels |
| `--radius-xl` | 16px | Modals |
| `--radius-full` | 9999px | Badges, chips, tab track, count pills |

### 4.3 Shadows

Shadows are subtle. Hierarchy comes from borders and surface color.

| Token | Light value | Dark value (V2-1) | Use |
|---|---|---|---|
| `--shadow-sm` | `0 1px 2px rgba(19,24,32,0.06)` | `0 1px 2px rgba(0,0,0,0.40)` | Primary button, sticky navbar and tabs |
| `--shadow-md` | `0 4px 12px rgba(19,24,32,0.08)` | `0 4px 12px rgba(0,0,0,0.45)` | Hovered cards, dropdowns |
| `--shadow-lg` | `0 12px 32px rgba(19,24,32,0.14)` | `0 12px 32px rgba(0,0,0,0.55)` | Modals |

Cards at rest use no shadow, only a 1px `--color-border`.

### 4.4 Breakpoints

Mobile-first (`min-width`). Phones from **360px** must work (PRD 7.3).

| Token | Min width | Layout behaviour |
|---|---|---|
| `xs` | 360px | Smallest supported. Single column, 16px page padding |
| `sm` | 640px | Larger single column, 24px page padding. Quote pairs go side by side |
| `md` | 768px | Tablet. Review screen stacked; summary tiles in one row |
| `lg` | 1024px | Desktop. Review screen becomes two panels |
| `xl` | 1280px | Wide desktop; content max width applies |

- Maximum content width **1200px**, centered. Home input column **720px**.
- Page padding: 16px (below `sm`), 24px (`sm` to `lg`), 32px (`lg` and up).
- Never hide core functionality at a smaller breakpoint. Reflow it.

### 4.5 Layers (z-index)

| Token | Value | Use |
|---|---|---|
| `--z-base` | 0 | Content |
| `--z-sticky` | 100 | Navbar, sticky tabs |
| `--z-dropdown` | 200 | Tooltips |
| `--z-modal` | 300 | Modal backdrop and dialog |
| `--z-toast` | 400 | Reserved for V2 toasts |

### 4.6 Motion

| Token | Value | Use |
|---|---|---|
| `--duration-fast` | 120ms | Hover, press, focus |
| `--duration-base` | 200ms | Tab change, highlight change, scroll to phrase |
| `--duration-slow` | 300ms | Modal in |
| `--ease` | `cubic-bezier(0.2, 0, 0, 1)` | All transitions |

Animate only `opacity`, `transform`, `background-color`, `border-color`, `box-shadow`. Under `prefers-reduced-motion: reduce`, set durations to 0ms, make scroll-to-phrase instant, and replace the spinner rotation with static "Working…" text.

### 4.7 Iconography

- **Lucide** (ISC licence). List it in the disclosure.
- Sizes: 16px in badges and small buttons, 20px default, 24px in empty states (48px for the empty-state icon).
- Stroke 1.75px, `currentColor`. Label icons use their label color. Decorative icons get `aria-hidden="true"`. Icon-only buttons need `aria-label`.
- Icons used: `check-circle-2`, `circle-help`, `circle-dashed`, `diff`, `scan-search`, `shield-check`, `info`, `triangle-alert`, `circle-alert`, `languages`, `crosshair`, `pencil`, `plus`, `x`, `check`, `lock`, `eye`, `eye-off`. Adding another icon is allowed (it is not a color or font), but record it here.

### 4.8 Tokens as Tailwind CSS v4

Put this in the app's main stylesheet (for example `src/index.css`). Tailwind v4 turns `--color-*` into utilities (`bg-primary`, `text-conflict`), `--font-*` into `font-sans` / `font-serif` / `font-mono`, `--radius-*` into `rounded-md`, `--shadow-*` into `shadow-md`, `--text-*` into `text-body`, and `--breakpoint-*` into `sm:`, `lg:` etc. Use the utilities. Never use arbitrary values.

```css
@import "tailwindcss";

@theme {
  /* reset Tailwind's defaults so only BriefReady tokens exist */
  --color-*: initial;
  --font-*: initial;
  --text-*: initial;
  --radius-*: initial;
  --shadow-*: initial;
  --breakpoint-*: initial;

  /* color: light (shipped) */
  --color-primary: #1B4DB8;
  --color-primary-hover: #153D93;
  --color-primary-active: #102F72;
  --color-primary-subtle: #E4ECFB;
  --color-on-primary: #FFFFFF;
  --color-secondary: #0B6E7F;
  --color-bg: #F6F7F9;
  --color-surface: #FFFFFF;
  --color-surface-alt: #EDF0F4;
  --color-border: #D3D9E1;
  --color-border-strong: #7A8594;
  --color-text: #131820;
  --color-text-muted: #475264;
  --color-success: #12703A;
  --color-success-subtle: #E2F4E8;
  --color-success-border: #8FCBA3;
  --color-warning: #8A5100;
  --color-warning-subtle: #FFF1D2;
  --color-warning-border: #E3B459;
  --color-error: #B4232C;
  --color-error-subtle: #FDE8E8;
  --color-error-border: #E59A9F;
  --color-conflict: #6A2BBF;
  --color-conflict-subtle: #F1EAFC;
  --color-conflict-border: #BFA3EA;
  --color-focus: #1B4DB8;
  --color-overlay: rgba(19, 24, 32, 0.55);
  --color-transparent: transparent;
  --color-current: currentColor;

  /* fonts */
  --font-sans: "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-serif: "Source Serif 4", Georgia, "Times New Roman", serif;
  --font-mono: "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace;

  /* type scale (size, then line height) */
  --text-display: 2.25rem;     --text-display--line-height: 1.15;
  --text-h1: 1.875rem;         --text-h1--line-height: 1.2;
  --text-h2: 1.5rem;           --text-h2--line-height: 1.25;
  --text-h3: 1.25rem;          --text-h3--line-height: 1.3;
  --text-h4: 1.125rem;         --text-h4--line-height: 1.35;
  --text-body-lg: 1.125rem;    --text-body-lg--line-height: 1.6;
  --text-body: 1rem;           --text-body--line-height: 1.6;
  --text-body-sm: 0.875rem;    --text-body-sm--line-height: 1.5;
  --text-label: 0.875rem;      --text-label--line-height: 1.4;
  --text-caption: 0.75rem;     --text-caption--line-height: 1.4;
  --text-quote: 1.0625rem;     --text-quote--line-height: 1.65;
  --text-mono: 0.8125rem;      --text-mono--line-height: 1.5;

  /* radius */
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --radius-xl: 16px;
  --radius-full: 9999px;

  /* shadow (light) */
  --shadow-sm: 0 1px 2px rgba(19,24,32,0.06);
  --shadow-md: 0 4px 12px rgba(19,24,32,0.08);
  --shadow-lg: 0 12px 32px rgba(19,24,32,0.14);

  /* breakpoints */
  --breakpoint-xs: 22.5rem;   /* 360px */
  --breakpoint-sm: 40rem;     /* 640px */
  --breakpoint-md: 48rem;     /* 768px */
  --breakpoint-lg: 64rem;     /* 1024px */
  --breakpoint-xl: 80rem;     /* 1280px */

  /* motion */
  --ease-brief: cubic-bezier(0.2, 0, 0, 1);
}

/* V2-1 ONLY. Do not add this block until dark mode is actually built and tested. */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { /* same values as the block below */ }
}
:root[data-theme="dark"] {
  --color-primary: #8DB0FF;           --color-primary-hover: #A9C3FF;
  --color-primary-active: #C3D5FF;    --color-primary-subtle: #1B2A4D;
  --color-on-primary: #0A1020;        --color-secondary: #5CCBDD;
  --color-bg: #0E1218;                --color-surface: #161B23;
  --color-surface-alt: #1E2530;       --color-border: #2C3542;
  --color-border-strong: #7C8797;     --color-text: #E9EDF3;
  --color-text-muted: #A6B0BE;
  --color-success: #4FD38A;           --color-success-subtle: #12301F;   --color-success-border: #2F7A50;
  --color-warning: #F2B94B;           --color-warning-subtle: #33270B;   --color-warning-border: #8A6717;
  --color-error: #FF8A8F;             --color-error-subtle: #3A1619;     --color-error-border: #9B4247;
  --color-conflict: #C9ABFF;          --color-conflict-subtle: #2B1C4A;  --color-conflict-border: #6B4BB0;
  --color-focus: #8DB0FF;             --color-overlay: rgba(0, 0, 0, 0.65);
  --shadow-sm: 0 1px 2px rgba(0,0,0,0.40);
  --shadow-md: 0 4px 12px rgba(0,0,0,0.45);
  --shadow-lg: 0 12px 32px rgba(0,0,0,0.55);
}

:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
```

Notes:
- Spacing uses Tailwind's default 4px step (`--spacing: 0.25rem`), restricted to the steps in 4.1.
- Components adapted from Aceternity UI patterns (PRD 1.2) must be restyled to these tokens, and their licence confirmed before submission (PRD R3-5). Do not add any other component library without adding it to the disclosure.

---

## 5. Components

### 5.0 Global state rules (every interactive component)

| State | Rule |
|---|---|
| Default | As specified per component |
| Hover | Visible change in background or border within `--duration-fast`, pointer devices only (`@media (hover: hover)`) |
| Focus (keyboard) | `:focus-visible`: **2px solid `--color-focus`, 2px offset**. Never removed, never replaced by a color change alone |
| Active / pressed | One step darker than hover; no layout shift |
| Disabled | `--color-surface-alt` fill, `--color-text-muted` text, `cursor: not-allowed`, `aria-disabled="true"`, and nearby text explaining why |
| Loading | Control keeps its size; label replaced by spinner + short text ("Reviewing…"); `aria-busy="true"`; clicks ignored |
| Error | 2px `--color-error` border, `circle-alert` icon, and an error message in text, linked with `aria-describedby`. Never color alone |

Minimum target size: **40px** tall on desktop, **44px** on touch (`pointer: coarse`).

### 5.1 Buttons

Inter 500, `--text-body`, radius `--radius-md`. Medium: padding `--space-3` / `--space-5`. Icon gap `--space-2`.

| Variant | Use | Limit |
|---|---|---|
| Primary | Review request, Copy questions, Keep-or-replace confirm | **One per view** |
| Secondary | Copy brief, Copy checklist, the three built-in examples, Cancel | Any number |
| Ghost | Edit, Remove, Locate, Show/Hide original, New request, Clear selection | Any number |
| Danger | "Replace and review again" inside the modal only | Modal only |

| Size | Height | Text |
|---|---|---|
| Small | 32px (touch: 44px hit area) | `--text-body-sm` |
| Medium (default) | 40px (touch: 44px) | `--text-body` |
| Large | 48px | `--text-body` (Home "Review request" only) |

| State | Primary | Secondary | Ghost | Danger |
|---|---|---|---|---|
| Default | bg `primary`, text `on-primary`, `shadow-sm` | bg `surface`, 1px `border-strong`, text `secondary` | transparent, text `primary` | bg `error`, text `surface` |
| Hover | bg `primary-hover` | bg `surface-alt` | bg `primary-subtle` | opacity 0.9 |
| Focus | Global ring | Global ring | Global ring | Global ring |
| Active | bg `primary-active` | bg `surface-alt`, border `secondary` | bg `primary-subtle`, text `primary-hover` | opacity 0.8 |
| Disabled | bg `surface-alt`, text `text-muted`, no shadow | same | text `text-muted` | same as Primary disabled |
| Loading | Spinner + "Reviewing…" | Spinner + text | Spinner + text | Spinner + text |
| Error | Not applicable: show failures as an inline notice next to the button | | | |

**Copy buttons (the only copy feedback in Round 3):**
1. On success the label changes to **"Copied"** with a `check` icon for **2 seconds**, then returns. The change is announced through a polite live region.
2. If copying fails by both methods, show a **visible inline error notice** directly under the button (`role="alert"`, error notice style): "Could not copy automatically. Select the text and copy it manually." The notice stays until the next successful copy or the next tab change. There is no fallback modal.

**Example buttons (S1):** Secondary, Small, with a leading `plus` icon replaced by the example's topic icon only if one is added to 4.7. Label is the example's name exactly: "Contradiction example", "Misread-number example", "Multi-feature example".

### 5.2 Inputs

Common spec: bg `--color-surface`, 1px `--color-border-strong`, radius `--radius-md`, padding `--space-3` `--space-4`, text `--text-body`, placeholder `--color-text-muted`. A visible `<label>` (Inter 500, `--text-label`) sits above; helper text (`--text-body-sm`, muted) below. A placeholder is never the only label.

| State | Style |
|---|---|
| Default | As above |
| Hover | Border `--color-text-muted` |
| Focus | Border 2px `--color-primary` plus global ring (no layout shift) |
| Disabled | bg `surface-alt`, text `text-muted`, helper text explains why |
| Loading | Read-only, `aria-busy="true"`, bg `surface-alt` |
| Error | Border 2px `--color-error`, `circle-alert` icon + message, `aria-invalid="true"`, `aria-describedby` |

**Request textarea (S1)**
- Font **Source Serif 4**, `--text-quote`. Min height 240px desktop, 200px mobile, vertical resize.
- Below it: helper text left, **character counter** right (JetBrains Mono, e.g. `1,284 / 5,000`).
- Counter states: normal muted; at 90% (4,500) `--color-warning` plus text "Approaching the limit"; at 100% `--color-error` plus "Text over 5,000 characters will not be reviewed".
- Errors: empty "Paste a project request to review."; too short "This is very short. Paste the full request so the review has something to check."

**Editable brief fields (S3)**
- At rest: no border, surface background. Hover: 1px `--color-border` and a `pencil` icon (16px, muted). Focus: standard input focus. Edited fields show a caption "Edited" (`--text-caption`, muted).
- **Unresolved value:** the literal text `To be confirmed` in `--color-text-muted`, italic, with a 1px dashed `--color-warning-border` outline and `--color-warning-subtle` fill. Typing removes the dashed style; clearing the field restores "To be confirmed".
- **Conflicted field:** same "To be confirmed" style, **plus a conflict note row** directly under it (5.3, Note chip, conflict variant): `diff` icon + "Client gave conflicting details: X and Y". The note is read-only text, not editable, and is included when the brief is copied (PRD R3-1). If X and Y are verbatim quotes they are set in Source Serif 4; if they are normalised values they are Inter.

**Checkbox (S4, S5)**
- 20px, radius `--radius-sm`, 1px `--color-border-strong`. Hover: border `--color-primary`. Checked: bg `--color-primary`, check icon `--color-on-primary`. Focus: global ring. Disabled: `--color-surface-alt`. The whole row label is clickable. Checked checklist items also get a strikethrough **and** visually hidden "Done" text.

### 5.3 Badges, chips and notes

Pill, `--radius-full`, padding `--space-1` `--space-2`, `--text-label`, 16px icon, gap `--space-1`. All badges are static: no hover or focus states.

| Badge | Fill | Text and icon | Border |
|---|---|---|---|
| Confirmed | `success-subtle` | `success`, `check-circle-2` | 1px `success-border` |
| Unclear | `warning-subtle` | `warning`, `circle-help` | 1px `warning-border` |
| Missing | `error-subtle` | `error`, `circle-dashed` | 1px `error-border` |
| **Conflict** | `conflict-subtle` | `conflict`, `diff` | 1px `conflict-border` |
| **Check this** | `warning-subtle` | `warning`, `scan-search` | 1px dashed `warning-border` |
| Verified | `success-subtle` | `success`, `shield-check` | 1px `success-border` |
| Count pill (tab) | `surface-alt` | `text` | none |
| Priority tiers | See 2.5 | | |

**Note chip.** A short, neutral explanation attached to a finding. Radius `--radius-md`, padding `--space-1` `--space-2`, `--text-body-sm`, `info` icon 16px, bg `--color-surface-alt`, text `--color-text`. One chip per note. Static, wraps onto several lines. Exact note texts (never reworded, deterministic):

| Note | Appears on | Source |
|---|---|---|
| "The later statement may be a correction." | Conflict card, when correction wording was found | R3-1 |
| "Budget range." | Unclear budget with range wording | R3-1 |
| "Currency or magnitude not stated." | Unclear bare budget (N2) | R3-3 |
| "Same figure as the <other>; unit or currency missing." | Unclear number sharing a bare figure (N3) | R3-3 |

The conflict variant of the note chip, used inside the brief (5.2), has bg `--color-conflict-subtle`, text `--color-text`, and a `--color-conflict` `diff` icon.

### 5.4 Cards and panels

All cards: bg `--color-surface`, 1px `--color-border`, radius `--radius-lg`, padding `--space-4` (mobile) / `--space-5` (desktop), no shadow.

| State | Style |
|---|---|
| Default | As above |
| Hover (interactive only) | `shadow-md`, border `border-strong` |
| Focus | Global ring |
| Selected | bg `primary-subtle`, 2px `primary` border |
| Disabled | bg `surface-alt`, muted text |
| Loading | Skeleton blocks in `surface-alt`, 1.2s opacity pulse (static under reduced motion) |
| Error | 2px `error` border and an `error-subtle` header strip with error text |

**1. Finding card** (Confirmed, Unclear, Missing, single quote)
- Top row: label badge (left), category tag (right, `--text-caption`, muted: "Scope", "Deadline", "Vague term", "Hedged").
- Title (`--text-h4`) in the product's words ("Number of pages").
- Quote block for Confirmed and Unclear: Source Serif 4, `--text-quote`, bg `--color-surface-alt`, radius `--radius-md`, padding `--space-3`, typographic quotes. A "Locate in request" ghost button (`crosshair`).
- Unclear and Missing cards add a one-line "Why this matters" (`--text-body-sm`), and any **note chips** that apply (5.3).
- Missing cards have no quote block; they show "Nothing in the request settles this."
- Left border 4px in the label color with the shape cue from 2.5.
- The card is a single control (`role="button"`, `tabindex="0"`; Enter and Space select it).

**2. Quote pair** (a layout used by Conflict, Check this, and shared-figure Unclear cards)
- Two quote blocks side by side from `sm` up (equal width, `gap-4`), stacked below `sm`. Each block has a caption (`--text-caption`, muted): **"Earlier in the message"** and **"Later in the message"**, ordered by position in the original text. Neither side is emphasised, and neither is shown as "correct".
- Each block has its own **Locate** ghost button that selects only that phrase.

**3. Conflict card** (R3-1; uses the Quote pair)
- Badge **Conflict** (icon + text), category tag, title in the product's words ("Size and scope: two different values").
- One plain-language reason line (`--text-body-sm`): for example "The client gave two different page counts."
- The quote pair.
- If correction wording was found, a note chip: "The later statement may be a correction." followed by the fixed line "We have not picked a side." (`--text-body-sm`, muted).
- Footer link: "See the question for the client", jumping to the matching question card in the Questions tab.
- Left border: 6px double in `--color-conflict-border`. Because that border is decorative, the badge text and icon carry the meaning.
- **Not a single `role="button"`** (it contains two buttons, and nested interactive elements are not allowed). Instead: `role="group"`, `aria-labelledby` the title, plus a ghost button **"Highlight both"** in the header. Clicking non-button areas of the card also selects the whole conflict for mouse users.
- Selection model: pressing "Highlight both" (or the card) selects the conflict, and **both phrases** get the Selected highlight in the original text. Pressing one **Locate** selects only that phrase while the card stays marked selected. Selecting a conflict phrase in the original text selects the card.
- States follow the card table above. Selected = `primary-subtle` background and a 2px `primary` border; the double left border remains.

**4. "Check this" card** (R3-1 C3; uses the Quote pair)
- Same structure as the Conflict card, with: badge **Check this**; warning styling; a 4px dashed left border; reason line "A single page may not fit these. Confirm with the client." No correction note. The card never uses the word "conflict" and never uses violet.

**5. Shared-figure Unclear card** (R3-3 N3)
- An ordinary Unclear finding card that uses the Quote pair for its two occurrences (for example “5 pages” and “budget is 5”) plus the N3 note chip. Warning styling.

**6. Summary bar** (summary card at the top of the findings panel)
- **Four tiles** in a row from `md` up, a 2 by 2 grid below `md`: **Confirmed, Unclear, Missing, Conflict**. Each tile: badge, count (`--text-h2`, JetBrains Mono), no other text. The **Conflict tile is always shown**, even when it is 0 (count shown, tile text muted), so the layout never shifts.
- Counts follow PRD R3-1: "Check this" counts as Unclear; a Conflict replaces its two source findings in the Confirmed count.
- Under the tiles: the **Verified badge** with the text "All N quotes verified against your text". N counts **every** quote, including both quotes of each Conflict and "Check this" item.
- If the evidence guard dropped anything: a neutral line with `info` icon, "N findings were removed because their quote could not be matched to your text." Never hidden.
- A **standing note** (not dismissible, `--text-body-sm`, muted, `info` icon): "Labels are suggestions. Check each one against the client's words."

**7. Brief field card** (S3): label (Inter 500, `--text-label`), editable value (5.2), a Confirmed badge and "Locate" link for confirmed fields. Fields with several values show **one sentence** ("Contact form and gallery"). Role-labelled figures read as given ("Deposit ₹10,000; total ₹50,000") in plain editable text, with no extra styling.

**8. Project summary card** (S3, top of the Brief tab; R3-2)
- Title "Project summary" (`--text-h4`). Body in Inter `--text-body`, one editable paragraph: "Confirmed so far: ..." and the count sentences.
- Caption (`--text-caption`, muted): "Built only from confirmed details."
- If there are conflicts the paragraph ends with the sentence "N conflicting details need a decision." This sentence is in the same paragraph, not a separate banner, so it is copied with the brief.
- If nothing is Confirmed the paragraph says so plainly and the card shows no list.
- Same editing rules as other fields; "Edited" caption appears on change. Included in the copy output.

**9. Question card** (S5): priority badge, editable question text (Inter), "Why we ask" line (muted, linked to its finding), include checkbox, ghost Remove icon button. Questions that came from a conflict or number flag carry a small category tag at the right: a Conflict badge (small) for the choice question, or an Unclear badge (small) for the number question. The conflict choice question reads: "You wrote “X” and also “Y”. Which one should we go with?" with the two quotes in Source Serif 4.

**10. Notice (inline banner)**
- 1px border, radius `--radius-md`, icon + text, text always `--color-text`, `--text-body-sm`.
- Variants: `info` (`primary-subtle` fill, `primary` icon), `warning`, `error`, `success`, and `conflict` (used only for the conflict note in the brief).
- Used for: the **language notice** (Q3, `info`, `languages` icon, text exactly "This message may not be in English. The review works best on English text."; persistent, not dismissible, appears at the top of the results), the long-input notice (warning), the nothing-recognised and very-detailed notices (info), the analysis error (error), and the copy-failure notice (error).

### 5.5 Original-request panel and highlights

- Card style; content in Source Serif 4 `--text-quote`, `white-space: pre-wrap`. Read-only on the review screen. Never altered, never auto-corrected, never trimmed.
- Rendered as text with `<mark>` elements. **Always escape the text**; never insert it as HTML.
- A legend in the panel header: solid underline = Confirmed, dashed = Unclear or Check this, **double = Conflict**.

| Highlight | Style |
|---|---|
| Confirmed | bg `success-subtle`, 2px **solid** underline `success`, radius `sm` |
| Unclear / Check this | bg `warning-subtle`, 2px **dashed** underline `warning`, radius `sm` |
| **Conflict** (both phrases) | bg `conflict-subtle`, 3px **double** underline `conflict`, radius `sm` |
| Hover | Underline thickens by 1px; the linked card shows its hover state |
| Focus | Global ring (marks are `tabindex="0"`, `role="button"`) |
| Selected | 2px `focus` outline, 1px offset, bg `primary-subtle`; linked card shows Selected. For a conflict, **both** phrases are selected together |
| Overlap | The outer span keeps its style; the inner span shows the underline only. A phrase that belongs to a Conflict always uses Conflict style (it no longer uses Confirmed style) |

Selection behaviour:
- Selecting a finding scrolls its phrase(s) into view (`--duration-base`; instant under reduced motion). Selecting a phrase selects its card (and the whole conflict for a conflict phrase).
- **`Escape` clears the selection** and returns focus to the element that was selected (PRD R3-5). This must actually be implemented before the write-up says so.
- One selection at a time.
- Each `<mark>` has `aria-label="Confirmed: <finding title>"`, `"Unclear: ..."`, `"Conflict: <title>, first statement"` or `"..., second statement"`.
- Below 5,000 characters nothing is marked as cut. Over 5,000, a dashed divider labelled "Not reviewed" marks where the text was cut.

### 5.6 Navbar and tabs

**Navbar.** Sticky, height 56px, bg `--color-surface`, bottom border 1px `--color-border`, `shadow-sm`, `--z-sticky`, content max 1200px.

| Area | Content |
|---|---|
| Left | Wordmark "BriefReady" (Inter 700, `--text-h4`), a link to Home |
| Right | Empty in Round 3. (V2-1 adds the theme toggle: ghost icon button `sun` / `moon` with `aria-pressed`) |

No accounts, menus, search or privacy pill. The navbar contains no primary button. States: wordmark hover = underline; focus = global ring.

**Tabs (S2 to S5).** Four tabs: **Findings, Brief, Checklist, Questions**. Count pills where useful (Findings: total; Checklist: open items; Questions: selected count).
- Track: `--color-surface-alt`, radius full, padding `--space-1`. Tab: padding `--space-2` `--space-4`, `--text-label`.

| State | Style |
|---|---|
| Default | text `text-muted`, transparent |
| Hover | text `text`, bg `surface` at 60% |
| Focus | Global ring (inset 2px inside the track) |
| Selected | bg `surface`, text `primary`, `shadow-sm`, `aria-selected="true"` |
| Disabled | Not used. An empty tab shows its empty state |
| Loading | Content shows skeletons; the tab label stays active |

Keyboard: Left and Right arrows move between tabs (existing behaviour; protect with a test), Home and End jump to first and last, Enter or Space activates.

### 5.7 Toasts (reserved for V2)

Round 3 has no toast component (PRD 1.2). Do not build one for Round 3, and do not describe one in the write-up. This spec exists so that, if one is added later, it follows the system.

Position bottom center on mobile, bottom right on desktop, 16px from edges, max width 420px, `--z-toast`. bg `surface`, 1px `border`, 4px left border in the variant color, radius `md`, `shadow-md`, padding `--space-3` `--space-4`. 20px icon + message (`--text-body-sm`) + optional action + close button.

| Variant | Icon | Left border |
|---|---|---|
| Success | `check-circle-2` | `success` |
| Info | `info` | `primary` |
| Warning | `triangle-alert` | `warning` |
| Error | `circle-alert` | `error` |

| State | Behaviour |
|---|---|
| Default | Rises 8px and fades in over `--duration-base` |
| Hover | Auto-dismiss pauses |
| Focus | Global ring on close and action buttons |
| Disabled | Not applicable |
| Loading | Never used; use button loading states |
| Error | Error variant; does not auto-dismiss |

Auto-dismiss after 4 seconds (success, info) or 8 seconds (warning). Container `role="status"` and `aria-live="polite"` (errors use `role="alert"`). Maximum 3 visible. Never place essential information only in a toast.

### 5.8 Modals

Backdrop `--color-overlay`. Dialog: bg `surface`, radius `xl`, `shadow-lg`, max width 480px (92vw on mobile), padding `--space-6`, `--z-modal`. Title `--text-h3`; body `--text-body`; footer actions right-aligned with Secondary on the left of the confirm action. On phones the dialog stays centred with 16px side margin (no bottom sheet in Round 3).

| State | Behaviour |
|---|---|
| Default | Fade + 8px rise over `--duration-slow`. Focus moves to the title. Page behind is inert |
| Hover / Focus | Buttons follow 5.1. Focus is **trapped** inside |
| Disabled | Confirm is disabled only if a required choice is not made |
| Loading | Confirm shows its loading state; Cancel and Escape stay available |
| Error | Inline error notice at the top of the body; dialog stays open |

Rules: `role="alertdialog"` for destructive confirmation, `aria-modal="true"`, `aria-labelledby` and `aria-describedby`. `Escape` and the close button cancel. Focus returns to the trigger on close.

**The one modal in the MVP: keep or replace edits** (PRD 4.1 and Flow D). Shown when the user presses Review again while the brief, checklist or questions contain edits.
- Title: "Replace your edits?"
- Body: "Reviewing again will replace the brief, checklist and questions you have edited. Your original request is kept."
- Actions: Secondary **"Keep my edits"** (default focus), Danger **"Replace and review again"**.
- If the current build uses an inline warning instead of a modal, restyle it as a warning notice with the same two actions and the same wording. Do not ship both.

There is no privacy modal and no clipboard-fallback modal in Round 3.

### 5.9 Tables

Used for the **Missing decisions overview** on the Findings tab (an optional pattern; the Missing finding cards remain the primary display). Not used for page layout.

- Container: 1px `border`, radius `md`, `overflow-x: auto`, `tabindex="0"` and an accessible name when it scrolls.
- Header row: bg `surface-alt`, `--text-label`, `scope="col"`, sticky inside its container.
- Cells: padding `--space-3` `--space-4`, `--text-body-sm`, bottom border 1px `border`, row height at least 48px.
- Columns: **Decision** (text), **Status** (badge), **Why it matters** (text), **Question** (link to the question card).
- A real `<table>` with a `<caption>` (can be visually hidden). Never color alone.

| State | Style |
|---|---|
| Default | bg `surface` |
| Hover (rows with actions) | bg `surface-alt` |
| Focus | Global ring on focusable cell content |
| Selected row | bg `primary-subtle`, 2px `primary` left border |
| Disabled row | muted text |
| Loading | 5 skeleton rows |
| Error | `error-subtle` banner above the table |
| Empty | One spanning cell with the empty message |

Below 640px, rows reflow to stacked "label: value" cards.

### 5.10 Spinner, skeleton, empty state

- **Spinner:** 16px or 20px, 2px ring in `currentColor`, quarter arc, 0.8s rotation (static "Working…" under reduced motion).
- **Skeleton:** `surface-alt` rounded blocks, 1.2s opacity pulse; keep final dimensions to avoid layout shift.
- **Empty state:** centred, 48px icon in `text-muted`, `--text-h3` title, `--text-body` description (max 48ch), at most one action.

---

## 6. Page layouts (every screen and state in PRD v3)

Global: page bg `--color-bg`; content centred, max 1200px; navbar on every screen; footer with the honesty note ("Labels are suggestions for you to check. They are not a substitute for confirming with your client." `--text-body-sm`, muted). The footer is not sticky.

| ID | Screen | PRD source |
|---|---|---|
| S1 | Home / Input | Flow A, R3-7 (examples), privacy note |
| S2 | Review: Findings tab (incl. Conflict, Check this, number flags) | R3-1, R3-3, Flows A to C |
| S3 | Review: Brief tab (incl. summary and conflict notes) | R3-2, R3-1, Flow D |
| S4 | Review: Checklist tab | R3-1, existing workflow |
| S5 | Review: Questions tab (incl. conflict choice question) | R3-1, R3-3, Flows B and C |
| S6 | Edge-case states | Flow E, Q3 |
| S7 | Modal and notices | Flow D, R3-5 |
| S8 | Documentation screenshots | Q4 |

### S1. Home / Input

Purpose: one pasted request in, or one click on a built-in example.

```
Desktop (>= 1024px)
+----------------------------------------------------------------+
| BriefReady                                                     |  navbar 56px
+----------------------------------------------------------------+
|                                                                |
|                  Paste a vague client request.                 |  display, centred
|        Get a brief that shows what was confirmed, what is      |  body-lg, muted
|        unclear, missing or contradictory, plus questions.      |
|                                                                |
|        Client's request                                        |  label
|        +------------------------------------------------+      |
|        |  textarea (Source Serif 4, min 240px)          |      |  720px column
|        +------------------------------------------------+      |
|        Helper text                              0 / 5,000      |
|                                                                |
|        [ Review request ] (Primary, Large)                     |
|                                                                |
|        Try an example:                                         |
|        [Contradiction example] [Misread-number example]        |
|        [Multi-feature example]                                 |
|                                                                |
|   [info] Privacy note (standing)                               |
+----------------------------------------------------------------+
| Footer honesty note                                            |
+----------------------------------------------------------------+
```

- **Privacy note** (info notice, standing, not dismissible), exactly: "Your request is processed inside your browser. Nothing is uploaded, and the app sets no cookies and uses no local storage. Closing or refreshing the page clears your work." This sentence must stay literally true (PRD 7.3, regression gate 5). Change the wording, not the claim, if the code changes.
- **Examples:** three Secondary Small buttons in a row (wrap on mobile). Each fills the textarea with its sample and moves focus to **Review request**. They do not auto-run. Suggested texts, taken from the PRD acceptance examples:
  - Contradiction example: "I need a 5 page website. Actually make it 12 pages."
  - Misread-number example: "I need 5 pages. The budget is 5 hundred."
  - Multi-feature example: "I need a contact form. Photo gallery would be great. Also a blog section. 5 pages, by 20 January."
- **Review request** is always enabled. Empty or too short input shows the inline error under the textarea. On valid input it shows the Loading state ("Reviewing…") then opens S2.
- Spacing: hero top `--space-16`, headline to input `--space-8`, input to buttons `--space-6`.
- Mobile (below 640px): `--text-display` at mobile size; Review request full width; examples stacked full width.

### S2. Review: Findings tab

Purpose: verify. The original on the left, findings on the right. The main screen.

```
Desktop (>= 1024px): two panels, 5/12 and 7/12, gap 32px
+----------------------------------------------------------------+
| navbar                                                         |
+----------------------------------------------------------------+
| Review                                       [ New request ]    |  h1 + ghost action
| +-----------------------------+ +-----------------------------+ |
| | ORIGINAL REQUEST            | | Summary bar                 | |
| | legend: solid / dashed /    | | [Confirmed][Unclear]        | |
| |         double underline    | | [Missing][Conflict]         | |
| |                             | | [shield] All N quotes       | |
| | Source Serif 4 text with    | |   verified against your text| |
| | highlighted phrases         | | (i) Labels are suggestions  | |
| |                             | | [language notice, if any]   | |
| | sticky, scrolls on its own  | | [Findings][Brief][Checklist]| |
| |                             | |          [Questions]        | |
| |                             | | -- Conflict (1) ----------- | |
| |                             | | conflict card (quote pair)  | |
| |                             | | -- Confirmed (3) ---------- | |
| |                             | | finding cards               | |
| |                             | | -- Unclear (2) ------------ | |
| |                             | | -- Missing (6) ------------ | |
| +-----------------------------+ +-----------------------------+ |
+----------------------------------------------------------------+
```

- **Left panel:** sticky under the navbar (`top` = 56px + `--space-4`), max height `calc(100vh - 56px - 32px)`, scrolls on its own. Header "Original request" with the legend.
- **Right panel:** summary bar first, then the tab bar (sticky below the navbar), then the tab content.
- **Group order in the Findings tab:** **Conflict** (only if any, shown first because it blocks quoting), **Confirmed**, **Unclear** (which includes "Check this" and number flags), **Missing**. Each group has an `--text-h3` heading with a count. Within a group, findings follow the order of first appearance in the request.
- "Check this" cards appear in the Unclear group. Number-flag cards (N1 to N4) are Unclear cards with note chips. If the engine reads "5 hundred" fully, the finding is a normal Confirmed card with the full phrase as its quote (the card never shows a partial value).
- **Tablet (768 to 1023px):** panels stack. The original request is first and collapsed to 8 lines with the "Show full request" ghost button; selecting a finding expands it and scrolls to the phrase.
- **Mobile (below 768px):** the original request is a card above the findings with a **Show / Hide original request** ghost toggle (`eye` / `eye-off`, `aria-expanded`, `aria-controls`), hidden by default. Selecting a finding while hidden shows the panel and scrolls to the phrase. Tabs become a horizontally scrollable segmented control with 44px targets.
- **Loading:** the original text is already visible (no highlights); the right panel shows skeleton cards; summary tiles are skeletons.
- **Error:** a banner in the right panel: "We could not review this text. Your text is unchanged. Try again." with a Secondary "Try again" button.
- **Announcements:** after Review, focus moves to the `h1`. A polite live region announces "Review ready: 3 confirmed, 2 unclear, 6 missing, 1 conflict." Each Conflict card is also announced when it appears (new cards announced to screen readers, PRD 7.3).

### S3. Review: Brief tab

Purpose: the editable draft brief, built only from Confirmed points.

```
Right panel, Brief tab
+---------------------------------------------+
| [Findings][Brief][Checklist][Questions]     |
| Draft brief                  [Copy brief]   |
| +-----------------------------------------+ |
| | Project summary                         | |
| | Confirmed so far: deliverable, website; | |
| | size, ...; features, contact form and   | |
| | gallery. 4 decisions still need         | |
| | confirming. 1 conflicting detail needs  | |
| | a decision.                    (editable)| |
| +-----------------------------------------+ |
| | Deliverable            [Confirmed]      | |
| | Website                                 | |
| +-----------------------------------------+ |
| | Size and scope                          | |
| | To be confirmed         (dashed)        | |
| | [diff] Client gave conflicting details: | |
| |        “5 page” and “12 pages”          | |
| +-----------------------------------------+ |
| | Budget                                  | |
| | Deposit ₹10,000; total ₹50,000          | |
| | Deadline / Content owner / ...          | |
+---------------------------------------------+
```

- Intro line (`--text-body-sm`, muted): "Built only from what the client confirmed. Everything else reads To be confirmed."
- **Project summary card** first (5.4, item 8), then Brief field cards in the PRD decision order: Deliverable, Size and scope, Features, Deadline, Budget, Content owner, Design direction, Technology, Hosting, Revisions, Definition of done, plus any Confirmed responsibilities, constraints or exclusions.
- Multi-value fields read as one sentence. Role-labelled figures read as given.
- **Conflicted fields** show "To be confirmed" plus the conflict note (5.2). **Number-flagged fields** (Unclear) show "To be confirmed" with no conflict note.
- **Copy brief** (Secondary, top right): plain text, one `Label: value` per field, preceded by the summary paragraph; conflict notes included; "To be confirmed" written literally. Feedback per 5.1.
- Mobile: Copy brief moves under the intro line, full width.

### S4. Review: Checklist tab

```
+---------------------------------------------+
| Deliverables checklist     [Copy checklist] |
| 3 open                                       |
| [ ] Website (5 pages)               [edit][x]|
| [ ] Photos supplied by client       [edit][x]|
| [ ] To be confirmed: Size and scope           |
|     [Conflict] (conflicting)        [edit][x]|
| [ ] To be confirmed: Style          [edit][x]|
| [ + Add item ]                               |
+---------------------------------------------+
```

- Row: checkbox, editable text, status badge or "To be confirmed" chip (dashed warning style), edit and remove icon buttons (`aria-label="Remove <item>"`). Rows separated by 1px `border`, min height 48px.
- Group order: "Confirmed deliverables" first, then "To be confirmed", with conflicting items marked by a small **Conflict** badge and the text "(conflicting)". Neither conflicting value ever appears as confirmed scope (PRD R3-1).
- Ticking: strikethrough + muted text; the open-items counter updates in a polite live region.
- **Add item:** Ghost button with `plus`; adds an empty editable row and focuses it. **Remove:** immediate, no confirmation. (Undo is a V2 idea; do not describe it.)
- **Copy checklist:** plain text, `[ ]` / `[x]` per line.
- Empty: "No deliverables were confirmed. Add items, or answer the questions to confirm them."

### S5. Review: Questions tab

```
+---------------------------------------------+
| Questions for your client                   |
| 6 selected of 8            [Copy questions] |  Primary
| ASK FIRST                                   |
| +-----------------------------------------+ |
| | [x] [Ask first] [Conflict]              | |
| | You wrote “5 page” and also “12 pages”. | |
| | Which one should we go with?            | |
| | Why we ask: conflicting page counts [x] | |
| +-----------------------------------------+ |
| | [x] [Ask first] [Unclear]               | |
| | You wrote “5 pages” and “budget is 5”.  | |
| | Which amount did you mean for the       | |
| | budget, and in which currency?          | |
| ASK NEXT ...        CAN WAIT ...            |
+---------------------------------------------+
```

- **Copy questions** is this screen's one Primary button.
- Group headings (`--text-caption`, uppercase, muted): Ask first, Ask next, Can wait, each with a count.
- The **conflict choice question** is always under **Ask first**. The generic gap question for the same category is **not shown twice** (PRD R3-1). Number-flag questions follow the R3-3 wording.
- Ask first and Ask next are selected by default; Can wait is not. Counter "6 selected of 8" is a polite live region.
- **Copy questions:** numbered plain text with an editable greeting line ("Hi, a few questions before I start:") shown in an editable preview above the list. If nothing is selected the button is disabled, with helper text "Select at least one question to copy." Feedback per 5.1.
- Mobile: the Copy button is a sticky bar at the bottom of the viewport (bg `surface`, top border, `shadow-md`, safe-area padding).
- Empty (very detailed request, nothing missing): "Nothing important is missing. You can start work, or check the Brief tab once more." Never invent a question.

### S6. Edge-case states (Flow E)

| Case | Where | Presentation |
|---|---|---|
| Empty or very short input | S1 | Error state on the textarea (5.2). No navigation |
| Input over 5,000 characters | S1, S2 | Counter reaches the error state at 5,000. After Review, a warning notice at the top of the right panel: "Your text was longer than 5,000 characters. Only the first 5,000 were reviewed." The original panel shows the dashed "Not reviewed" divider at the cut |
| Request with nothing recognisable | S2 | Info notice: "We found no stated details to confirm." Findings shows the standard Missing decisions; Brief shows every field as To be confirmed and a summary that says no details were confirmed; Questions shows the standard questions |
| **Non-English request (Q3)** | S2 | Persistent info notice at the top of the results, `languages` icon, exact text: "This message may not be in English. The review works best on English text." Shown when most letters are non-Latin, or when no findings were found and the text contains non-Latin letters. **Not** shown for English no-detail inputs |
| Very detailed request | S2 | Info notice: "This request is detailed. Most points are confirmed and little is missing." The Missing group stays short; no invented conflict or gap |
| Re-run with unsaved edits | S2 | Modal "Replace your edits?" (5.8) |
| Copy fails | Any tab | Inline error notice under the button (5.1) |
| Analysis error | S2 | Error banner with Try again |
| Refresh or close | n/a | Work is lost. This is stated in the privacy note; there is no leave warning in Round 3 (V2-7) |

### S7. Modal and notices

- Persistent notices: privacy note (S1), standing "Labels are suggestions" note (summary bar), footer honesty note.
- The only modal is "Replace your edits?" (5.8).

### S8. Documentation screenshots (Q4)

The README screenshots must come from the real app, using the contradiction example "I need a 5 page website. Actually make it 12 pages.", in light mode at **1440 × 900**, browser zoom 100%, with no browser chrome. Three images, stored in the repository (for example `docs/screenshots/`):
1. `findings-conflict.png`: S2 with the Conflict card selected and both phrases highlighted in the original text.
2. `brief.png`: S3 showing the summary paragraph and the "To be confirmed" scope field with its conflict note.
3. `questions.png`: S5 with the choice question under Ask first.

Each is referenced in the README with alt text describing what it shows. Do not edit the screenshots or use mock-ups. Dark-mode screenshots only if V2-1 is actually built.

---

## 7. Accessibility rules

Target: **designed to WCAG 2.2 Level AA**. In the write-up, claim only what was verified: the contrast ratios in 2.4 are computed; keyboard and screen-reader behaviour must be tested before it is described as working (PRD R3-5). If no automated check exists at submission time, say that accessibility was checked by hand and list exactly what was checked.

### 7.1 Color and contrast
1. Body and UI text at least **4.5:1**; large text, control edges, icons and focus rings at least **3:1**. Use only pairs in 2.4.
2. **Never use color as the only signal.** Conflict, Check this, Unclear and Missing each carry label text and an icon, and differ in line style (solid, dashed, dotted, double). Highlights differ by underline style. Checked items have a check and strikethrough. Errors have an icon and message (PRD 7.3: "text and an icon, not colour alone").
3. Conflict (violet) and Missing (red) must remain distinguishable without color: different icon (`diff` vs `circle-dashed`), different label text, double vs no underline.
4. Support forced-colors mode: control edges use real `border`, icons use `currentColor`.

### 7.2 Focus
1. Every interactive element has a visible **2px solid `--color-focus`, 2px offset** ring (`:focus-visible`). On overflow-hidden containers use an inset ring.
2. No `outline: none` without an equal replacement.
3. Focus order follows visual order. No positive `tabindex`.
4. A focused element is never hidden behind a sticky bar (`scroll-padding-top: 72px`).
5. After Review, focus moves to the screen `h1`. Modals trap focus and return it to the trigger. `Escape` clearing a selection returns focus to the selected element.

### 7.3 Keyboard navigation

| Context | Keys |
|---|---|
| Global | `Tab` / `Shift+Tab`. A "Skip to main content" link is the first focusable element |
| Buttons | `Enter`, `Space` |
| Tabs | `Left` / `Right` between tabs, `Home` / `End`, `Enter` / `Space` |
| Finding cards | `Enter` or `Space` selects and highlights the phrase |
| **Conflict and Check this cards** | `Tab` reaches "Highlight both" and each "Locate" button; `Enter` / `Space` activates the focused one |
| Highlighted phrases | Focusable; `Enter` or `Space` selects the linked finding (or whole conflict); **`Escape` clears the selection** |
| Example buttons | `Enter`, `Space` fill the textarea; focus moves to Review request |
| Checkboxes | `Space` toggles |
| Modal | `Tab` trapped; `Escape` cancels; focus returns to the trigger |
| Show / Hide original | `Enter` / `Space`; `aria-expanded` reflects state |
| Copy buttons | `Enter` / `Space`; "Copied" and failure notices are announced |

Every pointer action must have a keyboard equivalent, in both directions (finding to phrase, phrase to finding).

### 7.4 Structure and semantics
1. One `h1` per screen, headings in order. Landmarks: `header`, `main`, `aside` (original panel), `footer`; tabs use `role="tablist"`.
2. All controls have visible labels linked by `for`/`id`. Helper and error text via `aria-describedby`. Invalid fields set `aria-invalid="true"`.
3. Live regions: review result counts (polite), new Conflict cards (polite), copy "Copied" (polite), open-items and selected-questions counters (polite), blocking errors and copy failure (`role="alert"`).
4. Icon-only buttons have `aria-label`. Decorative icons are `aria-hidden`.
5. Badges, chips and notes are real text, not images. The Verified indicator is real text.
6. The original panel is `role="region"` with `aria-label="Original request"`. Each highlight has an accessible name that includes its label.
7. Conflict card: `role="group"`, labelled by its title, with the word "Conflict" in the title's accessible name.
8. `lang="en"` on the page. The language notice is real text.

### 7.5 Touch, zoom and motion
1. Touch targets at least **44 × 44px** on coarse pointers; 40px by default on desktop; never below 24px.
2. Works at **200% zoom** and reflows at **320 CSS px** without two-dimensional scrolling (tables reflow below 640px).
3. Respect `prefers-reduced-motion`. Respect `prefers-color-scheme` only once V2-1 exists.
4. Never disable zoom. Text uses `rem`.
5. Nothing is time-limited except the 2-second "Copied" label, which duplicates a live-region announcement.

### 7.6 Pre-submission checklist
- [ ] Keyboard only: complete Flows A, B (resolve a contradiction), C (risky number) and D (edit and copy) with no mouse.
- [ ] Confirm the arrow-key tab navigation and `Escape`-clears-selection work, and that each is covered by a test, or remove the claim.
- [ ] Run an automated check (for example axe) on S1 to S5 including the Conflict example. Zero critical issues, or state plainly that the check was not automated.
- [ ] Screen reader pass (NVDA or VoiceOver): result announcement, tab names, conflict card reading order, highlight labels, copy feedback and failure message.
- [ ] 200% zoom and 360px width on S1 to S5.
- [ ] Grayscale screenshot test: every status is still identifiable.
- [ ] Network tab check in a private window: **no third-party request** on load (fonts self-hosted), no fetch or storage call, so the privacy note is true.
- [ ] Every text/background pair used appears in 2.4.

---

## 8. Traceability: PRD v3 requirement to UI

| Requirement | UI that delivers it | Section |
|---|---|---|
| R3-1 Conflict detection: dual quotes, reason, correction note | Conflict card with Quote pair, note chip, "Highlight both" | 5.4 (3) |
| R3-1 Conflict count beside the others; "Check this" counts as Unclear | Four-tile summary bar | 5.4 (6) |
| R3-1 Both phrases highlight together | Conflict highlight, selection model | 5.5 |
| R3-1 Brief shows To be confirmed plus note; included on copy | Conflicted brief field with conflict note | 5.2, S3 |
| R3-1 One choice question under "Ask first", not duplicated | Question card with Conflict tag | 5.4 (9), S5 |
| R3-1 Checklist "To be confirmed: topic (conflicting)" | Checklist row with Conflict badge | S4 |
| R3-1 C3 "Check this", never "Conflict" | Check this card and badge | 5.3, 5.4 (4) |
| R3-2 Per-field sentences, role-aware figures, project summary | Brief field cards, Project summary card | 5.4 (7, 8), S3 |
| R3-2 Summary in the copy output | Copy brief | S3 |
| R3-3 Number flags N1 to N4 with exact notes | Unclear cards, note chips, shared-figure card | 5.3, 5.4 (5) |
| Q3 Language notice | Info notice with exact text | 5.4 (10), S6 |
| R3-5 Escape clears selection; visible copy-failure message | Selection model; inline error notice | 5.5, 5.1 |
| R3-5 Privacy wording true; self-hosted fonts | Fonts rule; privacy note; network check | 3.1, S1, 7.6 |
| R3-5 Honest accessibility statement | Section 7 preamble and checklist | 7 |
| R3-7 Judge-ready examples | Three example buttons | S1 |
| Q4 README screenshots | Screenshot standard | S8 |
| 7.3 Phones from 360px, collapsible original | Breakpoints, Show/Hide toggle | 4.4, S2 |
| 3.2 No visual redesign | Section 0, additive rule | 0 |

---

## 9. Do and don't

| Do | Don't |
|---|---|
| Use tokens by name, and Tailwind utilities that map to them | Type raw HEX, arbitrary Tailwind values or new font names |
| Set exact client quotes in Source Serif 4 | Set quotes in Inter, or product text in the serif |
| Show every status as icon + text + line style | Show status by color alone |
| Call a clash "Conflict" and a judgment call "Check this" | Call a "Check this" item a conflict, or say the client is wrong |
| Show both conflict quotes at equal weight | Pick or recommend a side |
| Use the literal "To be confirmed" with the dashed style | Fill unresolved fields with guesses, "TBD" or "N/A" |
| One Primary button per view | Two competing Primary buttons |
| Keep the original text exactly as pasted; escape it | Trim, fix or render it as HTML |
| Describe what is built, accurately | Mention dark mode, toasts, a privacy pill or a clipboard modal as shipped |
| Self-host fonts and icons | Load fonts or scripts from third-party CDNs |
| Add new tokens to this file first, with a contrast check | Introduce a color, size or shadow inside a component |

---

## 10. Change log

| Version | Date | Change |
|---|---|---|
| 1.0 | 10 Dec 2026 | Round 2 design system (replaced by this file) |
| 2.0 | 15 Dec 2026 | Round 3: Conflict status and quote pair, "Check this", four-count summary bar, project summary and conflict notes, language notice, example buttons, copy-failure message, Escape selection, Tailwind v4 tokens. Dark mode demoted to V2-1, toasts reserved for V2, privacy pill and fallback modal removed, limit corrected to 5,000, fonts self-hosted |

### Decisions that need the team's confirmation
1. **Conflict color:** violet (`#6A2BBF`) is the one new color family. Confirm before building the summary bar.
2. **Fonts:** Inter, Source Serif 4 and JetBrains Mono are assumed to match the current build (section 0.3). Check `index.html` and the CSS, then self-host.
3. **Keep-or-replace prompt:** specified as a modal. If the build uses an inline warning, restyle it to match 5.8 and keep the wording.
4. **Example texts:** the three samples in S1 come from the PRD's acceptance examples. Replace them if the team prefers other texts, but keep one per improvement.
5. **Dark mode:** build V2-1 only after the MVP is green, and update the write-up at that moment, not before.
