---
title: Overview
tags:
  - prismax
  - overview
---

# Overview

prismax reads a [Prisma](https://www.prisma.io/) schema and generates ORM code for other
ecosystems. It is for projects that keep their data model in a Prisma schema and also access the
same database from another language or ORM.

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
- Multi-file schemas: a directory for the CLI, and named files for the library. See
  [[cli|CLI]] and [[Usage#Library]].
- A typed AST, including what the engine's datamodel leaves out and the library recovers from the
  schema text: `Unsupported(...)` fields, `@ignore` fields, `@@ignore` models and custom
  foreign-key names.
- A target-neutral IR and the `Adapter` interface. See [[core-ir|Core IR]] and [[adapters]].
- Adapters for Rust, Python, Go, TypeScript and JavaScript, Java, Kotlin, C#, PHP, Ruby, Swift and
  Julia. The table in [[adapters]] lists all of them. [[diesel|Diesel]] and
  [[sqlalchemy|SQLAlchemy]] cover the most databases and schema features; most others support one
  database and a smaller subset, described in their notes.
- MongoDB embedded documents (composite types) in the IR and in the [[mongoose|Mongoose]] adapter.
- The `prismax generate` command. See [[cli|CLI]].
- Generation from a supported part of Prisma 8 contracts. See [[prisma8]].
- Behavioral tests ported from Prisma's validation suite. See
  [[reference-tests|Reference tests]].

Listed as not done in the README roadmap:

- running from the `generator` block of Prisma versions before 8

## Scope and limits

- Synchronous. The library runs in Node.js and, after `init`, in a browser. See [[Usage#In a browser]].
- The output covers the data model. No adapter generates migrations.
- Anything an adapter cannot express is reported as a diagnostic, not thrown.

Each reference note ends with the limitations of its part.

## Related projects

The runtime dependencies are `@prisma/prisma-schema-wasm`, `commander` (CLI options) and `execa`
(starts the project's own Prisma 8 CLI). The package does not depend on another pyrlyn project at
build or run time; the CI workflows use [pyrlyn/ci](https://github.com/pyrlyn/ci).

## Where to go next

- [[Usage]] to run it
- [[Architecture]] for how the parts fit
- [[Build]] to work on it
