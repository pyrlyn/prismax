# AGENTS.md

Before changes, read the current
[Pyrlyn organization policy](https://github.com/pyrlyn/.github/blob/main/docs/Home.md),
including the Markdown filename rule. Apply only
[engineering profiles](https://github.com/pyrlyn/.github/blob/main/docs/profiles/index.md)
relevant to this repository.

Follow more-specific project and nested agent instructions without silently waiving
mandatory organization safety or owner-approval rules. If applicable instructions conflict
or the canonical policy is unavailable for a policy-sensitive change, ask the maintainer.

If an AGENTS.md or CLAUDE.md exists higher in the tree, follow it too; on conflict, ask the creator.

## What this repo is

`prismax` is a TypeScript library and CLI (npm package `prisma-x`, command `prismax`) that
generates ORM code for other ecosystems from Prisma schemas; [docs/adapters.md](docs/adapters.md)
lists the adapters. Schemas are parsed and validated by Prisma's own engine through the pinned
`@prisma/prisma-schema-wasm` package. A target-neutral core turns the parsed schema into an IR,
and adapters turn the IR into files and diagnostics.

| Path | Role |
| --- | --- |
| `src/` | Parser wrapper, AST, core IR, adapters, CLI |
| `test/` | vitest suites, fixtures and adapter file snapshots |
| `scripts/` | Python helpers: Prisma reference test fetcher, Diesel and SQLAlchemy checks |
| `docs/` | Documentation vault |
| `PLAN.md` | Development plan |

## Documentation

Docs and specs are kept in Obsidian format. The repository root is the vault (`.obsidian/`);
notes live in `docs/` and start from `docs/Home.md`.

- Every note starts with YAML frontmatter: `title` and `tags` (the repository name plus the note
  type: `moc`, `overview`, `architecture`, `module`, `guide`, `reference`, `spec`, `research` or
  `adr`).
- Link notes with wiki-links (`[[Note]]`, `[[Note#Heading]]`, `[[Note|text]]`) and embed with
  `![[file]]`. Use Markdown links only for URLs and for source files and folders.
- Every new note is linked from `docs/Home.md` or from a note it links to. No orphan notes and no
  broken wiki-links.
- `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, the changelog and the plan files stay plain GitHub
  Markdown.
- Any pull request that changes code must also update the corresponding Obsidian Vault
  documentation in `docs/` in the same pull request. If no note covers the changed code,
  add one and link it from `docs/Home.md` or a related note.

## CI workflows

The project-specific CUE definitions are in `ci/cue` and use [pyrlyn/ci](https://github.com/pyrlyn/ci).
Follow the [CUE-generated CI profile](https://github.com/pyrlyn/.github/blob/main/docs/profiles/ci-cue.md).
Use these actual generator commands:

```bash
bash ci/cue/gen.sh         # write the workflows
bash ci/cue/gen.sh check   # fail when they differ
bash ci/cue/gen.sh update  # take the newest pyrlyn/ci, then write them
```
