# Moving the chatbot's database from Oracle 26ai Free to PostgreSQL + pgvector

> **History.** The migration to PostgreSQL was finished on 28-29 November 2026: steps 4d-1 to 4f-2 (read-only check,
> copy of the data with the same ids, verification, switch of the application, tests moved to PostgreSQL, removal of
> the Oracle 26ai code). The text below describes the plan and the earlier steps as they were written at the time; it
> does not describe the current code.

Status: **in preparation.** The PostgreSQL schema scripts are ready (`backend/sql/postgres/`, see its README) and `config.py`
accepts `DB_BACKEND=postgres` with the `PG_*` settings, but the storage code is not written yet and the application still runs on Oracle.

**Step 4b (done): documents, chunks, ingestion and search.** `backend/storage/postgres/` has `connection.py` (a lazy
`psycopg_pool` pool with pgvector registered, session time zone UTC, `timestamptz` read as naive UTC), `documents.py`
(`DocumentStore`), `chunks.py` (vector search with `<=>` + `hnsw.iterative_scan` / `ef_search`, keyword search with
`websearch_to_tsquery('simple')` + `ts_rank_cd`) and `health.py`. The users, departments, permissions, audit log, chat history
and storage monitor are still `NotReady` placeholders (the next step), so keep `DB_BACKEND=oracle`. `GET /api/health/db` goes through
the storage layer and reports the active `backend`. The tests run on a throwaway server: `python backend/tests/pg_test_server.py start`,
then `$env:PG_TEST_PORT="55432"` (without it they are skipped).

Keyword gate: Oracle's SCORE is 0-100 (`KEYWORD_MIN_SCORE=30`); PostgreSQL's rank is 0-1, so it has its own `PG_KEYWORD_MIN_RANK`
(default 0.09, see `backend/.env.example` for the measured values). Everything else (RRF, `MIN_SIMILARITY`, `RELATIVE_GAP`,
`MAX_CHUNKS`, the neighbour rule, `KEYWORD_KEEP_TOP`) is shared.

**Step 4c (done): every store.** `backend/storage/postgres/` now also has `users.py`, `departments.py`, `permissions.py`,
`audit.py` (details as jsonb), `chats.py` (sources, follow-ups and the selection as jsonb) and `monitor.py`. With
`DB_BACKEND=postgres` the whole application runs on PostgreSQL (the tests run the real login, users, grants, audit, chat,
archive and Status routes on it). The archive delete runs in batches inside ONE transaction (a failure brings every batch back).
The Status page for PostgreSQL shows the database size, the largest tables (chunks and vectors first) and the free disk space of the
data folder; the warning level is `PG_DISK_WARN_FREE_PERCENT` (15). `DB_STORAGE_LIMIT_GB` / `DB_STORAGE_WARN_PERCENT` are Oracle only.
Keep `DB_BACKEND=oracle` until you move the data (a migration script is not part of this step).

Original status: **planned, not done.** The application still runs on Oracle 26ai. This file describes what has to
change when we switch (Oracle Free has a 12 GB data limit), so that the switch is one new storage backend and
not a rewrite.

## 1. What is already prepared

All SQL for the chatbot's own database now lives in **one place: `backend/storage/`**. Nothing else in the
backend contains SQL or imports a database driver.

```
backend/storage/
  base.py          the interfaces (what the application needs from a database)
  errors.py        DuplicateUser, DuplicateDepartment (no database types)
  keywords.py      the words of a question for the keyword search (no SQL)
  __init__.py      storage()  ->  the backend chosen by DB_BACKEND
  oracle/          the Oracle 26ai implementation (ALL the SQL)
    connection.py  connection pool            tables.py   table names
    documents.py   DocumentStore              chunks.py   ChunkSearch (vector + keyword search)
    users.py       UserStore                  departments.py  DepartmentStore
    permissions.py PermissionStore            audit.py    AuditStore
    health.py      DatabaseHealth
```

`DB_BACKEND` in `backend/.env` chooses the implementation. Only `oracle` exists; any other value stops the
server at start-up with a clear message.

**The Oracle 12c read-only connection is separate and always stays Oracle.** It does not go through
`backend/storage/`, it does not use `DB_BACKEND`, and it must get its own module and its own settings
(for example `ORACLE12C_*`). (No 12c code exists in the project yet.)

### What a PostgreSQL backend has to implement

Create `backend/storage/postgres/` with one class per interface in `backend/storage/base.py`, add
`if backend == "postgres"` to `_build()` in `backend/storage/__init__.py`, and add `"postgres"` to `DB_BACKENDS`
in `backend/core/config.py`. The methods take and return plain Python values (dict, list, tuple, str, int, bool,
datetime, `array('f')` vectors), so nothing outside the storage folder changes.

| Interface | Methods | Notes |
|---|---|---|
| `DocumentStore` | mark_pending, begin_ingest, finish_ingest, mark_failed, unfinished, knowledge_exists, user_upload_exists, file_path_in_use, get, get_own, list_visible, list_own, list_own_page, inspect_by_path, set_pending, delete_knowledge, delete_own, delete_expired_uploads | `finish_ingest` inserts all chunks + vectors and marks READY in **one commit** |
| `ChunkSearch` | vector_search, get_chunk, similarities, keyword_search, keyword_query | the two search features below |
| `UserStore` | find_by_id, find_by_username, list_page, counts, insert, update, set_password, unlock, record_failure, record_success, replace_hash, count_other_active_admins | `insert` raises `DuplicateUser` |
| `DepartmentStore` | list_all, get, find_by_name, insert, update | `insert` / `update` raise `DuplicateDepartment` |
| `PermissionStore` | active, list_for_user, get, insert, revoke, expired_unlogged | |
| `AuditStore` | write, query, iter_all, delete_older_than | filters: see `AUDIT_FILTERS` |
| `DatabaseHealth` | counts | |

Rules every backend follows: every method opens its own connection and commits its own change; all times are
naive UTC datetimes; a vector is `array.array("f")` with 1024 floats.

## 2. Oracle feature → PostgreSQL equivalent

| Oracle (used today) | PostgreSQL | Where it is used |
|---|---|---|
| `VECTOR(1024, FLOAT32)` column | `vector(1024)` (pgvector extension) | `document_chunks.embedding` |
| `VECTOR_DISTANCE(c.embedding, :qv, COSINE)` | `c.embedding <=> %(qv)s` (cosine distance; similarity is still `1 - distance`) | `chunks.py` (vector search, neighbour chunk, similarities) |
| (no vector index today: exact search) | optional `HNSW` index with `vector_cosine_ops` | see 3.1 |
| Oracle Text: `CONTAINS(chunk_text, :q, 1) > 0`, `SCORE(1)`, `ACCUM`, `{word}` | full-text search: `tsvector` column + `GIN` index, `@@`, `ts_rank`, `to_tsquery('simple', ...)` | `chunks.py` (keyword search) |
| `CTX_DDL.CREATE_PREFERENCE(... 'WORLD_LEXER')` | text search configuration `'simple'` (no stemming, no stop words) | `sql/03_text_index.sql` |
| `NUMBER GENERATED ALWAYS AS IDENTITY` | `bigint GENERATED ALWAYS AS IDENTITY` (same syntax) | all tables |
| `INSERT ... RETURNING id INTO :id` + `cur.var()` | `INSERT ... RETURNING id`, then `fetchone()` | documents, users, departments, permissions |
| `CLOB` | `text` | `chunk_text`, `audit_log.details` |
| `CLOB` + `CHECK (details IS JSON)` | `jsonb` (validates itself) | `audit_log.details` |
| `JSON_VALUE(a.details, '$.user_id')` | `a.details ->> 'user_id'` | `audit.py` (involving_user filter) |
| `NUMBER(1)` flags with `CHECK (x IN (0,1))` | `boolean` | is_active, must_change_password, success |
| `VARCHAR2(n)` | `varchar(n)` | |
| `NUMBER` | `bigint` / `integer` | |
| `TIMESTAMP` (we store naive UTC) | `timestamp` (without time zone) | |
| `SYSTIMESTAMP` | `(now() AT TIME ZONE 'utc')` | uploaded_at, indexed_at, created_at |
| bind style `:name` / `:1` | psycopg `%(name)s` / `%s` | every statement |
| `OFFSET :off ROWS FETCH NEXT :n ROWS ONLY` | `LIMIT %(n)s OFFSET %(off)s` | users, audit, documents pages |
| `FETCH FIRST :k ROWS ONLY` / `FETCH FIRST 1 ROWS ONLY` | `LIMIT %(k)s` / `LIMIT 1` | searches, active grant |
| `TO_CHAR(g.grant_id)` | `g.grant_id::text` | `expired_unlogged` |
| `oracledb.IntegrityError` + `ORA-00001` | `psycopg.errors.UniqueViolation` (SQLSTATE `23505`) | DuplicateUser / DuplicateDepartment |
| `ON DELETE CASCADE` | same | chunks of a deleted document |
| `oracledb.create_pool(...)` | `psycopg_pool.ConnectionPool(...)` | `connection.py` |
| `cur.setinputsizes(... DB_TYPE_TIMESTAMP / DB_TYPE_CLOB / DB_TYPE_VECTOR)` | not needed | psycopg sends exact types |
| `oracledb.defaults.fetch_lobs = False` | not needed | `text` is returned as `str` |

### 2.1 Vectors (pgvector)

```sql
CREATE EXTENSION IF NOT EXISTS vector;
-- column:  embedding vector(1024) NOT NULL
```

* Python: `pip install pgvector psycopg[binary,pool]`, then `register_vector(conn)`. Our vectors are
  `array('f')`; pass `list(vec)` or `numpy.array(vec, dtype=numpy.float32)`.
* Search (same result shape as today):

```sql
SELECT c.chunk_id, c.doc_id, d.file_name, c.page_number, c.chunk_index, c.chunk_text,
       c.embedding <=> %(qv)s AS distance          -- cosine distance, similarity = 1 - distance
FROM document_chunks c
JOIN documents d ON d.doc_id = c.doc_id
WHERE d.status = 'READY'
  AND (d.expires_at IS NULL OR d.expires_at > %(now_utc)s)
  AND (d.source_type = 'KNOWLEDGE' OR (d.source_type = 'USER_UPLOAD' AND d.owner_user = %(owner_user)s))
ORDER BY c.embedding <=> %(qv)s
LIMIT %(k)s;
```

* **Index (optional).** Oracle has no vector index in our database today (exact search), and exact search in
  PostgreSQL is equally correct. When the chunk count grows, add:

```sql
CREATE INDEX idx_chunks_embedding ON document_chunks
  USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
-- at query time (per session): SET hnsw.ef_search = 100;
```

  An HNSW index is approximate and is applied **before** the `WHERE` filter (access rules, READY, expiry), so a
  filtered query can return fewer than `k` rows. Use `SET hnsw.iterative_scan = relaxed_order;` (pgvector 0.8+)
  or a larger `ef_search`, and test with a user who has only a few documents.
* The embedding model stays `bge-m3` (1024 dimensions), so existing vectors stay valid.

### 2.2 Keyword search (Oracle Text → full-text search)

Today: `CREATE INDEX idx_chunks_text ... INDEXTYPE IS CTXSYS.CONTEXT PARAMETERS ('LEXER safety_lexer SYNC (ON COMMIT)')`
and the query `{source} ACCUM {noise}` ranked by `SCORE(1)` (0 to 100).

PostgreSQL:

```sql
ALTER TABLE document_chunks
  ADD COLUMN chunk_tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', chunk_text)) STORED;
CREATE INDEX idx_chunks_tsv ON document_chunks USING gin (chunk_tsv);

SELECT c.chunk_id, ..., ts_rank(c.chunk_tsv, q.query) AS score
FROM document_chunks c
JOIN documents d ON d.doc_id = c.doc_id,
     to_tsquery('simple', %(q)s) AS q(query)
WHERE c.chunk_tsv @@ q.query AND <access filter as above>
ORDER BY score DESC, c.chunk_id
LIMIT %(k)s;
```

* **Query string.** `ACCUM` means "any of the words, more words rank higher". In PostgreSQL join the words
  from `backend/storage/keywords.py` (`search_terms()`) with ` | `, each quoted so that characters such as `& | ! ( ) :`
  in a word cannot break the query: `'source' | 'noise'`. (`search_terms()` already removes stop words and keeps
  Urdu letters, acronyms like `LEL`, and words with hyphens.)
* **`'simple'` configuration** is the right one for Urdu: PostgreSQL ships no Urdu stemmer or stop-word list, and
  `simple` only lower-cases and splits words, like the `WORLD_LEXER` does for English and Urdu mixed in one column.
  Do not use the `english` configuration (it would stem `pallets` to `pallet` for English only and drop words).
* **Scores are not the same.** `SCORE(1)` is 0 to 100; `ts_rank` is a small number (usually below 1) and is not
  BM25. Multiply to a 0-100 scale for the log output, but **re-tune `KEYWORD_MIN_SCORE`** (30 today) and check the
  `KEYWORD_KEEP_TOP` behaviour with real questions. `ts_rank_cd` (cover density) is an alternative. For true BM25
  ranking an extension such as ParadeDB `pg_search` exists; it is optional and not needed to start.
* **Tokenization differs a little** (hyphenated codes such as `F-12`, `H2S`). Test the questions the users ask
  (form codes, acronyms, chapter numbers) and compare the top results with the Oracle ones.
* **Index freshness.** Oracle Text needed `SYNC (ON COMMIT)`. A generated `tsvector` column + GIN index is updated
  in the same transaction, so a new document is searchable right after the commit, with no sync job.
* The vector search and the keyword search are still merged in `backend/features/search/search.py` with Reciprocal Rank Fusion.
  That code does not change.

### 2.3 Other differences that matter

* **Empty string.** Oracle stores `''` as `NULL`; PostgreSQL does not. The application already turns empty
  optional values into `None` (for example the permission reason), but check any new code that compares to `''`.
* **Upper / lower case names.** Oracle upper-cases unquoted names; PostgreSQL lower-cases them. We always read
  columns by position or by the names we select, so this is only a concern in new SQL: use lower-case names.
* **Sorting NULLs.** The SQL already says `NULLS LAST` explicitly; keep it.
* **`SYSTIMESTAMP`.** Oracle stores the database server's local time in `uploaded_at` / `indexed_at`; all other
  times in the application are UTC. In PostgreSQL use `now() AT TIME ZONE 'utc'` (or pass a UTC datetime from the
  application) so every time is UTC.
* **Transactions.** Every storage method commits itself. In `psycopg` use `with conn.transaction():` or
  `conn.commit()` at the end of each method; do not turn on a global autocommit that would split `finish_ingest`
  (chunks + READY) into separate commits.
* **Pool size.** Oracle pool: 1 to 4 connections. Use a similar `ConnectionPool(min_size=1, max_size=4)`.

## 3. PostgreSQL schema

(Equivalent of `backend/sql/05_users_reset.sql` + the documents / chunks tables + `03_text_index.sql`.)

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE departments (
  department_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          varchar(150) NOT NULL,
  is_active     boolean NOT NULL DEFAULT true,
  CONSTRAINT uq_departments_name UNIQUE (name)
);

CREATE TABLE app_users (
  user_id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username             varchar(100) NOT NULL,
  first_name           varchar(100) NOT NULL,
  last_name            varchar(100) NOT NULL,
  employee_no          varchar(50)  NOT NULL,
  department_id        bigint       NOT NULL REFERENCES departments (department_id),
  designation          varchar(150) NOT NULL,
  password_hash        varchar(255) NOT NULL,
  role                 varchar(10)  NOT NULL DEFAULT 'USER',
  is_active            boolean      NOT NULL DEFAULT true,
  must_change_password boolean      NOT NULL DEFAULT true,
  password_changed_at  timestamp,
  failed_attempts      integer      NOT NULL DEFAULT 0,
  locked_until         timestamp,
  account_expires_at   timestamp,
  created_by           bigint,
  created_at           timestamp    NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  updated_at           timestamp,
  last_login_at        timestamp,
  notes                varchar(1000),
  CONSTRAINT uq_app_users_username UNIQUE (username),
  CONSTRAINT uq_app_users_empno    UNIQUE (employee_no),
  CONSTRAINT ck_app_users_role     CHECK (role IN ('ADMIN', 'USER')),
  CONSTRAINT ck_app_users_username CHECK (username = lower(username)),
  CONSTRAINT ck_app_users_sync     CHECK (username = employee_no)
);

CREATE TABLE user_permissions (
  grant_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint      NOT NULL REFERENCES app_users (user_id),
  permission  varchar(30) NOT NULL,
  granted_by  bigint      NOT NULL REFERENCES app_users (user_id),
  granted_at  timestamp   NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  valid_from  timestamp   NOT NULL,
  valid_until timestamp   NOT NULL,
  reason      varchar(500),
  revoked_at  timestamp,
  revoked_by  bigint REFERENCES app_users (user_id),
  CONSTRAINT ck_perm_name   CHECK (permission IN ('MANAGE_KNOWLEDGE')),
  CONSTRAINT ck_perm_period CHECK (valid_until > valid_from)
);
CREATE INDEX idx_perm_user_until ON user_permissions (user_id, valid_until);

CREATE TABLE audit_log (
  audit_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_time  timestamp    NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  user_id     bigint,
  username    varchar(100),
  user_role   varchar(10),
  action      varchar(50)  NOT NULL,
  target_type varchar(30),
  target_id   varchar(100),
  success     boolean      NOT NULL DEFAULT true,
  details     jsonb,
  ip_address  varchar(64),
  user_agent  varchar(400)
);
CREATE INDEX idx_audit_user_time   ON audit_log (user_id, event_time);
CREATE INDEX idx_audit_action_time ON audit_log (action, event_time);
CREATE INDEX idx_audit_time        ON audit_log (event_time);

CREATE TABLE documents (
  doc_id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  file_name     varchar(500)  NOT NULL,
  file_path     varchar(1000) NOT NULL,
  file_type     varchar(20),
  file_hash     varchar(64)   NOT NULL,
  source_type   varchar(20)   NOT NULL DEFAULT 'KNOWLEDGE',
  owner_user    varchar(100),
  status        varchar(20)   NOT NULL DEFAULT 'PENDING',
  error_message varchar(4000),
  page_count    integer,
  chunk_count   integer,
  uploaded_at   timestamp     NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  indexed_at    timestamp,
  expires_at    timestamp,
  CONSTRAINT ck_docs_source CHECK (source_type IN ('KNOWLEDGE', 'USER_UPLOAD')),
  CONSTRAINT ck_docs_status CHECK (status IN ('PENDING', 'PROCESSING', 'READY', 'FAILED', 'ARCHIVED'))
);
CREATE INDEX idx_docs_hash   ON documents (file_hash);
CREATE INDEX idx_docs_source ON documents (source_type, owner_user);

CREATE TABLE document_chunks (
  chunk_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  doc_id      bigint  NOT NULL REFERENCES documents (doc_id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  page_number integer,
  chunk_text  text    NOT NULL,
  embedding   vector(1024) NOT NULL,
  created_at  timestamp DEFAULT (now() AT TIME ZONE 'utc'),
  chunk_tsv   tsvector GENERATED ALWAYS AS (to_tsvector('simple', chunk_text)) STORED
);
CREATE INDEX idx_chunks_doc ON document_chunks (doc_id);
CREATE INDEX idx_chunks_tsv ON document_chunks USING gin (chunk_tsv);
-- optional, see 2.1:
-- CREATE INDEX idx_chunks_embedding ON document_chunks USING hnsw (embedding vector_cosine_ops);
```

## 4. Migration steps

1. **Install and prepare PostgreSQL** (16 or newer) with the `pgvector` extension (0.8 or newer recommended).
   Create the database and a user for the application.
2. **Write the backend** `backend/storage/postgres/` (section 1), plus settings `POSTGRES_DSN` (or host / port /
   user / password / database), and add `psycopg[binary,pool]` and `pgvector` to `requirements.txt`
   (download the wheels for the offline kit as for the other packages).
3. **Create the schema** with the SQL in section 3 (put it in `backend/sql/06_postgres_schema.sql`).
4. **Copy the small tables** from Oracle, in this order, keeping the ids so the references stay valid:
   `departments` → `app_users` → `user_permissions` → `audit_log`.
   * Read with the Oracle backend, write with `INSERT ... OVERRIDING SYSTEM VALUE`, in batches.
   * `details` (audit): insert the JSON text with a `::jsonb` cast.
   * After each table: `SELECT setval(pg_get_serial_sequence('app_users','user_id'), (SELECT max(user_id) FROM app_users));`
     (same for the other identity columns) so new rows get new ids.
   * Compare the row counts and a few rows in both databases. Passwords (Argon2 hashes) are copied as they are:
     nobody has to choose a new password.
5. **Move the documents.** Two ways; choose per document:
   * **Re-index from the files** (recommended when the file is available): put the originals in a folder and run
     `ingest_file()` for each (the same function the upload uses). This rebuilds chunks, vectors and the text
     search column natively. Knowledge files uploaded through the web page are deleted after indexing, so only
     files still on disk (the `knowledge_base` folder, and users' files in `user_uploads` until they expire)
     can be re-indexed. For the others, upload the originals again through the web page.
   * **Copy the chunks and vectors** (when the original file no longer exists): copy `documents` rows and their
     `document_chunks` (text + vector) in batches. The embedding model is the same, so no re-embedding is needed.
     The `file_path` of old rows points to files that may not exist any more; that only disables "re-index".
6. **Create the indexes** (GIN for text; HNSW only if wanted) *after* the bulk load, then run `ANALYZE;`.
7. **Switch:** set `DB_BACKEND=postgres` in `backend/.env`, restart the backend.
8. **Check** (see section 5), tune `KEYWORD_MIN_SCORE`, then keep Oracle untouched and read-only for a few weeks
   as a way back (set `DB_BACKEND=oracle` again).

## 5. How to check the switch

* Run the same questions on both backends and compare `[chat]` logs: the chunks passed to the model, the vector
  similarities (these should be the same to 3 decimals, because both use cosine distance on the same vectors) and
  the keyword hits (the scores differ, see 2.2).
* Log in, create / edit a user, grant and revoke a permission, upload a file, replace it, delete it, look at the
  Activity page and export the CSV: every one of these goes through the storage layer.
* Check the access rules: a user's own upload is found only by its owner; an expired upload is never found.
* Check the lockout (5 wrong passwords), the password change that ends old sessions, and "last active admin" guard.
* Questions in Urdu, mixed Urdu and English, acronyms (`LEL`, `PPE`), form codes (`F-12`).

## 6. Risks

* **Keyword ranking changes.** `ts_rank` is not Oracle Text's score. Expect small differences in which chunks the
  keyword search finds first; the vector search and the merge are unaffected.
* **HNSW and filters** (see 2.1) if an approximate index is added.
* **Time zones** if `SYSTIMESTAMP` is copied literally (see 2.3).
* **Offline kit:** PostgreSQL, the pgvector extension and the Python wheels must be added to the kit.
