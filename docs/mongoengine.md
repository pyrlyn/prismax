---
title: MongoEngine adapter
tags:
  - prismax
  - guide
---

# MongoEngine adapter

```sh
prismax generate --config prisma.config.ts --generator mongoengine --out generated
```

The [[prisma8|Prisma 8 CLI bridge]] generates standalone Python MongoEngine
documents for existing MongoDB collections. The generated module does not connect
or create indexes; the consuming application supplies its own MongoEngine connection.

The supported subset is scalar documents with an explicit id mapped to `_id`,
including ObjectId, mapped string and binary fields, booleans, Int32, doubles,
and dates as supported by the MongoDB bridge. Relations, embedded documents,
arrays, custom indexes and defaults other than ObjectId ID auto-generation fail without partial output.
CI checks the pinned MongoEngine runtime against an authenticated, isolated MongoDB.

Unit tests in [test/adapters/mongoengine.test.ts](../test/adapters/mongoengine.test.ts)
snapshot the generated `models.py` and check that each unsupported shape fails with
its diagnostic and no files.
