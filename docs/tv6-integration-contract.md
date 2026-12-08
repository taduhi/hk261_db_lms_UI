# TV6 integration contract for TV1–TV5

This contract describes the synthetic `lms_tv6_demo` fixture only. Compare table and column names with the team's SQL 01–27 and `Data_Access_Layer_Updated.docx` before adapting it to the official database.

## Shared backend

- `server/db.js` exports `createPool`, `setPool`, `getPool`, `query`, `withTransaction(callback, pool)` and `closePool`. Every query inside a transaction must use the `connection` passed to its callback. A stored procedure that commits itself must not be wrapped in this helper with an expectation of rollback.
- `server/errors.js` maps SQLSTATE 45000 / errno 1644 to HTTP 409 `BUSINESS_RULE` with the SQL message; duplicate 1062 to `DUPLICATE`; foreign keys 1451/1452 to `REFERENCED_RECORD`/`INVALID_REFERENCE`; lock timeout/deadlock 1205/1213 to `TRANSACTION_CONFLICT`. Other SQL details are hidden from clients.
- The active account, role and code come from `req.user`, refreshed from MySQL on each authenticated request. Do not trust actor or role fields in request bodies. Mutating endpoints require `X-CSRF-Token` from `/api/auth/session` or login.
- Success responses have `{ "data": ... }`; failures have `{ "error": { "code", "message", "fields"? } }`.

## Endpoints and DTOs

| Endpoint | Permission | Main result |
| --- | --- | --- |
| `GET /api/auth/session` | public | `{ user, csrfToken, demo: true }` |
| `POST /api/auth/login`, `/logout` | public + CSRF | login `{ user, csrfToken, demo: true }`; logout `{ ok: true }` |
| `GET /api/users`, `/users/:account` | admin | user DTO without password hash |
| `POST`, `PATCH`, `DELETE /api/users/:account`; `PATCH /api/users/:account/status` | admin + CSRF | `{ ok, user }`, `{ ok, status }`, or `{ ok }` |
| `GET`, `PATCH /api/me` | authenticated; PATCH student + CSRF | user DTO or `{ ok, user }` |
| `GET /api/subjects`, `/subjects/:code` | authenticated | subject DTO |
| `POST /api/subjects`, `PATCH`, `DELETE /api/subjects/:code` | admin + CSRF | `{ ok, subject }` or `{ ok }` |
| `GET /api/departments` | admin | `{ code, name }[]` |
| `GET /api/my-classes` | authenticated | `{ subject, term, name, status, classCount, subjectName, average? }[]` |
| `GET /api/classes/access?subject=&term=&name=` | authenticated | `{ allowed: boolean }` |

User DTO: `account`, `email`, `ho`, `ten`, `name`, `role`, `roleKey` (`admin`, `lecturer`, `student`), `code`, `phones`, `status`, `managerAdminCode`. Subject DTO: `code`, `name`, `departmentCode`, `department`, `khoa`, `classCount`, `admins` (array of QTV codes).

The demo class list and access check are read-only support for landing pages and class guards. Assignment, quiz, submission, grade/GPA, class CRUD, content and statistics endpoints belong to TV1–TV5 and are not implemented here. The current UI shows an integration notice for those pages.

## Demo and checks

Import the three SQL files in `sql/contributions/tv6/` in numeric order. For an existing marked demo database, run `node --env-file=.env scripts/install-tv6-demo-triggers.js`. `sql/tests/tv6/33_tv6_demo_valid.sql` shows a valid graph update and rollback. Run each statement of `33_tv6_demo_rejections.sql` separately: each must produce 1644 / 45000. Run `node --env-file=.env scripts/verify-tv6-fresh-schema.js` to create, verify and remove a separate throwaway fixture, then run `node --env-file=.env --test --test-concurrency=1 tests/*.test.js` against the marked demo database.
