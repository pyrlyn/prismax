---
title: Vapor Fluent SQLite adapter
tags: [prismax, guide]
---

# Vapor Fluent SQLite adapter

`prismax generate --config prisma.config.ts --generator fluent --out generated`
uses the official Prisma 8 SQLite emitter to generate Swift FluentKit models.
It targets existing tables and portable mapped fields, including simple
nullable scalars, single-column keys and integer identity. It does not
generate migrations. Unsupported relationships, additional indexes and
defaults fail without writing partial output.

The fixture pins Swift 6.2.3, FluentKit 1.57.0 and FluentSQLiteDriver 4.9.0.
`scripts/check_fluent.sh` exercises the generated model against independent
SQLite DDL, including insert, read, update, reread, delete and absence.
