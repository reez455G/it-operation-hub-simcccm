# Database Migration Notes

Date: 2026-05-26

## What changed

- Added a local SQLite database at `data/app.db` using `better-sqlite3`.
- Added a migration script: `npm run db:migrate`.
- Created the `users` table with:
  - `email`
  - `hashed_password`
  - `session_token`
  - `created_at`
  - `updated_at`
- Moved server-side user operations from JSON-file storage to SQLite.
- Moved user helpers into `src/lib/server/users.ts` so they are server-only.
- Added database initialization/migration logic in `src/lib/server/db.ts`.
- Migrated existing user data from `src/lib/users.json` into SQLite.
- Cleared `src/lib/users.json` after migration to avoid keeping duplicate credential data.
- Added local database files to `.gitignore`.
- Removed the SQLite `updated_at` trigger and now update timestamps explicitly in write queries.

## Commands run

```sh
npm run db:migrate
npm run check
npm run build
```

## Current status

- SQLite database is initialized.
- Existing user data has been migrated.
- `npm run check` passes with 0 errors and 0 warnings.
- `npm run build` succeeds.

## Note

`data/app.db` is a local runtime database and is ignored by git. Run `npm run db:migrate` on a new environment before starting the app.
