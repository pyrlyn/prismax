# Prisma 8 SQLAlchemy PostgreSQL runtime proof

This Linux x86-64 fixture uses the built Prismax CLI and its pinned official
Prisma 8 project dependencies. It expects a disposable PostgreSQL 17.12
server on loopback and a database/user/password named `prismax_e2e`.

```sh
mise exec -- pnpm build
mise exec python -- python3 -m venv .venv-prisma8-sqlalchemy
.venv-prisma8-sqlalchemy/bin/python -m pip install --only-binary :all: --require-hashes -r test/prisma8-sqlalchemy-e2e/requirements.txt
PRISMAX_PRISMA8_POSTGRES_PORT=54487 mise exec -- .venv-prisma8-sqlalchemy/bin/python -m pytest -v test/prisma8-sqlalchemy-e2e/test_postgres.py
```

The test uses the emitted Prisma 8 fixture contract and generates the
SQLAlchemy module via `prismax generate --config ... --generator sqlalchemy`.
It imports the actual output into pytest, uses independent DDL for a genuine `public.app_users` table
and verifies insert, read, update, independent reread, delete and absence.
A rolled-back outer transaction leaves the dedicated database empty.
The test refuses to run if `public.app_users` already exists.
This does not verify SQLite, all Prisma 8 schemas, or arbitrary adapters.
