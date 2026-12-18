---
title: Importing Prisma 8 MongoDB contracts
tags: [prismax, reference]
---

# Importing Prisma 8 MongoDB contracts

The MongoDB importer accepts a narrow shape emitted by the official Prisma 8
`prisma contract emit` command. It resolves bound model/collection names,
physical field mappings, supported BSON codecs, required/nullable fields and
nested scalar or value-object lists. It checks that the physical collection
validator matches the semantic fields. The ObjectId key behavior and the
explicit created-at timestamp generator are preserved when present. A contract
without an execution section gets no creation timestamp default. A BSON String key
declared in a native contract stays a supplied string, not an ObjectId.

Unsupported storage options, schema validators, named execution behavior,
relations, legacy Int64-as-number, nullable lists and nullable list elements
are rejected rather than silently changed. A caller may not infer default
literals that the official emitter does not represent. The reader lowers the
supported contract to Prisma schema text for the existing Mongoose adapter;
it does not execute Prisma migrations or install MongoDB collection validators.

The checked fixture was emitted by Prisma CLI 8.0.0-rc.45 and
`@prisma/orm-mongo` 8.0.0-rc.29. MongoDB support and version 8 packages are
prerelease. A runtime acceptance test must also exercise the resulting models
against an isolated database with explicit create/read/update/reread/delete.
