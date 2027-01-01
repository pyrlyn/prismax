---
title: Overview
tags:
  - prismax
  - overview
---

# Overview

prismax reads a [Prisma](https://www.prisma.io/) schema and generates ORM code for other
ecosystems. It is for projects that keep their data model in `schema.prisma` and also access the
same database from Rust or Python.

It is a TypeScript package for Node.js with two faces:

- a library, `prisma-x`, that exposes the parser, the neutral IR and the adapters;
- a command, `prismax`, that writes the generated files to a directory.

The schema is parsed and validated by Prisma's own Rust engine, compiled to WebAssembly
(`@prisma/prisma-schema-wasm`, pinned to an exact version in
[package.json](../package.json)). Validation therefore matches Prisma's.

## Current state

The package version is `0.1.0`. The [README](../README.md) states that it is not published to
npm yet.

Implemented:

- A typed wrapper over the engine: `parseSchema`, `validate`, `getDmmf`, with errors returned as
  values (`SchemaError` with source spans). See [[parser]].
- A typed AST, including what the engine's datamodel leaves out and the library recovers from the
  schema text: `Unsupported(...)` fields, `@ignore` fields, `@@ignore` models and custom
  foreign-key names.
- A target-neutral IR and the `Adapter` interface. See [[core-ir|Core IR]] and [[adapters]].
- The Diesel adapter for PostgreSQL, CockroachDB, MySQL and SQLite. See [[diesel|Diesel adapter]].
- The SQLAlchemy 2.0 adapter. See [[sqlalchemy|SQLAlchemy adapter]].
- The `prismax generate` command. See [[cli|CLI]].
- Behavioral tests ported from Prisma's validation suite. See
  [[reference-tests|Reference tests]].

Listed as not done in the README roadmap:

- multi-file schemas
- composite types (MongoDB) and views
- running as a Prisma generator (`generator x { provider = "prismax" }`)

## Scope and limits

- Synchronous. The library runs in Node.js and, after `init`, in a browser. See [[Usage#In a browser]].
- Single-file schemas only.
- The output covers the data model. Neither adapter generates migrations.
- Anything an adapter cannot express is reported as a diagnostic, not thrown.

Each reference note ends with the limitations of its part.

## Related projects

The only runtime dependency is `@prisma/prisma-schema-wasm`. The repository does not depend on
another pyrlyn project at build or run time.

## Where to go next

- [[Usage]] to run it
- [[Architecture]] for how the parts fit
- [[Build]] to work on it
