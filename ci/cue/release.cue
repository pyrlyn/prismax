package ci

import (
	"list"

	shared "github.com/pyrlyn/ci/steps"
)

// Release automation, see docs/Releasing.md.
//
// "Prepare release" (workflow_dispatch) bumps the version, updates CHANGELOG.md and opens a
// release pull request from branch release/vX.Y.Z with squash auto-merge enabled.
// "Release" runs only when such a release pull request is merged into main: it creates the
// tag and the GitHub Release and publishes prisma-x to npm with provenance.

_releaseCheckout: {uses: shared.#Actions.checkout.ref, with: {"persist-credentials": false, "fetch-depth": 0}}
_releaseMise: [
	{uses: shared.#Actions.mise.ref, with: {version: _mise, install: false, cache: false}},
	{run: "mise install node pnpm"},
]

workflows: "prepare-release": {
	name: "Prepare release"
	on: workflow_dispatch: inputs: {
		bump: {
			description: "Version part to bump"
			type:        "choice"
			required:    true
			default:     "patch"
			options: ["patch", "minor", "major"]
		}
		dry_run: {
			description: "Only show the next version and changelog; do not push or open a pull request"
			type:        "boolean"
			default:     true
		}
	}
	permissions: contents: "read"
	concurrency: {
		group:                "prepare-release"
		"cancel-in-progress": false
	}
	jobs: prepare: {
		"runs-on":         "ubuntu-latest"
		"timeout-minutes": 15
		permissions: {
			contents:        "write"
			"pull-requests": "write"
		}
		steps: list.Concat([[_releaseCheckout], _releaseMise, [{
			name: "Compute the next version and changelog"
			id:   "plan"
			env: {
				BUMP:               "${{ inputs.bump }}"
				DRY_RUN:            "${{ inputs.dry_run }}"
				RELEASE_NOTES_FILE: "${{ runner.temp }}/release-notes.md"
			}
			run: """
				if [ "$DRY_RUN" != "true" ] && [ "$GITHUB_REF" != "refs/heads/main" ]; then
				  echo "::error::run Prepare release on main"
				  exit 1
				fi
				if [ "$DRY_RUN" = "true" ]; then
				  mise exec -- node scripts/release/prepare-release.mjs "$BUMP" --dry-run
				else
				  mise exec -- node scripts/release/prepare-release.mjs "$BUMP"
				fi

				"""
		}, {
			name: "Open the release pull request"
			if:   "${{ !inputs.dry_run }}"
			env: {
				RELEASE_TOKEN:      "${{ secrets.RELEASE_PLZ_TOKEN }}"
				GH_TOKEN:           "${{ secrets.RELEASE_PLZ_TOKEN || github.token }}"
				VERSION:            "${{ steps.plan.outputs.version }}"
				BRANCH:             "${{ steps.plan.outputs.branch }}"
				REFRESH_LOCKFILE:   "${{ steps.plan.outputs.refresh_lockfile }}"
				RELEASE_NOTES_FILE: "${{ runner.temp }}/release-notes.md"
			}
			run: """
				set -euo pipefail
				if [ -z "$RELEASE_TOKEN" ]; then
				  echo "::warning::RELEASE_PLZ_TOKEN is not available; using GITHUB_TOKEN. CI does not start on pull requests opened with GITHUB_TOKEN, so comment '/ci' on the release pull request."
				fi
				if git ls-remote --exit-code --heads origin "$BRANCH" >/dev/null 2>&1; then
				  echo "::error::branch $BRANCH already exists"
				  exit 1
				fi
				if [ "$REFRESH_LOCKFILE" = "true" ]; then
				  mise exec -- pnpm install --lockfile-only
				fi
				git config user.name "github-actions[bot]"
				git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
				git checkout -b "$BRANCH"
				git add package.json CHANGELOG.md
				if [ -f pnpm-lock.yaml ]; then git add pnpm-lock.yaml; fi
				git commit -m "chore(release): v$VERSION"
				auth="$(printf 'x-access-token:%s' "$GH_TOKEN" | base64 | tr -d '\\n')"
				git -c "http.https://github.com/.extraheader=AUTHORIZATION: basic $auth" push origin "HEAD:refs/heads/$BRANCH"
				body="$(printf 'Release v%s.\\n\\n' "$VERSION")$(cat "$RELEASE_NOTES_FILE")"
				gh pr create --base main --head "$BRANCH" --title "chore(release): v$VERSION" --body "$body"
				if ! gh pr merge "$BRANCH" --squash --auto; then
				  echo "::warning::could not enable auto-merge; merge the release pull request manually once CI is green"
				fi

				"""
		}]])
	}
}

workflows: release: {
	name: "Release"
	on: pull_request: {
		types: ["closed"]
		branches: ["main"]
	}
	permissions: contents: "read"
	// Keep closing unrelated pull requests from cancelling a pending release run.
	concurrency: {
		group:                "${{ (github.event.pull_request.merged == true && startsWith(github.event.pull_request.head.ref, 'release/')) && 'release' || format('release-skipped-{0}', github.run_id) }}"
		"cancel-in-progress": false
	}
	jobs: release: {
		name: "Tag, GitHub Release and npm publish"
		// Only a merged pull request whose head branch is release/vX.Y.Z.
		if:                "github.event.pull_request.merged == true && startsWith(github.event.pull_request.head.ref, 'release/')"
		"runs-on":         "ubuntu-latest"
		"timeout-minutes": 20
		permissions: {
			contents:   "write" // tag and GitHub Release
			"id-token": "write" // npm provenance
		}
		steps: list.Concat([[{
			uses: shared.#Actions.checkout.ref
			with: {
				ref:                   "${{ github.event.pull_request.merge_commit_sha }}"
				"persist-credentials": false
				"fetch-depth":         0
			}
		}], _releaseMise, [{
			run: "mise exec -- pnpm install --frozen-lockfile"
		}, {
			run: "mise exec -- pnpm typecheck"
		}, {
			run: "mise exec -- pnpm test"
		}, {
			run: "mise exec -- pnpm build"
		}, {
			name: "Check what is left to release"
			id:   "plan"
			env: RELEASE_NOTES_FILE: "${{ runner.temp }}/release-notes.md"
			run:  "mise exec -- node scripts/release/release-plan.mjs --verify-event"
		}, {
			name: "Create the tag and the GitHub Release"
			if:   "steps.plan.outputs.create_release == 'true'"
			env: {
				GH_TOKEN:           "${{ github.token }}"
				TAG:                "${{ steps.plan.outputs.tag }}"
				TARGET:             "${{ github.event.pull_request.merge_commit_sha }}"
				RELEASE_NOTES_FILE: "${{ runner.temp }}/release-notes.md"
			}
			run: "gh release create \"$TAG\" --target \"$TARGET\" --title \"$TAG\" --notes-file \"$RELEASE_NOTES_FILE\""
		}, {
			name: "Publish to npm"
			if:  "steps.plan.outputs.publish == 'true'"
			run: """
				set -euo pipefail
				if [ -z "$NODE_AUTH_TOKEN" ]; then
				  echo "::error::the NPM_TOKEN secret is not available to this repository"
				  exit 1
				fi
				echo "//registry.npmjs.org/:_authToken=${NODE_AUTH_TOKEN}" > "$RUNNER_TEMP/.npmrc"
				mise exec -- npm publish --provenance --access public --userconfig "$RUNNER_TEMP/.npmrc"

				"""
			env: NODE_AUTH_TOKEN: "${{ secrets.NPM_TOKEN }}"
		}]])
	}
}
