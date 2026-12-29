---
title: CI and npm publishing
tags:
  - prismax
  - guide
---

# CI and npm publishing

## How CI works

The former `.github/workflows/pipeline.yml` caller was removed: it called a reusable
workflow that no longer exists in `pyrlyn/ci`. npm publishing remains in
`.github/workflows/publish.yml`.

## How publishing works

`.github/workflows/publish.yml` publishes the package `prisma-x` to the public npm registry:

- Trigger: manual `workflow_dispatch` with an existing tag. The automatic release now lives in the
  **Prepare release** and **Release** workflows; see [[Releasing]]. The former
  `release: published` trigger was removed so that the GitHub Release created by **Release** does
  not publish a second time.
- The tag must equal `v<version>` from `package.json`, otherwise the job fails.
- It runs typecheck, tests and build, then `npm publish --provenance --access public`.
- Third-party actions are pinned to full commit SHAs (pyrlyn lint policy).
- Provenance comes from GitHub OIDC (`id-token: write`), so the npm page links the package to
  the exact commit and workflow run in `pyrlyn/prismax`.
- Authentication uses the repository secret `NPM_TOKEN` (an npm automation or granular token
  with publish rights for `prisma-x`).

### Release steps

1. Bump `version` in `package.json` in a pull request and merge it.
2. Create a GitHub release with tag `v<version>` on main, then run the `publish` workflow with that tag.

Prefer the release pull request flow in [[Releasing]].

### Enable or disable

- Enable: add the `NPM_TOKEN` secret (`gh secret set NPM_TOKEN -R pyrlyn/prismax`).
- Disable: disable the `publish` workflow in the Actions tab (or delete the file). Without
  `NPM_TOKEN` the publish step fails and nothing is uploaded.

### Test

- `npm pack --dry-run` lists the exact files that would be published (only `dist/`,
  `README.md` and `package.json`). Every CI run includes it.
- A dry run of the whole workflow is not possible without publishing; check `npm pack` output and
  the version/tag rule instead.

### Moving to trusted publishing

npm trusted publishing (OIDC, no long-lived token) can only be set up for a package that already
exists. After the first release: on npmjs.com open `prisma-x` -> Settings -> Trusted publisher,
add GitHub Actions with repository `pyrlyn/prismax` and workflow `publish.yml`, then remove the
`NODE_AUTH_TOKEN` env from the publish step, the ignore in `.github/jactionlint.yaml` and the
`NPM_TOKEN` secret.

## Limitations

- The npm name `prismax` is already taken by another package, so the package is `prisma-x`; the
  CLI command is still `prismax`.
- No `license` field yet: the repository has no LICENSE file. Choose one before the first
  release, otherwise npm shows the package as unlicensed.
- Custom CI jobs wait when the self-hosted Mac runner is busy or offline. Actions billing
  problems block the GitHub-hosted jobs (lint, CodeQL, Semgrep, gate) and publishing.
- npm provenance requires a public repository and GitHub-hosted runners.
