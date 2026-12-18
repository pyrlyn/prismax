---
title: Doctrine adapter
tags:
  - prismax
  - guide
---

# Doctrine adapter

`prismax generate --adapter doctrine` generates PHP 8 entities with Doctrine ORM attributes under the
`Prismax\Doctrine\Entity` namespace. Each source begins with the generated-code warning. The CLI and
the library produce the same files; nothing is installed when you use a different adapter.

```sh
prismax generate --adapter doctrine --schema test/fixtures/doctrine/schema.prisma --out generated
```

```ts
import { generate } from 'prisma-x';
import { doctrineAdapter } from 'prisma-x/adapters/doctrine';

const result = generate(source, doctrineAdapter);
```

Use Doctrine's attribute metadata driver for the generated directory. Consumers are responsible
for loading the generated PHP classes (for example, a PSR-4 mapping for the namespace).
The basic adapter generates metadata, not migrations or settings for a live database.

## Supported slice

- SQLite only. A Prisma SQLite datasource or `--provider sqlite` for schemas with no datasource
  is required. A non-SQLite schema is not reinterpreted as SQLite.
- `String`, `Int`, `Boolean` and `Float` with required or nullable properties. Literal defaults
  are reflected in PHP and in Doctrine column options.
- One required Int or String identifier. The SQLite Int `autoincrement()` maps to Doctrine
  `IDENTITY`; its PHP property starts null but the column does not.
- `@map` and `@@map` are preserved for supported SQLite identifiers; these may contain letters,
  digits, underscores, interior spaces and hyphens, and the name must begin with a letter or
  underscore. The Doctrine driver quotes their storage names separately from PHP identifiers.

An unsupported schema returns errors and no files. The adapter does not yet generate relations,
compound identifiers, unique constraints or indexes, enum/list/ignored fields, native database
types, or Prisma-client defaults. PHP class names and SQLite names are checked for ambiguity;
they are never silently rewritten. See [[adapters]] and the [Doctrine ORM attribute reference](https://www.doctrine-project.org/projects/doctrine-orm/en/current/reference/attributes-reference.html).

## Run the real Doctrine check

With the project's locked JS dependencies installed, run the fixture's mise task. It pins PHP
8.4.29 and Composer 2.11.4 (the official PHAR and its checksum). Trust the repository config as
appropriate for your environment, and ensure PHP has PDO SQLite:

```sh
(cd test/fixtures/doctrine && mise install php http:composer && mise run check:doctrine)
```

If PHP and Composer are already available, `bash scripts/check_doctrine_models.sh` from the
repository root runs the same check, using the tools on PATH.

The check installs only the fixture's locked Composer dependencies with plugins and scripts
disabled, generates a fresh pair of entities, loads ORM 3.8.0 metadata, builds tables using
`SchemaTool` in an isolated in-memory SQLite database, then persists and reloads the values.
It also verifies the SQL default on a row inserted without the ORM. Missing `pdo_sqlite` is
an error, not a skipped integration pass.
