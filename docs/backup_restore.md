# Backup and restore

The application's data is in two places: the PostgreSQL database `safety_ai` and two folders of files. One command backs
up all of it, and one command proves that a backup can be restored.

All commands are run in PowerShell from `D:\ai_assitant`.

## What is backed up, and where

| Part | Content | In the backup folder |
|---|---|---|
| Database `safety_ai` | users, departments, permissions, audit log, chats, documents with their text and vectors | `safety_ai.dump` (pg_dump custom format) |
| `ARCHIVE_DIR` (`D:\ai_assitant\archives`) | archived chats and audit months. After *Delete from database* this is the only copy | `archives\` |
| `USER_UPLOADS_DIR` (`D:\ai_assitant\backend\user_uploads`) | the files users uploaded | `user_uploads\` |
| | time, sizes, row counts, versions (no passwords) | `manifest.json` |

Backups are written to `D:\safety_backups\<YYYY-MM-DD_HHMM>\` (setting `BACKUP_DIR`). The newest `BACKUP_KEEP` (14) are
kept; older ones are removed only after a new backup is complete and checked. A folder ending in `.incomplete` belongs to
a failed run: it is never removed automatically, so delete it yourself after reading `backup.log`.

**Not in these backups** (keep your own copy of each):

* `backend\.env`: the database password and `JWT_SECRET`. Store a copy somewhere safe and private.
* The program code (the two Git repositories).
* The AI and speech models and the installers (`D:\safety_offline_kit`).
* PostgreSQL's roles and server settings.

> **Copy `D:\safety_backups` to an external disk every week.** On this laptop `C:` (the database) and `D:` (the backups)
> are two partitions of **one physical disk**: if the disk fails or the laptop is lost, the database and every backup on
> it are lost together. Only a copy on another device protects against that. The dump holds personal data and password
> hashes, so keep the external disk locked away (preferably encrypted).

## Make a backup by hand

```powershell
cd D:\ai_assitant
backend\venv\Scripts\python.exe -m backend.ops.backup
```

The application may keep running: the database part is one consistent snapshot. Files uploaded or archived while the
backup runs may or may not be included. The last line says `BACKUP OK` or `BACKUP FAILED: <reason>`.

## Check the backups

```powershell
backend\venv\Scripts\python.exe -m backend.ops.backup --list              # which backups exist
Get-Content D:\safety_backups\backup.log -Tail 20                         # one line per run: OK or FAILED
backend\venv\Scripts\python.exe -m backend.ops.backup --test-restore      # restore the newest one and compare
backend\venv\Scripts\python.exe -m backend.ops.backup --test-restore D:\safety_backups\2026-12-01_1330
```

The test restore never touches `safety_ai`. It restores into a temporary database `restore_check` on the throwaway test
server (port 55432), compares the row counts with the manifest, checks the two search indexes, runs a vector search and
drops `restore_check` again. Run it **at least once a week**, and look at `backup.log` to see that the daily backup ran.

## Restore after damage: one command

Use this when the **database or the files are damaged or wrong** (bad data, a mistaken deletion, a bug) while
PostgreSQL itself still runs on this computer. **Everything entered after the chosen backup will be gone** from the
restored application. For a lost or new computer, use the manual steps further down.

1. Stop the backend (Ctrl+C in its window). Stop the frontend too.
2. Look at the backups and choose one:

```powershell
cd D:\ai_assitant
backend\venv\Scripts\python.exe -m backend.ops.backup --list
```

3. Restore it (a folder name from the list, or `latest`):

```powershell
backend\venv\Scripts\python.exe -m backend.ops.backup --restore 2026-12-01_1330
backend\venv\Scripts\python.exe -m backend.ops.backup --restore latest
```

> If the damage happened a while ago, `latest` may already contain it. Check the dates and the counts the command shows.
> To keep today's state as well, make a backup first and then restore the older folder **by its name**.

The command shows the backup's date and row counts next to the current ones, and asks you to type `RESTORE`. Then it
asks for the password of the PostgreSQL administrator (`postgres`, setting `PG_ADMIN_USER`). The password is not shown
and not stored.

### What it does

1. Checks that the backend is not running, that the backup is complete and that its dump is readable.
2. Pauses the scheduled backup task, and enables it again at the end (also after a failure). If Windows does not allow
   this, it warns and continues.
3. **Renames** the current database to `safety_ai_damaged_<date>_<time>` (other connections are ended).
4. Creates a new `safety_ai` with the same encoding and locale, owned by `safety_app`, and fills it from the dump.
5. **Renames** `user_uploads` and `archives` to `..._damaged_<date>_<time>` and copies the backup's folders into place.
6. Checks row counts against the backup, the two search indexes, the keyword column, one vector search and the
   identity numbers, and runs `ANALYZE`.

If anything fails, it puts everything back as it was before and says so. Nothing that existed is ever deleted. Closing
the window or switching off the computer in the middle prevents that: then check the database names with
`psql -U postgres -l` and the folder names, and rename them back, or run the command again.

### Afterwards

1. Start the app, check the Status page, open an old chat and ask a question.
2. Make a fresh backup: `backend\venv\Scripts\python.exe -m backend.ops.backup`
3. After a few days, delete the damaged copies. The command prints the exact lines; they look like this:

```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -h localhost -p 5432 -U postgres -d postgres -c "DROP DATABASE safety_ai_damaged_20261201_1405"
Remove-Item -LiteralPath "D:\ai_assitant\backend\user_uploads_damaged_20261201_1405" -Recurse -Force
Remove-Item -LiteralPath "D:\ai_assitant\archives_damaged_20261201_1405" -Recurse -Force
```

The old database and these folders hold personal data. Git ignores the folders, but delete them once you no longer need
them.

## Manual restore (fallback)

Use these steps if the command above cannot be used: the database does not exist any more, PostgreSQL was installed
again, or the command fails and the reason cannot be fixed.

### 0. Prepare

1. Stop the backend and the frontend (Ctrl+C in their windows). Disable the scheduled backup task until you are done:
   `Disable-ScheduledTask -TaskName "AI Safety Assistant backup"`
2. PostgreSQL 19 and the pgvector extension must be installed (installers: `D:\safety_offline_kit`).
3. `backend\.env` must exist (your saved copy, or fill in `backend\.env.example`).
4. Choose the backup and check it first:

```powershell
$backup = "D:\safety_backups\2026-12-01_1330"        # the folder you want to restore
backend\venv\Scripts\python.exe -m backend.ops.backup --test-restore $backup
$psql = "C:\Program Files\PostgreSQL\19\bin\psql.exe"
$pgrestore = "C:\Program Files\PostgreSQL\19\bin\pg_restore.exe"
```

psql and pg_restore ask for the password of the `postgres` administrator.

### 1. The role (only if it does not exist, for example on a new computer)

```powershell
& $psql -h localhost -p 5432 -U postgres -d postgres -c "CREATE ROLE safety_app LOGIN"
& $psql -h localhost -p 5432 -U postgres -d postgres -c "\password safety_app"
```

Give it the password that is in `backend\.env` as `PG_PASSWORD`.

### 2. A new, empty database with a Unicode locale

If a damaged `safety_ai` still exists, **rename it** instead of deleting it (close psql, pgAdmin and the application
first):

```powershell
& $psql -h localhost -p 5432 -U postgres -d postgres -c "ALTER DATABASE safety_ai RENAME TO safety_ai_damaged"
```

Create the database and the extension. The Unicode (ICU) locale is required: without a Unicode-aware locale, Urdu words
disappear from the keyword search.

```powershell
& $psql -h localhost -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE safety_ai OWNER safety_app TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER icu ICU_LOCALE 'en-US'"
& $psql -h localhost -p 5432 -U postgres -d safety_ai -v ON_ERROR_STOP=1 -c "CREATE EXTENSION vector"
```

Do **not** run the schema scripts: the dump creates the tables.

### 3. Restore the data

```powershell
& $pgrestore -h localhost -p 5432 -U postgres -d safety_ai --exit-on-error "$backup\safety_ai.dump"
& $psql -h localhost -p 5432 -U postgres -d safety_ai -c "ANALYZE"
```

pg_restore prints nothing when it succeeds. If it stops with an error, do not start the application: fix the cause, drop
this new `safety_ai` and repeat step 2.

### 4. Copy the files back

Put them where `ARCHIVE_DIR` and `USER_UPLOADS_DIR` point (the database stores the full paths of uploaded files, so use
the same folders as before). If a folder still exists, rename it first so that nothing is overwritten:

```powershell
if (Test-Path D:\ai_assitant\archives) { Rename-Item D:\ai_assitant\archives archives_damaged }
if (Test-Path D:\ai_assitant\backend\user_uploads) { Rename-Item D:\ai_assitant\backend\user_uploads user_uploads_damaged }
robocopy "$backup\archives" D:\ai_assitant\archives /E
robocopy "$backup\user_uploads" D:\ai_assitant\backend\user_uploads /E
```

(robocopy exit codes below 8 mean success.)

### 5. Start the application and check it

```powershell
uvicorn backend.main:app --port 8000          # from D:\ai_assitant, in the venv
cd D:\ai_assitant\frontend; npm run dev       # in a second window
```

* Log in as an administrator. The Status page shows the database as connected, with the number of documents and chunks.
* Compare them, and the users, with `manifest.json` of the backup. The app's daily clean-up runs shortly after start-up
  and removes uploads that have expired since the backup was made, so those counts may be lower.
* Open an old chat, ask a question in English and one in Urdu, and open the Activity and Archives pages.
* If PostgreSQL's data folder is somewhere else now, correct `PG_DATA_DIR` in `backend\.env`.

When everything is right: enable the backup task again
(`Enable-ScheduledTask -TaskName "AI Safety Assistant backup"`), make a new backup, and only later remove
`safety_ai_damaged` and the `*_damaged` folders.
