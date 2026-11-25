# Backup and restore runbook (work plan v3, section 4 "Database" and Task 1.12)

The plan requires: **"Backups every day plus point-in-time recovery. Not reachable from the internet."** (section 4, Database) and
a **"backup and restore test"** (Task 1.12). Part A is a local rehearsal that has been run. Part B is what production needs and is
**PENDING the hosting decision** (plan section 10 lists the hosting for PostgreSQL, Redis and object storage as an open item).
No hosting values are invented here.

## A. Local rehearsal (done on 22 Nov 2026)
Tool: `scripts/pg_backup_restore.py` (unit-tested in `scripts/test_pg_backup_restore.py`).

| Step | Command (from `backend/`) | What it does |
|---|---|---|
| 0 | `python scripts/pg_backup_restore.py info` | Shows the source database, PostgreSQL version, the client tools it will use and whether the scratch database exists. |
| 1 | `python scripts/pg_backup_restore.py backup` | `pg_dump` (custom format) of the load-test database into `backups/<db>-<timestamp>.dump`, prints size and SHA-256. Only reads the source. |
| 2 | `python scripts/pg_backup_restore.py restore --file backups/<dump file>` | Creates the empty scratch database `jaago_restore_test` and runs `pg_restore` into it. |
| 3 | `python scripts/pg_backup_restore.py verify --django` | Compares source and copy, then runs `manage.py check` and `manage.py migrate --check` against the copy (neither changes anything). |

Credentials: the script reads `LOADTEST_DATABASE_URL` from the environment or `backend/.env` at run time and passes the password to the
PostgreSQL tools through the child process's `PGPASSWORD` variable. It is never written to a file or a command line, or printed.

**Safety rules built into the script**
- The source is only read: it is never dropped, restored into or modified.
- The target must be named exactly `jaago_restore_test`. If it already exists and holds **any** table, the script refuses and touches
  nothing; replacing it is a deliberate manual decision (drop it yourself, then rerun).
- It refuses a non-local host, a source name without "loadtest", the same name for source and target, and production settings.
- It chooses `pg_dump` / `pg_restore` of the same or a newer major version than the server.
- `backups/`, `*.dump` and `*.sql` are git- and docker-ignored. **A dump contains every row, including token rows: treat it like a password.**

**Result of the rehearsal** (source: `jaago_loadtest`, PostgreSQL 18, 100,000 seeded members; this is synthetic load-test data):

| Item | Result |
|---|---|
| Backup | 5.2 MB custom-format dump in 1.0 s (SHA-256 recorded at the time) |
| Restore into `jaago_restore_test` | 7.1 s, no errors |
| Comparisons | **26 of 26 passed, 0 failed** |
| Tables | same 16 tables, row counts identical in every one (e.g. members 100,000, users 100,001, trust records 2, notifications 36, token rows 60, audit rows 5, disclaimer acceptances 5) |
| Constraints / indexes / sequences | same constraint counts by type, same 59 indexes, same 15 sequence values |
| Migrations | the 36 applied migrations are identical; `migrate --check` on the copy reports nothing unapplied |
| JAAGO IDs | 100,000 distinct of 100,000; highest ID and the `JaagoIdSequence` counter identical |
| Django | `manage.py check` passes against the restored copy |
| Second restore attempt | refused ("already exists and holds 16 tables. Not touching it"), as designed |

The scratch database `jaago_restore_test` and the dump were left in place for inspection. This proves the **procedure and the data
integrity of a logical backup**. It does **not** prove daily scheduling, point-in-time recovery, retention, off-site storage or
restore time for a production-size database.

## B. Production (pending hosting)
| Requirement | Source | Status |
|---|---|---|
| Daily database backups | Plan section 4, Database | **PENDING** hosting. Enable the provider's automated daily backup. |
| Point-in-time recovery (WAL archiving) | Plan section 4, Database | **PENDING** hosting. Enable PITR and record the recovery window the provider gives. |
| Database not reachable from the internet | Plan section 4, Database | **PENDING** hosting: private network / firewall. (Compose already publishes only the web port.) |
| Backup and restore test | Task 1.12 | Procedure done locally (Part A). **Repeat once on the real hosting** from a provider backup, and once as a point-in-time restore. |
| Uploaded files (posters, avatars) | Plan section 4, Files (object storage behind the CDN) | **PENDING** hosting. The plan states no file-backup rule; recommended: bucket versioning or replication. |
| Retention period, backup alerting, encryption, who may restore | not in the plan | **Recommendations, team decision needed.** |

**Before launch the team must decide and record here:** the hosting provider, the retention policy (how many daily and weekly
backups), the PITR window, who may start a restore, and how often the restore is rehearsed.

## C. Restore procedure (production, outline)
1. Decide the target time (PITR) or backup; announce a maintenance window.
2. Restore into a **new** database instance; never over the live one.
3. Run the equivalent of `verify --django`: row counts for the key tables, applied migrations, `migrate --check`, `check`.
4. Point the application at the restored database (`DATABASE_URL`, `DATABASE_DIRECT_URL`), restart the instances, check `GET /api/v1/health/`.
5. Remember that restored refresh-token and throttle state may be older than reality; members may be asked to sign in again.
6. Record the date, backup used, time taken and who verified it.
