# Backend structure (feature-based)

The backend is organised **by feature**: everything one feature needs (its routes, logic and models) sits
in one folder. The database layer stays in one place, `storage/` (PostgreSQL + pgvector).

```
backend/
  main.py                  builds the app and mounts the routers of the features (the only place that lists them)
  core/                    shared by every feature; knows nothing about any of them
    config.py              settings (.env)
    llm.py                 Ollama client; chat calls with the thinking setting of the model family
    embeddings.py          text -> vector (bge-m3 through Ollama)
    timeutil.py            utcnow(), iso(), to_utc_naive()
    http.py                db_call() (storage errors -> HTTP errors), page_of()
  storage/                 the chatbot's own database behind interfaces (ALL the SQL: storage/postgres/)
  sql/postgres/            the database schema scripts, run by hand (see its README)
  tests/                   the pytest suite (see "Tests" below)
  features/
    auth/                  login, logout, sessions: router, deps (route protection), tokens, passwords, provider,
                           errors, create_admin
    users/                 the User object, /api/users: models, service, router, lookup
    departments/           /api/departments: service, router
    permissions/           temporary MANAGE_KNOWLEDGE: service (+ the daily "expired grants" step), router
    audit/                 the audit log: service (audit(...), query, retention), router (/api/audit, CSV)
    documents/             knowledge base (router), users' own documents (my_router), safe saving (uploads),
                           cleaning up (user_files), ingestion/ (extractors, chunker, pipeline, worker)
    search/                vector + keyword + hybrid search (search), chunk selection rules (selection), /api/search
    chat/                  POST /api/chat: router, answer, translate (Urdu -> English query), followups;
                           saved chats: history (rules), history_router (/api/chats)
    speech/                offline speech-to-text and text-to-speech: router, stt, tts
    archives/              monthly archiving by the admin (never automatic): files (the .gz archives), service, router,
                           make_test_data (test-only tool)
    system/                health routes, database storage monitor (/api/admin/storage), daily maintenance job
```

## Rules

1. **A feature owns its folder.** Routes are in `router.py`, logic in `service.py` (or named modules such as
   `answer.py`), data shapes in `models.py`.
2. **No SQL outside `storage/`.** A feature calls `storage().documents...`, `storage().users...` and so on.
3. **`core/` never imports a feature.** `storage/` imports only `core/config.py`.
4. **A feature may use another feature's public modules** (`service`, `deps`, `models`), never its internals.
   What exists today (feature -> features it uses):

   | Feature | Uses |
   |---|---|
   | `auth` | `users`, `departments`, `permissions`, `audit`, `speech` (the speech flag in `/auth/me`) |
   | `users` | `auth` (route protection, passwords), `departments`, `permissions`, `audit` |
   | `departments`, `permissions`, `audit`, `documents`, `search`, `speech` | `auth` (route protection), `users` (the User object); `permissions` and `documents` also use `audit` |
   | `chat` | `search`, `audit`, `auth`, `users` |
   | `system` | `audit`, `permissions`, `documents`, `auth`, `users` |
   | `archives` | `audit`, `auth`, `users`, `chat` (the archive files are also used to find old question texts) |
   | `audit` | `chat` (`history.lookup_questions`: question texts for the activity log) |

   `auth` and `users` use each other, but at module level there is no cycle (`users/service.py` and
   `users/models.py` do not import `auth`). Keep it that way.
5. **The daily job is a schedule, not a place for logic.** `system/maintenance.py` calls one step per feature
   (`permissions.service.log_expired_grants`, `audit.service.delete_older_than`,
   `documents.user_files.remove_expired_uploads`, `system.storage_usage.check_and_warn`).

## Adding a feature

1. Create `features/<name>/` with `router.py` (an `APIRouter`) and a `service.py`.
2. If it needs the database, add an interface to `storage/base.py` and its implementation in
   `storage/postgres/` (new tables or columns: a new numbered script in `backend/sql/postgres/`).
3. Add the router to the list in `main.py`.

## Commands (run from `D:\ai_assitant`)

| What | Command |
|---|---|
| Start the backend | `uvicorn backend.main:app --reload --port 8000` (unchanged) |
| Create the first admin | `python -m backend.features.auth.create_admin` |
| Try the search | `python -m backend.features.search.test_search "your question" --mode hybrid` |
| Index one file | `python -m backend.features.documents.ingestion.test_ingest "C:\path\file.pdf"` |
| Try the text extraction | `python -m backend.features.documents.ingestion.test_extract "C:\path\file.pdf"` |
| Try the chunking | `python -m backend.features.documents.ingestion.test_chunks "C:\path\file.pdf"` |

## Tests

One command runs everything (about five minutes):

```
python -m pytest backend/tests -q
```

* `pip install -r backend/requirements-dev.txt` adds pytest (it is not needed to run the application).
* The tests run on a **throwaway PostgreSQL server** (port 55432, files in the temp folder; `tests/pg_test_server.py`,
  started and stopped by the test run itself). Each run builds the database `test_safety_ai` from the scripts in
  `backend/sql/postgres/`, and every test starts with empty tables. It needs the local PostgreSQL 19 with pgvector.
* The tests can never reach the real databases (`tests/db_guard.py`): PostgreSQL connections are allowed only to the test
  server, and no `oracledb` connection can be opened at all (the future records database).
* The chat model, the embedding model and the speech models are replaced by fakes (`tests/fakes.py`).
  Tests that need the real models are marked `real_models` and are skipped unless you add `--real-models`
  (slow: a thinking model on a CPU can take minutes).
* Test files: `test_auth`, `test_users`, `test_departments_permissions`, `test_audit`, `test_documents`,
  `test_ingestion`, `test_search`, `test_sources`, `test_chat`, `test_chat_attach`, `test_chat_attachments`,
  `test_chat_history`, `test_archives`, `test_speech`, `test_llm`, `test_system`, `test_pg_storage`, `test_pg_stores`,
  `test_database_guard`, `test_real_models`.
* `features/*/test_*.py` scripts are **manual command-line tools** (see Commands), not part of the suite.

## Where things moved

| Before | Now |
|---|---|
| `config.py`, `llm.py` | `core/config.py`, `core/llm.py` |
| `ingestion/embedder.py` | `core/embeddings.py` |
| `auth/models.py` | `features/users/models.py` (User), `features/auth/errors.py` (AuthError), `core/timeutil.py` (times) |
| `auth/store.py` | `features/users/service.py` (users), `features/departments/service.py` (departments) |
| `auth/users_router.py` | `features/users/router.py` (+ the permission routes in `features/permissions/router.py`) |
| `auth/admin_router.py` | `features/departments/router.py`, `features/permissions/router.py` (revoke), `features/audit/router.py` |
| `auth/permissions.py` | `features/permissions/service.py` |
| `auth/passwords.py`, `tokens.py`, `provider.py`, `deps.py`, `router.py`, `create_admin.py` | `features/auth/` |
| `audit.py` | `features/audit/service.py` |
| `documents_router.py`, `my_documents_router.py` | `features/documents/router.py`, `features/documents/my_router.py` |
| `ingestion/` (rest) | `features/documents/ingestion/` |
| `rag/search.py`, `rag/selection.py` | `features/search/` |
| `rag/answer.py`, `rag/translate.py`, `rag/followups.py`, `chat_router.py` | `features/chat/` |
| `speech/` | `features/speech/` |
| `db_storage.py`, `maintenance.py`, the health routes and `/search` in `main.py` | `features/system/`, `features/search/router.py` |

The HTTP API did not change in the move: the same 39 endpoints, with the same paths and answers. Saved chats later added
`GET /api/chats`, `GET/PATCH/DELETE /api/chats/{id}` and the `session_id` of `POST /api/chat`.

## Chat model and thinking

`CHAT_MODEL` in `backend/.env` decides the model. The family is found from its name and decides what `think` is sent:

| Family | Example | Sent to Ollama |
|---|---|---|
| gpt-oss | `gpt-oss:120b` | `think = THINK_LEVEL` (low / medium / high) |
| Qwen3 / Qwen3.5 | `qwen3.5:9b` | `think = QWEN_THINK` (true / false only) |
| other | `llama3.2:3b` | nothing |

The thinking text is never shown, stored, logged or sent to the browser, for every family.

* **Development laptop:** `CHAT_MODEL=qwen3.5:9b`, `QWEN_THINK=false` (faster).
* **Server deployment (GPU):** `CHAT_MODEL=gpt-oss:120b`, `THINK_LEVEL=high`.
* **Fallback:** `llama3.2:3b` stays installed as a small, fast model (`CHAT_MODEL=llama3.2:3b`).

## Saved chats

Tables `chat_sessions` and `chat_messages` (`backend/sql/postgres/04_chat_history.sql`). Each user only ever reaches
their own chats (another user's chat is a 404, also for administrators). The question and the cleaned answer
(no thinking text, no follow-up block) are saved when an answer ends, also after Stop. The model gets the last 6 saved
messages of the chat as the conversation so far, never a history sent by the browser.

To save space a saved answer keeps only **references** to its sources (`doc_id`, `chunk_id`, `file_name`,
`page_number`), never the passage text; the page reads the passage from the document when a chat is opened. The audit
event `CHAT_QUESTION` keeps only `session_id`, `message_id`, the question length and the response time; the question
text is read from `chat_messages` (or from the archive file for an archived month) when the Activity page shows it.
`other_sources` is stored for later use and is empty today.

## Monthly archiving (administrator only)

Nothing is archived or deleted automatically. Old chats and audit rows leave the database only through the
**Archives** page (admin menu): *Archive now* -> automatic *verify* -> *Delete from database* (enabled only when verified).
The daily job only handles permissions, expired uploads (5 days) and the warning for low free disk space
(`PG_DISK_WARN_FREE_PERCENT`).

* `CHAT_KEEP_MONTHS` / `AUDIT_KEEP_MONTHS` (2): complete calendar months older than that are ready. On 1 December October and
  November stay; September and older are ready. A chat belongs to the month it was last used.
* `ARCHIVE_DIR` (`D:\ai_assitant\archives`): `chats/YYYY-MM.jsonl.gz`, `audit/YYYY-MM.jsonl.gz` and a small
  `YYYY-MM.manifest.json` for each (counts, checksum, who archived, verified, deleted). One line = one complete record
  (a chat with all its messages and user / department, or one audit event with its full details).
* Verify = read the whole file back, check the checksum and compare the record and message counts with the database.
  Delete re-checks everything right before removing the rows, and refuses when the month changed after the archive.
* Admins see a pop-up when a month is ready (*Remind me later* = tomorrow; after 7 days the warning is stronger).
* The Archives page also searches the `.gz` files directly (user, action, dates), shows an old conversation, and
  downloads a CSV (one row per question or event, opens in Excel) or the full file.
* Users see only the chats still in the database; archived chats are for administrators.
* Audit actions: `ARCHIVE_CREATED`, `ARCHIVE_VERIFIED`, `ARCHIVE_FAILED`, `ARCHIVE_DELETED`.
* Keep a copy of `ARCHIVE_DIR` in your normal backup: after *Delete from database* the archive is the only copy.
* Test data for the full flow: `python -m backend.features.archives.make_test_data` (see the file's header).

## "Search in": the source selector

The user's selection decides exactly
where the chatbot searches; the words of a question never change it.

`POST /api/chat` takes `sources = {knowledge: {mode: all|selected|none, doc_ids}, my_uploads: {...}, records}`.
Without it the selection saved with the chat is used; a new chat: Policies / SOPs / Regulations / Directives (all) + My documents (all).

* **Access** (`features/chat/sources.py`): selected knowledge documents must be KNOWLEDGE and READY; selected uploads must belong to
  the user, be READY and not expired. Anything else is refused with one message (422), whether the file is another user's or does not exist.
  Nothing selected: 422 "Select at least one source." A chat is never created for a refused request.
* **One filter** (`storage/postgres/chunks.py::_access_filter`) is applied to BOTH the vector and the keyword search; the gap / neighbour /
  MAX_CHUNKS rules, citations and follow-up chips then work on the allowed documents only.
* **Whole documents:** summary, key points, key facts and exact quotes work on the documents chosen by name (1 to 5). One document: its full
  text (`DOC_FULL_TEXT_MAX_CHARS`, longer ones in parts with "Reading page X of Y…"). Several: one section per document with a heading.
  With "all documents" selected these words are just a normal question.
* **Not found** names the selection: "This document does not mention …", "The selected documents do not mention this.",
  "The policies, SOPs, regulations and directives do not mention this.", "Your uploaded documents do not mention this."
* **Saved:** the selection is saved with the chat (`chat_sessions.search_in`, restored on reopening; documents that are gone are dropped) and
  with each message (`chat_messages.search_in`, shown as "Searched in: ..."). `PUT /api/chats/{id}/sources` saves it without asking.
* **Records database:** `records: true` is accepted. While `RECORDS_ENABLED=false` the answer says it is not connected yet. The hook for
  the future Oracle 12c query catalog is `features/chat/records.py::query_catalog()` (its table is shown with the document answer).
* **Suggestions:** `features/chat/scope_words.json` is used only to OFFER a selection ("Search only <file>?"); the page applies it only
  when the user clicks Yes.
* **Where the user ticks the sources:** in the left sidebar, under **My Uploads** (the chevron opens the list): *All my documents*, one box per own
  READY upload (`GET /api/chat/sources/my-documents`, search by name; "From chat" badge), *Knowledge base* (all), and *Database (records)*
  (disabled, coming soon). The boxes change the selection of the open chat (`frontend/lib/chat-sources.ts`); the chat input only shows a
  read-only line "Searching in: …". `GET /api/chat/sources/knowledge` (a per-document knowledge list) is still available but no longer used by the page.

### Chat attachments: storage and deletion

`documents.origin` (`UPLOADS` = My Uploads tab, `CHAT` = paperclip) and `documents.chat_session_id` (the chat it was
first used in); see `backend/sql/postgres/06_chat_attachments.sql`.

* Expiry: `CHAT_ATTACHMENT_DAYS` (5) for chat attachments, `USER_UPLOAD_DAYS` (5) for My Uploads files; knowledge documents never expire.
* My Uploads lists chat attachments with a "From chat" badge, the expiry and an "Open chat" link (`/?chat=<id>`); they can be deleted there at any time.
* The X on the chat chip only detaches the file (`DELETE /api/chats/{id}/attachment`). It never deletes it.
* Deleting a chat deletes the attached CHAT files that no other chat of the user still has attached
  (`GET /api/chats/{id}/files` tells the confirm dialog how many). My Uploads files attached to a chat are never deleted this way.
* The daily job deletes expired uploads completely (rows, chunks, vectors, file on disk).
* Audit: `DOC_UPLOAD` / `DOC_REPLACE` carry `origin`; `DOC_DELETE` carries `origin` and `reason` (`expired`, `user`, `chat deleted`).
