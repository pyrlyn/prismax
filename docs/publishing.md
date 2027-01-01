---
title: CI and npm publishing
tags:
  - prismax
  - guide
---

# CI and npm publishing

## How CI works

`.github/workflows/ci.yml` tests main and pull requests; see [[Build#CI and release]]. It never
publishes.

## How publishing works

The normal way is the release pull request in [[Releasing]]: the **Release** workflow creates the tag
and the GitHub Release and publishes to npm.

`.github/workflows/publish.yml` is the manual way. It publishes an existing tag of the package
`prisma-x` to the public npm registry:

- Trigger: manual `workflow_dispatch` with an existing tag. The former
  `release: published` trigger was removed so that the GitHub Release created by **Release** does
  not publish a second time.
- The tag must equal `v<version>` from `package.json`, otherwise the job fails.
- It runs on a GitHub-hosted runner with Node.js 22 and pnpm 12.3.4: typecheck, tests and build, then
  `npm publish --provenance --access public`.
- Third-party actions are pinned to full commit SHAs (pyrlyn lint policy).
- Provenance comes from GitHub OIDC (`id-token: write`), so the npm page links the package to
  the exact commit and workflow run in `pyrlyn/prismax`.
- Authentication uses the repository secret `NPM_TOKEN` (an npm automation or granular token
  with publish rights for `prisma-x`).

### Release steps

Use the release pull request flow in [[Releasing#Release steps]]. Run `publish` with the tag only when
the tag exists but the npm version does not, and rerunning **Release** is not possible.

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
exists. After the first release, open `prisma-x` -> Settings -> Trusted publisher on npmjs.com and add
GitHub Actions with repository `pyrlyn/prismax` and workflow `release.yml`. Then remove
`NODE_AUTH_TOKEN` from its publish step. The manual `publish` workflow still needs the `NPM_TOKEN`
secret and the ignore in `.github/arbitre.yaml`; they can go when it is set up the same way or deleted.

## Limitations

- The npm name `prismax` is already taken by another package, so the package is `prisma-x`; the
  CLI command is still `prismax`.
- No `license` field yet: the repository has no LICENSE file. Choose one before the first
  release, otherwise npm shows the package as unlicensed.
- Every job runs on a GitHub-hosted runner, so an Actions billing problem blocks both CI and
  publishing.
- npm provenance requires a public repository and GitHub-hosted runners.
