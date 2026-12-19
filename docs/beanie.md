---
title: Beanie adapter
tags:
  - prismax
  - guide
---

# Beanie adapter

```sh
prismax generate --config prisma.config.ts --generator beanie --out generated
```

The [[prisma8|Prisma 8 CLI bridge]] generates standalone Python Beanie
documents for existing MongoDB collections. The generated module does not connect
or create indexes; the consuming application supplies its own Beanie connection.

The supported subset is scalar documents with an explicit id mapped to `_id`,
with ObjectId auto-generation, mapped string and binary fields, booleans, Int32, doubles,
and dates as supported by the MongoDB bridge. Relations, embedded documents,
arrays, custom indexes and defaults other than ObjectId ID auto-generation fail without partial output.
CI checks the pinned Beanie runtime against an authenticated, isolated MongoDB.
