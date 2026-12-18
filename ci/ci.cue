// Authoritative description of the non-publishing workflow. The release workflow is separate.
package ci

_actions: {
	checkout: "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1" // v7.0.1
	mise:     "jdx/mise-action@138657d3802327733c2c415677eb495ff96a46ca"  // v5.6.0
}

workflow: {
	name: "CI"
	on: {
		pull_request: {}
		push: branches: ["main"]
	}
	permissions: contents: "read"
	concurrency: {
		group:                "prismax-ci-${{ github.event.pull_request.number || github.ref }}"
		"cancel-in-progress": "${{ github.event_name == 'pull_request' }}"
	}
	jobs: checks: {
		name:              "Typecheck, test, build and adapter fixtures (Linux)"
		"runs-on":         "ubuntu-24.04"
		"timeout-minutes": 20
		steps: [
			{uses: _actions.checkout, with: {"persist-credentials": false}},
			{uses: _actions.mise, with: {version: "2026.12.1", install: true, cache: false}},
			{name: "Check generated workflow", run: "mise run ci:check"},
			{run: "mise exec -- pnpm install --frozen-lockfile"},
			{run: "mise exec -- pnpm typecheck"},
			{run: "mise exec -- pnpm test"},
			{run: "mise exec -- pnpm build"},
			{run: "mise exec -- npm pack --dry-run --ignore-scripts"},
			{run: "mise exec python -- python3 -m unittest discover -s scripts/tests"},
			{
				name: "Install fixture prerequisites"
				run: """
					mise exec -- cargo --version
					sudo apt-get update
					sudo apt-get install -y --no-install-recommends libpq-dev libsqlite3-dev
					mise exec python -- python3 -m venv "$RUNNER_TEMP/prismax-fixtures"
					"$RUNNER_TEMP/prismax-fixtures/bin/python" -m pip install -r ci/requirements.txt
					"$RUNNER_TEMP/prismax-fixtures/bin/python" -c 'import sqlalchemy; assert sqlalchemy.__version__.split(".")[0] == "2"'
					"""
			},
			{name: "Compile generated Diesel fixtures", run: "mise exec python -- python3 scripts/compile_check_diesel.py"},
			{name: "Run generated SeaORM models against SQLite", run: "mise exec -- python3 scripts/check_seaorm_models.py"},
			{
				name: "Check generated SQLAlchemy models"
				run: """
					mise exec -- "$RUNNER_TEMP/prismax-fixtures/bin/python" scripts/check_sqlalchemy_models.py
					"""
			},
		]
	}
}
