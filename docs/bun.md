---
title: Bun Go ORM adapter
tags: [prismax, reference]
---

# Bun Go ORM adapter

`prismax generate --config prisma.config.ts --generator bun --out generated`
emits Go models for [Uptrace Bun](https://bun.uptrace.dev/), not the Bun
JavaScript runtime. It supports existing SQLite tables with a single scalar
primary key, mapped simple identifiers and nullable scalar columns. Unsupported
indexes, relations, compound keys and defaults other than numeric identity fail
without partial output. The adapter neither connects to SQLite nor generates
migrations. The [[prisma8|contract bridge]] further limits imported types.

The CI fixture uses real Bun and SQLite with independently authored DDL and
checks CRUD, reread and absence. Go is pinned in mise and Go dependencies are
locked in the test fixture.
