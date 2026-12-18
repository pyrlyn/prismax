---
title: Generate from a Prisma 8 contract
tags: [prismax, guide]
---

# Generate from a Prisma 8 contract

Prisma 8 replaced the legacy `generator` block and `prisma generate` with
`prisma contract emit`. Install the Prisma 8 CLI in the project containing
`prisma.config.ts`. Our integration fixture pins the available 8.0.0-rc.45
CLI and the corresponding PostgreSQL layer 8.0.0-rc.29.

```sh
pnpm exec prismax generate --config prisma.config.ts --generator diesel --out generated
```

Prismax runs the project-local official Prisma 8 CLI offline, then translates
the emitted `contract.json` into adapter input. `--generator` selects a
Prismax adapter by name and is an alias for `--adapter`. The existing
`--schema` mode still accepts a legacy Prisma schema file or directory without
requiring the Prisma CLI. The two inputs are mutually exclusive. Neither mode
creates or modifies a database.

The initial contract bridge covers PostgreSQL public tables with mapped
model/column names, supported scalar codecs, nullable fields, IDs, unique
constraints, and autoincrement. It rejects unsupported targets and
representations, including foreign keys, relations, secondary indexes and
other defaults (including client-side execution rules and extension metadata), instead of silently dropping them. This is not general
Prisma 8 adapter coverage. Use a real target database and the target
language's test runner to verify CRUD after generation.
