# BriefReady: API.md

| | |
|---|---|
| Product | BriefReady |
| Team | Thehood (Suhrid Sinha, Abhay Singh, Tushar Sinha) |
| Sources of truth | `PRD_v3.md` (Final PRD v3, 15 Dec 2026), `ARCHITECTURE.md` v2.0 and `DATABASE.md` v1.0 (18 tables). IDs (M1 to M13, R3-x, V2-x, F1 to F16) refer to them or to §9. |
| API version | v1 |
| Status | v1.0, design only. **Not part of the Round 3 build.** |
| What was run | The example run payload and the error and update cases below were executed against the real DATABASE.md migrations on PostgreSQL 16 (§11). No API server code exists, so no HTTP behaviour has been run. |

---

## 1. Read this first: the MVP has no API

PRD v3 (§3.2, §7.3, §10) and ARCHITECTURE.md v2.0 (§1, §2) say BriefReady is a static site, all work happens in the browser, nothing is stored, and "no endpoint exists that the text could be sent to". So **there is no API in the product that will be submitted**, and this file does not change that. See [F1](#9-flags).

DATABASE.md describes a later, opt-in phase in which reviews are saved on a server (its "Mode A", §1.3). That design says the database sits "behind a thin API or edge function". This file defines that API. If the team chooses the on-device option instead (Mode B), none of this is needed.

If you show this to judges, say plainly: *the shipped product has no API and stores nothing; this is the designed interface for a later, opt-in phase.*

**How the rules were applied.** Every endpoint below names the PRD feature it serves and the database table(s) it reads or writes. Where there is no PRD feature, or no table, it is marked with a flag (F1 to F16, in §9), and §10 shows the coverage in both directions.


**Summary:** 34 endpoints in 11 resource groups. 9 of them have no PRD feature at all (accounts, saved reviews and health: `GET /v1/health`, `GET /v1/me`, `PUT /v1/me`, `DELETE /v1/me`, `GET /v1/reviews`, `GET /v1/reviews/{review_id}`, `PATCH /v1/reviews/{review_id}`, `DELETE /v1/reviews/{review_id}`, `POST /v1/reviews/{review_id}/restore`). Every endpoint is also affected by F1, because the PRD forbids server storage.


### 1.1 How the API is meant to work

1. The browser runs the engine on the pasted text (nothing changes there).
2. If the user chooses "Save this review", the browser calls `POST /v1/reviews` with the title and the text, then `POST /v1/reviews/{id}/runs` with the engine's result.
3. Edits to the brief, summary, checklist, questions and greeting go to the small `PATCH` endpoints.
4. "Replace and review again" adds a new run with `POST .../runs`. Old runs, and the edits made on them, stay as history.
5. Copying text to the clipboard stays in the browser (F9).

---

## 2. Conventions


### 2.1 Base URL and format

- Base URL: `https://<api-host>/v1`. The host does not exist yet; it depends on how the thin API is hosted (DATABASE.md §1.3). HTTPS only.
- Request and response bodies are JSON in UTF-8 (`application/json`). Field names are `snake_case`, the same as the database columns. The browser code (camelCase) converts at the edge.
- IDs are lowercase UUIDs, except reference data, which uses a readable `code` (for example `size_scope`).
- Timestamps are ISO 8601 in UTC with a trailing `Z`.
- Fields are always present. An empty value is `null`, not missing.
- Clients must ignore response fields they do not know, and must tolerate new values in fixed lists (`kind`, `priority_tier`, ...). See §6.

### 2.2 Authentication and roles

| Role | Who | What it can do |
|---|---|---|
| anonymous | A caller with no valid token | Only `GET /v1/health`. There is no anonymous data (DATABASE.md §8.1). |
| authenticated (owner) | A signed-in user | Everything in this file, on their own rows only. Row-level security enforces it (DATABASE.md §8.2). |
| service | Migrations and the retention job | Bypasses row-level security. Never reachable through this API, never exposed to the browser. |

- Every endpoint except `GET /v1/health` needs `Authorization: Bearer <access_token>`. The token is a JWT from an identity provider (DATABASE.md §1.3 uses Supabase as its example). The API verifies it, takes the user id from the `sub` claim and, in each database transaction, runs `SET LOCAL ROLE authenticated` and `SELECT set_config('app.current_user_id', <sub>, true)` (DATABASE.md §8.1).
- There are **no** sign-up, sign-in, sign-out or refresh endpoints: the identity provider owns them and the database has no tables for them.
- A new user calls `PUT /v1/me` once. Until then every other authenticated endpoint returns `403 profile_required`.
- **Another user's data returns `404 not_found`, not `403`.** Row-level security hides those rows, so the API cannot tell "yours" from "does not exist", and it should not confirm that someone else's id exists.

### 2.3 Headers

| Request header | Used on | Meaning |
|---|---|---|
| `Authorization: Bearer <access_token>` | All except `/v1/health` | The caller's token. |
| `Content-Type: application/json` | Every request with a body | Anything else returns `415`. |
| `Accept: application/json` | Optional | Only JSON is produced. |
| `If-Match: <etag>` | Optional on `PATCH`, `DELETE`, restore | See 2.4. |
| `X-Request-Id` | Optional | 8 to 64 characters of letters, digits, `-` and `_`. Echoed back. The server makes one if it is missing or invalid. |

| Response header | Meaning |
|---|---|
| `Content-Type: application/json; charset=utf-8` | All bodies, errors included. |
| `Cache-Control: no-store` | Always. The content is a client's private text. |
| `X-Request-Id` | The id to quote when reporting a problem. Also inside every error body. |
| `X-API-Version: 1` | The major version that answered. |
| `ETag` | On single mutable resources (2.4). |
| `Location` | On `201 Created`. |
| `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, `Retry-After` | §5. |
| `Allow` | On `405`. |
| `Deprecation`, `Sunset`, `Link` | On deprecated versions (§6). |

### 2.4 Editing the same item twice

Single mutable resources return a weak `ETag` built from `id` and `updated_at`. A client can send it back in `If-Match` on `PATCH`, `DELETE` or restore. If the row changed in between, the answer is `412 precondition_failed` and nothing is written. Without `If-Match` the last write wins. The header is optional because the PRD has one user editing in one tab, but it is cheap protection when two tabs are open.

`GET`, `PUT`, `PATCH` and `DELETE` are safe to repeat. `POST` is not (F15).

### 2.5 Text and offsets

- Source text is stored exactly as sent, including line endings. The API never trims, normalises or rewrites it.
- The browser engine counts quote offsets in UTF-16 code units. PostgreSQL counts characters. They differ for emoji and other characters outside the Basic Multilingual Plane (for example, in `"Need 😀 a 5 page site"` the quote `5 page` starts at 10 in UTF-16 and at 9 in characters).
- **Contract:** every offset in a request or response is a UTF-16 offset, the same as the engine. The API converts to characters before saving and back when reading. Without this the database guard would reject some valid quotes (DATABASE.md §7, §12.5).
- End offsets are exclusive: `quote_text` equals the text from `start_offset` up to, not including, `end_offset`.
- Limit: a source text is 1 to 5,000 characters, the same as `MAX_INPUT_CHARS` (DATABASE.md §2).

### 2.6 Trash

`DELETE` on a review, checklist item or question is a soft delete. A trashed review can still be read with `GET /v1/reviews/{id}` (so the client can offer Restore), but everything under it returns `404`, and `PATCH` on the review itself returns `409 review_trashed`. Restoring is `POST .../restore`. The retention job removes trashed reviews and accounts for good after the retention period (30 days is a placeholder, DATABASE.md §12.6).

### 2.7 What the server does and does not check

- The browser runs the engine. The server stores the result and, in one transaction, re-checks the rules the database can check: quote is an exact slice, quote counts per kind, a conflict replaces exactly two Confirmed findings, brief values and summary facts cite live Confirmed findings, one question per topic.
- A request that breaks any of these is rejected **as a whole**. This differs on purpose from the browser guard, which silently drops a bad finding: a rejection from the server means the client has a bug.
- The server does not judge whether a label is right (F11).

### 2.8 Privacy rules for the API layer

- Never log request bodies, quotes, titles, summaries or question text (ARCHITECTURE.md v2 §7.3; DATABASE.md §1.2). Log method, route template, status, duration and `request_id` only.
- Error messages never repeat the user's text. They name fields and `stable_key`s only.
- CORS allows only the BriefReady web origin.
- Backups follow the same retention period as soft-deleted data (DATABASE.md §8.5).


---

## 3. Error format


### 3.1 The one error format

Every error from every endpoint, whatever its status, has this body and `Content-Type: application/json`:

```json
{
  "error": {
    "status": 422,
    "code": "validation_failed",
    "message": "Some values are not valid.",
    "request_id": "req_01JF3K9T2X",
    "details": [
      {
        "field": "title",
        "code": "too_long",
        "message": "Use 120 characters or fewer."
      }
    ]
  }
}
```

| Field | Type | Meaning |
|---|---|---|
| `error.status` | integer | The HTTP status code, repeated for convenience. |
| `error.code` | string | Stable, machine-readable, `snake_case`. Clients branch on this, never on `message`. |
| `error.message` | string | One or two plain sentences for a person. Short, direct, no exclamation marks (DESIGN.md 1.1). Never contains the user's text. |
| `error.request_id` | string | Same as the `X-Request-Id` header. |
| `error.details` | array, optional | Present for `400` and `422`. Each item: `field` (a path such as `findings[1].quotes[0]`), `code`, `message`, and optionally `stable_key`. |

`details[].code` values: `required`, `wrong_type`, `too_short`, `too_long`, `invalid_value`, `unknown_field`, `too_many_items`, `duplicate_value`, `quote_not_in_text`.

Rules: the format never changes between endpoints; the status line and `error.status` always agree; unknown routes and wrong methods use the same format; an unexpected failure returns `500 internal_error` with a generic message and never a stack trace or SQL text.

### 3.2 Status codes and error codes

| Status | `code` | Meaning |
|---|---|---|
| 400 | `invalid_request` | Body is not valid JSON, is empty where one is required, or is not an object. |
| 400 | `invalid_query_parameter` | A query parameter has a wrong value or is not allowed on this endpoint. `details[].field` names it. |
| 400 | `invalid_cursor` | The pagination cursor is malformed or does not match the request's `sort` or filters. |
| 401 | `unauthenticated` | Token missing, invalid or expired. Sent with `WWW-Authenticate: Bearer`. |
| 403 | `profile_required` | Token is valid, but the user has no live profile. Call `PUT /v1/me`. |
| 404 | `not_found` | No such route resource, or it belongs to someone else, or it is inside a trashed review, or the id is not a UUID. |
| 405 | `method_not_allowed` | The resource is read-only (findings, source texts, reference data) or the method does not exist. Sent with `Allow`. |
| 409 | `review_trashed`, `round_conflict`, `topic_already_asked`, `email_in_use` | The request is valid but clashes with current state. Each endpoint names which ones it can return. |
| 410 | `api_version_retired` | The version in the URL has been switched off (§6). |
| 412 | `precondition_failed` | `If-Match` did not match the current `ETag`. |
| 413 | `payload_too_large` | Body larger than 256 KB. |
| 415 | `unsupported_media_type` | `Content-Type` is not `application/json`. |
| 422 | `validation_failed` | A field is missing, the wrong type, out of range, unknown, or refers to something that does not exist. |
| 422 | `evidence_mismatch`, `finding_shape_invalid`, `conflict_sources_invalid`, `source_not_confirmed`, `unsourced_value`, `duplicate_topic`, `unknown_reference` | The run payload breaks an evidence or integrity rule (§3.4). Only `POST /runs` returns them. |
| 429 | `rate_limited` | Too many requests (§5). Sent with `Retry-After`. |
| 500 | `internal_error` | Unexpected failure. Safe to retry reads. |
| 503 | `service_unavailable` | Database or identity provider unreachable. Sent with `Retry-After`. |

### 3.3 Error sets named in the endpoint tables

To avoid repeating the same rows 34 times, each endpoint's error table lists its own errors and then names these sets. They apply exactly as written.

| Set | Errors | Applies to |
|---|---|---|
| C | 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable` | Every authenticated endpoint |
| C (no profile) | As C, without 403 | `PUT /v1/me` |
| CW | 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed` | Every endpoint with a JSON body |
| CL | 400 `invalid_query_parameter` | Every endpoint with query parameters |
| CP | 404 `not_found` | Every endpoint with an id in the URL |
| CE | 412 `precondition_failed` | Endpoints that accept `If-Match` |

A `405 method_not_allowed` also applies to every URL for methods not listed for it, for example `PATCH /v1/findings/{id}`.

### 3.4 How database errors become API errors

The database raises these (tested on PostgreSQL 16; the "Tested" column says whether I triggered it). The API must translate them and must **not** forward the database text, which contains internal row ids.

| Database signal | API response | Tested |
|---|---|---|
| `evidence guard: quote is not an exact slice of its source text` | 422 `evidence_mismatch` | Yes (wrong offset, wrong text) |
| `evidence guard: source text belongs to another review` | 422 `evidence_mismatch` | No (read from migration 0007) |
| `Missing finding ... must have no quote`; `Confirmed finding ... needs exactly 1 quote`; the Unclear, Conflict, Check and quote-index rules | 422 `finding_shape_invalid` | Yes for the first two |
| `Conflict ... must replace exactly 2 Confirmed findings` | 422 `conflict_sources_invalid` | Yes |
| `... can only be replaced by a Conflict of the same run` | 422 `conflict_sources_invalid` | No |
| `... may only cite a live Confirmed finding of the same run` | 422 `source_not_confirmed` | Yes (a Missing finding and a replaced finding) |
| `brief_field ... has a value but no Confirmed source`; `summary_clause ... states a fact but cites no Confirmed finding` | 422 `unsourced_value` | Yes |
| `... links rows of different runs` | 500 `internal_error` (the API builds links from one payload, so this means an API bug) | No |
| `23505` on `uq_question_one_per_topic` | 422 `duplicate_topic` in `POST /runs`; 409 `topic_already_asked` on restore | Yes (POST /runs) |
| `23505` on `(review_id, round_no)` | 409 `round_conflict` | No |
| `23505` on `uq_app_user_email_live` | 409 `email_in_use` | No |
| `23514` check violation | 422 `validation_failed` (the API validates first, so this should not be reached) | Yes (kind, value length, conflicting but Confirmed checklist row) |
| `23503` foreign key (unknown decision or note code) | 422 `unknown_reference` | No |
| `42501` row-level security violation (a row of another user) | 404 `not_found` | Yes |
| `42501` permission denied for table (update `finding`, delete `review`) | 405 `method_not_allowed`; such a route does not exist | Yes |


---

## 4. Pagination, filtering and sorting


### 4.1 Pagination

- Only two collections can grow without a fixed bound, so only they are paginated: `GET /v1/reviews` and `GET /v1/reviews/{review_id}/runs`.
- Style: cursor-based (an offset would skip or repeat rows when a review is created or trashed between pages).
- Parameters: `limit` (integer, 1 to 100, default 25) and `cursor` (opaque string). Do not build or parse a cursor; it is bound to the `sort` and filters of the request that produced it.
- Response: `{"data": [...], "page": {"limit": 25, "next_cursor": "…" or null, "has_more": true or false}}`.
- There is no total count. It would need a second query for no screen that uses it.
- Everything else is a bounded list returned in full as `{"data": [...]}`: a run has tens of findings and the request limits are 200 findings, 40 brief fields, 20 summary clauses, 100 checklist items and 50 questions (DATABASE.md §6: "row counts stay tiny"). These caps are API limits, not database limits.

### 4.2 Filtering

- Filters are plain query parameters named after the column or concept: `status`, `kind`, `decision_code`, `priority_tier`, `is_selected`, `is_done`, `unresolved`, `include_superseded`, `include_deleted`, `q`, `updated_after`, `updated_before`.
- Several values for one filter are comma-separated (`kind=confirmed,unclear`) and mean OR. Different filters combine with AND.
- Booleans are `true` or `false`. Timestamps are ISO 8601.
- Each endpoint lists the filters it accepts. An unknown parameter, or an invalid value, is `400 invalid_query_parameter`; it is never ignored, so a typo cannot return unfiltered data.
- `q` matches the review title only, case-insensitively. Searching inside client text is not offered: it would need an index over private text.

### 4.3 Sorting

- `sort` takes one field. A leading `-` means descending (`sort=-updated_at`). Only the fields an endpoint lists are allowed.
- Ties are broken by `id`, so pages are stable.
- Defaults are chosen to use the indexes in DATABASE.md §6:

| Endpoint | Default sort | Index it uses |
|---|---|---|
| `GET /v1/reviews` | `-updated_at` | `idx_review_owner_recent` |
| `GET /v1/reviews/{id}/runs` | `-created_at` | `idx_engine_run_latest` |
| `GET /v1/runs/{id}/findings` | `group` | `idx_finding_run_kind` |
| `GET /v1/runs/{id}/checklist-items` | `position` | `idx_checklist_run` |
| `GET /v1/runs/{id}/questions` | `tier` | `idx_question_run_tier` |

Other sort fields (`title`, `created_at`, `last_opened_at`) have no index; at this data size that is fine, and DATABASE.md §6 says to add one only after `EXPLAIN` shows a need.


---

## 5. Rate limits


**These numbers are proposals. Nothing has been measured or load-tested.** Tune them after real use.

| Bucket | Endpoints | Limit | Keyed by |
|---|---|---|---|
| Health | `GET /v1/health` | 60 per minute | IP address |
| Failed authentication | Any request that returns 401 | 20 per minute | IP address |
| Read | Every other `GET` | 300 per minute | User id |
| Write | `PATCH`, `DELETE`, restore, `POST` of checklist items | 60 per minute | User id |
| Create | `POST /v1/reviews`, `POST .../source-texts` | 30 per minute | User id |
| Run | `POST /v1/reviews/{id}/runs` | 20 per minute and 200 per hour | User id |
| Account | `PUT /v1/me`, `DELETE /v1/me` | 10 per minute | User id |

- Windows are sliding. Each bucket is counted separately.
- Every response carries `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` (seconds until the window frees up) for the most constrained bucket that applies.
- Over the limit: `429 rate_limited` with `Retry-After: <seconds>`. Clients wait at least that long, then retry reads; they should not retry writes blindly (F15).
- Counters are kept in memory at the gateway, keyed by user id or IP, and are not written to the database or to logs (§2.8).
- The request body cap (256 KB) is separate from rate limits and returns `413`.


---

## 6. Versioning rules


1. **Major version in the URL.** `/v1/...` today. The version is part of the contract, not a header.
2. **Changes allowed inside v1 (not breaking):** new endpoints; new optional request fields; new response fields; new values in a fixed list such as `kind` or `priority_tier` (DATABASE.md §2 makes this a one-line migration); new optional query parameters; looser limits.
3. **Changes that need v2 (breaking):** removing or renaming an endpoint, field or error `code`; changing a type or meaning; making an optional field required; tightening a limit (for example lowering 5,000 characters); changing a default sort or default filter; changing the offset convention (§2.5); changing the error format.
4. **Clients must be tolerant:** ignore unknown response fields and unknown values in fixed lists. Rule 2 depends on this.
5. **Running two versions:** when v2 ships, v1 keeps working for at least 6 months (a proposal; confirm it). Deprecated responses carry `Deprecation: true`, `Sunset: <date>` and `Link: <.../v2/...>; rel="successor-version"`. After the sunset date v1 answers `410 api_version_retired`.
6. **The database follows the API.** Within v1 migrations may only add tables, columns and list values. A migration that drops or renames a column used by the API needs a compatibility layer or a new major version.
7. **`engine_version` and `rules_version` are data, not API versions.** They are stored on each run as given (1 to 40 characters). The server does not reject old engine versions, because it cannot judge them.
8. **Every response** carries `X-API-Version: 1`. A version that never existed is `404 not_found`.
9. Changes are recorded in the change log at the end of this file.


---

## 7. Endpoint index

URL design: plural nouns in `kebab-case`; collections are nested under their parent only for listing and creating (`/reviews/{id}/runs`), and single items are addressed directly (`/brief-fields/{id}`), so URLs stay short. Methods: `GET` reads, `POST` creates, `PUT` replaces the caller's own profile, `PATCH` changes some fields, `DELETE` soft-deletes. The one exception to "no verbs in URLs" is `POST .../restore`, used for undoing a soft delete. Success codes: `200` read or change, `201` create, `204` delete.

| # | Method | URL | PRD feature | Table(s) | Flags |
|---|---|---|---|---|---|
| 8.1 | GET | `/v1/health` | none | none | F4 |
| 8.2 | GET | `/v1/me` | None (accounts are a non-goal, PRD v3 §3.2) | `app_user` | F2 |
| 8.3 | PUT | `/v1/me` | None (accounts are a non-goal, PRD v3 §3.2) | `app_user` | F2 |
| 8.4 | DELETE | `/v1/me` | None (accounts are a non-goal, PRD v3 §3.2) | `app_user` (cascades at purge to everything below it) | F2, F6 |
| 8.5 | GET | `/v1/decisions` | Missing-decision detection [M7] and client questions [M11] | `decision` | F10 |
| 8.6 | GET | `/v1/notes` | Contradiction detection [R3-1] and number ambiguity [R3-3] notes | `note` | F10 |
| 8.7 | GET | `/v1/reviews` | None (server-side saved history is not in the PRD; the roadmap item is local-only, PRD v3 §4.3) | `review`, with counts from views `v_latest_run` and `v_run_counts` | F3 |
| 8.8 | POST | `/v1/reviews` | Paste input [M1] (text only); saving is not in the PRD | `review`, `source_text` | F3 |
| 8.9 | GET | `/v1/reviews/{review_id}` | None (saved history) | `review`, `v_latest_run` | F3, F5 |
| 8.10 | PATCH | `/v1/reviews/{review_id}` | None (saved history) | `review` | F3 |
| 8.11 | DELETE | `/v1/reviews/{review_id}` | None (saved history) | `review` | F3, F6 |
| 8.12 | POST | `/v1/reviews/{review_id}/restore` | None (saved history) | `review` | F3 |
| 8.13 | GET | `/v1/reviews/{review_id}/source-texts` | Original request view [M2]; client-reply loop [V2-2] | `source_text` | F3 |
| 8.14 | POST | `/v1/reviews/{review_id}/source-texts` | Client-reply loop [V2-2] (V2, not MVP) | `source_text` | F3 |
| 8.15 | GET | `/v1/reviews/{review_id}/runs` | Re-run with edits (PRD v3 §7.1 flow D); change history [V2-2] | `engine_run`, counts from `v_run_counts` | F3, F12 |
| 8.16 | POST | `/v1/reviews/{review_id}/runs` | Review request and "Replace and review again" [M3 to M11, R3-1, R3-2, R3-3] | `engine_run`, `finding`, `finding_quote`, `finding_note`, `brief_field`, `brief_field_source`, `project_summary`, `summary_clause`, `summary_clause_source`, `checklist_item`, `question`, `question_finding`, `question_message` | F3, F8, F11 |
| 8.17 | GET | `/v1/runs/{run_id}` | Summary bar and review screens (PRD v3 §7.1 flow A; R3-1 Conflict count) | `engine_run`, `v_run_counts` (and the tables of whatever `include` asks for) | F3 |
| 8.18 | GET | `/v1/runs/{run_id}/findings` | Findings and quotes [M3, M4, M6, M7, M8], Conflict card [R3-1], number flags [R3-3] | `finding`, `finding_quote`, `finding_note`, `note` | F3 |
| 8.19 | GET | `/v1/findings/{finding_id}` | Click-to-highlight [M8], Conflict card [R3-1] | `finding`, `finding_quote`, `finding_note`, `note` | F3 |
| 8.20 | GET | `/v1/runs/{run_id}/brief-fields` | Draft brief [M9], conflict note [R3-1], per-field sentences [R3-2] | `brief_field`, `brief_field_source`, `decision` | F3, F7 |
| 8.21 | PATCH | `/v1/brief-fields/{brief_field_id}` | Edit the brief [M9, M12] | `brief_field` | F3 |
| 8.22 | GET | `/v1/runs/{run_id}/summary` | Project summary [R3-2] | `project_summary`, `summary_clause`, `summary_clause_source` | F3 |
| 8.23 | PATCH | `/v1/runs/{run_id}/summary` | Edit the summary [R3-2] | `project_summary` | F3 |
| 8.24 | GET | `/v1/runs/{run_id}/checklist-items` | Deliverables checklist [M10] | `checklist_item` | F3 |
| 8.25 | POST | `/v1/runs/{run_id}/checklist-items` | Add checklist items [M10] | `checklist_item` | F3 |
| 8.26 | PATCH | `/v1/checklist-items/{checklist_item_id}` | Tick and edit checklist items [M10, M12] | `checklist_item` | F3 |
| 8.27 | DELETE | `/v1/checklist-items/{checklist_item_id}` | Remove checklist items [M10] | `checklist_item` | F3, F16 |
| 8.28 | POST | `/v1/checklist-items/{checklist_item_id}/restore` | Undo remove [M10] | `checklist_item` | F3, F16 |
| 8.29 | GET | `/v1/runs/{run_id}/questions` | Client questions [M11], choice question [R3-1], number question [R3-3] | `question`, `question_finding` | F3, F7 |
| 8.30 | PATCH | `/v1/questions/{question_id}` | Edit and select questions [M11, M12] | `question` | F3 |
| 8.31 | DELETE | `/v1/questions/{question_id}` | Remove questions [M11] | `question` | F3, F16 |
| 8.32 | POST | `/v1/questions/{question_id}/restore` | Undo remove [M11] | `question` | F3, F16 |
| 8.33 | GET | `/v1/runs/{run_id}/question-message` | Copy questions with greeting [M12] | `question_message` | F3 |
| 8.34 | PATCH | `/v1/runs/{run_id}/question-message` | Edit the greeting [M12] | `question_message` | F3 |

---

## 8. Endpoints

Every endpoint also follows §2 to §6. "Auth required" gives yes or no and the role. Request headers lists the full set for that call. Error tables list the endpoint's own errors, then name the sets in §3.3.


### Meta

#### 8.1 `GET /v1/health`

Liveness check for the API and its database connection. Contains no user data.

| | |
|---|---|
| Maps to PRD | none |
| Maps to table | none |
| Flags | [F4](#9-flags) |
| Auth required | No (anonymous). |
| Request headers | none required; `X-Request-Id` (optional) |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "status": "ok",
  "api_version": "v1"
}
```

**Error responses**

| Status | `code` | When |
|---|---|---|
| 429 | `rate_limited` | More than 60 requests a minute from one IP address. |
| 503 | `service_unavailable` | The database is unreachable. Response body is the standard error object. |


### Accounts

#### 8.2 `GET /v1/me`

Return the signed-in user's profile.

| | |
|---|---|
| Maps to PRD | None (accounts are a non-goal, PRD v3 §3.2) |
| Maps to table | `app_user` |
| Flags | [F2](#9-flags) |
| Auth required | Yes. Role: authenticated user (own row only). |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |

**Request body**

None.

**Success response**

Status: **200 OK**. Response header: `ETag`.

```json
{
  "id": "00000000-0000-4000-8000-0000000000a1",
  "email": "asha@example.com",
  "display_name": "Asha",
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:30:00Z"
}
```

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable` (sets defined in §3.3).

#### 8.3 `PUT /v1/me`

Create the caller's profile on first sign-in, or replace the display name afterwards. The email comes from the verified token, never from the body.

| | |
|---|---|
| Maps to PRD | None (accounts are a non-goal, PRD v3 §3.2) |
| Maps to table | `app_user` |
| Flags | [F2](#9-flags) |
| Auth required | Yes. Role: authenticated user. The only authenticated endpoint that works without an existing profile. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |

**Request body**

| Field | Rules |
|---|---|
| `display_name` | string, required, 1 to 80 characters after trimming |

Example:

```json
{
  "display_name": "Asha"
}
```

**Success response**

Status: **201 Created when the profile is new (with `Location: /v1/me`), 200 OK when it already existed**. Response header: `ETag`.

```json
{
  "id": "00000000-0000-4000-8000-0000000000a1",
  "email": "asha@example.com",
  "display_name": "Asha",
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:30:00Z"
}
```

**Error responses**

| Status | `code` | When |
|---|---|---|
| 409 | `email_in_use` | The token's email already belongs to a different live account. |

Also: **C (no profile)** = 401 `unauthenticated`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed` (sets defined in §3.3).

#### 8.4 `DELETE /v1/me`

Delete the caller's account. Soft delete: `deleted_at` is set, the email is freed, and every review of the user is hidden. The retention job removes the rows for good after the retention period (DATABASE.md §8.5).

| | |
|---|---|
| Maps to PRD | None (accounts are a non-goal, PRD v3 §3.2) |
| Maps to table | `app_user` (cascades at purge to everything below it) |
| Flags | [F2](#9-flags), [F6](#9-flags) |
| Auth required | Yes. Role: authenticated user (own account only). |
| Request headers | `Authorization: Bearer <access_token>` (required); `If-Match: <etag>` (optional); `X-Request-Id` (optional) |

**Request body**

None.

**Success response**

Status: **204 No Content (also returned if the account was already deleted)**.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).


### Reference data

#### 8.5 `GET /v1/decisions`

List the standard project decisions (deliverable, size, budget...) with their "why it matters" text and default question.

| | |
|---|---|
| Maps to PRD | Missing-decision detection [M7] and client questions [M11] |
| Maps to table | `decision` |
| Flags | [F10](#9-flags) |
| Auth required | Yes. Role: any authenticated user (read-only reference data, no client data). |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |

**Query parameters**

| Name | Type | Default | Meaning |
|---|---|---|---|
| `include_inactive` | boolean | `false` | Also return retired decisions (`is_active = false`). |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "data": [
    {
      "code": "deliverable",
      "label": "Deliverable",
      "why_it_matters": "Everything else is priced against what is actually being made.",
      "default_question": "What exactly should I deliver?",
      "default_priority": "ask_first",
      "sort_order": 0,
      "is_active": true
    },
    {
      "code": "size_scope",
      "label": "Size or scope",
      "why_it_matters": "Size drives time and price more than any other detail.",
      "default_question": "How many pages or screens do you need?",
      "default_priority": "ask_first",
      "sort_order": 1,
      "is_active": true
    }
  ]
}
```

Abridged: the real response has all 11 rows from migration 0012, ordered by `sort_order`. Not paginated (reference data is small).

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CL** = 400 `invalid_query_parameter` (sets defined in §3.3).

#### 8.6 `GET /v1/notes`

List the fixed note texts that can be attached to a finding (for example "Budget range").

| | |
|---|---|
| Maps to PRD | Contradiction detection [R3-1] and number ambiguity [R3-3] notes |
| Maps to table | `note` |
| Flags | [F10](#9-flags) |
| Auth required | Yes. Role: any authenticated user (read-only reference data). |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "data": [
    {
      "code": "budget_range",
      "body": "Budget range"
    },
    {
      "code": "currency_or_magnitude_not_stated",
      "body": "Currency or magnitude not stated"
    },
    {
      "code": "later_may_be_correction",
      "body": "The later statement may be a correction."
    },
    {
      "code": "shared_figure",
      "body": "Same figure as another detail; unit or currency missing"
    },
    {
      "code": "single_page_may_not_fit",
      "body": "A single page may not fit these; confirm"
    }
  ]
}
```

Ordered by `code`. Not paginated.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable` (sets defined in §3.3).


### Reviews

#### 8.7 `GET /v1/reviews`

List the caller's saved reviews, newest first. Trashed reviews are hidden unless asked for.

| | |
|---|---|
| Maps to PRD | None (server-side saved history is not in the PRD; the roadmap item is local-only, PRD v3 §4.3) |
| Maps to table | `review`, with counts from views `v_latest_run` and `v_run_counts` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user (own reviews only, enforced by row-level security). |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |

**Query parameters**

| Name | Type | Default | Meaning |
|---|---|---|---|
| `limit` | integer | `25` | Page size, 1 to 100. |
| `cursor` | string | none | Opaque value from `page.next_cursor`. |
| `sort` | string | `-updated_at` | One of `updated_at`, `created_at`, `title`, `last_opened_at`; prefix `-` for descending. |
| `status` | string | `active` | `active` (not trashed), `trashed`, or `all`. |
| `q` | string | none | Case-insensitive substring of the title, 1 to 120 characters. |
| `updated_after` | timestamp | none | ISO 8601; only reviews updated at or after it. |
| `updated_before` | timestamp | none | ISO 8601; only reviews updated before it. |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "data": [
    {
      "id": "00000000-0000-4000-8000-0000000000b1",
      "title": "Website with changing page count",
      "last_opened_at": null,
      "latest_run_id": "00000000-0000-4000-8000-0000000000d1",
      "created_at": "2026-12-15T10:30:00Z",
      "updated_at": "2026-12-15T10:30:00Z",
      "deleted_at": null,
      "counts": {
        "confirmed": 1,
        "unclear": 0,
        "missing": 9,
        "conflict": 1,
        "quotes_verified": 5
      }
    }
  ],
  "page": {
    "limit": 25,
    "next_cursor": null,
    "has_more": false
  }
}
```

`counts` and `latest_run_id` are `null` for a review that has no run yet. Request bodies and source text are never returned in lists.

**Error responses**

| Status | `code` | When |
|---|---|---|
| 400 | `invalid_cursor` | `cursor` is malformed, or was issued for a different `sort` or `status`. |

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CL** = 400 `invalid_query_parameter` (sets defined in §3.3).

#### 8.8 `POST /v1/reviews`

Save a request: create a review and its round 0 source text in one transaction. The user must choose this explicitly ("Save this review"); the browser never calls it automatically (DATABASE.md §1.2).

| | |
|---|---|
| Maps to PRD | Paste input [M1] (text only); saving is not in the PRD |
| Maps to table | `review`, `source_text` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user. The review is owned by the caller. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |

**Request body**

| Field | Rules |
|---|---|
| `title` | string, required, 1 to 120 characters after trimming |
| `source_text.body` | string, required, 1 to 5,000 characters, stored exactly as sent (line endings included) |

Example:

```json
{
  "title": "Website with changing page count",
  "source_text": {
    "body": "I need a 5 page website. Actually make it 12 pages."
  }
}
```

**Success response**

Status: **201 Created, with `Location: /v1/reviews/{review_id}` and an `ETag`**.

```json
{
  "id": "00000000-0000-4000-8000-0000000000b1",
  "title": "Website with changing page count",
  "last_opened_at": null,
  "latest_run_id": null,
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:30:00Z",
  "deleted_at": null,
  "source_text": {
    "id": "00000000-0000-4000-8000-0000000000c1",
    "round_no": 0,
    "kind": "request",
    "body": "I need a 5 page website. Actually make it 12 pages.",
    "created_at": "2026-12-15T10:30:00Z"
  }
}
```

The 20-character minimum from the input screen is a client rule; the API only enforces the database limits.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed` (sets defined in §3.3).

#### 8.9 `GET /v1/reviews/{review_id}`

Return one review. A trashed review is still returned (with `deleted_at` set) so the client can offer Restore.

| | |
|---|---|
| Maps to PRD | None (saved history) |
| Maps to table | `review`, `v_latest_run` |
| Flags | [F3](#9-flags), [F5](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `review_id` (UUID) |

**Request body**

None.

**Success response**

Status: **200 OK, with an `ETag`**.

```json
{
  "id": "00000000-0000-4000-8000-0000000000b1",
  "title": "Website with changing page count",
  "last_opened_at": null,
  "latest_run_id": "00000000-0000-4000-8000-0000000000d1",
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:30:00Z",
  "deleted_at": null
}
```

`last_opened_at` is read-only and never set by the API (F5).

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found` (sets defined in §3.3).

#### 8.10 `PATCH /v1/reviews/{review_id}`

Rename a review.

| | |
|---|---|
| Maps to PRD | None (saved history) |
| Maps to table | `review` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `If-Match: <etag>` (optional); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `review_id` (UUID) |

**Request body**

| Field | Rules |
|---|---|
| `title` | string, required, 1 to 120 characters after trimming |

Example:

```json
{
  "title": "Bakery website (page count to confirm)"
}
```

**Success response**

Status: **200 OK**. Response header: `ETag`.

```json
{
  "id": "00000000-0000-4000-8000-0000000000b1",
  "title": "Bakery website (page count to confirm)",
  "last_opened_at": null,
  "latest_run_id": "00000000-0000-4000-8000-0000000000d1",
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:45:00Z",
  "deleted_at": null
}
```

**Error responses**

| Status | `code` | When |
|---|---|---|
| 409 | `review_trashed` | The review is in the trash. Restore it first. |

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).

#### 8.11 `DELETE /v1/reviews/{review_id}`

Move a review to the trash (soft delete). Everything under it becomes unreachable. The retention job deletes it for good after the retention period (DATABASE.md §8.5). There is no immediate hard delete (F6).

| | |
|---|---|
| Maps to PRD | None (saved history) |
| Maps to table | `review` |
| Flags | [F3](#9-flags), [F6](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `If-Match: <etag>` (optional); `X-Request-Id` (optional) |
| Path parameters | `review_id` (UUID) |

**Request body**

None.

**Success response**

Status: **204 No Content (also returned if the review was already in the trash)**.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).

#### 8.12 `POST /v1/reviews/{review_id}/restore`

Take a review out of the trash. This is the one verb-style URL in the API, used because "restore" is an action, not a field the client should edit.

| | |
|---|---|
| Maps to PRD | None (saved history) |
| Maps to table | `review` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `If-Match: <etag>` (optional); `X-Request-Id` (optional) |
| Path parameters | `review_id` (UUID) |

**Request body**

None.

**Success response**

Status: **200 OK (also returned if the review was not in the trash)**. Response header: `ETag`.

```json
{
  "id": "00000000-0000-4000-8000-0000000000b1",
  "title": "Website with changing page count",
  "last_opened_at": null,
  "latest_run_id": "00000000-0000-4000-8000-0000000000d1",
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T11:00:00Z",
  "deleted_at": null
}
```

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).


### Source texts

#### 8.13 `GET /v1/reviews/{review_id}/source-texts`

Return the client's original request (round 0) and any later client replies, in order.

| | |
|---|---|
| Maps to PRD | Original request view [M2]; client-reply loop [V2-2] |
| Maps to table | `source_text` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `review_id` (UUID) |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "data": [
    {
      "id": "00000000-0000-4000-8000-0000000000c1",
      "review_id": "00000000-0000-4000-8000-0000000000b1",
      "round_no": 0,
      "kind": "request",
      "body": "I need a 5 page website. Actually make it 12 pages.",
      "created_at": "2026-12-15T10:30:00Z"
    }
  ]
}
```

Not paginated: a review has one request and a handful of replies. Source texts are immutable, so there is no `ETag`.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found` (sets defined in §3.3).

#### 8.14 `POST /v1/reviews/{review_id}/source-texts`

Add a client reply as the next round (V2-2). The server sets `kind = reply` and `round_no`. Source texts can never be edited or deleted through the API, because findings quote them.

| | |
|---|---|
| Maps to PRD | Client-reply loop [V2-2] (V2, not MVP) |
| Maps to table | `source_text` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `review_id` (UUID) |

**Request body**

| Field | Rules |
|---|---|
| `body` | string, required, 1 to 5,000 characters, stored exactly as sent |

Example:

```json
{
  "body": "Budget is ₹45,000. We need it by 20 January."
}
```

**Success response**

Status: **201 Created, with `Location: /v1/reviews/{review_id}/source-texts`**.

```json
{
  "id": "00000000-0000-4000-8000-0000000000c2",
  "review_id": "00000000-0000-4000-8000-0000000000b1",
  "round_no": 1,
  "kind": "reply",
  "body": "Budget is ₹45,000. We need it by 20 January.",
  "created_at": "2026-12-15T11:10:00Z"
}
```

**Error responses**

| Status | `code` | When |
|---|---|---|
| 409 | `round_conflict` | Another reply took the same round number at the same moment. Fetch the list and send again. |

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed`; **CP** = 404 `not_found` (sets defined in §3.3).


### Runs

#### 8.15 `GET /v1/reviews/{review_id}/runs`

List the engine runs of a review, newest first. Every press of Review (and "Replace and review again") adds a run; old runs stay as history.

| | |
|---|---|
| Maps to PRD | Re-run with edits (PRD v3 §7.1 flow D); change history [V2-2] |
| Maps to table | `engine_run`, counts from `v_run_counts` |
| Flags | [F3](#9-flags), [F12](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `review_id` (UUID) |

**Query parameters**

| Name | Type | Default | Meaning |
|---|---|---|---|
| `limit` | integer | `25` | 1 to 100. |
| `cursor` | string | none | From `page.next_cursor`. |
| `sort` | string | `-created_at` | `created_at` or `-created_at`. |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "data": [
    {
      "id": "00000000-0000-4000-8000-0000000000d1",
      "review_id": "00000000-0000-4000-8000-0000000000b1",
      "rounds_included": 0,
      "engine_version": "2.0.0",
      "rules_version": "2026-12-15",
      "max_input_chars": 5000,
      "truncated_at": null,
      "dropped_count": 0,
      "language_notice": false,
      "created_at": "2026-12-15T10:30:00Z",
      "counts": {
        "confirmed": 1,
        "unclear": 0,
        "missing": 9,
        "conflict": 1,
        "quotes_verified": 5
      }
    }
  ],
  "page": {
    "limit": 25,
    "next_cursor": null,
    "has_more": false
  }
}
```

**Error responses**

| Status | `code` | When |
|---|---|---|
| 400 | `invalid_cursor` | `cursor` is malformed or was issued for a different `sort`. |

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CL** = 400 `invalid_query_parameter`; **CP** = 404 `not_found` (sets defined in §3.3).

#### 8.16 `POST /v1/reviews/{review_id}/runs`

Save the result of one engine run: the run, its findings and quotes, and the editable brief, summary, checklist and questions, all in one transaction. The browser engine does the analysis; the server stores the result and re-checks the evidence rules. If anything fails, nothing is saved.

| | |
|---|---|
| Maps to PRD | Review request and "Replace and review again" [M3 to M11, R3-1, R3-2, R3-3] |
| Maps to table | `engine_run`, `finding`, `finding_quote`, `finding_note`, `brief_field`, `brief_field_source`, `project_summary`, `summary_clause`, `summary_clause_source`, `checklist_item`, `question`, `question_finding`, `question_message` |
| Flags | [F3](#9-flags), [F8](#9-flags), [F11](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `review_id` (UUID) |

**Request body**

| Field | Type | Required | Rules |
|---|---|---|---|
| rounds_included | integer | yes | 0 up to the highest existing `round_no`. How many source texts the engine read. |
| engine_version, rules_version | string | yes | 1 to 40 characters each. Stored as given; the server does not compare them with anything. |
| max_input_chars | integer | yes | Greater than 0. The client's input limit when it ran (5,000 today). |
| truncated_at | integer or null | yes | `null`, or a character position greater than 0 and not above `max_input_chars`. |
| dropped_count, language_notice | integer, boolean | yes | `dropped_count` 0 or more: findings the client's evidence guard removed before sending. |
| findings[] | array | yes | 1 to 200 items, in display order (array index becomes `position`). Each: `stable_key` (1 to 80 chars, unique in the request), `kind` (`confirmed`, `unclear`, `missing`, `conflict`, `check`), exactly one of `decision_code` or `extra_category` (`responsibility`, `constraint`, `exclusion`), `title` (1 to 120), `value` (1 to 500, or omitted; never on `missing`), `reason` (`hedged`, `vague_term`, `negated`, `number_unreadable`; only on `unclear`), `notes[]` (codes from `/v1/notes`), `quotes[]`, and for a conflict `replaces[]` (exactly two `stable_key`s of Confirmed findings in the same request). |
| findings[].quotes[] | array | per kind | `missing`: none. `confirmed`: 1. `unclear`: 1 or 2. `conflict` and `check`: 2. Each: `round_no`, `start_offset`, `end_offset` (UTF-16 code units, end exclusive), `quote_text`. The quote must equal the source text between the offsets. |
| brief_fields[] | array | yes | 0 to 40 items. Each: `decision_code` or `custom_label` (1 to 60), `value` (1 to 2,000 or `null` for "To be confirmed"), `conflict_note` (1 to 500, only when `value` is `null`), `source_finding_keys[]` (Confirmed findings that are not replaced by a conflict). A non-null `value` needs at least one source. |
| summary.clauses[] | array | yes | 0 to 20 items. Each: `clause_kind` (`fact` or `count`), `body` (1 to 500), `source_finding_keys[]`. A `fact` needs at least one source; a `count` has none. |
| checklist_items[] | array | yes | 0 to 100 items. Each: `body` (1 to 500), `status` (`confirmed`, `to_be_confirmed`), `is_conflicting` (a conflicting item must be `to_be_confirmed`), `source_finding_key` (required when `confirmed`). |
| questions[] | array | yes | 0 to 50 items, at most one per `decision_code`. Each: `decision_code`, `kind` (`gap`, `choice`, `number`), `priority_tier` (`ask_first`, `ask_next`, `can_wait`), `body` (1 to 500), `why_we_ask` (1 to 300), `is_selected`, `finding_keys[]`. |

Example:

```json
{
  "rounds_included": 0,
  "engine_version": "2.0.0",
  "rules_version": "2026-12-15",
  "max_input_chars": 5000,
  "truncated_at": null,
  "dropped_count": 0,
  "language_notice": false,
  "findings": [
    {
      "stable_key": "deliverable:16-23",
      "kind": "confirmed",
      "decision_code": "deliverable",
      "title": "Deliverable",
      "value": "Website",
      "quotes": [
        {
          "round_no": 0,
          "start_offset": 16,
          "end_offset": 23,
          "quote_text": "website"
        }
      ]
    },
    {
      "stable_key": "size_scope:9-15",
      "kind": "confirmed",
      "decision_code": "size_scope",
      "title": "Number of pages",
      "value": "5 pages",
      "quotes": [
        {
          "round_no": 0,
          "start_offset": 9,
          "end_offset": 15,
          "quote_text": "5 page"
        }
      ]
    },
    {
      "stable_key": "size_scope:42-50",
      "kind": "confirmed",
      "decision_code": "size_scope",
      "title": "Number of pages",
      "value": "12 pages",
      "quotes": [
        {
          "round_no": 0,
          "start_offset": 42,
          "end_offset": 50,
          "quote_text": "12 pages"
        }
      ]
    },
    {
      "stable_key": "conflict:size_scope",
      "kind": "conflict",
      "decision_code": "size_scope",
      "title": "Number of pages",
      "replaces": [
        "size_scope:9-15",
        "size_scope:42-50"
      ],
      "notes": [
        "later_may_be_correction"
      ],
      "quotes": [
        {
          "round_no": 0,
          "start_offset": 9,
          "end_offset": 15,
          "quote_text": "5 page"
        },
        {
          "round_no": 0,
          "start_offset": 42,
          "end_offset": 50,
          "quote_text": "12 pages"
        }
      ]
    },
    {
      "stable_key": "missing:budget",
      "kind": "missing",
      "decision_code": "budget",
      "title": "Budget"
    },
    {
      "stable_key": "missing:deadline",
      "kind": "missing",
      "decision_code": "deadline",
      "title": "Deadline"
    }
  ],
  "brief_fields": [
    {
      "decision_code": "deliverable",
      "value": "Website",
      "source_finding_keys": [
        "deliverable:16-23"
      ]
    },
    {
      "decision_code": "size_scope",
      "value": null,
      "conflict_note": "Client gave conflicting details: 5 page and 12 pages",
      "source_finding_keys": []
    },
    {
      "decision_code": "deadline",
      "value": null,
      "source_finding_keys": []
    },
    {
      "decision_code": "budget",
      "value": null,
      "source_finding_keys": []
    }
  ],
  "summary": {
    "clauses": [
      {
        "clause_kind": "fact",
        "body": "Confirmed so far: deliverable, website.",
        "source_finding_keys": [
          "deliverable:16-23"
        ]
      },
      {
        "clause_kind": "count",
        "body": "9 decisions still need confirming.",
        "source_finding_keys": []
      },
      {
        "clause_kind": "count",
        "body": "1 conflicting detail needs a decision.",
        "source_finding_keys": []
      }
    ]
  },
  "checklist_items": [
    {
      "body": "Website",
      "status": "confirmed",
      "is_conflicting": false,
      "source_finding_key": "deliverable:16-23"
    },
    {
      "body": "To be confirmed: Size and scope (conflicting)",
      "status": "to_be_confirmed",
      "is_conflicting": true,
      "source_finding_key": "conflict:size_scope"
    }
  ],
  "questions": [
    {
      "decision_code": "size_scope",
      "kind": "choice",
      "priority_tier": "ask_first",
      "body": "You wrote \"5 page\" and also \"12 pages\". Which one should we go with?",
      "why_we_ask": "Two different page counts were given.",
      "is_selected": true,
      "finding_keys": [
        "conflict:size_scope"
      ]
    },
    {
      "decision_code": "budget",
      "kind": "gap",
      "priority_tier": "ask_first",
      "body": "What budget have you set, and in which currency?",
      "why_we_ask": "The request does not settle this.",
      "is_selected": true,
      "finding_keys": [
        "missing:budget"
      ]
    },
    {
      "decision_code": "deadline",
      "kind": "gap",
      "priority_tier": "ask_first",
      "body": "What is the exact date you need this by?",
      "why_we_ask": "The request does not settle this.",
      "is_selected": true,
      "finding_keys": [
        "missing:deadline"
      ]
    }
  ]
}
```

Abridged example: 6 of the usual 13 findings (2 of the 9 Missing ones), 4 of 11 brief fields, and 3 questions. The server also creates the run's `project_summary` and `question_message` rows (with the default greeting). Offsets are UTF-16 code units, exactly as the browser engine produces them; the server converts them to the database's character offsets and converts back when reading (§2.5).

**Success response**

Status: **201 Created, with `Location: /v1/runs/{run_id}`**.

```json
{
  "id": "00000000-0000-4000-8000-0000000000d2",
  "review_id": "00000000-0000-4000-8000-0000000000b1",
  "rounds_included": 0,
  "engine_version": "2.0.0",
  "rules_version": "2026-12-15",
  "max_input_chars": 5000,
  "truncated_at": null,
  "dropped_count": 0,
  "language_notice": false,
  "created_at": "2026-12-15T10:30:00Z",
  "counts": {
    "confirmed": 1,
    "unclear": 0,
    "missing": 2,
    "conflict": 1,
    "quotes_verified": 5
  },
  "created": {
    "findings": 6,
    "brief_fields": 4,
    "summary_clauses": 3,
    "checklist_items": 2,
    "questions": 3
  },
  "finding_ids": {
    "deliverable:16-23": "00000000-0000-4000-8000-000000000401",
    "size_scope:9-15": "00000000-0000-4000-8000-000000000402",
    "size_scope:42-50": "00000000-0000-4000-8000-000000000403",
    "conflict:size_scope": "00000000-0000-4000-8000-000000000404",
    "missing:budget": "00000000-0000-4000-8000-000000000405",
    "missing:deadline": "00000000-0000-4000-8000-000000000406"
  }
}
```

`finding_ids` maps each `stable_key` to the new finding id. The `counts` shown are what the database view returned for this exact payload.

**Error responses**

| Status | `code` | When |
|---|---|---|
| 422 | `evidence_mismatch` | A quote is not an exact slice of its source text, or names a source text from another review. `details` names the finding by `stable_key` and `quote_index`. |
| 422 | `finding_shape_invalid` | Wrong number of quotes for the kind, or quote indexes are not 0 and 1. |
| 422 | `conflict_sources_invalid` | A conflict does not replace exactly two Confirmed findings, or a finding is replaced by something that is not a conflict. |
| 422 | `source_not_confirmed` | A brief field, summary clause or question cites a finding that is not Confirmed, or one that a conflict replaced. |
| 422 | `unsourced_value` | A brief value or a `fact` clause has no source finding. |
| 422 | `duplicate_topic` | Two questions (or two brief fields) use the same `decision_code`. |
| 422 | `unknown_reference` | A `decision_code`, note code, `round_no` or `stable_key` does not exist. |

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed`; **CP** = 404 `not_found` (sets defined in §3.3).

Example (`422 evidence_mismatch`):

```json
{
  "error": {
    "status": 422,
    "code": "evidence_mismatch",
    "message": "The quote does not match the text it points to.",
    "request_id": "req_01JF3K9T2X",
    "details": [
      {
        "field": "findings[1].quotes[0]",
        "code": "quote_not_in_text",
        "message": "The text at these offsets is not the quoted text.",
        "stable_key": "size_scope:9-15"
      }
    ]
  }
}
```

#### 8.17 `GET /v1/runs/{run_id}`

Return one run with the counts for the summary bar. Use `include` to fetch the findings, brief, summary, checklist and questions in the same request, which is how a saved review is opened.

| | |
|---|---|
| Maps to PRD | Summary bar and review screens (PRD v3 §7.1 flow A; R3-1 Conflict count) |
| Maps to table | `engine_run`, `v_run_counts` (and the tables of whatever `include` asks for) |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `run_id` (UUID) |

**Query parameters**

| Name | Type | Default | Meaning |
|---|---|---|---|
| `include` | string | none | Comma-separated: `findings`, `brief_fields`, `summary`, `checklist_items`, `questions`, `question_message`, or `all`. Included lists use the same defaults as their own endpoints. |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "id": "00000000-0000-4000-8000-0000000000d1",
  "review_id": "00000000-0000-4000-8000-0000000000b1",
  "rounds_included": 0,
  "engine_version": "2.0.0",
  "rules_version": "2026-12-15",
  "max_input_chars": 5000,
  "truncated_at": null,
  "dropped_count": 0,
  "language_notice": false,
  "created_at": "2026-12-15T10:30:00Z",
  "counts": {
    "confirmed": 1,
    "unclear": 0,
    "missing": 9,
    "conflict": 1,
    "quotes_verified": 5
  },
  "summary": {
    "run_id": "00000000-0000-4000-8000-0000000000d1",
    "edited_text": null,
    "text": "Confirmed so far: deliverable, website. 9 decisions still need confirming. 1 conflicting detail needs a decision.",
    "clauses": [
      {
        "id": "00000000-0000-4000-8000-0000000000f1",
        "clause_kind": "fact",
        "body": "Confirmed so far: deliverable, website.",
        "position": 0,
        "source_finding_ids": [
          "00000000-0000-4000-8000-0000000000e1"
        ]
      },
      {
        "id": "00000000-0000-4000-8000-0000000000f2",
        "clause_kind": "count",
        "body": "9 decisions still need confirming.",
        "position": 1,
        "source_finding_ids": []
      },
      {
        "id": "00000000-0000-4000-8000-0000000000f3",
        "clause_kind": "count",
        "body": "1 conflicting detail needs a decision.",
        "position": 2,
        "source_finding_ids": []
      }
    ],
    "created_at": "2026-12-15T10:30:00Z",
    "updated_at": "2026-12-15T10:30:00Z"
  }
}
```

Shown with `include=summary`.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CL** = 400 `invalid_query_parameter`; **CP** = 404 `not_found` (sets defined in §3.3).


### Findings

Findings are immutable evidence: they are created only inside `POST /runs`. `POST`, `PUT`, `PATCH` and `DELETE` on these URLs return `405 method_not_allowed` with `Allow: GET`. Source texts and reference data are read-only in the same way.

#### 8.18 `GET /v1/runs/{run_id}/findings`

List the findings of a run with their quotes and notes: the Findings tab and the highlights in the original text. Findings replaced by a conflict are hidden unless asked for, so the counts match the summary bar.

| | |
|---|---|
| Maps to PRD | Findings and quotes [M3, M4, M6, M7, M8], Conflict card [R3-1], number flags [R3-3] |
| Maps to table | `finding`, `finding_quote`, `finding_note`, `note` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `run_id` (UUID) |

**Query parameters**

| Name | Type | Default | Meaning |
|---|---|---|---|
| `kind` | string | all kinds | Comma-separated: `confirmed`, `unclear`, `missing`, `conflict`, `check`. |
| `decision_code` | string | all | Comma-separated codes from `/v1/decisions`. |
| `include_superseded` | boolean | `false` | Also return Confirmed findings that a conflict replaced. |
| `sort` | string | `group` | `group` = Conflict, Confirmed, Unclear and Check this, Missing (the tab order, then `position`); `position` or `-position` = order of appearance. |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "data": [
    {
      "id": "00000000-0000-4000-8000-0000000000e4",
      "run_id": "00000000-0000-4000-8000-0000000000d1",
      "stable_key": "conflict:size_scope",
      "kind": "conflict",
      "decision_code": "size_scope",
      "extra_category": null,
      "reason": null,
      "title": "Number of pages",
      "value": null,
      "superseded_by_id": null,
      "position": 3,
      "replaces": [
        "00000000-0000-4000-8000-0000000000e2",
        "00000000-0000-4000-8000-0000000000e3"
      ],
      "notes": [
        {
          "code": "later_may_be_correction",
          "body": "The later statement may be a correction."
        }
      ],
      "quotes": [
        {
          "quote_index": 0,
          "round_no": 0,
          "source_text_id": "00000000-0000-4000-8000-0000000000c1",
          "start_offset": 9,
          "end_offset": 15,
          "quote_text": "5 page"
        },
        {
          "quote_index": 1,
          "round_no": 0,
          "source_text_id": "00000000-0000-4000-8000-0000000000c1",
          "start_offset": 42,
          "end_offset": 50,
          "quote_text": "12 pages"
        }
      ],
      "created_at": "2026-12-15T10:30:00Z"
    },
    {
      "id": "00000000-0000-4000-8000-0000000000e1",
      "run_id": "00000000-0000-4000-8000-0000000000d1",
      "stable_key": "deliverable:16-23",
      "kind": "confirmed",
      "decision_code": "deliverable",
      "extra_category": null,
      "reason": null,
      "title": "Deliverable",
      "value": "Website",
      "superseded_by_id": null,
      "position": 0,
      "replaces": [],
      "notes": [],
      "quotes": [
        {
          "quote_index": 0,
          "round_no": 0,
          "source_text_id": "00000000-0000-4000-8000-0000000000c1",
          "start_offset": 16,
          "end_offset": 23,
          "quote_text": "website"
        }
      ],
      "created_at": "2026-12-15T10:30:00Z"
    },
    {
      "id": "00000000-0000-4000-8000-0000000000e5",
      "run_id": "00000000-0000-4000-8000-0000000000d1",
      "stable_key": "missing:budget",
      "kind": "missing",
      "decision_code": "budget",
      "extra_category": null,
      "reason": null,
      "title": "Budget",
      "value": null,
      "superseded_by_id": null,
      "position": 4,
      "replaces": [],
      "notes": [],
      "quotes": [],
      "created_at": "2026-12-15T10:30:00Z"
    }
  ]
}
```

Abridged: the seed run has 11 live findings (13 with `include_superseded=true`). Not paginated: a run has tens of findings and a request can carry at most 200. Findings are immutable, so there is no `ETag`.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CL** = 400 `invalid_query_parameter`; **CP** = 404 `not_found` (sets defined in §3.3).

#### 8.19 `GET /v1/findings/{finding_id}`

Return one finding: both quotes for a conflict, the two findings it replaced, and its notes. Used when a card is selected.

| | |
|---|---|
| Maps to PRD | Click-to-highlight [M8], Conflict card [R3-1] |
| Maps to table | `finding`, `finding_quote`, `finding_note`, `note` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `finding_id` (UUID) |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "id": "00000000-0000-4000-8000-0000000000e4",
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "stable_key": "conflict:size_scope",
  "kind": "conflict",
  "decision_code": "size_scope",
  "extra_category": null,
  "reason": null,
  "title": "Number of pages",
  "value": null,
  "superseded_by_id": null,
  "position": 3,
  "replaces": [
    "00000000-0000-4000-8000-0000000000e2",
    "00000000-0000-4000-8000-0000000000e3"
  ],
  "notes": [
    {
      "code": "later_may_be_correction",
      "body": "The later statement may be a correction."
    }
  ],
  "quotes": [
    {
      "quote_index": 0,
      "round_no": 0,
      "source_text_id": "00000000-0000-4000-8000-0000000000c1",
      "start_offset": 9,
      "end_offset": 15,
      "quote_text": "5 page"
    },
    {
      "quote_index": 1,
      "round_no": 0,
      "source_text_id": "00000000-0000-4000-8000-0000000000c1",
      "start_offset": 42,
      "end_offset": 50,
      "quote_text": "12 pages"
    }
  ],
  "created_at": "2026-12-15T10:30:00Z"
}
```

For a replaced finding, `superseded_by_id` holds the conflict's id; for a conflict, `replaces` holds the two ids.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found` (sets defined in §3.3).


### Brief fields

#### 8.20 `GET /v1/runs/{run_id}/brief-fields`

List the draft brief, one field per decision. A `value` of `null` means "To be confirmed".

| | |
|---|---|
| Maps to PRD | Draft brief [M9], conflict note [R3-1], per-field sentences [R3-2] |
| Maps to table | `brief_field`, `brief_field_source`, `decision` |
| Flags | [F3](#9-flags), [F7](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `run_id` (UUID) |

**Query parameters**

| Name | Type | Default | Meaning |
|---|---|---|---|
| `unresolved` | boolean | all | `true`: only fields with `value = null`; `false`: only fields with a value. |
| `sort` | string | `position` | `position` or `-position`. |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "data": [
    {
      "id": "00000000-0000-4000-8000-000000000201",
      "run_id": "00000000-0000-4000-8000-0000000000d1",
      "decision_code": "deliverable",
      "custom_label": null,
      "label": "Deliverable",
      "value": "Website",
      "conflict_note": null,
      "is_edited": false,
      "position": 0,
      "source_finding_ids": [
        "00000000-0000-4000-8000-0000000000e1"
      ],
      "created_at": "2026-12-15T10:30:00Z",
      "updated_at": "2026-12-15T10:30:00Z"
    },
    {
      "id": "00000000-0000-4000-8000-000000000202",
      "run_id": "00000000-0000-4000-8000-0000000000d1",
      "decision_code": "size_scope",
      "custom_label": null,
      "label": "Size or scope",
      "value": null,
      "conflict_note": "Client gave conflicting details: 5 page and 12 pages",
      "is_edited": false,
      "position": 1,
      "source_finding_ids": [],
      "created_at": "2026-12-15T10:30:00Z",
      "updated_at": "2026-12-15T10:30:00Z"
    }
  ]
}
```

Abridged: 11 fields in the seed run. `label` comes from `decision.label` or `custom_label`. Not paginated.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CL** = 400 `invalid_query_parameter`; **CP** = 404 `not_found` (sets defined in §3.3).

#### 8.21 `PATCH /v1/brief-fields/{brief_field_id}`

Edit one brief field. Sending `null` puts the field back to "To be confirmed". The server marks the field as edited, and removes the conflict note when a value is typed (the database does not allow a conflict note on a field that has a value).

| | |
|---|---|
| Maps to PRD | Edit the brief [M9, M12] |
| Maps to table | `brief_field` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `If-Match: <etag>` (optional); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `brief_field_id` (UUID) |

**Request body**

| Field | Rules |
|---|---|
| `value` | string (1 to 2,000 characters after trimming) or `null`, required |

Example:

```json
{
  "value": "12 pages"
}
```

**Success response**

Status: **200 OK**. Response header: `ETag`.

```json
{
  "id": "00000000-0000-4000-8000-000000000202",
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "decision_code": "size_scope",
  "custom_label": null,
  "label": "Size or scope",
  "value": "12 pages",
  "conflict_note": null,
  "is_edited": true,
  "position": 1,
  "source_finding_ids": [],
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:50:00Z"
}
```

Source links stay. Re-running Review creates a new run; the edit stays with the run it was made on.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).


### Project summary

#### 8.22 `GET /v1/runs/{run_id}/summary`

Return the project summary paragraph and the clauses it is built from, with the Confirmed findings each fact clause traces to.

| | |
|---|---|
| Maps to PRD | Project summary [R3-2] |
| Maps to table | `project_summary`, `summary_clause`, `summary_clause_source` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `run_id` (UUID) |

**Request body**

None.

**Success response**

Status: **200 OK**. Response header: `ETag`.

```json
{
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "edited_text": null,
  "text": "Confirmed so far: deliverable, website. 9 decisions still need confirming. 1 conflicting detail needs a decision.",
  "clauses": [
    {
      "id": "00000000-0000-4000-8000-0000000000f1",
      "clause_kind": "fact",
      "body": "Confirmed so far: deliverable, website.",
      "position": 0,
      "source_finding_ids": [
        "00000000-0000-4000-8000-0000000000e1"
      ]
    },
    {
      "id": "00000000-0000-4000-8000-0000000000f2",
      "clause_kind": "count",
      "body": "9 decisions still need confirming.",
      "position": 1,
      "source_finding_ids": []
    },
    {
      "id": "00000000-0000-4000-8000-0000000000f3",
      "clause_kind": "count",
      "body": "1 conflicting detail needs a decision.",
      "position": 2,
      "source_finding_ids": []
    }
  ],
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:30:00Z"
}
```

`text` is computed: `edited_text` if the user wrote one, otherwise the clause bodies joined by a space.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found` (sets defined in §3.3).

#### 8.23 `PATCH /v1/runs/{run_id}/summary`

Replace the summary text with the user's own wording, or send `null` to go back to the generated clauses. Clauses are never changed.

| | |
|---|---|
| Maps to PRD | Edit the summary [R3-2] |
| Maps to table | `project_summary` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `If-Match: <etag>` (optional); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `run_id` (UUID) |

**Request body**

| Field | Rules |
|---|---|
| `edited_text` | string (1 to 4,000 characters after trimming) or `null`, required |

Example:

```json
{
  "edited_text": "Website for a bakery. Page count still to be agreed."
}
```

**Success response**

Status: **200 OK**. Response header: `ETag`.

```json
{
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "edited_text": "Website for a bakery. Page count still to be agreed.",
  "text": "Website for a bakery. Page count still to be agreed.",
  "clauses": [
    {
      "id": "00000000-0000-4000-8000-0000000000f1",
      "clause_kind": "fact",
      "body": "Confirmed so far: deliverable, website.",
      "position": 0,
      "source_finding_ids": [
        "00000000-0000-4000-8000-0000000000e1"
      ]
    },
    {
      "id": "00000000-0000-4000-8000-0000000000f2",
      "clause_kind": "count",
      "body": "9 decisions still need confirming.",
      "position": 1,
      "source_finding_ids": []
    },
    {
      "id": "00000000-0000-4000-8000-0000000000f3",
      "clause_kind": "count",
      "body": "1 conflicting detail needs a decision.",
      "position": 2,
      "source_finding_ids": []
    }
  ],
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:55:00Z"
}
```

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).


### Checklist

#### 8.24 `GET /v1/runs/{run_id}/checklist-items`

List the deliverables checklist. Removed items are hidden unless asked for.

| | |
|---|---|
| Maps to PRD | Deliverables checklist [M10] |
| Maps to table | `checklist_item` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `run_id` (UUID) |

**Query parameters**

| Name | Type | Default | Meaning |
|---|---|---|---|
| `status` | string | all | `confirmed` or `to_be_confirmed`. |
| `is_done` | boolean | all | Ticked or not. |
| `include_deleted` | boolean | `false` | Also return removed items (for Undo after a reload). |
| `sort` | string | `position` | `position` or `-position`. |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "data": [
    {
      "id": "00000000-0000-4000-8000-000000000301",
      "run_id": "00000000-0000-4000-8000-0000000000d1",
      "body": "Website",
      "status": "confirmed",
      "is_conflicting": false,
      "source_finding_id": "00000000-0000-4000-8000-0000000000e1",
      "is_done": false,
      "is_user_added": false,
      "is_edited": false,
      "position": 0,
      "created_at": "2026-12-15T10:30:00Z",
      "updated_at": "2026-12-15T10:30:00Z",
      "deleted_at": null
    },
    {
      "id": "00000000-0000-4000-8000-000000000302",
      "run_id": "00000000-0000-4000-8000-0000000000d1",
      "body": "To be confirmed: Size and scope (conflicting)",
      "status": "to_be_confirmed",
      "is_conflicting": true,
      "source_finding_id": "00000000-0000-4000-8000-0000000000e4",
      "is_done": false,
      "is_user_added": false,
      "is_edited": false,
      "position": 1,
      "created_at": "2026-12-15T10:30:00Z",
      "updated_at": "2026-12-15T10:30:00Z",
      "deleted_at": null
    }
  ]
}
```

Not paginated (at most 100 items per run).

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CL** = 400 `invalid_query_parameter`; **CP** = 404 `not_found` (sets defined in §3.3).

#### 8.25 `POST /v1/runs/{run_id}/checklist-items`

Add the user's own checklist item. It is marked `is_user_added`, never conflicting, and goes to the end.

| | |
|---|---|
| Maps to PRD | Add checklist items [M10] |
| Maps to table | `checklist_item` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `run_id` (UUID) |

**Request body**

| Field | Rules |
|---|---|
| `body` | string, required, 1 to 500 characters after trimming |
| `status` | `to_be_confirmed` (default) or `confirmed` |

Example:

```json
{
  "body": "Logo files from the client",
  "status": "to_be_confirmed"
}
```

**Success response**

Status: **201 Created, with `Location: /v1/checklist-items/{id}`**. Response header: `ETag`.

```json
{
  "id": "00000000-0000-4000-8000-000000000303",
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "body": "Logo files from the client",
  "status": "to_be_confirmed",
  "is_conflicting": false,
  "source_finding_id": null,
  "is_done": false,
  "is_user_added": true,
  "is_edited": false,
  "position": 2,
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:30:00Z",
  "deleted_at": null
}
```

**Error responses**

| Status | `code` | When |
|---|---|---|
| 422 | `validation_failed` | The run already has 100 live items (`details[].code = too_many_items`). |

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed`; **CP** = 404 `not_found` (sets defined in §3.3).

#### 8.26 `PATCH /v1/checklist-items/{checklist_item_id}`

Tick or untick an item, or edit its text. Editing the text marks the item as edited.

| | |
|---|---|
| Maps to PRD | Tick and edit checklist items [M10, M12] |
| Maps to table | `checklist_item` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `If-Match: <etag>` (optional); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `checklist_item_id` (UUID) |

**Request body**

| Field | Rules |
|---|---|
| `is_done` | boolean, optional |
| `body` | string, optional, 1 to 500 characters after trimming. At least one field is required. |

Example:

```json
{
  "is_done": true
}
```

**Success response**

Status: **200 OK**. Response header: `ETag`.

```json
{
  "id": "00000000-0000-4000-8000-000000000301",
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "body": "Website",
  "status": "confirmed",
  "is_conflicting": false,
  "source_finding_id": "00000000-0000-4000-8000-0000000000e1",
  "is_done": true,
  "is_user_added": false,
  "is_edited": false,
  "position": 0,
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:52:00Z",
  "deleted_at": null
}
```

**Error responses**

| Status | `code` | When |
|---|---|---|
| 404 | `not_found` | Also returned for an item that was removed (restore it first). |

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).

#### 8.27 `DELETE /v1/checklist-items/{checklist_item_id}`

Remove an item (soft delete, so Undo works).

| | |
|---|---|
| Maps to PRD | Remove checklist items [M10] |
| Maps to table | `checklist_item` |
| Flags | [F3](#9-flags), [F16](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `If-Match: <etag>` (optional); `X-Request-Id` (optional) |
| Path parameters | `checklist_item_id` (UUID) |

**Request body**

None.

**Success response**

Status: **204 No Content (also returned if already removed)**.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).

#### 8.28 `POST /v1/checklist-items/{checklist_item_id}/restore`

Undo a removal.

| | |
|---|---|
| Maps to PRD | Undo remove [M10] |
| Maps to table | `checklist_item` |
| Flags | [F3](#9-flags), [F16](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `If-Match: <etag>` (optional); `X-Request-Id` (optional) |
| Path parameters | `checklist_item_id` (UUID) |

**Request body**

None.

**Success response**

Status: **200 OK (also returned if the item was not removed)**. Response header: `ETag`.

```json
{
  "id": "00000000-0000-4000-8000-000000000301",
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "body": "Website",
  "status": "confirmed",
  "is_conflicting": false,
  "source_finding_id": "00000000-0000-4000-8000-0000000000e1",
  "is_done": false,
  "is_user_added": false,
  "is_edited": false,
  "position": 0,
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:30:00Z",
  "deleted_at": null
}
```

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).


### Questions

#### 8.29 `GET /v1/runs/{run_id}/questions`

List the client questions in the order of the Questions tab: Ask first, Ask next, Can wait.

| | |
|---|---|
| Maps to PRD | Client questions [M11], choice question [R3-1], number question [R3-3] |
| Maps to table | `question`, `question_finding` |
| Flags | [F3](#9-flags), [F7](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `run_id` (UUID) |

**Query parameters**

| Name | Type | Default | Meaning |
|---|---|---|---|
| `priority_tier` | string | all | Comma-separated: `ask_first`, `ask_next`, `can_wait`. |
| `is_selected` | boolean | all | Included in the copied message or not. |
| `include_deleted` | boolean | `false` | Also return removed questions. |
| `sort` | string | `tier` | `tier` (tier order, then `position`), `position` or `-position`. |

**Request body**

None.

**Success response**

Status: **200 OK**.

```json
{
  "data": [
    {
      "id": "00000000-0000-4000-8000-000000000101",
      "run_id": "00000000-0000-4000-8000-0000000000d1",
      "decision_code": "size_scope",
      "kind": "choice",
      "priority_tier": "ask_first",
      "body": "You wrote \"5 page\" and also \"12 pages\". Which one should we go with?",
      "why_we_ask": "Two different page counts were given.",
      "is_selected": true,
      "is_edited": false,
      "position": 0,
      "finding_ids": [
        "00000000-0000-4000-8000-0000000000e4"
      ],
      "created_at": "2026-12-15T10:30:00Z",
      "updated_at": "2026-12-15T10:30:00Z",
      "deleted_at": null
    },
    {
      "id": "00000000-0000-4000-8000-000000000102",
      "run_id": "00000000-0000-4000-8000-0000000000d1",
      "decision_code": "budget",
      "kind": "gap",
      "priority_tier": "ask_first",
      "body": "What budget have you set, and in which currency?",
      "why_we_ask": "The request does not settle this.",
      "is_selected": true,
      "is_edited": false,
      "position": 5,
      "finding_ids": [
        "00000000-0000-4000-8000-0000000000e5"
      ],
      "created_at": "2026-12-15T10:30:00Z",
      "updated_at": "2026-12-15T10:30:00Z",
      "deleted_at": null
    }
  ]
}
```

Abridged: the seed run has 10 live questions. Not paginated (at most 50 per run).

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CL** = 400 `invalid_query_parameter`; **CP** = 404 `not_found` (sets defined in §3.3).

#### 8.30 `PATCH /v1/questions/{question_id}`

Edit a question's wording or choose whether it goes into the copied message.

| | |
|---|---|
| Maps to PRD | Edit and select questions [M11, M12] |
| Maps to table | `question` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `If-Match: <etag>` (optional); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `question_id` (UUID) |

**Request body**

| Field | Rules |
|---|---|
| `is_selected` | boolean, optional |
| `body` | string, optional, 1 to 500 characters after trimming. At least one field is required. |

Example:

```json
{
  "body": "Which page count do you want: 5 or 12?"
}
```

**Success response**

Status: **200 OK**. Response header: `ETag`.

```json
{
  "id": "00000000-0000-4000-8000-000000000101",
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "decision_code": "size_scope",
  "kind": "choice",
  "priority_tier": "ask_first",
  "body": "Which page count do you want: 5 or 12?",
  "why_we_ask": "Two different page counts were given.",
  "is_selected": true,
  "is_edited": true,
  "position": 0,
  "finding_ids": [
    "00000000-0000-4000-8000-0000000000e4"
  ],
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:58:00Z",
  "deleted_at": null
}
```

**Error responses**

| Status | `code` | When |
|---|---|---|
| 404 | `not_found` | Also returned for a question that was removed. |

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).

#### 8.31 `DELETE /v1/questions/{question_id}`

Remove a question (soft delete). The topic can be asked again afterwards.

| | |
|---|---|
| Maps to PRD | Remove questions [M11] |
| Maps to table | `question` |
| Flags | [F3](#9-flags), [F16](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `If-Match: <etag>` (optional); `X-Request-Id` (optional) |
| Path parameters | `question_id` (UUID) |

**Request body**

None.

**Success response**

Status: **204 No Content (also returned if already removed)**.

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).

#### 8.32 `POST /v1/questions/{question_id}/restore`

Undo the removal of a question.

| | |
|---|---|
| Maps to PRD | Undo remove [M11] |
| Maps to table | `question` |
| Flags | [F3](#9-flags), [F16](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `If-Match: <etag>` (optional); `X-Request-Id` (optional) |
| Path parameters | `question_id` (UUID) |

**Request body**

None.

**Success response**

Status: **200 OK (also returned if the question was not removed)**. Response header: `ETag`.

```json
{
  "id": "00000000-0000-4000-8000-000000000101",
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "decision_code": "size_scope",
  "kind": "choice",
  "priority_tier": "ask_first",
  "body": "You wrote \"5 page\" and also \"12 pages\". Which one should we go with?",
  "why_we_ask": "Two different page counts were given.",
  "is_selected": true,
  "is_edited": false,
  "position": 0,
  "finding_ids": [
    "00000000-0000-4000-8000-0000000000e4"
  ],
  "created_at": "2026-12-15T10:30:00Z",
  "updated_at": "2026-12-15T10:30:00Z",
  "deleted_at": null
}
```

**Error responses**

| Status | `code` | When |
|---|---|---|
| 409 | `topic_already_asked` | Another live question for the same topic exists in the run. Not reachable through this API today, because questions cannot be added; kept because the database rule exists. |

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).

#### 8.33 `GET /v1/runs/{run_id}/question-message`

Return the editable greeting line that sits above the copied question list.

| | |
|---|---|
| Maps to PRD | Copy questions with greeting [M12] |
| Maps to table | `question_message` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `run_id` (UUID) |

**Request body**

None.

**Success response**

Status: **200 OK**. Response header: `ETag`.

```json
{
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "greeting": "Hi, a few questions before I start:",
  "is_edited": false,
  "updated_at": "2026-12-15T10:30:00Z"
}
```

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CP** = 404 `not_found` (sets defined in §3.3).

#### 8.34 `PATCH /v1/runs/{run_id}/question-message`

Edit the greeting line.

| | |
|---|---|
| Maps to PRD | Edit the greeting [M12] |
| Maps to table | `question_message` |
| Flags | [F3](#9-flags) |
| Auth required | Yes. Role: authenticated user, owner of the run's review. |
| Request headers | `Authorization: Bearer <access_token>` (required); `Content-Type: application/json` (required); `If-Match: <etag>` (optional); `Accept: application/json` (optional); `X-Request-Id` (optional) |
| Path parameters | `run_id` (UUID) |

**Request body**

| Field | Rules |
|---|---|
| `greeting` | string, required, 0 to 500 characters |

Example:

```json
{
  "greeting": "Hi Priya, a few quick questions before I start:"
}
```

**Success response**

Status: **200 OK**. Response header: `ETag`.

```json
{
  "run_id": "00000000-0000-4000-8000-0000000000d1",
  "greeting": "Hi Priya, a few quick questions before I start:",
  "is_edited": true,
  "updated_at": "2026-12-15T10:59:00Z"
}
```

**Error responses**

Also: **C** = 401 `unauthenticated`, 403 `profile_required`, 429 `rate_limited`, 500 `internal_error`, 503 `service_unavailable`; **CW** = 400 `invalid_request`, 413 `payload_too_large`, 415 `unsupported_media_type`, 422 `validation_failed`; **CP** = 404 `not_found`; **CE** = 412 `precondition_failed` (only when `If-Match` is sent) (sets defined in §3.3).


---

## 9. Flags

Things that do not map cleanly to the PRD or the database, or that the team should know about.

| Flag | Where | What | Suggested action |
|---|---|---|---|
| F1 | Whole API | PRD v3 §3.2 and §7.3 and ARCHITECTURE.md v2 §1 and §2 say there is no backend, no database and no endpoint the text could be sent to. This API contradicts that. It is a design for a later, opt-in phase (DATABASE.md §1). | Needs a PRD decision, a new privacy notice and consent before anything is built (DATABASE.md §1.2). Do not build for submission. |
| F2 | `/v1/me` | Accounts are an explicit non-goal in PRD v3 §3.2. `app_user` exists only in the saved-history phase (DATABASE.md §3.3). | Same as F1. No PRD feature ID exists. |
| F3 | Review-level and run-level endpoints | Server-side saved history is not in the PRD. The only roadmap item is "local-only saved history" (PRD v3 §4.3), which is the on-device Mode B in DATABASE.md §1.3 and needs no API. Endpoints marked F3 map to real PRD workflow features (listed in their PRD row) but exist only because reviews are stored on a server. | Decide Mode A or Mode B (DATABASE.md §12.2). Under Mode B this API is not needed. |
| F4 | `GET /v1/health` | No PRD feature and no table. It is operational plumbing. | Keep only if the API is built. |
| F5 | `review.last_opened_at` | The column has no PRD or DESIGN purpose, and no write endpoint, because a GET must not change data. | Drop the column, or add a purpose and an endpoint. |
| F6 | No hard delete | The database gives the API no DELETE on any table (DATABASE.md §8.3). Only the retention job deletes for good (§8.5). So users cannot erase a review immediately, and the PRD has no feature asking for it. | The privacy page must state the real retention period. Decide whether to add a hard-delete route for owners. |
| F7 | Custom brief fields and added questions | `brief_field.custom_label` and a `question` without a topic have no user-facing PRD feature. The PRD flows only edit or remove what the engine made. `question.decision_code` is `NOT NULL`, so a free-form question cannot exist. | None needed unless the PRD adds them. |
| F8 | Join-table writes | `brief_field_source`, `summary_clause_source` and `question_finding` have write grants (DATABASE.md §8.3) but no endpoint. They are written only inside `POST /runs` and read through the other endpoints. | None. Intentional. |
| F9 | Copy and export | Copy as plain text (M12) is done by `format.ts` in the browser from the current draft (ARCHITECTURE.md v2 §5.5). Export (V2-4) is client-side too. Neither needs an endpoint or a table. | None. Intentional. |
| F10 | `/v1/decisions` and `/v1/notes` | The browser engine already carries both lists (`engine/decisions.ts`), so the UI does not need these endpoints. Also, DATABASE.md §12 items 3 and 4 say the 11 decisions and 5 notes may be out of date against PRD v3 ("four extra decision categories", PRD v3 §9). | Check the lists before migration 0012 is used; otherwise drop the two endpoints. |
| F11 | Classification is not verified | The database proves evidence (every quote is an exact slice) and shape (counts of quotes, sources, conflicts). It cannot prove that a label is correct. A client could send a Confirmed finding that the engine would never produce. PRD v3 §8.1 names a wrong Confirmed label as the worst failure. | Acceptable while the only client is the BriefReady app. Option: re-run the engine on the server; it is pure TypeScript, so this is possible. |
| F12 | Change history (V2-2) | V2-2 asks for a visible change history. The database keeps every run and a `stable_key` per finding, but there is no endpoint or table that compares runs. | Compare two runs in the client by `stable_key`, or add a diff endpoint later. |
| F13 | Not covered | Team workspace (PRD v3 §4.3) has no table (reviews have a single `owner_id`), so there are no sharing endpoints. Quote and statement-of-work support, client-facing forms and extensions are also absent from the database. | Out of scope until the database design grows. |
| F14 | Document names and IDs | I used `PRD_v3.md` as the PRD, and `ARCHITECTURE__1_.md` (v2.0) and `DATABASE__1_.md` as the other two files. PRD v3 says the existing workflow stays but does not repeat the Round 2 feature IDs, so M-numbers (M1 to M13) come from the Round 2 PRD. | None. |
| F15 | No idempotency keys | There is no table to store them. `POST` is not safe to repeat. A retried `POST /reviews` can create two reviews; a retried `POST /runs` adds a second run (harmless history). Rate-limit counters and ETags are infrastructure and need no table. | Client checks the list before retrying a POST. Add a table if duplicates become a problem. |
| F16 | Undo window | DATABASE.md §8.4 cites an 8-second Undo for removed checklist items and questions (DESIGN.md S4, S5). I did not read DESIGN.md v2, so the window is treated as a client rule. The restore endpoints work at any time before the retention purge. | Confirm against DESIGN.md. |

---

## 10. Coverage check

### 10.1 Every table has an endpoint (or is read through one)

| Table | Endpoints that read or write it |
|---|---|
| `decision` | 8.5, 8.20 |
| `note` | 8.6, 8.18, 8.19 |
| `app_user` | 8.2, 8.3, 8.4 |
| `review` | 8.7, 8.8, 8.9, 8.10, 8.11, 8.12 |
| `source_text` | 8.8, 8.13, 8.14 |
| `engine_run` | 8.15, 8.16, 8.17 |
| `finding` | 8.16, 8.18, 8.19 |
| `finding_quote` | 8.16, 8.18, 8.19 |
| `finding_note` | 8.16, 8.18, 8.19 |
| `brief_field` | 8.16, 8.20, 8.21 |
| `brief_field_source` | 8.16, 8.20 |
| `project_summary` | 8.16, 8.22, 8.23 |
| `summary_clause` | 8.16, 8.22 |
| `summary_clause_source` | 8.16, 8.22 |
| `checklist_item` | 8.16, 8.24, 8.25, 8.26, 8.27, 8.28 |
| `question` | 8.16, 8.29, 8.30, 8.31, 8.32 |
| `question_finding` | 8.16, 8.29 |
| `question_message` | 8.16, 8.33, 8.34 |

Views `v_run_counts` and `v_latest_run` are used by 8.7, 8.15 and 8.17.

### 10.2 PRD features and where they are served

| PRD feature | Served by | Note |
|---|---|---|
| Paste input, Try an example (M1) | Browser only; saving uses 8.8 | The example loader never touches the server. |
| Original request view (M2) | 8.13 | |
| Classifier, quoted evidence, evidence guard (M3 to M5) | 8.16 (stores and re-checks), 8.18, 8.19 (read) | The engine runs in the browser. |
| Vague and hedge flags, missing decisions (M6, M7) | 8.18, 8.19 | `reason` and `kind = missing`. |
| Click-to-highlight (M8) | 8.19, 8.18 | Offsets are returned; selection state stays in the browser. |
| Draft brief, checklist, questions (M9 to M11) | 8.20 to 8.34 | The range also includes the summary (R3-2). |
| Edit and copy (M12) | PATCH endpoints; copying is browser-only (F9) | |
| Privacy and honesty notices (M13) | Browser only | |
| Contradiction detection (R3-1) | Findings with `kind` `conflict` or `check`, brief `conflict_note`, checklist `is_conflicting`, question `kind = choice` | |
| Summary layer (R3-2) | 8.22, 8.23 | Every fact clause lists its source findings. |
| Critical numbers (R3-3) | Findings with `reason = number_unreadable`, notes, questions `kind = number` | |
| Language notice (Q3) | `language_notice` on the run (8.16, 8.17) | |
| Client-reply loop (V2-2) | 8.14, 8.16 | Change history is not served (F12). |
| Dark mode, export, ranking, other V2 items | No API | No data to store. |
| Team workspace, client form, extension (roadmap) | No API | No tables (F13). |


---

## 11. Verification: what was run and what was not

Run on PostgreSQL 16 using the migrations 0001 to 0012 and the development seed copied out of DATABASE.md §13 and §11 (all applied from an empty database with `ON_ERROR_STOP`).

**1. The example run payload (8.16).** I wrote a small mapper that turns the JSON payload into the INSERT statements an API would run (run, findings with `superseded_by_id` set at insert time, quotes, notes, brief, summary, checklist, questions, greeting), and ran them in one transaction as the `authenticated` role with `app.current_user_id` set to Asha. It committed. `v_run_counts` returned confirmed 1, unclear 0, missing 2, conflict 1, quotes verified 5, which are the counts shown in the response example.

**2. Cases that must be rejected.** Each ran in its own transaction as the same user:

| Case | Result |
|---|---|
| Quote offset moved by one | Rejected by the evidence guard |
| Quote text changed (`6 page`) | Rejected by the evidence guard |
| Conflict replaces only one finding | Rejected: must replace exactly 2 |
| Brief value with no source | Rejected |
| Brief cites a Missing finding | Rejected |
| Brief cites a finding a conflict replaced | Rejected |
| Two questions for one topic | Rejected (`uq_question_one_per_topic`) |
| Missing finding with a quote | Rejected |
| Confirmed finding with no quote | Rejected |
| `fact` clause with no source | Rejected |
| Invalid `kind` value | Rejected (check constraint) |
| Finding value over 500 characters | Rejected (check constraint) |
| Checklist row that is both conflicting and Confirmed | Rejected (check constraint) |
| Another user (Rohan) inserting a run into Asha's review | Rejected by row-level security |

**3. Update and delete behaviour.**

- Typing a value into a brief field that still has a conflict note is **rejected** by the database. Clearing the note in the same update is accepted. This is why `PATCH /brief-fields/{id}` removes the note (8.21).
- Setting a value to `null` with `is_edited = true`, editing checklist text, soft-deleting and restoring a question, adding a user checklist item, editing the summary text, the greeting and the display name were all accepted.
- Updating `finding` and deleting from `review` were refused with "permission denied" (so those routes do not exist, F6).
- Rohan could not see or update Asha's review (zero rows).

**Not tested:** any API server code (none exists); HTTP status codes, headers, `ETag`, pagination cursors, rate limits and token verification; the UTF-16 to character conversion in the database (only the arithmetic: in `"Need 😀 a 5 page site"` the text is 21 UTF-16 units and 20 characters, and `5 page` starts at 10 versus 9); the Supabase `auth.uid()` variant. The error-code mapping in §3.4 marks which database errors I triggered and which I only read from the migration SQL.

---

## 12. Decisions that need the team's confirmation

1. **Whether this API is built at all** (F1). It contradicts "stores nothing" and needs a PRD decision and new privacy wording. Recommendation: not before submission.
2. **Server (Mode A) or on-device (Mode B).** Only Mode A needs this API.
3. **How the API is hosted.** This file assumes a thin custom API in front of PostgreSQL. A generated interface (such as PostgREST) would change the URL shapes and the error format.
4. **Offsets.** This file chooses UTF-16 on the wire with conversion in the API (§2.5), one of the two options in DATABASE.md §12.5. Confirm.
5. **Reject or drop.** The server rejects a whole run if any finding breaks a rule (§2.7); the browser guard drops the bad finding instead. Confirm that a server rejection should be treated as a client bug.
6. **Retention period** (30 days is a placeholder, DATABASE.md §12.6) and whether owners get an immediate hard delete (F6).
7. **Rate-limit numbers** (§5) and the 6-month overlap for old versions (§6).
8. **Identity provider** and token lifetime (§2.2).
9. **`last_opened_at`** (F5): give it a purpose and an endpoint, or drop it.
10. **The decision and note lists** (F10): reconcile with PRD v3 before any migration is used.
11. **Server-side engine re-run** to verify labels (F11), or accept that the server trusts the app.

---

## 13. Change log

| Version | Date | Change |
|---|---|---|
| 1.0 | 15 Dec 2026 | First API design: 34 endpoints in 11 resource groups, aligned to PRD v3, ARCHITECTURE.md v2.0 and DATABASE.md v1.0 (18 tables). Example payload and error cases run against PostgreSQL 16. The MVP still has no API. |
