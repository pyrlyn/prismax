package ci

import "github.com/pyrlyn/ci/pipeline"

pipeline.#Project

// Actions that only this repository uses; the common ones are in github.com/pyrlyn/ci/steps.
pins: {
	pnpmSetup: {repo: "pnpm/action-setup", sha: "ea17c68df8912ef543352723c149a84f56e3d413", tag: "v6.1.0"}
}
