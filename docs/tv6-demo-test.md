# TV6 local demo database and tests

The SQL in `sql/contributions/tv6/` is a **synthetic TV6 test fixture** built only to let the team exercise TV6 while the original SQL 01–27 and DAL contract are unavailable. It is not evidence that these table or column names match the course schema. Do not point it at a database with real LMS data.

The scripts do not create or drop a database. Create an empty database named `lms_tv6_demo`, then import these files in order:

1. `sql/contributions/tv6/01_tv6_demo_schema.sql`
2. `sql/contributions/tv6/02_tv6_demo_seed.sql`
3. `sql/contributions/tv6/30_tv6_demo_admin_triggers.sql`

Use MySQL 8.0 with InnoDB and a MySQL client that supports `DELIMITER`. The seed is a one-time import; it intentionally fails on duplicate seed data rather than silently replacing records. Keep the test server bound to localhost and use a dedicated database credential. The application additionally requires `DEMO_SCHEMA_ACK=I_UNDERSTAND` before it enables this fixture.

## Synthetic accounts

Each listed account uses the demo password `Demo@12345`:

| Role | Login identifier | Code |
| --- | --- | --- |
| Admin | `demo.admin01` | `00001` |
| Admin | `demo.admin02` | `00002` |
| Admin | `demo.admin03` | `00003` |
| Admin | `demo.admin04` | `00004` |
| Lecturer | `demo.teacher` | `180001` |
| Student | `demo.student` | `230001` |
| Inactive student for rejection checks | `demo.inactive` | `230002` |

Email addresses use the reserved `.test` domain. The seed password hash is a deterministic scrypt hash of the demo password. Never reuse this password outside the fixture.

## Safeguards represented by the fixture

`trg_quan_ly_qtv_no_cycle_bi` and `_bu` run on `QUAN_TRI_VIEN` (1:N hierarchy via `MaCapTren`) to reject self-management and cycles on both insert and update. A singleton InnoDB mutex row serializes hierarchy changes. Transactional mirror tables permit locking current reads without MySQL error 1442 from reading the trigger's own table with `FOR UPDATE`. The checks therefore see committed rows even when the caller already has an older REPEATABLE READ snapshot.

`trg_quan_ly_mon_last_admin_bd` and `_bu` prevent deleting or moving the last QTV relationship while the subject exists. `MON_HOC` owns `QUAN_LY_MON` through an `ON DELETE CASCADE` foreign key. Deleting a subject parent removes its manager links safely because MySQL cascaded foreign-key actions do not invoke child triggers. The manager-to-QTV foreign key is `RESTRICT`, so deleting a QTV still referenced by subjects is rejected. The DAL should delete the subject parent directly and must not manually delete its final manager link first.

The mutex triggers serialize graph and subject-manager writes in this fixture. AFTER triggers keep the mirrors in step with row inserts, updates and deletes. A `MON_HOC` parent-delete trigger removes mirrored links because a MySQL foreign-key cascade does not fire child triggers. The role-to-user foreign keys use RESTRICT to prevent direct deletion from bypassing role rules. These details require a separate review against the team's official SQL before adaptation.

For an existing marked `lms_tv6_demo` fixture created before the mirror change, run `node --env-file=.env scripts/install-tv6-demo-triggers.js` once. It checks the marker, preserves rows, backfills and compares mirrors, changes the three role-to-user foreign keys to RESTRICT, and installs the triggers. DDL auto-commits; if interrupted, rerun the installer after checking the fixture. Do not run it against any other database.

## Tests

Run the built-in Node tests without database writes:

```powershell
node --test tests/*.test.js
```

The MySQL integration suite is skipped unless all three explicit opt-ins are set: `TV6_TEST_DB=1`, `DB_NAME=lms_tv6_demo`, and `DEMO_SCHEMA_ACK=I_UNDERSTAND`. It also checks the fixture marker, mutex row, and required trigger names before writing. Run writing suites sequentially: `node --env-file=.env --test --test-concurrency=1 tests/*.test.js`. Cases cover cycle and last-admin rules, concurrent and old-snapshot transactions, mirror consistency, rollback, multirow changes, FK behavior, API authorization and CRUD. Plain `npm test` skips MySQL cases unless the opt-ins are already in the environment.

Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `DEMO_SCHEMA_ACK` in the current PowerShell session for the local demo server. For direct integration tests, also set `TV6_TEST_DB=1`. Keep the database name exactly `lms_tv6_demo`; the test refuses any other database. The tests do not drop or truncate tables. They create uniquely named test subjects and clean them up through the subject-delete case; QTV edge tests remove their own test edges.

Example setup after the database is created and the three scripts have been imported:

```powershell
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '13306'
$env:DB_USER = 'root'
$env:DB_PASSWORD = '<your disposable demo database password>'
$env:DB_NAME = 'lms_tv6_demo'
$env:DEMO_SCHEMA_ACK = 'I_UNDERSTAND'
$env:TV6_TEST_DB = '1'
node --test tests/*.test.js
```

Keep the database password in local `.env` only. Do not commit it or copy it into `.env.example`.

To verify a fresh import without changing the current fixture, run `node --env-file=.env scripts/verify-tv6-fresh-schema.js`. It creates a uniquely named throwaway database, imports schema and seed, installs all 13 triggers, checks cycle rejection and mirror synchronization, then removes only that database. The demo SQL walkthroughs are in `sql/tests/tv6/`; run rejection statements separately and require errno 1644 / SQLSTATE 45000.

## Required follow-up before using the real course database

Obtain SQL 01–27 and `Data_Access_Layer_Updated.docx`, compare their DDL and rules with the demo fixture, and create a separate production migration only after that review. The demo marker is not intended to be added to the team's course schema. Never describe these synthetic SQL tests as verification against the canonical schema.
