package ci

import (
	shared "github.com/pyrlyn/ci/steps"
)

// Legacy manual publish of an existing tag (workflow_dispatch with the tag). The automatic
// release is done by the "Release" workflow (release.cue) when a release/vX.Y.Z pull request is
// merged; the former "release: published" trigger was removed so that the GitHub Release created
// by "Release" does not start a second npm publish. pyrlyn/ci has no npm release workflow, so
// this one is local.
// Needs the NPM_TOKEN repository secret. Provenance uses GitHub OIDC (id-token: write).
// Disable: turn off this workflow in the Actions tab, or delete the file.
workflows: publish: {
	name: "publish"
	on: {
		workflow_dispatch: inputs: tag: {
			description: "Existing tag to publish (e.g. v0.1.0)"
			required:    true
		}
	}
	permissions: contents: "read"
	concurrency: {
		group:                "publish"
		"cancel-in-progress": false
	}
	jobs: npm: {
		"runs-on":         "ubuntu-latest"
		"timeout-minutes": 15
		permissions: {
			contents:   "read"
			"id-token": "write" // npm provenance
		}
		steps: [{
			uses: shared.#Actions.checkout.ref
			with: {
				ref:                   "${{ github.event.release.tag_name || inputs.tag }}"
				"persist-credentials": false
			}
		}, {
			uses: pins.pnpmSetup.ref
			with: version: "12.3.4"
		}, {
			uses: shared.#Actions.setupNode.ref
			with: {
				"node-version": 22
				"registry-url": "https://registry.npmjs.org"
			}
		}, {
			run: "pnpm install --frozen-lockfile"
		}, {
			name: "Check tag matches package.json version"
			env: TAG: "${{ github.event.release.tag_name || inputs.tag }}"
			run: """
				version="$(node -p "require('./package.json').version")"
				if [ "${TAG#v}" != "$version" ]; then
				  echo "::error::tag $TAG does not match package.json version $version"
				  exit 1
				fi

				"""
		}, {
			run: "pnpm typecheck"
		}, {
			run: "pnpm test"
		}, {
			run: "pnpm build"
		}, {
			run: "npm publish --provenance --access public"
			env: NODE_AUTH_TOKEN: "${{ secrets.NPM_TOKEN }}"
		}]
	}
}
