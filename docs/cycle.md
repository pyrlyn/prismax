---
title: Cycle ORM adapter
tags:
  - prismax
  - guide
---

# Cycle ORM adapter

`prismax generate --adapter cycle --config prisma.config.ts --out generated` writes typed PHP
entities under `Entity/` and a `schema.php` returning the real Cycle ORM mapping. Point the
`Prismax\Cycle\Entity\` namespace at that entity folder (or require the files) and pass the
returned schema to `new Cycle\ORM\ORM(new Cycle\ORM\Factory($dbal), $schema)`. Configure the
database alias `default` and apply your SQLite migrations separately; the generator never
connects to a database or writes migrations.

Supported: SQLite tables and mapped column names, required/nullable String, Boolean, Int
and Float, and a single assigned String or Int primary key or an SQLite autoincrement
Int primary key. Generated IDs start as null before persistence. Composite keys, indexes,
relations, enums, ordinary database/client defaults and other providers are rejected,
without partial output. See [[adapters]] and the [official manual mapping guide](https://cycle-orm.dev/docs/schema-manual/current/en).

To verify using PHP 8.4.29, Composer 2.11.4 and the exact Cycle ORM 2.19.1 lock:

```sh
mise exec -- pnpm build
cd test/fixtures/cycle
mise run check:cycle
```

PDO SQLite is required. The fixture creates isolated in-memory tables, loads the generated
Cycle mapping from an official Prisma 8 SQLite contract, performs CRUD, and verifies
that deleted rows are absent using a fresh ORM/identity map.
