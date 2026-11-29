# Department profiles: design proposal

**Status: proposal for review. Nothing here is built.** Step D1, written 29 November 2026 against backend `3f47766`.

## The decision this design serves

* **One codebase**, a **separate instance per department**: its own PostgreSQL database, `.env`, records connector,
  address and **department profile**. All instances share one Ollama on the server.
* Safety is the first instance. HR (records in SQL Server) is next, then Project Management (MS Access).
* Everything department-specific is **configuration**, never a code copy. A feature that only one department wants goes
  into the shared code behind a switch in its profile, or into its records connector.

> **Naming:** the application already has *departments* (the department a user belongs to, with its own pages and
> tables). This document therefore says **profile** for "which department this instance serves". The two stay separate.

## 1. Inventory: what is specific to Safety or assumes one department

Destination: **P** = profile, **E** = instance `.env`, **S** = shared code (made neutral or left as it is).

### Names, texts and branding

| What | Where | Kind | To |
|---|---|---|---|
| App title and description | `frontend/app/layout.tsx:10-11` | name | P |
| Browser tab titles "… · Safety Assistant" (10 pages) | `frontend/app/{activity,archives,change-password,departments,knowledge,login,status,uploads,users,users/[id]}/page.tsx:4` | name | P |
| Visible app name | `components/auth/login-view.tsx:58`, `components/auth/change-password-view.tsx:95`, `components/layout/app-frame.tsx:60`, `components/layout/app-shell.tsx:26` | name | P |
| Logo (a shield icon used as the logo; comment asks for a real logo) | `app-shell.tsx:18-23`, `login-view.tsx:56`, `change-password-view.tsx:93`, `app-frame.tsx:58`, `chat/chat-empty.tsx:15`, `chat/message-bubble.tsx:125,152` | other | P (logo file) |
| Favicon | `frontend/app/favicon.ico` | other | P |
| Colour theme | `frontend/app/globals.css` (colour tokens) | other | S now; P later (accent colour) |
| Empty chat: heading and intro ("help with safety today", "incident records") | `chat/chat-empty.tsx:18,21-22` | text | P |
| Example questions (PPE, fire safety, incidents, hot work) | `chat/chat-empty.tsx:4-9` | text | P |
| Input hint "Ask a safety question" | `chat/chat-input.tsx:322,337` | text | P |
| Knowledge Base descriptions ("Policy, SOP …") | `knowledge/knowledge-view.tsx:167,240`, `knowledge/upload-dialog.tsx:99` | text | P |
| Placeholder "update the handbook" | `users/grant-dialog.tsx:72` | text | P |
| Group heading "Organization data" | `layout/sources-nav.tsx:195` | text | P |
| Source names "Policies / SOPs / Regulations / Directives", "Policies & SOPs", "Database records", "coming soon" | `frontend/lib/source-names.ts:2-7`; `backend/features/chat/sources.py:30-31` (defined twice) | name | P |
| "Not in the documents" sentences (one names policies and SOPs) | `features/chat/scopes.py:22-26`, `features/chat/answer.py:47` | text | P |
| Records messages ("not connected yet", "No query in the records catalog fits") | `features/chat/records.py:18`, `features/chat/answer.py:262` | text | P |
| Export file names (`audit_….csv`, `chats-….csv`) | `features/audit/router.py:85`, `features/archives/router.py:79,86`, `frontend/lib/archives-api.ts:117`, `lib/auth-api.ts:165` | name | S (neutral already; optional instance prefix) |

There is no PDF export.

### Prompts sent to a model

| What | Where | To |
|---|---|---|
| Answer prompt: "You are a safety assistant … Do not invent procedures, numbers or regulations" | `features/chat/answer.py:49-54` | P |
| Per-selection "not found" rules (one names policies, SOPs, regulations, directives) | `answer.py:57-68` | P |
| Answer-language instructions | `answer.py:80-89` | S (neutral), overridable in P |
| Urdu translation: "safety document search", acronym list, 3 safety examples | `features/chat/translate.py:26-42` | P |
| Follow-up instructions and the example "Ladders must be inspected …" | `features/chat/followups.py:54-84` | P (the output format stays S) |
| Document tasks (summary, key points, key facts, quotes) | `features/chat/docqa.py:30-60,114` | S (neutral), overridable in P |
| Speech-to-text hints in English and Urdu with safety terms | `features/speech/stt.py:17-24` | P |
| Health check sample "test sentence about PPE" | `features/system/health.py:36` | S (make neutral) |

**Code that depends on prompt wording:** `followups.py:50` recognises a "could not find" answer, and `scopes.py:27`
compares answers with the "not found" sentences to record whether an answer was found. A profile that rewords these
sentences must supply the matching sentences from the same place, or "answer found" statistics become wrong.

### Word lists and glossary

| What | Where | To |
|---|---|---|
| Words that suggest a search selection or a document task, English and Urdu (policy, SOP, handbook …) | `features/chat/scope_words.json` | P (merged over a shared base: "summary", "my files" are general) |
| Search stop words | `storage/keywords.py:12-21` | S (general English) |
| Acronyms PTW, LOTO, LEL, H2S | only in prompts (above) and a comment (`keywords.py:26`); **no glossary file exists** | P (new glossary) |
| Test data about safety | `features/archives/make_test_data.py:25-27,65` | S (test tool; make neutral) |

### Settings a department may want different (`backend/core/config.py`)

| Setting | To |
|---|---|
| `CHAT_KEEP_MONTHS`, `AUDIT_KEEP_MONTHS`, `USER_UPLOAD_DAYS`, `CHAT_ATTACHMENT_DAYS` | P default, E may override |
| `ANSWER_LANGUAGE`, `FOLLOWUP_SUGGESTIONS`, `STT_LANGUAGE`, `OCR_LANGS` | P default, E may override |
| `MAX_UPLOAD_MB` (also repeated as `NEXT_PUBLIC_MAX_UPLOAD_MB`), allowed file types (`features/documents/uploads.py:13`) | P default; the frontend reads it from the backend |
| `SPEECH_ENABLED`, `RECORDS_ENABLED` | P feature switches (E may switch off) |
| `MAX_GRANT_DAYS`, `TOKEN_HOURS` | P default, E may override |
| `CHAT_MODEL`, `EMBED_MODEL`, `QWEN_THINK`, `THINK_LEVEL`, `OLLAMA_HOST` | E (shared Ollama) |
| Search values `MIN_SIMILARITY`, `RELATIVE_GAP`, `MAX_CHUNKS`, `SEARCH_TOP_K`, `PG_KEYWORD_MIN_RANK`, chunk sizes | S; override only after measurements (step E1) |

### Names and places that would clash between instances

| What | Where | To |
|---|---|---|
| Database and role defaults `safety_ai`, `safety_app` | `config.py:16-17`, `.env.example:6-7` | E |
| Archive folder `D:\ai_assitant\archives` | `config.py:133` | E |
| User uploads folder inside the code folder | `config.py:145-147` | E |
| Upload staging folder `…\Temp\safety_assistant_uploads` (one name for all) | `config.py:92` | E |
| Knowledge base folder inside the code folder | `config.py:84` | E |
| Backup folder `D:\safety_backups` | `config.py:137` | E |
| Backup identity `ai-safety-assistant` and dump name `safety_ai.dump` | `ops/backup.py:36-37` | E (instance id) |
| Scheduled task name "AI Safety Assistant backup" (code constant; also in the registration script) | `ops/restore.py:31` | E |
| Restore checks the backend only on `localhost:8000` | `ops/restore.py:29` | E |
| Login cookie `safety_session` | `features/auth/tokens.py:17` | derived from the instance id |
| Connection pool name `safety-postgres` | `storage/postgres/connection.py:51` | S (cosmetic) |
| One `.env`, always `backend\.env` | `config.py` (`load_dotenv`) | S: allow another file |
| Frontend API address fixed at build time | `frontend/lib/api.ts:25`, `.env.local.example` | S: same-origin `/api` |
| Allowed browser origin | `CORS_ORIGINS` | E |
| Speech model folders under `D:\safety_offline_kit` | `config.py:157-181` | E |
| Startup test file `scanned_incident_report.pdf` (missing; prints FAILED at every start) | `config.py:98-99` | S (remove or empty default) |
| Schema README and comments naming `safety_ai` | `backend/sql/postgres/` | S (make neutral) |

**Two clashes that are real risks today:**

1. `backup --restore` accepts any backup with the application's identity. Pointed at the wrong `BACKUP_DIR`, it would
   restore **another department's data** into this instance.
2. Browsers share cookies between ports of the same host name. Two instances on `server:3000` and `server:3001` would
   overwrite each other's login.

## 2. What stays shared (never per department)

Storage layer and database schema; search (vector, keyword, rank fusion, selection rules) and the "Search in" access
filter; document ingestion (extraction, OCR, chunking, embedding, worker); authentication, passwords, lockout, sessions;
users, departments and permissions; audit logging; chat history, streaming and attachments; archiving, verification and
deletion; storage monitoring and the daily job; backup, restore and their tests; speech engines; model handling;
the frontend pages and components; the test suite.

## 3. Proposal

### 3a. Profile structure

```
backend/profiles/
  _base/                     shared defaults; every profile overrides only what differs
  safety/
    profile.toml             id, names, texts, settings, feature switches, records connector
    prompts/
      answer.v1.txt          one file per prompt; a changed prompt gets a new version number
      not_found.v1.toml      the "not found" sentences (also read by the code that detects them)
      translate.v1.txt
      translate_examples.v1.toml
      followups_example.v1.txt
      speech_en.v1.txt
      speech_ur.v1.txt
    words/
      scope_words.json
      glossary.toml          term, meaning, spelling hints (used by translation and speech)
    records/
      catalog.toml           the approved queries
      queries/*.sql
    evaluation/              the golden question set (step E1)
    assets/logo.svg, favicon.ico
```

Sketch of `profile.toml`:

```toml
id = "safety"
profile_version = 1

[names]
app = "Safety Assistant"
knowledge = "Policies / SOPs / Regulations / Directives"
knowledge_short = "Policies & SOPs"
records = "Database records"

[texts]
empty_heading = "How can I help with safety today?"
input_placeholder = "Ask a safety question…"
examples = ["What PPE is required for confined space entry?", "…"]

[prompts]                       # which version is active
answer = "v1"
translate = "v1"

[settings]
chat_keep_months = 2
user_upload_days = 5
answer_language = "english"

[features]
speech = true
records = false

[records]
connector = "oracle"            # oracle | sqlserver | access
```

**Format: TOML.** Python reads it with the standard library (`tomllib`), so nothing new has to be installed offline; it
allows comments; its types are strict, without the surprises of YAML (for example `no` read as false). YAML would need
another package. Long texts (prompts) stay in their own files in both formats.

**Selection:** `DEPARTMENT_PROFILE=safety` in the instance's `.env`.

**Validation:** the server refuses to start when the profile is missing, a required key or prompt file is missing, a
placeholder (such as `{file}`) is wrong, or a key is unknown. It logs the profile id, its version and the prompt
versions; each saved answer's audit entry records the prompt version.

**Order of precedence:** code default → `_base` → profile → `.env`. Secrets are never read from a profile.

### 3b. What goes where

| Profile | Instance `.env` | Shared code |
|---|---|---|
| names, logo, texts, examples, source names | database, role, passwords, `JWT_SECRET` | all logic listed in section 2 |
| prompts, "not found" sentences, speech hints | records server address and credentials | prompt placeholders and output formats |
| word lists, glossary | folders: archives, uploads, staging, backups, models | general stop words, base word lists |
| retention, language, upload limits (defaults) | Ollama address and models, ports, origins, cookie security | search rules and their default values |
| feature switches, records connector type and query catalog, evaluation set | `DEPARTMENT_PROFILE`, `INSTANCE_ID`, task and service names | connector code |

### 3c. How the frontend gets its texts

* `GET /api/profile`, **without login** (the login page needs the name), returns only public values: instance id, names,
  texts, examples, source names, feature switches, upload limit and allowed types, logo address, profile version. It
  never returns prompts, queries, addresses or settings that help an attacker.
* The frontend loads it once at start in a `ProfileProvider` (like the sign-in provider) and replaces the fixed strings.
  Until it arrives, and if it fails, neutral defaults ("Assistant") are shown. The logo comes from
  `GET /api/profile/logo`. Tab titles are set from the profile.
* **One build for every department** also requires the API address to stop being built in: call **`/api` on the same
  origin** and let a reverse proxy per host name (`safety.…`, `hr.…`) forward it to that instance's backend. One
  frontend process can then serve all instances. Local development keeps a rewrite or the current variable.
* How Next.js 16 handles titles and runtime configuration must be checked in its bundled documentation before building
  (see `frontend/AGENTS.md`).

### 3d. Records connectors (design only)

**Principle: the model never writes SQL.** It may only choose one query from the department's approved catalog and
propose values for its parameters. The server validates everything and runs the stored text with bound parameters.

```python
class RecordsConnector(Protocol):
    def health(self) -> Status: ...
    def run(self, query: ApprovedQuery, params: dict, *, row_limit: int, timeout_s: float) -> Table: ...
    # Table: title, columns [{key, label}], rows, truncated; the chat already renders such a table
```

Flow: question → choose a catalog entry (or "none") → extract parameters → **validate** (type, required, allowed
values, date range) → **permission check** → run read-only → show the table with the query's title → audit.

Catalog entry (in `profiles/<id>/records/catalog.toml`):

```toml
[[query]]
id = "open_incidents"
version = 1
title = "Open incidents"
description = "Incidents that are not closed, optionally for one department."
examples = ["How many incidents are open in Operations?", "…Urdu example…"]
sql_file = "queries/open_incidents.sql"
roles = ["USER", "ADMIN"]
row_limit = 200
timeout_seconds = 20
  [query.params.department]
  type = "text"
  required = false
  allowed_from = "departments"
```

Parameters that decide **who may see what** (for example the signed-in employee number) are filled by the server from
the session and can never come from the model or the browser. HR needs this from the first day.

| Department | Source | Driver | Read-only protection | Offline needs |
|---|---|---|---|---|
| Safety | Oracle 12c | `oracledb` thin mode (supports 12.1 and later) | account with SELECT on approved **views** only | wheel already in the kit |
| HR | SQL Server | `pyodbc` + Microsoft ODBC Driver for SQL Server | login with SELECT on approved views only; read-only intent | wheel and driver installer to add |
| PMO | MS Access | `pyodbc` + 64-bit Access Database Engine (Windows only) | read-only connection **and** read-only file permission; preferably query a nightly copy | driver installer to add |

* Connector code lives in `backend/features/records/connectors/` (shared); the profile names which one. Credentials are
  in `.env` (`RECORDS_USER`, `RECORDS_PASSWORD`, `RECORDS_DSN`).
* A connector that cannot be reached answers "records are not available" and the document answer continues.
* **Audit** each run (`RECORDS_QUERY`): user, query id and version, parameter values, row count, duration, success.
  Never the returned rows. Refused and failed runs are audited too. HR parameter values may themselves be personal data:
  decide which are masked.
* Tests use a fake connector; no test may reach a real records database (as today for `oracledb`).

### 3e. Per-instance names

`INSTANCE_ID` (`safety`, `hr`, `pmo`) is the base of every name. Existing Safety names are kept by setting them in its
`.env`; nothing has to be renamed.

| Item | Pattern | Safety today |
|---|---|---|
| Instance folder | `D:\instances\<id>\` (`.env`, `data\`, `logs\`) | `backend\.env`, project folders |
| `.env` location | environment variable `APP_ENV_FILE`; default `backend\.env` | default |
| Database / role | `<id>_ai` / `<id>_app`, `CONNECT` revoked from `PUBLIC` | `safety_ai` / `safety_app` |
| Windows service | `AIAssistant-<id>-backend` (one shared frontend and proxy) | none |
| Ports | backend `8000`, `8001`, … | 8000 |
| Address | `<id>.<intranet domain>` | `localhost:3000` |
| Cookie | `<id>_session` | `safety_session` |
| Archives / uploads / staging | `<instance>\data\…` | project and temp folders |
| Backups | `D:\ai_backups\<id>\` | `D:\safety_backups` |
| Backup task | `AI Assistant backup (<id>)`, start times staggered | `AI Safety Assistant backup` |
| Backup manifest | instance id and database name; **restore refuses another instance** | application name only |

All instances share one PostgreSQL server (separate databases and roles) and one Ollama. Use the same chat and embedding
models everywhere, so Ollama does not swap models between departments, and size its parallel requests for all of them.

### 3f. A new department: checklist

- [ ] Agree the id, name, owner, address and the people who may administer it
- [ ] Copy `profiles/_base` to `profiles/<id>`; write names, texts, prompts, word lists, glossary, logo
- [ ] Write and run its evaluation questions
- [ ] Create role, database (Unicode locale), `vector` extension; run the schema scripts
- [ ] Create the instance folder and `.env` with new secrets
- [ ] Records: read-only account and views, catalog, approval of every query by the department
- [ ] Register the backend service and the proxy host name
- [ ] Create the first administrator
- [ ] Register the backup task; run a backup and a test restore
- [ ] Smoke test: login, upload, English and Urdu questions, records query, Status and Activity pages

A deployment script would later automate: folders and `.env` with generated secrets, database, role, extension and
schema, first administrator, service, backup task, proxy entry, and the smoke test; with a dry-run mode, never deleting
anything.

### 3g. Speech models

| Option | For | Against |
|---|---|---|
| Each instance loads on first use (today's behaviour) | nothing to build; unused speech costs nothing | each instance that uses speech holds its own Whisper in GPU memory |
| Same, plus unload after idle time | frees memory | slow first request; peaks still add up |
| **A shared speech service** on the server (Whisper and Piper; instances call it and send their profile's hint text) | models loaded once; one place to queue GPU work | one more service to run and secure; shared point of failure |

**Recommendation:** build the **shared speech service** when the second instance needs speech on the GPU; until then keep
load-on-first-use. Prepare now by passing the hint text as a parameter. The service listens only on this server,
requires a shared secret, and stores no audio.

### 3h. Order of work for D2

Each part keeps the Safety instance working and all tests green.

1. **Loader and Safety profile**: read and validate `profiles/safety` with today's values; nothing uses it yet.
2. **Evaluation set (E1)** before any prompt moves, to measure that behaviour does not change.
3. **Prompts and "not found" sentences** from the profile; tests compare the messages sent to the model, character for
   character, with today's.
4. **Word lists, glossary, speech hints, follow-up example.**
5. **`GET /api/profile`** and the frontend reading names, texts, logo and limits.
6. **Department settings and feature switches** with the precedence of 3a.
7. **Instance identity**: `APP_ENV_FILE`, `INSTANCE_ID`, cookie, folders, backup, restore and task names, manifest
   check. (The restore check of risk 1 could come earlier, on its own.)
8. **Same-origin `/api`** and the reverse proxy.
9. **Records framework** with a fake connector, then the Oracle 12c connector.
10. **Second instance rehearsal** (an HR skeleton on this laptop), then the deployment script.
11. Shared speech service, SQL Server connector, Access connector as their departments start.

## Questions to decide

1. **Profiles in Git:** keep them in the backend repository (versioned with the code), or in a separate private
   repository or instance folder? Both current repositories were public when last checked, and prompts and record
   queries describe internal systems.
2. **Settings:** may the server's `.env` override a department's profile (proposed), or does the profile win?
3. **Users:** separate accounts per department instance (proposed, simplest), or single sign-on later?
4. **Addresses:** can the server have one host name per department and a reverse proxy? Which proxy is allowed?
5. **Shared documents:** do some organisation-wide policies need to appear in several instances (upload to each, or a
   shared library later)?
6. **HR privacy:** who may run which records queries, may users see only their own records, and which parameters must be
   masked in the audit log?
7. **Records routing:** should the model choose the query automatically, or should the user pick it from a list first
   (safer, proposed for HR)?
8. **MS Access:** may the PMO database be copied nightly, instead of querying the live file?
9. **Languages:** English and Urdu for every department?
10. **Names:** keep the current Safety names (proposed), or rename them once to the new patterns?
