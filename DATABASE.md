# BriefReady: DATABASE.md

| | |
|---|---|
| Product | BriefReady |
| Team | Thehood (Suhrid Sinha, Abhay Singh, Tushar Sinha) |
| Sources of truth | `PRD_v3.md` (Final PRD v3, 15 Dec 2026), `ARCHITECTURE.md` v2.0 and `DESIGN.md`. IDs (R3-x, C1 to C3, N1 to N4, V2-x) refer to them. I read DESIGN.md v1.0 only; texts that depend on DESIGN.md v2.0 are marked *(verify)*. |
| Status | v1.0, design only. **Not part of the Round 3 build.** |
| Engine tested | PostgreSQL 16. Every migration, the seed and the integrity and access tests in section 9 were run. |

---

## 1. Read this first: the MVP has no database

PRD v3 (3.2, 7.3, 10) and ARCHITECTURE.md v2.0 (sections 1, 2, 5.6) are explicit: BriefReady is a static site, all processing happens in the browser, nothing is stored, and there are no accounts. ARCHITECTURE.md lists "Database: **None**" and says accounts, a shared workspace or saved history "need a database and are a different architecture phase".

So this file does **not** change the Round 3 plan, and nothing here should be built for submission. It answers the question "what would the database be?" so that the day the team chooses that phase (the "local-only saved history" and "team workspace" roadmap items), the design is already settled and already consistent with the rules that make BriefReady trustworthy.

If you show this to judges, say plainly: *the shipped product stores nothing; this is the designed data model for a later, opt-in phase.*

### 1.1 What the design is built to protect

| Product rule | How the database enforces it |
|---|---|
| Evidence only: every quote is an exact slice of the client's text | `finding_quote` has a trigger that rejects any quote that is not `substr(body, start, end)` of its source text (section 7) |
| Both quotes of a Conflict are verified (R3-1) | A Conflict needs exactly 2 quotes, each passing the same trigger, checked at commit |
| No silent assumptions: the brief and summary contain only Confirmed facts | `brief_field_source` and `summary_clause_source` only accept live Confirmed findings of the same run; an engine-written brief value or fact clause with no source fails at commit |
| A Conflict replaces its two Confirmed sources in the counts | `finding.superseded_by_id`, and the `v_run_counts` view excludes superseded rows |
| Evidence never changes after the engine wrote it | Update triggers on `source_text`, `engine_run`, `finding`, `finding_quote`, `finding_note` |
| One question per topic (M11) | Partial unique index on live questions |
| Privacy | Row-level security: a user can only ever read their own reviews (section 8). Plus the conditions in 1.2 |

### 1.2 Conditions before any of this is built

Storing client text on a server breaks the promise "your text never leaves your browser". The ARCHITECTURE.md rule for guarded AI applies here too: it needs a PRD decision, an explicit opt-in, a new privacy notice and a change to the S1 privacy wording. Minimum conditions:

1. Off by default; a visible "Save this review" choice per review, never automatic.
2. A delete button that really deletes (soft delete, then hard purge after 30 days; section 8.5).
3. No analytics or logging of `source_text.body`. Backups are encrypted and follow the same 30 day purge.
4. Hosted in a region the team can name in the privacy statement.

### 1.3 Two ways to host the same model

| Mode | Where | Fits | Access control |
|---|---|---|---|
| **A. Server database (this document's reference)** | Managed PostgreSQL (for example Supabase, which provides `auth.uid()`), behind a thin API or edge function | Accounts, sync across devices, team workspace | Row-level security (section 8) |
| **B. On-device only** | IndexedDB in the browser, no server | "Local-only saved history" (roadmap, was V2-5) | None needed: one user, one browser; keep the delete-all button |

Mode B uses the same shape: one object store per table that is not reference data, the same field names, `id` as key path, and the engine's own checks. Mode B would be the first feature to break the "no storage" line in ARCHITECTURE.md 2 ("localStorage, IndexedDB, cookies") and would need the same notices. The SQL below is written for Mode A.

---

## 2. Conventions

| Rule | Decision |
|---|---|
| Names | `snake_case`, singular table names (`review`, `finding`), join tables named `parent_child` |
| Keys | `uuid` primary keys with `gen_random_uuid()`. Join tables use a composite primary key. Reference tables use a readable text `code` |
| Timestamps | `created_at` and `updated_at` (`timestamptz`, default `now()`) **on every table**, including join and reference tables. `updated_at` is maintained by one trigger (`app.set_updated_at`) |
| Soft delete | `deleted_at timestamptz NULL` on `app_user`, `review`, `checklist_item`, `question` (section 8.4). Not used elsewhere, on purpose |
| Enumerations | `text` with a `CHECK` list, not Postgres `enum`, so adding a value is a one-line migration |
| Text limits | Every text column has a length `CHECK`. `source_text.body` is capped at 5,000 to match `MAX_INPUT_CHARS` in `config.ts` |
| Vocabulary | Same fixed words as the UI: `confirmed`, `unclear`, `missing`, `conflict`, `check`; tiers `ask_first`, `ask_next`, `can_wait`; checklist status `to_be_confirmed` |
| Foreign keys | Children `ON DELETE CASCADE` from their parent; reference data `ON DELETE RESTRICT`; optional links `SET NULL` |

### 2.1 Normalisation, and where it is deliberately relaxed

The schema is in third normal form: each fact lives once, many-to-many links are join tables, reference data is in its own table, and counts are **derived** (view `v_run_counts`), never stored, so they cannot disagree with the findings.

Deliberate exceptions:

- `finding.value`, `brief_field.value`, `checklist_item.body`, `question.body`, `project_summary.edited_text` are stored text copies. The first is the engine's normalised value (immutable evidence); the others are the user's **editable draft**. This is the same split as `result` and `draft` in ARCHITECTURE.md section 6, and it is what lets "Replace your edits" and a future change history work.
- `engine_run.dropped_count` is stored because dropped findings never become rows.
- `finding.stable_key` repeats information derivable from the quote offsets. It is kept so findings can be matched between runs (V2-2) without comparing text.

---

## 3. Tables

18 tables. Column, type, nullability, default, primary key and foreign key lists below are generated from the migrated database, so they match the SQL in section 10.

| Group | Tables |
|---|---|
| Reference | `decision`, `note` |
| Accounts | `app_user` |
| Input and runs | `review`, `source_text`, `engine_run` |
| Evidence | `finding`, `finding_quote`, `finding_note` |
| Editable drafts | `brief_field`, `brief_field_source`, `project_summary`, `summary_clause`, `summary_clause_source`, `checklist_item`, `question`, `question_finding`, `question_message` |

### 3.1 `decision`

Reference list of the standard decisions every project needs (deliverable, size, deadline...). Drives Missing findings, brief fields and question wording. Mirrors `engine/decisions.ts`.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `code` | text | no |  | PK |
| `label` | text | no |  |  |
| `why_it_matters` | text | no |  |  |
| `default_question` | text | no |  |  |
| `default_priority` | text | no |  |  |
| `sort_order` | smallint | no |  |  |
| `is_active` | boolean | no | `true` |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

Constraints:

- CHECK: `((code ~ '^[a-z][a-z_]*$'::text))`
- CHECK: `((default_priority = ANY (ARRAY['ask_first'::text, 'ask_next'::text, 'can_wait'::text])))`
- CHECK: `(((char_length(default_question) >= 1) AND (char_length(default_question) <= 300)))`
- CHECK: `(((char_length(label) >= 1) AND (char_length(label) <= 60)))`
- CHECK: `((sort_order >= 0))`
- CHECK: `(((char_length(why_it_matters) >= 1) AND (char_length(why_it_matters) <= 300)))`
- UNIQUE: `(label)`
- UNIQUE: `(sort_order)`

### 3.2 `note`

Reference list of the fixed note chips shown on findings (for example "budget range"). Texts must match DESIGN.md 5.3.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `code` | text | no |  | PK |
| `body` | text | no |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

Constraints:

- CHECK: `(((char_length(body) >= 1) AND (char_length(body) <= 200)))`
- CHECK: `((code ~ '^[a-z][a-z_]*$'::text))`

### 3.3 `app_user`

An account. Only exists in the saved-history phase; the MVP has no accounts.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `email` | text | no |  |  |
| `display_name` | text | yes |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |
| `deleted_at` | timestamp with time zone | yes |  |  |

Constraints:

- CHECK: `(((char_length(display_name) >= 1) AND (char_length(display_name) <= 80)))`
- CHECK: `(((email = lower(email)) AND (POSITION(('@'::text) IN (email)) > 1)))`
- UNIQUE (partial): `CREATE UNIQUE INDEX uq_app_user_email_live ON public.app_user USING btree (email) WHERE (deleted_at IS NULL)`

### 3.4 `review`

One saved request and everything derived from it. The unit a user opens, trashes and restores.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `owner_id` | uuid | no |  | FK -> app_user(id) ON DELETE CASCADE |
| `title` | text | no |  |  |
| `last_opened_at` | timestamp with time zone | yes |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |
| `deleted_at` | timestamp with time zone | yes |  |  |

Constraints:

- CHECK: `(((char_length(title) >= 1) AND (char_length(title) <= 120)))`

### 3.5 `source_text`

The client's words exactly as pasted (round 0), plus later client replies (V2-2). Immutable.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `review_id` | uuid | no |  | FK -> review(id) ON DELETE CASCADE |
| `round_no` | smallint | no |  |  |
| `kind` | text | no |  |  |
| `body` | text | no |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

Constraints:

- CHECK: `(((char_length(body) >= 1) AND (char_length(body) <= 5000)))`
- CHECK: `(((round_no = 0) = (kind = 'request'::text)))`
- CHECK: `((kind = ANY (ARRAY['request'::text, 'reply'::text])))`
- CHECK: `((round_no >= 0))`
- UNIQUE: `(review_id, round_no)`

### 3.6 `engine_run`

One execution of `review()` with the engine and rules versions that produced it. Immutable. A re-run adds a new row.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `review_id` | uuid | no |  | FK -> review(id) ON DELETE CASCADE |
| `rounds_included` | smallint | no | `0` |  |
| `engine_version` | text | no |  |  |
| `rules_version` | text | no |  |  |
| `max_input_chars` | integer | no | `5000` |  |
| `truncated_at` | integer | yes |  |  |
| `dropped_count` | integer | no | `0` |  |
| `language_notice` | boolean | no | `false` |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

Constraints:

- CHECK: `(((truncated_at IS NULL) OR ((truncated_at > 0) AND (truncated_at <= max_input_chars))))`
- CHECK: `((dropped_count >= 0))`
- CHECK: `(((char_length(engine_version) >= 1) AND (char_length(engine_version) <= 40)))`
- CHECK: `((max_input_chars > 0))`
- CHECK: `((rounds_included >= 0))`
- CHECK: `(((char_length(rules_version) >= 1) AND (char_length(rules_version) <= 40)))`

### 3.7 `finding`

One engine finding: Confirmed, Unclear, Missing, Conflict or Check this. Immutable evidence.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | no |  | FK -> engine_run(id) ON DELETE CASCADE |
| `stable_key` | text | no |  |  |
| `kind` | text | no |  |  |
| `decision_code` | text | yes |  | FK -> decision(code) ON DELETE RESTRICT |
| `extra_category` | text | yes |  |  |
| `reason` | text | yes |  |  |
| `title` | text | no |  |  |
| `value` | text | yes |  |  |
| `superseded_by_id` | uuid | yes |  | FK -> finding(id) ON DELETE SET NULL |
| `position` | smallint | no |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

Constraints:

- CHECK: `(((decision_code IS NULL) <> (extra_category IS NULL)))`
- CHECK: `(((kind <> 'missing'::text) OR (decision_code IS NOT NULL)))`
- CHECK: `(((reason IS NULL) OR (kind = 'unclear'::text)))`
- CHECK: `(((kind <> 'missing'::text) OR (value IS NULL)))`
- CHECK: `(((superseded_by_id IS NULL) OR ((kind = 'confirmed'::text) AND (superseded_by_id <> id))))`
- CHECK: `((extra_category = ANY (ARRAY['responsibility'::text, 'constraint'::text, 'exclusion'::text])))`
- CHECK: `((kind = ANY (ARRAY['confirmed'::text, 'unclear'::text, 'missing'::text, 'conflict'::text, 'check'::text])))`
- CHECK: `(("position" >= 0))`
- CHECK: `((reason = ANY (ARRAY['hedged'::text, 'vague_term'::text, 'negated'::text, 'number_unreadable'::text])))`
- CHECK: `(((char_length(stable_key) >= 1) AND (char_length(stable_key) <= 80)))`
- CHECK: `(((char_length(title) >= 1) AND (char_length(title) <= 120)))`
- CHECK: `(((char_length(value) >= 1) AND (char_length(value) <= 500)))`
- UNIQUE: `(run_id, "position")`
- UNIQUE: `(run_id, stable_key)`

### 3.8 `finding_quote`

The exact quote(s) behind a finding, with offsets into a source text. 0 rows for Missing, 1 for most, 2 for Conflict, Check this and shared-figure. Verified by the evidence guard trigger.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `finding_id` | uuid | no |  | PK FK -> finding(id) ON DELETE CASCADE |
| `quote_index` | smallint | no |  | PK |
| `source_text_id` | uuid | no |  | FK -> source_text(id) ON DELETE CASCADE |
| `start_offset` | integer | no |  |  |
| `end_offset` | integer | no |  |  |
| `quote_text` | text | no |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

Constraints:

- CHECK: `((end_offset > start_offset))`
- CHECK: `((char_length(quote_text) = (end_offset - start_offset)))`
- CHECK: `((quote_index = ANY (ARRAY[0, 1])))`
- CHECK: `((start_offset >= 0))`

### 3.9 `finding_note`

Join table: which fixed notes are attached to a finding (many-to-many with `note`).

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `finding_id` | uuid | no |  | PK FK -> finding(id) ON DELETE CASCADE |
| `note_code` | text | no |  | PK FK -> note(code) ON DELETE RESTRICT |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

### 3.10 `brief_field`

The editable draft brief, one row per field. `value` NULL means the literal text "To be confirmed".

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | no |  | FK -> engine_run(id) ON DELETE CASCADE |
| `decision_code` | text | yes |  | FK -> decision(code) ON DELETE RESTRICT |
| `custom_label` | text | yes |  |  |
| `value` | text | yes |  |  |
| `conflict_note` | text | yes |  |  |
| `is_edited` | boolean | no | `false` |  |
| `position` | smallint | no |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

Constraints:

- CHECK: `(((decision_code IS NULL) <> (custom_label IS NULL)))`
- CHECK: `(((conflict_note IS NULL) OR (value IS NULL)))`
- CHECK: `(((char_length(conflict_note) >= 1) AND (char_length(conflict_note) <= 500)))`
- CHECK: `(((char_length(custom_label) >= 1) AND (char_length(custom_label) <= 60)))`
- CHECK: `(("position" >= 0))`
- CHECK: `(((char_length(value) >= 1) AND (char_length(value) <= 2000)))`
- UNIQUE: `(run_id, decision_code)`
- UNIQUE: `(run_id, "position")`

### 3.11 `brief_field_source`

Join table: which Confirmed findings a brief value was built from (many-to-many).

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `brief_field_id` | uuid | no |  | PK FK -> brief_field(id) ON DELETE CASCADE |
| `finding_id` | uuid | no |  | PK FK -> finding(id) ON DELETE CASCADE |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

### 3.12 `project_summary`

Header row for the project summary paragraph (R3-2); holds the user's edited text if any.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `run_id` | uuid | no |  | PK FK -> engine_run(id) ON DELETE CASCADE |
| `edited_text` | text | yes |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

Constraints:

- CHECK: `(((char_length(edited_text) >= 1) AND (char_length(edited_text) <= 4000)))`

### 3.13 `summary_clause`

One template-generated clause of the summary. A `fact` clause must cite Confirmed findings; a `count` clause ("9 decisions still need confirming") cites none.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | no |  | FK -> project_summary(run_id) ON DELETE CASCADE |
| `clause_kind` | text | no |  |  |
| `body` | text | no |  |  |
| `position` | smallint | no |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

Constraints:

- CHECK: `(((char_length(body) >= 1) AND (char_length(body) <= 500)))`
- CHECK: `((clause_kind = ANY (ARRAY['fact'::text, 'count'::text])))`
- CHECK: `(("position" >= 0))`
- UNIQUE: `(run_id, "position")`

### 3.14 `summary_clause_source`

Join table: which Confirmed findings a summary clause traces to (traceability rule, PRD R3-2).

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `clause_id` | uuid | no |  | PK FK -> summary_clause(id) ON DELETE CASCADE |
| `finding_id` | uuid | no |  | PK FK -> finding(id) ON DELETE CASCADE |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

### 3.15 `checklist_item`

One row of the deliverables checklist (M10), editable, with soft delete for Remove and Undo.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | no |  | FK -> engine_run(id) ON DELETE CASCADE |
| `body` | text | no |  |  |
| `status` | text | no |  |  |
| `is_conflicting` | boolean | no | `false` |  |
| `source_finding_id` | uuid | yes |  | FK -> finding(id) ON DELETE SET NULL |
| `is_done` | boolean | no | `false` |  |
| `is_user_added` | boolean | no | `false` |  |
| `is_edited` | boolean | no | `false` |  |
| `position` | smallint | no |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |
| `deleted_at` | timestamp with time zone | yes |  |  |

Constraints:

- CHECK: `((char_length(body) <= 500))`
- CHECK: `(((NOT is_conflicting) OR (status = 'to_be_confirmed'::text)))`
- CHECK: `(((status = 'to_be_confirmed'::text) OR (source_finding_id IS NOT NULL) OR is_user_added OR is_edited))`
- CHECK: `(("position" >= 0))`
- CHECK: `((status = ANY (ARRAY['confirmed'::text, 'to_be_confirmed'::text])))`

### 3.16 `question`

One client question, editable, one live question per topic (M11). Soft deleted on Remove.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | no |  | FK -> engine_run(id) ON DELETE CASCADE |
| `decision_code` | text | no |  | FK -> decision(code) ON DELETE RESTRICT |
| `kind` | text | no | `'gap'::text` |  |
| `priority_tier` | text | no |  |  |
| `body` | text | no |  |  |
| `why_we_ask` | text | no |  |  |
| `is_selected` | boolean | no |  |  |
| `is_edited` | boolean | no | `false` |  |
| `position` | smallint | no |  |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |
| `deleted_at` | timestamp with time zone | yes |  |  |

Constraints:

- CHECK: `(((char_length(body) >= 1) AND (char_length(body) <= 500)))`
- CHECK: `((kind = ANY (ARRAY['gap'::text, 'choice'::text, 'number'::text])))`
- CHECK: `(("position" >= 0))`
- CHECK: `((priority_tier = ANY (ARRAY['ask_first'::text, 'ask_next'::text, 'can_wait'::text])))`
- CHECK: `(((char_length(why_we_ask) >= 1) AND (char_length(why_we_ask) <= 300)))`
- UNIQUE (partial): `CREATE UNIQUE INDEX uq_question_one_per_topic ON public.question USING btree (run_id, decision_code) WHERE (deleted_at IS NULL)`

### 3.17 `question_finding`

Join table: which findings raised a question (many-to-many).

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `question_id` | uuid | no |  | PK FK -> question(id) ON DELETE CASCADE |
| `finding_id` | uuid | no |  | PK FK -> finding(id) ON DELETE CASCADE |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

### 3.18 `question_message`

The editable greeting line above the copied question list. One row per run.

| Column | Type | Null | Default | Key / reference |
|---|---|---|---|---|
| `run_id` | uuid | no |  | PK FK -> engine_run(id) ON DELETE CASCADE |
| `greeting` | text | no | `'Hi, a few questions before I start:'::text` |  |
| `is_edited` | boolean | no | `false` |  |
| `created_at` | timestamp with time zone | no | `now()` |  |
| `updated_at` | timestamp with time zone | no | `now()` |  |

Constraints:

- CHECK: `((char_length(greeting) <= 500))`


---

## 4. Relationships

| Relationship | Type | Explained |
|---|---|---|
| `app_user` to `review` | one-to-many | A user owns many reviews; a review has exactly one owner. |
| `review` to `source_text` | one-to-many | Round 0 is the pasted request; each client reply (V2-2) adds a round. `(review_id, round_no)` is unique. |
| `review` to `engine_run` | one-to-many | Every Review press creates a run. Old runs stay as history; `v_latest_run` picks the newest. |
| `engine_run` to `finding` | one-to-many | A run produces all its findings. Findings never move between runs. |
| `finding` to `finding_quote` | one-to-many (0 to 2) | Missing has none, Confirmed one, Unclear one or two, Conflict and Check this exactly two. The second quote is `quote_index = 1`. |
| `source_text` to `finding_quote` | one-to-many | A quote points at the text it was cut from, with start and end offsets. |
| `finding` to `note` | **many-to-many** via `finding_note` | A finding can carry several fixed notes; a note is reused by many findings. |
| `finding` to `finding` (conflict) | one-to-many, self-reference | A Conflict is replaced from two Confirmed findings: each of those has `superseded_by_id` pointing at the Conflict. Exactly 2 per Conflict, enforced at commit. |
| `decision` to `finding`, `brief_field`, `question` | one-to-many | The standard topic each row belongs to. Retired topics stay (`is_active = false`). |
| `engine_run` to `brief_field` | one-to-many | One brief field per decision per run (`UNIQUE (run_id, decision_code)`), plus optional custom labels. |
| `brief_field` to `finding` | **many-to-many** via `brief_field_source` | "Features: Contact form and gallery" cites two Confirmed findings; one finding could feed more than one field. |
| `engine_run` to `project_summary` | one-to-one | The summary paragraph header for the run. |
| `project_summary` to `summary_clause` | one-to-many | The paragraph is an ordered list of clauses. |
| `summary_clause` to `finding` | **many-to-many** via `summary_clause_source` | Traceability: each fact clause cites one or more Confirmed findings. |
| `engine_run` to `checklist_item` | one-to-many | Rows come from findings or are added by the user. |
| `checklist_item` to `finding` | many-to-one, optional | `source_finding_id` is `NULL` for rows the user added. |
| `engine_run` to `question` | one-to-many | At most one live question per topic. |
| `question` to `finding` | **many-to-many** via `question_finding` | A question can rest on several findings (for example a scope conflict and a hedged page count), and a finding can raise more than one question. |
| `engine_run` to `question_message` | one-to-one | The editable greeting above the questions. |

Why the engine tables hang off `engine_run` and not directly off `review`: a re-run must not overwrite earlier evidence, and an edited draft belongs to the run it was edited from.

---

## 5. ER diagram

```mermaid
erDiagram
    app_user ||--o{ review : owns
    review ||--o{ source_text : "has rounds"
    review ||--o{ engine_run : "reviewed by"
    engine_run ||--o{ finding : produces
    source_text ||--o{ finding_quote : "quoted from"
    finding ||--o{ finding_quote : "evidence (0 to 2)"
    finding ||--o{ finding_note : has
    note ||--o{ finding_note : labels
    finding ||--o{ finding : "conflict replaces 2"
    decision ||--o{ finding : "topic"
    decision ||--o{ brief_field : "topic"
    decision ||--o{ question : "topic"
    engine_run ||--o{ brief_field : drafts
    brief_field ||--o{ brief_field_source : cites
    finding ||--o{ brief_field_source : "cited by"
    engine_run ||--o| project_summary : summarises
    project_summary ||--o{ summary_clause : "made of"
    summary_clause ||--o{ summary_clause_source : cites
    finding ||--o{ summary_clause_source : "cited by"
    engine_run ||--o{ checklist_item : lists
    finding |o--o{ checklist_item : "source of"
    engine_run ||--o{ question : asks
    question ||--o{ question_finding : "rests on"
    finding ||--o{ question_finding : "raises"
    engine_run ||--o| question_message : "greeting for"

    app_user {
        uuid id PK
        text email "unique while live"
        text display_name
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at "soft delete"
    }
    review {
        uuid id PK
        uuid owner_id FK
        text title
        timestamptz last_opened_at
        timestamptz deleted_at "soft delete"
    }
    source_text {
        uuid id PK
        uuid review_id FK
        smallint round_no "0 = request"
        text kind "request or reply"
        text body "immutable"
    }
    engine_run {
        uuid id PK
        uuid review_id FK
        text engine_version
        text rules_version
        integer truncated_at
        integer dropped_count
        boolean language_notice
    }
    decision {
        text code PK
        text label
        text default_priority
        smallint sort_order
    }
    note {
        text code PK
        text body
    }
    finding {
        uuid id PK
        uuid run_id FK
        text kind "confirmed unclear missing conflict check"
        text decision_code FK
        text extra_category
        text reason
        text value
        uuid superseded_by_id FK "self reference"
    }
    finding_quote {
        uuid finding_id PK
        smallint quote_index PK
        uuid source_text_id FK
        integer start_offset
        integer end_offset
        text quote_text "exact slice"
    }
    finding_note {
        uuid finding_id PK
        text note_code PK
    }
    brief_field {
        uuid id PK
        uuid run_id FK
        text decision_code FK
        text value "null = To be confirmed"
        text conflict_note
        boolean is_edited
    }
    brief_field_source {
        uuid brief_field_id PK
        uuid finding_id PK
    }
    project_summary {
        uuid run_id PK
        text edited_text
    }
    summary_clause {
        uuid id PK
        uuid run_id FK
        text clause_kind "fact or count"
        text body
    }
    summary_clause_source {
        uuid clause_id PK
        uuid finding_id PK
    }
    checklist_item {
        uuid id PK
        uuid run_id FK
        text status
        boolean is_conflicting
        uuid source_finding_id FK
        timestamptz deleted_at "soft delete"
    }
    question {
        uuid id PK
        uuid run_id FK
        text decision_code FK
        text kind "gap choice number"
        text priority_tier
        boolean is_selected
        timestamptz deleted_at "soft delete"
    }
    question_finding {
        uuid question_id PK
        uuid finding_id PK
    }
    question_message {
        uuid run_id PK
        text greeting
    }
```

Reading it: `||--o{` is one-to-many, `||--o|` is one-to-one, `|o--o{` is optional one-to-many. The four join tables (`finding_note`, `brief_field_source`, `summary_clause_source`, `question_finding`) are the many-to-many links. Columns shown are the keys and the ones that carry rules; section 3 has every column.

---

## 6. Indexes

Primary keys and `UNIQUE` constraints already create indexes (for example `(run_id, position)` on `finding`, `brief_field` and `summary_clause`, and `(run_id, decision_code)` on `brief_field`). The ones below are added in migration 0009 for the queries the screens actually run.

| Index | Serves |
|---|---|
| `idx_review_owner_recent (owner_id, updated_at DESC) WHERE deleted_at IS NULL` | Saved-reviews list, newest first |
| `idx_review_trash (deleted_at) WHERE deleted_at IS NOT NULL` | Trash view and the 30 day purge |
| `idx_engine_run_latest (review_id, created_at DESC)` | Open a review at its latest run (`v_latest_run`) |
| `idx_source_text_review (review_id, round_no)` | Load the original text and replies in order |
| `idx_finding_run_kind (run_id, kind, position)` | Findings tab: Conflict, Confirmed, Unclear, Missing groups in order of appearance |
| `idx_finding_decision (decision_code)` | Join back to the topic text ("why it matters") |
| `idx_finding_stable_key (stable_key)` | V2-2: match findings between two runs |
| `idx_finding_superseded_by (superseded_by_id) WHERE NOT NULL` | Conflict card: fetch its two source findings |
| `idx_finding_quote_source (source_text_id, start_offset)` | Original panel: all highlights for a text in order |
| `idx_brief_field_source_finding`, `idx_summary_clause_source_finding`, `idx_question_finding_finding` | Reverse lookups: "what depends on this finding?" and fast cascade deletes |
| `idx_checklist_run (run_id, position) WHERE deleted_at IS NULL` | Checklist tab, live rows |
| `idx_checklist_source (source_finding_id) WHERE NOT NULL` | Reverse lookup and `SET NULL` on delete |
| `idx_question_run_tier (run_id, priority_tier, position) WHERE deleted_at IS NULL` | Questions tab: Ask first, Ask next, Can wait |
| `uq_question_one_per_topic (run_id, decision_code) WHERE deleted_at IS NULL` | Rule M11, and replaces the gap question with the Conflict choice question |
| `uq_app_user_email_live (email) WHERE deleted_at IS NULL` | Login lookup; a deleted account frees its email |

Typical queries (all use the indexes above):

```sql
-- Summary bar for a run: confirmed / unclear / missing / conflict / quotes verified
SELECT * FROM v_run_counts WHERE run_id = $1;

-- Findings tab, with quotes
SELECT f.*, q.quote_index, q.start_offset, q.end_offset, q.quote_text
  FROM finding f LEFT JOIN finding_quote q ON q.finding_id = f.id
 WHERE f.run_id = $1 AND f.superseded_by_id IS NULL
 ORDER BY CASE f.kind WHEN 'conflict' THEN 0 WHEN 'confirmed' THEN 1 WHEN 'unclear' THEN 2
                      WHEN 'check' THEN 2 ELSE 3 END, f.position, q.quote_index;

-- Questions tab
SELECT * FROM question WHERE run_id = $1 AND deleted_at IS NULL
 ORDER BY CASE priority_tier WHEN 'ask_first' THEN 0 WHEN 'ask_next' THEN 1 ELSE 2 END, position;

-- Saved reviews list
SELECT id, title, updated_at FROM review WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT 50;
```

Row counts stay tiny (a review has tens of findings), so there are no partitions or extra indexes. Add one only after `EXPLAIN` shows a need.

---

## 7. Integrity rules in the database

CHECK constraints cover single-row rules. Rules that look at other rows are triggers (migration 0007). The ones marked *deferred* run at `COMMIT`, so the API can insert a run, its findings, quotes and outputs in one transaction in any order.

| Rule | Mechanism |
|---|---|
| Quote is an exact slice of its source text, and the text belongs to the same review as the run | `BEFORE INSERT` trigger `guard_finding_quote` (the database twin of the engine's evidence guard) |
| Finding shape: Missing 0 quotes, Confirmed 1, Unclear 1 to 2, Conflict and Check this 2; indexes 0 and 1 | *Deferred* constraint triggers on `finding` and `finding_quote` |
| A Conflict replaces exactly 2 Confirmed findings of the same run; only a Conflict can replace a finding | Same deferred check, plus a `CHECK` that only `confirmed` rows may be superseded |
| Brief and summary cite only live (not superseded) Confirmed findings of their own run | `BEFORE INSERT` trigger `guard_confirmed_source` |
| An engine-written brief value or fact clause has at least one source; a user-typed value (`is_edited`) does not | *Deferred* trigger on insert and update |
| `question_finding` and `checklist_item.source_finding_id` stay inside one run | `BEFORE INSERT` trigger `guard_same_run` |
| Evidence tables cannot be updated | `forbid_update` triggers on five tables. Edits go to the draft tables |
| A conflicted brief field has no value | `CHECK (conflict_note IS NULL OR value IS NULL)` |
| A Conflicted checklist row is never "confirmed" | `CHECK (NOT is_conflicting OR status = 'to_be_confirmed')` |

**Known limits** (also see section 12):

1. **Offsets.** The browser engine counts UTF-16 code units; Postgres counts characters. They agree for all text in the Basic Multilingual Plane, which includes English, Hindi and other common scripts. They differ for emoji and other astral characters. In that case the guard **rejects** the quote, which is the safe direction, but the API should convert offsets before saving.
2. Deleting a `brief_field_source` row does not re-run the "has a source" check. The API should delete and re-save a field in one transaction.
3. Counts are a view, so they are always right, but they are computed on read. That is fine at this size.

---

## 8. Row-level security and access rules

PostgreSQL supports row-level security (RLS), so it is used. (SQLite and IndexedDB, Mode B, do not have it and do not need it.)

### 8.1 Roles

| Role | Used by | Can do |
|---|---|---|
| `authenticated` | The API on behalf of a signed-in user | What the policies and grants below allow, only on that user's own rows |
| `service_role` / table owner | Migrations, the retention job, support in an emergency | Bypasses RLS. Never exposed to the browser. Never in a `VITE_` variable (ARCHITECTURE.md 9) |
| anonymous | Not granted anything | Sees nothing. There is no anonymous data in this design |

The API sets the caller once per transaction: `SELECT set_config('app.current_user_id', '<uuid>', true);`. On Supabase, `app.current_user_id()` becomes `auth.uid()`.

### 8.2 Policies (migration 0011)

RLS is enabled on **all 18 tables**.

| Table | Policy | Rule |
|---|---|---|
| `decision`, `note` | `*_read` (SELECT) | Any signed-in user can read. No write policy, so nobody can write through the API |
| `app_user` | `app_user_self` | Only your own row: `id = current_user_id()` |
| `review` | `review_owner` | `owner_id = current_user_id()`. Trashed rows stay visible to the owner so Trash and Restore work; list queries filter `deleted_at IS NULL` |
| `source_text`, `engine_run` | `*_owner` | Allowed only if you own the parent review (`app.owns_review`) |
| `finding`, `brief_field`, `project_summary`, `summary_clause`, `checklist_item`, `question`, `question_message` | `*_owner` | Allowed only if you own the run's review (`app.owns_run`) |
| `finding_quote`, `finding_note` | `*_owner` | Via `app.owns_finding` |
| `brief_field_source`, `summary_clause_source`, `question_finding` | `*_owner` | Via `app.owns_brief_field`, `app.owns_clause`, `app.owns_question` |

The ownership helpers are `SECURITY DEFINER` with a fixed `search_path`, so a policy on a child table can check the parent without granting the user rights on it. Views use `security_invoker = true`, so they obey the caller's RLS instead of bypassing it.

### 8.3 Privileges on top of RLS (least privilege)

| Tables | `authenticated` may |
|---|---|
| `decision`, `note` | SELECT |
| `app_user`, `review` | SELECT, INSERT, UPDATE (no DELETE: delete means set `deleted_at`) |
| `source_text`, `engine_run`, `finding`, `finding_quote`, `finding_note` | SELECT, INSERT (immutable evidence) |
| `brief_field`, `project_summary`, `summary_clause`, `checklist_item`, `question`, `question_message` | SELECT, INSERT, UPDATE |
| `brief_field_source`, `summary_clause_source`, `question_finding` | SELECT, INSERT, DELETE |

### 8.4 Soft delete

| Table | Why | Behaviour |
|---|---|---|
| `review` | Users delete by mistake; the privacy rule needs a real purge later | `deleted_at` set. Hidden from lists. Restore = set it back to `NULL` |
| `checklist_item` | DESIGN.md S4: Remove shows an Undo for 8 seconds | `deleted_at` set; Undo clears it |
| `question` | DESIGN.md S5: Remove, one question per topic | Same; the unique index ignores deleted rows, so a topic can be asked again |
| `app_user` | Account deletion | `deleted_at` set; email freed by the partial unique index |

Not soft deleted, on purpose: evidence tables (they are immutable and go only when their review is purged), join tables (links are just removed) and reference data (`is_active`).

### 8.5 Purge (the real delete)

`app.purge_deleted(interval '30 days')` is `SECURITY DEFINER`, revoked from `PUBLIC`, and meant to be run daily by the service role. It hard-deletes reviews (cascading to every child row) and accounts whose `deleted_at` is older than the retention period. This is what makes the privacy page's "delete means delete" true. Backups must age out on the same schedule.

### 8.6 What RLS does not protect

- The service role and the table owner bypass RLS. Treat those credentials as the crown jewels.
- RLS does not hide data from someone with database or backup access. Encrypt at rest and keep the backup window equal to the retention period.
- Reference tables are readable by every signed-in user by design; they contain no client data.

---

## 9. Test evidence

Run against PostgreSQL 16 on 15 Dec 2026. Migrations 0001 to 0012 and the dev seed applied from an empty database with `ON_ERROR_STOP`, then:

| # | Check | Result |
|---|---|---|
| 1 | `v_run_counts` on the seed review | confirmed 1, unclear 0, missing 9, conflict 1, quotes verified 5 (matches PRD Flow B: the two page counts no longer count as Confirmed) |
| 2 | Insert a quote that is not in the text (`6 page`) | Rejected by the evidence guard |
| 3 | Confirmed finding with no quote, committed | Rejected at commit |
| 4 | Missing finding that has a quote | Rejected at commit |
| 5 | Update `finding` and `source_text` | Both rejected as immutable |
| 6 | Set a brief value with no source, then insert one directly | Both rejected. Setting `is_edited = true` with the same value is accepted (found and fixed during testing: the first version only checked inserts) |
| 7 | Brief cites a finding that a Conflict replaced | Rejected |
| 8 | Second live question for the same topic | Rejected by the unique index |
| 9 | `updated_at` after an update | Moves forward |
| 10 | RLS: Asha sees her 1 review, 13 findings, 11 decisions; Rohan sees 0 reviews, 0 findings, 0 quotes, 0 count rows; no user set sees 0 | Pass |
| 11 | Rohan inserts into Asha's review; updates all reviews | Insert rejected by policy; update touches 0 rows |
| 12 | A user deletes a review or edits a reference row | Permission denied |
| 13 | Soft delete then `purge_deleted()` | Review hidden from `v_latest_run`, then removed with all its findings and questions (0 left) |

Not tested here: performance (not needed at this size), the Supabase `auth.uid()` variant, and any API code. The test script is not included in this file; re-create it from the table if you want it in CI.

---

## 10. Migration order

Apply in this order; each file depends only on earlier ones. Tool-agnostic plain SQL (works with dbmate, Flyway, Supabase migrations or `psql -f`). Keep them in `db/migrations/`. In production, record applied versions in the tool's own table.

| # | File | Creates | Depends on |
|---|---|---|---|
| 0001 | `0001_helpers` | schema `app`, `set_updated_at()`, `current_user_id()` | none |
| 0002 | `0002_reference_tables` | `decision`, `note` | 0001 |
| 0003 | `0003_app_user` | `app_user` | 0001 |
| 0004 | `0004_review_and_source_text` | `review`, `source_text`, `engine_run` | 0003 |
| 0005 | `0005_findings_and_evidence` | `finding`, `finding_quote`, `finding_note` | 0002, 0004 |
| 0006 | `0006_derived_outputs` | brief, summary, checklist and question tables | 0002, 0005 |
| 0007 | `0007_integrity_triggers` | evidence guard, immutability, shape and source rules | 0006 |
| 0008 | `0008_updated_at_triggers` | `updated_at` trigger on all 18 tables | 0006 |
| 0009 | `0009_indexes` | the indexes in section 6 | 0006 |
| 0010 | `0010_views` | `v_run_counts`, `v_latest_run` | 0006 |
| 0011 | `0011_row_level_security` | helpers, RLS, policies, grants, `purge_deleted` | 0006, 0010 |
| 0012 | `0012_seed_reference` | 11 decisions, 5 notes | 0002 |

Rollback: each migration is reversible by dropping what it created in reverse order (tables with `CASCADE`, then schema `app`). Because there are no users before launch, rolling back is only ever done on an empty database; once real reviews exist, prefer a forward fix.

Adding things later:

| Change | Migration |
|---|---|
| New decision topic (project-type packs, V2-3) | `INSERT INTO decision` only; no schema change |
| New finding kind or reason | Replace the `CHECK` list; update `check_finding` |
| Raise the input limit to 8,000 (V2-6) | Change `source_text.body` check and `engine_run.max_input_chars` default together with `config.ts` |
| Team workspace | Add `workspace` and `workspace_member`, change `review.owner_id` ownership rules and the `owns_*` helpers. A new phase, as ARCHITECTURE.md says |

---

## 11. Sample seed data

Reference data (11 decisions, 5 notes) ships in migration 0012 and is production data. The development seed below is **not** for production. It loads PRD Flow B: the request "I need a 5 page website. Actually make it 12 pages." for a user, Asha, plus a second user, Rohan, to test access rules. Run it after all migrations.

What it produces, and why:

- 1 review, 1 source text, 1 engine run.
- 13 findings: 1 Confirmed (website), 2 Confirmed page counts that are marked as replaced, 1 Conflict (the two quotes `5 page` and `12 pages`, with the "later statement may be a correction" note), and 9 Missing.
- Brief: 11 fields. Only Deliverable has a value, built from the website finding. Size and scope has no value and carries the note "Client gave conflicting details: 5 page and 12 pages".
- Summary: one fact clause that cites a Confirmed finding, and two count clauses that cite none.
- Checklist: "Website", and "To be confirmed: Size and scope (conflicting)".
- Questions: one choice question for the conflict (Ask first), and one generic question per other missing topic. There is no generic scope question, because the choice question replaced it.

```sql
-- Development seed: Flow B from PRD v3 ("5 page website. Actually make it 12 pages.").
-- One transaction: deferred constraints are checked at COMMIT.
BEGIN;

INSERT INTO app_user (id, email, display_name) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'asha@example.com', 'Asha'),
  ('00000000-0000-4000-8000-0000000000a2', 'rohan@example.com', 'Rohan');

INSERT INTO review (id, owner_id, title) VALUES
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 'Website with changing page count');

INSERT INTO source_text (id, review_id, round_no, kind, body) VALUES
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b1', 0, 'request',
   'I need a 5 page website. Actually make it 12 pages.');

INSERT INTO engine_run (id, review_id, rounds_included, engine_version, rules_version) VALUES
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000b1', 0, '2.0.0', '2026-12-15');

-- Findings: 1 Conflict, 1 Confirmed (the two Confirmed page counts it replaced stay as rows), 9 Missing
INSERT INTO finding (id, run_id, stable_key, kind, decision_code, extra_category, reason, title, value, superseded_by_id, position) VALUES
  ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000d1', 'deliverable:16-23', 'confirmed', 'deliverable', NULL, NULL, 'Deliverable',     'Website', NULL, 0),
  ('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000d1', 'size_scope:9-15',   'confirmed', 'size_scope',  NULL, NULL, 'Number of pages', '5 pages', '00000000-0000-4000-8000-0000000000e4', 1),
  ('00000000-0000-4000-8000-0000000000e3', '00000000-0000-4000-8000-0000000000d1', 'size_scope:42-50',  'confirmed', 'size_scope',  NULL, NULL, 'Number of pages', '12 pages','00000000-0000-4000-8000-0000000000e4', 2),
  ('00000000-0000-4000-8000-0000000000e4', '00000000-0000-4000-8000-0000000000d1', 'conflict:size_scope','conflict', 'size_scope',  NULL, NULL, 'Number of pages', NULL, NULL, 3);

INSERT INTO finding (run_id, stable_key, kind, decision_code, title, position)
SELECT '00000000-0000-4000-8000-0000000000d1', 'missing:' || d.code, 'missing', d.code, d.label, 3 + row_number() OVER (ORDER BY d.sort_order)
  FROM decision d WHERE d.code NOT IN ('deliverable', 'size_scope');

-- Quotes: every one is verified against source_text by the evidence-guard trigger
INSERT INTO finding_quote (finding_id, quote_index, source_text_id, start_offset, end_offset, quote_text) VALUES
  ('00000000-0000-4000-8000-0000000000e1', 0, '00000000-0000-4000-8000-0000000000c1', 16, 23, 'website'),
  ('00000000-0000-4000-8000-0000000000e2', 0, '00000000-0000-4000-8000-0000000000c1',  9, 15, '5 page'),
  ('00000000-0000-4000-8000-0000000000e3', 0, '00000000-0000-4000-8000-0000000000c1', 42, 50, '12 pages'),
  ('00000000-0000-4000-8000-0000000000e4', 0, '00000000-0000-4000-8000-0000000000c1',  9, 15, '5 page'),
  ('00000000-0000-4000-8000-0000000000e4', 1, '00000000-0000-4000-8000-0000000000c1', 42, 50, '12 pages');

INSERT INTO finding_note (finding_id, note_code) VALUES
  ('00000000-0000-4000-8000-0000000000e4', 'later_may_be_correction');

-- Brief: values only where Confirmed; the conflicted field is To be confirmed plus a note
INSERT INTO brief_field (id, run_id, decision_code, value, conflict_note, position)
SELECT gen_random_uuid(), '00000000-0000-4000-8000-0000000000d1', d.code,
       CASE d.code WHEN 'deliverable' THEN 'Website' END,
       CASE d.code WHEN 'size_scope' THEN 'Client gave conflicting details: 5 page and 12 pages' END,
       d.sort_order
  FROM decision d;
INSERT INTO brief_field_source (brief_field_id, finding_id)
SELECT b.id, '00000000-0000-4000-8000-0000000000e1' FROM brief_field b
 WHERE b.run_id = '00000000-0000-4000-8000-0000000000d1' AND b.decision_code = 'deliverable';

-- Summary: facts cite Confirmed findings; count clauses cite nothing
INSERT INTO project_summary (run_id) VALUES ('00000000-0000-4000-8000-0000000000d1');
INSERT INTO summary_clause (id, run_id, clause_kind, body, position) VALUES
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000d1', 'fact',  'Confirmed so far: deliverable, website.', 0),
  ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000d1', 'count', '9 decisions still need confirming.', 1),
  ('00000000-0000-4000-8000-0000000000f3', '00000000-0000-4000-8000-0000000000d1', 'count', '1 conflicting detail needs a decision.', 2);
INSERT INTO summary_clause_source (clause_id, finding_id) VALUES
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000e1');

-- Checklist
INSERT INTO checklist_item (run_id, body, status, is_conflicting, source_finding_id, position) VALUES
  ('00000000-0000-4000-8000-0000000000d1', 'Website', 'confirmed', false, '00000000-0000-4000-8000-0000000000e1', 0),
  ('00000000-0000-4000-8000-0000000000d1', 'To be confirmed: Size and scope (conflicting)', 'to_be_confirmed', true, '00000000-0000-4000-8000-0000000000e4', 1);

-- Questions: one per topic; the Conflict's choice question replaces the generic scope gap
INSERT INTO question (id, run_id, decision_code, kind, priority_tier, body, why_we_ask, is_selected, position) VALUES
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-0000000000d1', 'size_scope', 'choice', 'ask_first',
   'You wrote "5 page" and also "12 pages". Which one should we go with?', 'Two different page counts were given.', true, 0);
INSERT INTO question (run_id, decision_code, kind, priority_tier, body, why_we_ask, is_selected, position)
SELECT '00000000-0000-4000-8000-0000000000d1', d.code, 'gap', d.default_priority, d.default_question,
       'The request does not settle this.', d.default_priority <> 'can_wait', row_number() OVER (ORDER BY d.sort_order)
  FROM decision d WHERE d.code NOT IN ('deliverable', 'size_scope');

INSERT INTO question_finding (question_id, finding_id) VALUES
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-0000000000e4');
INSERT INTO question_finding (question_id, finding_id)
SELECT q.id, f.id FROM question q JOIN finding f ON f.run_id = q.run_id AND f.kind = 'missing' AND f.decision_code = q.decision_code;

INSERT INTO question_message (run_id) VALUES ('00000000-0000-4000-8000-0000000000d1');
COMMIT;
```

Offsets are 0-based: `5 page` is characters 9 to 15, `12 pages` is 42 to 50, `website` is 16 to 23. The evidence guard checks them on insert, so a wrong offset fails the seed.

---

## 12. Decisions that need the team's confirmation

1. **Whether this phase is built at all.** It contradicts "stores nothing" and needs a PRD decision and new privacy wording (section 1.2). Recommendation: not before submission.
2. **Server (Mode A) or on-device (Mode B).** Mode B keeps the privacy promise closest to today's; Mode A is needed for accounts and teams.
3. **The decision list.** The 11 topics are the Round 2 list. PRD v3 mentions "four extra decision categories" added during the build; copy the real list from `engine/decisions.ts` into migration 0012 *(verify)*.
4. **Note texts.** The 5 notes use the wording in the PRD; check them against DESIGN.md 5.3 in v2.0 *(verify)*.
5. **Offsets.** Convert UTF-16 offsets to characters in the API, or store UTF-16 offsets and compare in application code only.
6. **Retention period.** 30 days is a placeholder. The privacy statement must say the real number.

---

## 13. Appendix: full migration SQL

The files below are the exact SQL that was tested. Concatenated in order they equal `db/migrations/0001` to `0012`.

### `db/migrations/0001_helpers.sql`

```sql
CREATE SCHEMA IF NOT EXISTS app;

-- Keeps updated_at honest on every mutable table (attached in 0008).
CREATE FUNCTION app.set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at THEN
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;

-- Who is calling. The API layer sets it once per transaction:
--   SELECT set_config('app.current_user_id', '<uuid>', true);
-- On Supabase, replace the body with: SELECT auth.uid();
CREATE FUNCTION app.current_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.current_user_id', true), '')::uuid
$$;
```

### `db/migrations/0002_reference_tables.sql`

```sql
-- Reference data: shipped with the app, mirrors engine/decisions.ts and the fixed note texts.
-- Retired rows are switched off with is_active, never deleted (old findings still point at them).
CREATE TABLE decision (
  code              text        PRIMARY KEY CHECK (code ~ '^[a-z][a-z_]*$'),
  label             text        NOT NULL UNIQUE CHECK (char_length(label) BETWEEN 1 AND 60),
  why_it_matters    text        NOT NULL CHECK (char_length(why_it_matters) BETWEEN 1 AND 300),
  default_question  text        NOT NULL CHECK (char_length(default_question) BETWEEN 1 AND 300),
  default_priority  text        NOT NULL CHECK (default_priority IN ('ask_first', 'ask_next', 'can_wait')),
  sort_order        smallint    NOT NULL UNIQUE CHECK (sort_order >= 0),
  is_active         boolean     NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE note (
  code        text        PRIMARY KEY CHECK (code ~ '^[a-z][a-z_]*$'),
  body        text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 200),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
```

### `db/migrations/0003_app_user.sql`

```sql
CREATE TABLE app_user (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text        NOT NULL CHECK (email = lower(email) AND position('@' IN email) > 1),
  display_name  text        CHECK (char_length(display_name) BETWEEN 1 AND 80),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);
-- a deleted account frees its email address
CREATE UNIQUE INDEX uq_app_user_email_live ON app_user (email) WHERE deleted_at IS NULL;
```

### `db/migrations/0004_review_and_source_text.sql`

```sql
CREATE TABLE review (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        uuid        NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
  title           text        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  last_opened_at  timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz
);

-- The client's words, exactly as pasted. Round 0 is the request; later rounds are client replies (V2-2).
CREATE TABLE source_text (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id   uuid        NOT NULL REFERENCES review (id) ON DELETE CASCADE,
  round_no    smallint    NOT NULL CHECK (round_no >= 0),
  kind        text        NOT NULL CHECK (kind IN ('request', 'reply')),
  body        text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),  -- config.MAX_INPUT_CHARS
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (review_id, round_no),
  CHECK ((round_no = 0) = (kind = 'request'))
);

-- One execution of review(). Re-running creates a new run; old runs are kept as history.
CREATE TABLE engine_run (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id         uuid        NOT NULL REFERENCES review (id) ON DELETE CASCADE,
  rounds_included   smallint    NOT NULL DEFAULT 0 CHECK (rounds_included >= 0),
  engine_version    text        NOT NULL CHECK (char_length(engine_version) BETWEEN 1 AND 40),
  rules_version     text        NOT NULL CHECK (char_length(rules_version) BETWEEN 1 AND 40),
  max_input_chars   integer     NOT NULL DEFAULT 5000 CHECK (max_input_chars > 0),
  truncated_at      integer     CHECK (truncated_at IS NULL OR (truncated_at > 0 AND truncated_at <= max_input_chars)),
  dropped_count     integer     NOT NULL DEFAULT 0 CHECK (dropped_count >= 0),
  language_notice   boolean     NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
```

### `db/migrations/0005_findings_and_evidence.sql`

```sql
CREATE TABLE finding (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id             uuid        NOT NULL REFERENCES engine_run (id) ON DELETE CASCADE,
  stable_key         text        NOT NULL CHECK (char_length(stable_key) BETWEEN 1 AND 80),
  kind               text        NOT NULL CHECK (kind IN ('confirmed', 'unclear', 'missing', 'conflict', 'check')),
  decision_code      text        REFERENCES decision (code) ON DELETE RESTRICT,
  extra_category     text        CHECK (extra_category IN ('responsibility', 'constraint', 'exclusion')),
  reason             text        CHECK (reason IN ('hedged', 'vague_term', 'negated', 'number_unreadable')),
  title              text        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  value              text        CHECK (char_length(value) BETWEEN 1 AND 500),   -- normalised, feeds the brief
  superseded_by_id   uuid        REFERENCES finding (id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED,
  position           smallint    NOT NULL CHECK (position >= 0),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, stable_key),
  UNIQUE (run_id, position),
  -- exactly one topic: a standard decision or an extra category
  CHECK ((decision_code IS NULL) <> (extra_category IS NULL)),
  CHECK (kind <> 'missing' OR decision_code IS NOT NULL),
  CHECK (reason IS NULL OR kind = 'unclear'),
  -- a Missing finding has nothing to normalise
  CHECK (kind <> 'missing' OR value IS NULL),
  -- only a Confirmed finding can be replaced by a Conflict, and not by itself
  CHECK (superseded_by_id IS NULL OR (kind = 'confirmed' AND superseded_by_id <> id))
);

-- Every quote the UI shows. 0 for Missing, 1 for most, 2 for Conflict / Check this / shared figure.
CREATE TABLE finding_quote (
  finding_id      uuid        NOT NULL REFERENCES finding (id) ON DELETE CASCADE,
  quote_index     smallint    NOT NULL CHECK (quote_index IN (0, 1)),
  source_text_id  uuid        NOT NULL REFERENCES source_text (id) ON DELETE CASCADE,
  start_offset    integer     NOT NULL CHECK (start_offset >= 0),
  end_offset      integer     NOT NULL,
  quote_text      text        NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (finding_id, quote_index),
  CHECK (end_offset > start_offset),
  CHECK (char_length(quote_text) = end_offset - start_offset)
);

-- Fixed note chips on a finding ("budget range", "later statement may be a correction"...).
CREATE TABLE finding_note (
  finding_id  uuid        NOT NULL REFERENCES finding (id) ON DELETE CASCADE,
  note_code   text        NOT NULL REFERENCES note (code) ON DELETE RESTRICT,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (finding_id, note_code)
);
```

### `db/migrations/0006_derived_outputs.sql`

```sql
-- The brief: one row per field. value NULL renders as "To be confirmed".
CREATE TABLE brief_field (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id         uuid        NOT NULL REFERENCES engine_run (id) ON DELETE CASCADE,
  decision_code  text        REFERENCES decision (code) ON DELETE RESTRICT,
  custom_label   text        CHECK (char_length(custom_label) BETWEEN 1 AND 60),
  value          text        CHECK (char_length(value) BETWEEN 1 AND 2000),
  conflict_note  text        CHECK (char_length(conflict_note) BETWEEN 1 AND 500),
  is_edited      boolean     NOT NULL DEFAULT false,
  position       smallint    NOT NULL CHECK (position >= 0),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, position),
  UNIQUE (run_id, decision_code),
  CHECK ((decision_code IS NULL) <> (custom_label IS NULL)),
  CHECK (conflict_note IS NULL OR value IS NULL)   -- a conflicted field has no value
);

-- Many-to-many: a brief field joins every distinct Confirmed value behind it ("Contact form and gallery").
CREATE TABLE brief_field_source (
  brief_field_id  uuid        NOT NULL REFERENCES brief_field (id) ON DELETE CASCADE,
  finding_id      uuid        NOT NULL REFERENCES finding (id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (brief_field_id, finding_id)
);

-- Project summary (R3-2): the paragraph is a list of clauses, each traceable to Confirmed findings.
CREATE TABLE project_summary (
  run_id       uuid        PRIMARY KEY REFERENCES engine_run (id) ON DELETE CASCADE,
  edited_text  text        CHECK (char_length(edited_text) BETWEEN 1 AND 4000),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE summary_clause (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id       uuid        NOT NULL REFERENCES project_summary (run_id) ON DELETE CASCADE,
  clause_kind  text        NOT NULL CHECK (clause_kind IN ('fact', 'count')),
  body         text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  position     smallint    NOT NULL CHECK (position >= 0),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, position)
);

CREATE TABLE summary_clause_source (
  clause_id   uuid        NOT NULL REFERENCES summary_clause (id) ON DELETE CASCADE,
  finding_id  uuid        NOT NULL REFERENCES finding (id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (clause_id, finding_id)
);

CREATE TABLE checklist_item (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id             uuid        NOT NULL REFERENCES engine_run (id) ON DELETE CASCADE,
  body               text        NOT NULL CHECK (char_length(body) <= 500),   -- may be '' for a new row being typed
  status             text        NOT NULL CHECK (status IN ('confirmed', 'to_be_confirmed')),
  is_conflicting     boolean     NOT NULL DEFAULT false,
  source_finding_id  uuid        REFERENCES finding (id) ON DELETE SET NULL,
  is_done            boolean     NOT NULL DEFAULT false,
  is_user_added      boolean     NOT NULL DEFAULT false,
  is_edited          boolean     NOT NULL DEFAULT false,
  position           smallint    NOT NULL CHECK (position >= 0),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz,                                              -- "Remove" with Undo
  CHECK (NOT is_conflicting OR status = 'to_be_confirmed'),
  CHECK (status = 'to_be_confirmed' OR source_finding_id IS NOT NULL OR is_user_added OR is_edited)
);

CREATE TABLE question (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id         uuid        NOT NULL REFERENCES engine_run (id) ON DELETE CASCADE,
  decision_code  text        NOT NULL REFERENCES decision (code) ON DELETE RESTRICT,
  kind           text        NOT NULL DEFAULT 'gap' CHECK (kind IN ('gap', 'choice', 'number')),
  priority_tier  text        NOT NULL CHECK (priority_tier IN ('ask_first', 'ask_next', 'can_wait')),
  body           text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  why_we_ask     text        NOT NULL CHECK (char_length(why_we_ask) BETWEEN 1 AND 300),
  is_selected    boolean     NOT NULL,
  is_edited      boolean     NOT NULL DEFAULT false,
  position       smallint    NOT NULL CHECK (position >= 0),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  deleted_at     timestamptz
);
-- One question per topic (M11); a Conflict's choice question replaces the generic gap question.
CREATE UNIQUE INDEX uq_question_one_per_topic ON question (run_id, decision_code) WHERE deleted_at IS NULL;

CREATE TABLE question_finding (
  question_id  uuid        NOT NULL REFERENCES question (id) ON DELETE CASCADE,
  finding_id   uuid        NOT NULL REFERENCES finding (id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (question_id, finding_id)
);

-- The editable greeting above the question list.
CREATE TABLE question_message (
  run_id      uuid        PRIMARY KEY REFERENCES engine_run (id) ON DELETE CASCADE,
  greeting    text        NOT NULL DEFAULT 'Hi, a few questions before I start:' CHECK (char_length(greeting) <= 500),
  is_edited   boolean     NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
```

### `db/migrations/0007_integrity_triggers.sql`

```sql
-- (a) EVIDENCE GUARD in the database: a quote must be the exact slice of its source text,
--     and the source text must belong to the same review as the run.
CREATE FUNCTION app.guard_finding_quote() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_review uuid; v_text_review uuid; v_body text;
BEGIN
  SELECT r.review_id INTO v_review
    FROM finding f JOIN engine_run r ON r.id = f.run_id WHERE f.id = NEW.finding_id;
  SELECT review_id, body INTO v_text_review, v_body FROM source_text WHERE id = NEW.source_text_id;
  IF v_review IS DISTINCT FROM v_text_review THEN
    RAISE EXCEPTION 'evidence guard: source text belongs to another review';
  END IF;
  -- substr is 1-based; offsets are 0-based. Counted in characters (see DATABASE.md, offsets note).
  IF substr(v_body, NEW.start_offset + 1, NEW.end_offset - NEW.start_offset) <> NEW.quote_text THEN
    RAISE EXCEPTION 'evidence guard: quote is not an exact slice of its source text';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_finding_quote_guard BEFORE INSERT ON finding_quote
  FOR EACH ROW EXECUTE FUNCTION app.guard_finding_quote();

-- (b) Evidence is immutable. Edits happen in brief_field, checklist_item, question, summary.
CREATE FUNCTION app.forbid_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is immutable evidence', TG_TABLE_NAME; END $$;

CREATE TRIGGER trg_source_text_immutable  BEFORE UPDATE ON source_text  FOR EACH ROW EXECUTE FUNCTION app.forbid_update();
CREATE TRIGGER trg_engine_run_immutable   BEFORE UPDATE ON engine_run   FOR EACH ROW EXECUTE FUNCTION app.forbid_update();
CREATE TRIGGER trg_finding_immutable      BEFORE UPDATE ON finding      FOR EACH ROW EXECUTE FUNCTION app.forbid_update();
CREATE TRIGGER trg_finding_quote_immutable BEFORE UPDATE ON finding_quote FOR EACH ROW EXECUTE FUNCTION app.forbid_update();
CREATE TRIGGER trg_finding_note_immutable BEFORE UPDATE ON finding_note FOR EACH ROW EXECUTE FUNCTION app.forbid_update();

-- (c) Shape of a finding, checked at COMMIT so rows can be inserted in any order inside one transaction.
CREATE FUNCTION app.check_finding(p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE f finding%ROWTYPE; n int; s int; t finding%ROWTYPE;
BEGIN
  SELECT * INTO f FROM finding WHERE id = p_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT count(*) INTO n FROM finding_quote WHERE finding_id = p_id;
  IF f.kind = 'missing'  AND n <> 0 THEN RAISE EXCEPTION 'Missing finding % must have no quote', p_id; END IF;
  IF f.kind = 'confirmed' AND n <> 1 THEN RAISE EXCEPTION 'Confirmed finding % needs exactly 1 quote', p_id; END IF;
  IF f.kind = 'unclear'  AND n NOT IN (1, 2) THEN RAISE EXCEPTION 'Unclear finding % needs 1 or 2 quotes', p_id; END IF;
  IF f.kind IN ('conflict', 'check') AND n <> 2 THEN RAISE EXCEPTION '% finding % needs exactly 2 quotes', f.kind, p_id; END IF;
  IF n = 2 AND (SELECT count(*) FROM finding_quote WHERE finding_id = p_id AND quote_index = 1) <> 1 THEN
    RAISE EXCEPTION 'finding % quote indexes must be 0 and 1', p_id;
  END IF;
  IF f.kind = 'conflict' THEN
    SELECT count(*) INTO s FROM finding WHERE superseded_by_id = p_id AND run_id = f.run_id;
    IF s <> 2 THEN RAISE EXCEPTION 'Conflict % must replace exactly 2 Confirmed findings (has %)', p_id, s; END IF;
  END IF;
  IF f.superseded_by_id IS NOT NULL THEN
    SELECT * INTO t FROM finding WHERE id = f.superseded_by_id;
    IF t.kind IS DISTINCT FROM 'conflict' OR t.run_id <> f.run_id THEN
      RAISE EXCEPTION 'finding % can only be replaced by a Conflict of the same run', p_id;
    END IF;
  END IF;
END $$;

CREATE FUNCTION app.trg_check_finding() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'finding_quote' THEN
    PERFORM app.check_finding(NEW.finding_id);
  ELSE
    PERFORM app.check_finding(NEW.id);
    IF NEW.superseded_by_id IS NOT NULL THEN PERFORM app.check_finding(NEW.superseded_by_id); END IF;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER ctrg_finding_shape AFTER INSERT ON finding
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION app.trg_check_finding();
CREATE CONSTRAINT TRIGGER ctrg_finding_quote_shape AFTER INSERT ON finding_quote
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION app.trg_check_finding();

-- (d) "No silent assumptions": the brief and the summary may only cite Confirmed findings of their own run.
CREATE FUNCTION app.guard_confirmed_source() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_run uuid; v_ok boolean;
BEGIN
  IF TG_TABLE_NAME = 'brief_field_source' THEN
    SELECT run_id INTO v_run FROM brief_field WHERE id = NEW.brief_field_id;
  ELSE
    SELECT run_id INTO v_run FROM summary_clause WHERE id = NEW.clause_id;
  END IF;
  SELECT EXISTS (SELECT 1 FROM finding f
                  WHERE f.id = NEW.finding_id AND f.run_id = v_run
                    AND f.kind = 'confirmed' AND f.superseded_by_id IS NULL)
    INTO v_ok;
  IF NOT v_ok THEN
    RAISE EXCEPTION '% may only cite a live Confirmed finding of the same run', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_brief_field_source_guard BEFORE INSERT ON brief_field_source
  FOR EACH ROW EXECUTE FUNCTION app.guard_confirmed_source();
CREATE TRIGGER trg_summary_clause_source_guard BEFORE INSERT ON summary_clause_source
  FOR EACH ROW EXECUTE FUNCTION app.guard_confirmed_source();

-- An engine-written brief value or fact clause must cite something (checked at COMMIT).
-- A value the user typed (is_edited) is theirs and needs no source.
CREATE FUNCTION app.check_has_source() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'brief_field' THEN
    IF NEW.value IS NOT NULL AND NOT NEW.is_edited
       AND NOT EXISTS (SELECT 1 FROM brief_field_source WHERE brief_field_id = NEW.id) THEN
      RAISE EXCEPTION 'brief_field % has a value but no Confirmed source', NEW.id;
    END IF;
  ELSIF NEW.clause_kind = 'fact'
       AND NOT EXISTS (SELECT 1 FROM summary_clause_source WHERE clause_id = NEW.id) THEN
    RAISE EXCEPTION 'summary_clause % states a fact but cites no Confirmed finding', NEW.id;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER ctrg_brief_field_has_source AFTER INSERT OR UPDATE ON brief_field
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION app.check_has_source();
CREATE CONSTRAINT TRIGGER ctrg_summary_clause_has_source AFTER INSERT OR UPDATE ON summary_clause
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION app.check_has_source();

-- (e) Cross-run integrity for links that a plain FK cannot express.
CREATE FUNCTION app.guard_same_run() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a uuid; b uuid;
BEGIN
  IF TG_TABLE_NAME = 'question_finding' THEN
    SELECT run_id INTO a FROM question WHERE id = NEW.question_id;
    SELECT run_id INTO b FROM finding  WHERE id = NEW.finding_id;
  ELSE -- checklist_item.source_finding_id
    IF NEW.source_finding_id IS NULL THEN RETURN NEW; END IF;
    a := NEW.run_id;
    SELECT run_id INTO b FROM finding WHERE id = NEW.source_finding_id;
  END IF;
  IF a IS DISTINCT FROM b THEN RAISE EXCEPTION '% links rows of different runs', TG_TABLE_NAME; END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_question_finding_same_run BEFORE INSERT ON question_finding
  FOR EACH ROW EXECUTE FUNCTION app.guard_same_run();
CREATE TRIGGER trg_checklist_source_same_run BEFORE INSERT ON checklist_item
  FOR EACH ROW EXECUTE FUNCTION app.guard_same_run();
```

### `db/migrations/0008_updated_at_triggers.sql`

```sql
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'decision','note','app_user','review','source_text','engine_run','finding','finding_quote','finding_note',
    'brief_field','brief_field_source','project_summary','summary_clause','summary_clause_source',
    'checklist_item','question','question_finding','question_message']
  LOOP
    EXECUTE format('CREATE TRIGGER trg_%1$s_updated_at BEFORE UPDATE ON %1$I
                    FOR EACH ROW EXECUTE FUNCTION app.set_updated_at()', t);
  END LOOP;
END $$;
```

### `db/migrations/0009_indexes.sql`

```sql
-- Home / history list: my live reviews, newest first
CREATE INDEX idx_review_owner_recent ON review (owner_id, updated_at DESC) WHERE deleted_at IS NULL;
-- Trash view and the purge job
CREATE INDEX idx_review_trash ON review (deleted_at) WHERE deleted_at IS NOT NULL;
-- Latest run of a review
CREATE INDEX idx_engine_run_latest ON engine_run (review_id, created_at DESC);
CREATE INDEX idx_source_text_review ON source_text (review_id, round_no);
-- Findings tab: grouped by kind, in order of appearance
CREATE INDEX idx_finding_run_kind ON finding (run_id, kind, position);
CREATE INDEX idx_finding_decision ON finding (decision_code);
-- V2-2 reply loop: match findings across runs by stable key
CREATE INDEX idx_finding_stable_key ON finding (stable_key);
-- Conflict -> its two source findings
CREATE INDEX idx_finding_superseded_by ON finding (superseded_by_id) WHERE superseded_by_id IS NOT NULL;
-- Click-to-highlight: all marks for a source text
CREATE INDEX idx_finding_quote_source ON finding_quote (source_text_id, start_offset);
-- Brief / summary traceability, reverse direction (which outputs cite this finding?)
CREATE INDEX idx_brief_field_source_finding ON brief_field_source (finding_id);
CREATE INDEX idx_summary_clause_source_finding ON summary_clause_source (finding_id);
-- Tab content for one run
CREATE INDEX idx_checklist_run ON checklist_item (run_id, position) WHERE deleted_at IS NULL;
CREATE INDEX idx_checklist_source ON checklist_item (source_finding_id) WHERE source_finding_id IS NOT NULL;
CREATE INDEX idx_question_run_tier ON question (run_id, priority_tier, position) WHERE deleted_at IS NULL;
CREATE INDEX idx_question_finding_finding ON question_finding (finding_id);
-- (brief_field, summary_clause and question already get run_id lookups from their UNIQUE constraints)
```

### `db/migrations/0010_views.sql`

```sql
-- Summary bar counts. A Conflict replaces its two sources; "Check this" counts as Unclear.
CREATE VIEW v_run_counts WITH (security_invoker = true) AS
SELECT r.id AS run_id,
       count(*) FILTER (WHERE f.kind = 'confirmed' AND f.superseded_by_id IS NULL) AS confirmed,
       count(*) FILTER (WHERE f.kind IN ('unclear', 'check'))                      AS unclear,
       count(*) FILTER (WHERE f.kind = 'missing')                                  AS missing,
       count(*) FILTER (WHERE f.kind = 'conflict')                                 AS conflict,
       (SELECT count(*) FROM finding_quote q JOIN finding f2 ON f2.id = q.finding_id
         WHERE f2.run_id = r.id)                                                   AS quotes_verified,
       r.dropped_count, r.truncated_at, r.language_notice
  FROM engine_run r LEFT JOIN finding f ON f.run_id = r.id
 GROUP BY r.id;

-- The run the UI should open for each live review
CREATE VIEW v_latest_run WITH (security_invoker = true) AS
SELECT DISTINCT ON (r.review_id) r.*
  FROM engine_run r JOIN review v ON v.id = r.review_id AND v.deleted_at IS NULL
 ORDER BY r.review_id, r.created_at DESC;
```

### `db/migrations/0011_row_level_security.sql`

```sql
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $$;

-- Ownership helpers. SECURITY DEFINER so a policy on a child table can look at the parent
-- without the caller needing rights on it.
CREATE FUNCTION app.owns_review(p_review uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM review WHERE id = p_review AND owner_id = app.current_user_id())
$$;
CREATE FUNCTION app.owns_run(p_run uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM engine_run r JOIN review v ON v.id = r.review_id
                  WHERE r.id = p_run AND v.owner_id = app.current_user_id())
$$;
CREATE FUNCTION app.owns_finding(p_finding uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM finding f JOIN engine_run r ON r.id = f.run_id JOIN review v ON v.id = r.review_id
                  WHERE f.id = p_finding AND v.owner_id = app.current_user_id())
$$;
CREATE FUNCTION app.owns_question(p_question uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM question q WHERE q.id = p_question AND app.owns_run(q.run_id))
$$;
CREATE FUNCTION app.owns_brief_field(p_field uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM brief_field b WHERE b.id = p_field AND app.owns_run(b.run_id))
$$;
CREATE FUNCTION app.owns_clause(p_clause uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM summary_clause c WHERE c.id = p_clause AND app.owns_run(c.run_id))
$$;

ALTER TABLE decision              ENABLE ROW LEVEL SECURITY;
ALTER TABLE note                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_user              ENABLE ROW LEVEL SECURITY;
ALTER TABLE review                ENABLE ROW LEVEL SECURITY;
ALTER TABLE source_text           ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_run            ENABLE ROW LEVEL SECURITY;
ALTER TABLE finding               ENABLE ROW LEVEL SECURITY;
ALTER TABLE finding_quote         ENABLE ROW LEVEL SECURITY;
ALTER TABLE finding_note          ENABLE ROW LEVEL SECURITY;
ALTER TABLE brief_field           ENABLE ROW LEVEL SECURITY;
ALTER TABLE brief_field_source    ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_summary       ENABLE ROW LEVEL SECURITY;
ALTER TABLE summary_clause        ENABLE ROW LEVEL SECURITY;
ALTER TABLE summary_clause_source ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_item        ENABLE ROW LEVEL SECURITY;
ALTER TABLE question              ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_finding      ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_message      ENABLE ROW LEVEL SECURITY;

-- Reference data: everyone signed in may read; nobody may write (no write policy = denied)
CREATE POLICY decision_read ON decision FOR SELECT TO authenticated USING (true);
CREATE POLICY note_read     ON note     FOR SELECT TO authenticated USING (true);

-- Own account only
CREATE POLICY app_user_self ON app_user FOR ALL TO authenticated
  USING (id = app.current_user_id()) WITH CHECK (id = app.current_user_id());

-- Own reviews only (including trashed ones, so Trash and Restore work; queries filter deleted_at)
CREATE POLICY review_owner ON review FOR ALL TO authenticated
  USING (owner_id = app.current_user_id()) WITH CHECK (owner_id = app.current_user_id());

CREATE POLICY source_text_owner ON source_text FOR ALL TO authenticated
  USING (app.owns_review(review_id)) WITH CHECK (app.owns_review(review_id));
CREATE POLICY engine_run_owner ON engine_run FOR ALL TO authenticated
  USING (app.owns_review(review_id)) WITH CHECK (app.owns_review(review_id));

CREATE POLICY finding_owner ON finding FOR ALL TO authenticated
  USING (app.owns_run(run_id)) WITH CHECK (app.owns_run(run_id));
CREATE POLICY finding_quote_owner ON finding_quote FOR ALL TO authenticated
  USING (app.owns_finding(finding_id)) WITH CHECK (app.owns_finding(finding_id));
CREATE POLICY finding_note_owner ON finding_note FOR ALL TO authenticated
  USING (app.owns_finding(finding_id)) WITH CHECK (app.owns_finding(finding_id));

CREATE POLICY brief_field_owner ON brief_field FOR ALL TO authenticated
  USING (app.owns_run(run_id)) WITH CHECK (app.owns_run(run_id));
CREATE POLICY brief_field_source_owner ON brief_field_source FOR ALL TO authenticated
  USING (app.owns_brief_field(brief_field_id)) WITH CHECK (app.owns_brief_field(brief_field_id));
CREATE POLICY project_summary_owner ON project_summary FOR ALL TO authenticated
  USING (app.owns_run(run_id)) WITH CHECK (app.owns_run(run_id));
CREATE POLICY summary_clause_owner ON summary_clause FOR ALL TO authenticated
  USING (app.owns_run(run_id)) WITH CHECK (app.owns_run(run_id));
CREATE POLICY summary_clause_source_owner ON summary_clause_source FOR ALL TO authenticated
  USING (app.owns_clause(clause_id)) WITH CHECK (app.owns_clause(clause_id));
CREATE POLICY checklist_item_owner ON checklist_item FOR ALL TO authenticated
  USING (app.owns_run(run_id)) WITH CHECK (app.owns_run(run_id));
CREATE POLICY question_owner ON question FOR ALL TO authenticated
  USING (app.owns_run(run_id)) WITH CHECK (app.owns_run(run_id));
CREATE POLICY question_finding_owner ON question_finding FOR ALL TO authenticated
  USING (app.owns_question(question_id)) WITH CHECK (app.owns_question(question_id));
CREATE POLICY question_message_owner ON question_message FOR ALL TO authenticated
  USING (app.owns_run(run_id)) WITH CHECK (app.owns_run(run_id));

-- Privileges: least privilege on top of RLS.
GRANT USAGE ON SCHEMA app TO authenticated;
GRANT SELECT ON decision, note TO authenticated;
GRANT SELECT, INSERT, UPDATE ON app_user, review TO authenticated;          -- soft delete only
GRANT SELECT, INSERT ON source_text, engine_run, finding, finding_quote, finding_note TO authenticated;  -- immutable evidence
GRANT SELECT, INSERT, UPDATE ON brief_field, project_summary, summary_clause, checklist_item, question, question_message TO authenticated;
GRANT SELECT, INSERT, DELETE ON brief_field_source, summary_clause_source, question_finding TO authenticated;
GRANT SELECT ON v_run_counts, v_latest_run TO authenticated;

-- Hard delete happens only here, run by the service role (retention job), never by a user.
CREATE FUNCTION app.purge_deleted(p_older_than interval DEFAULT interval '30 days') RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  DELETE FROM review WHERE deleted_at < now() - p_older_than;       -- cascades to every child table
  GET DIAGNOSTICS n = ROW_COUNT;
  DELETE FROM app_user WHERE deleted_at < now() - p_older_than;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION app.purge_deleted(interval) FROM PUBLIC;
```

### `db/migrations/0012_seed_reference.sql`

```sql
INSERT INTO decision (code, label, why_it_matters, default_question, default_priority, sort_order) VALUES
  ('deliverable',        'Deliverable',        'Everything else is priced against what is actually being made.',        'What exactly should I deliver?',                          'ask_first', 0),
  ('size_scope',         'Size or scope',      'Size drives time and price more than any other detail.',                 'How many pages or screens do you need?',                  'ask_first', 1),
  ('features',           'Features',           'Unlisted features are the most common source of scope disputes.',       'Which features must be included at launch?',              'ask_next',  2),
  ('deadline',           'Deadline',           'A deadline sets the schedule and whether the work is feasible at all.', 'What is the exact date you need this by?',                'ask_first', 3),
  ('budget',             'Budget',             'Without a budget you cannot tell if the scope is realistic.',           'What budget have you set, and in which currency?',        'ask_first', 4),
  ('content_owner',      'Content owner',      'Missing text and images are the most common cause of delay.',           'Who will provide the text and images?',                   'ask_next',  5),
  ('design_direction',   'Design direction',   'Style words mean different things to different people.',                'Can you share two or three sites whose look you like?',   'ask_next',  6),
  ('technology',         'Technology',         'The platform affects cost, hosting and who can maintain it later.',     'Do you need a particular platform or CMS?',               'can_wait',  7),
  ('hosting',            'Hosting',            'Someone has to pay for and run the live site.',                         'Who will host the site and own the domain?',              'can_wait',  8),
  ('revisions',          'Revisions',          'Unlimited revisions turn a fixed price into open-ended work.',          'How many rounds of changes do you expect?',               'can_wait',  9),
  ('definition_of_done', 'Definition of done', 'Agreeing what "finished" means prevents disputes at delivery.',         'How will we both know the project is finished?',          'ask_next', 10);

INSERT INTO note (code, body) VALUES
  ('later_may_be_correction',          'The later statement may be a correction.'),
  ('budget_range',                     'Budget range'),
  ('currency_or_magnitude_not_stated', 'Currency or magnitude not stated'),
  ('shared_figure',                    'Same figure as another detail; unit or currency missing'),
  ('single_page_may_not_fit',          'A single page may not fit these; confirm');
```


---

## 14. Change log

| Version | Date | Change |
|---|---|---|
| 1.0 | 15 Dec 2026 | First database design: 18 tables for the saved-history phase, aligned to PRD v3 and ARCHITECTURE.md v2.0 (Conflict and Check findings, two-quote evidence, summary traceability, notes). Tested on PostgreSQL 16. MVP still has no database |
