---
name: create-migration
description: >-
  Create or apply Prisma PostgreSQL migrations for massage-app. Use when the
  user asks to add a migration, change the DB schema, run migrate, sync Prisma
  schema with the database, or prepare the test DB. Prefer project npm scripts
  over raw prisma flags.
disable-model-invocation: true
---

# Create Migration (massage-app)

Project uses **Prisma + PostgreSQL**. Schema: `prisma/schema.prisma`. Migrations: `prisma/migrations/`.

## Rules

1. **Never edit `.env` or production DB URLs.** Use local Docker / known local URLs from `.env.example`.
2. **Never hand-edit applied migration SQL** that is already in git history for shared DBs. Fix forward with a new migration.
3. **Schema first:** change `prisma/schema.prisma`, then generate a migration. Do not invent SQL that drifts from the schema unless the user explicitly wants a SQL-only migration.
4. **Naming:** Prisma timestamp folders, descriptive snake_case suffix (existing style: `20261119140000_retention_cleanup_indexes`).
5. **Do not edit `package-lock.json`** as part of a migration task.

## Local DB

```bash
npm run db:up
```

Default local URL (see `.env.example`):

`postgresql://massage:massage@localhost:5432/massage?schema=public`

Test DB default used by scripts:

`postgresql://massage:massage@localhost:5432/massage_test?schema=public`

## Workflows

### A. New schema change (dev)

```bash
# 1. Edit prisma/schema.prisma
# 2. Create + apply migration locally
npm run db:migrate:dev -- --name <short_snake_case_name>
```

If Prisma prompts interactively and the environment is non-interactive, stop and ask the user to run the command in their terminal, or use an explicitly agreed non-interactive flag only when safe.

After success:

- Confirm a new folder under `prisma/migrations/`
- Run `npx prisma generate` if client types are stale (also runs on `postinstall` / `build`)
- If constraints/indexes were added outside Prisma’s usual path, consider `npm run db:verify-constraints`

### B. Apply existing migrations (deploy / CI-like)

```bash
npm run db:migrate
```

This is `prisma migrate deploy` — applies pending migrations, does **not** create new ones.

### C. Test database

```bash
npm run db:migrate:test
# or fuller prepare, if needed:
npm run db:test:prepare
```

### D. Inspect

```bash
npm run db:studio
```

## Checklist before finishing

- [ ] `prisma/schema.prisma` matches the intended model
- [ ] New migration folder committed with the schema change
- [ ] Dev DB migrated (`db:migrate:dev` or `db:migrate` as appropriate)
- [ ] Test DB updated if integration tests will run (`db:migrate:test`)
- [ ] No secrets written into migration SQL or docs

## Out of scope

- Resetting / dropping production databases
- `prisma db push` for shared or production environments (dev-only escape hatch; prefer migrations)
- Changing Auth/Blob/Telegram env vars as part of a migration
