---
title: Releasing
tags:
  - prismax
  - guide
---

# Releasing

How a new version of the npm package `prisma-x` is prepared and published.

## How it works

A release takes two steps, and both go through a pull request.

1. **Prepare release** (`.github/workflows/prepare-release.yml`, manual `workflow_dispatch`).
   - Input `bump`: `patch`, `minor` or `major` (required).
   - Input `dry_run` (default `true`): only prints the next version and the changelog section.
     Nothing is pushed and no pull request is opened.
   - With `dry_run` off, `scripts/release/prepare-release.mjs` bumps `version` in every public
     `package.json` (today only the root one), the workflow refreshes `pnpm-lock.yaml` if it records
     the root version, and the script adds a `CHANGELOG.md` section with the commits since the last `v*` tag.
   - The workflow pushes branch `release/vX.Y.Z`, opens a pull request titled
     `chore(release): vX.Y.Z` into `main`, and turns on squash auto-merge for it.
   - It never pushes to `main`. A run with `dry_run` off must be started on `main`.
2. **Release** (`.github/workflows/release.yml`).
   - Trigger: `pull_request` with `types: [closed]` and `branches: [main]`.
   - The job runs only when
     `github.event.pull_request.merged == true && startsWith(github.event.pull_request.head.ref, 'release/')`.
     A pull request that was closed without merging, a merged pull request from any other branch,
     and every push to `main` do nothing.
   - It checks out the merge commit, then runs typecheck, tests and build.
   - Before creating anything, `scripts/release/release-plan.mjs --verify-event` checks that the
     pull request was merged into `main` from `release/vX.Y.Z` in this repository and that the
     branch matches the version in `package.json`. The tag points to that merge commit.
   - Closing an unrelated pull request uses a separate concurrency group, so it cannot cancel a
     pending release.
   - `scripts/release/release-plan.mjs` reads the version from `package.json` and checks whether
     tag `vX.Y.Z` exists and whether `prisma-x@X.Y.Z` is already on npm.
   - If the tag does not exist, it creates tag `vX.Y.Z` and a GitHub Release whose notes are the
     `CHANGELOG.md` section of that version.
   - If the version is not on npm, it runs `npm publish --provenance --access public` with the
     `NPM_TOKEN` secret. Provenance uses GitHub OIDC (`id-token: write`).
   - The workflow is idempotent: an existing tag skips the tag and the GitHub Release, and a
     version already on npm skips publishing.

The older `publish` workflow is kept for a manual publish of an existing tag. Its
`release: published` trigger was removed, so the GitHub Release created by **Release** does not
start a second npm publish.

Both workflows are generated from `ci/cue/release.cue` (`bash ci/cue/gen.sh`) and install Node and
pnpm with mise.

## Release steps

1. Open Actions -> **Prepare release** -> Run workflow, choose `bump`, turn `dry_run` off.
2. Wait for CI on the `chore(release): vX.Y.Z` pull request. Auto-merge squash-merges it when CI
   is green; if auto-merge is off, merge it manually (squash).
3. Merging the release pull request starts **Release**, which tags, creates the GitHub Release and
   publishes to npm.

The first release: `package.json` is `0.1.0`, `prisma-x` is not on npm yet and the repository has
no tags. **Prepare release** always bumps, so a `patch` bump releases `0.1.1`. To publish `0.1.0`
as the first version, create a branch `release/v0.1.0` from `main` by hand, add a `CHANGELOG.md`
section for `0.1.0` without changing the version, open a pull request and merge it; **Release**
then tags and publishes `0.1.0`.

## Token for the release pull request

Auto-merge enabled with `GITHUB_TOKEN` does not trigger the **Release** workflow when GitHub merges
the pull request, because events created by `GITHUB_TOKEN` do not start new workflow runs. Use
`RELEASE_PLZ_TOKEN`, or merge the release pull request manually.

The release pull request is pushed and opened with the `RELEASE_PLZ_TOKEN` secret when it is
available (an organization secret with visibility "all"). Pull requests opened with the default
`GITHUB_TOKEN` do not start workflows, so CI would not run on the release pull request. If
`RELEASE_PLZ_TOKEN` is missing, the workflow falls back to `GITHUB_TOKEN` and prints a warning;
comment `/ci` on the release pull request to start CI.

## Enable

- All workflows install mise with the version set in `ci/cue/ci.cue`, which matches
  `min_version` in `mise.toml` (2026.12.15). Change both together when updating mise.

- `NPM_TOKEN`: repository secret (present) or the organization secret of the same name, an npm
  token with publish rights for `prisma-x`.
- `RELEASE_PLZ_TOKEN`: used to open the release pull request (see above).
- Auto-merge: the repository setting "Allow auto-merge" must be on. It is currently off, so the
  workflow warns and the release pull request has to be merged manually.
- The workflows are enabled by default. Nothing runs until **Prepare release** is started.

## Disable

Disable **Prepare release** and **Release** in the Actions tab, or remove `ci/cue/release.cue`
and regenerate the workflows.

## Test

- `python3 -m unittest discover -s scripts/tests` includes `test_release_workflows.py`, which
  checks that **Release** triggers only on `pull_request` `closed` for `main`, that the job
  condition is exactly the merged `release/` check above, that publishing uses provenance and
  `NPM_TOKEN`, that the legacy `publish` workflow no longer reacts to GitHub Releases, and that
  the version bump and changelog notes work. Additional tests check the mise version, the tag
  target, and the event verification for accepted and rejected events.
- `node scripts/release/prepare-release.mjs patch --dry-run` shows the next version and notes
  locally without writing files.
- Run **Prepare release** with `dry_run` left on to see the same in CI without side effects.

## Limitations

- The release scripts run git from `/usr/bin/git`, `/bin/git`, `/usr/local/bin/git` or
  `/opt/homebrew/bin/git`; Windows is not supported by these scripts.

- Auto-merge needs the repository setting "Allow auto-merge"; while it is off, merge the release
  pull request yourself. `main` currently has no branch protection requiring CI, so merge only
  after every Actions run on the latest commit has succeeded.
- Versions must be plain `major.minor.patch`; prerelease versions are rejected.
- The release notes list commit subjects since the last tag; they are not grouped by type.
- If the tag was created but publishing failed, rerun the failed **Release** job: the tag step is
  skipped and publishing is retried. A closed and reopened release pull request does not fire
  `closed` again; use the legacy `publish` workflow with the tag in that case.
- npm provenance needs a public repository and GitHub-hosted runners.
