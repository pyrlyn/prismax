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
			{name: "Generate ORM output through Prisma 8 contract emit", run: "mise exec -- pnpm check:prisma8"},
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
			{name: "Check generated Ent metadata", run: "mise exec -- python3 scripts/check_ent.py"},
			{
				name: "Run generated SeaORM models against SQLite (schema and Prisma 8)"
				run: """
					export CARGO_TARGET_DIR="$RUNNER_TEMP/prismax-seaorm-target"
					mise exec -- python3 scripts/check_seaorm_models.py
					mise exec -- python3 scripts/check_seaorm_models.py --prisma8
					"""
			},
			{
				name: "Run generated Peewee models against SQLite (pytest)"
				run: """
					mise exec python -- python3 -m venv "$RUNNER_TEMP/prismax-peewee"
					"$RUNNER_TEMP/prismax-peewee/bin/python" -m pip install --only-binary :all: --require-hashes -r test/fixtures/peewee/requirements.txt
					mise exec -- "$RUNNER_TEMP/prismax-peewee/bin/python" scripts/check_peewee_models.py
					mise exec -- "$RUNNER_TEMP/prismax-peewee/bin/python" scripts/check_peewee_models.py --prisma8
					"""
			},
			{
				name: "Check generated SQLAlchemy models"
				run: """
					mise exec -- "$RUNNER_TEMP/prismax-fixtures/bin/python" scripts/check_sqlalchemy_models.py
					"""
			},
		]
	}

	jobs: "prisma8-postgres-e2e": {
		name:              "Prisma 8 ORM end-to-end (PostgreSQL)"
		"runs-on":         "ubuntu-24.04"
		"timeout-minutes": 12
		services: postgres: {
			image: "postgres:17.12-trixie@sha256:2c8b5bd9fc09bfde001dd6a6f7cd19294a20be098d555b64c945a1de8a233a49"
			env: {
				POSTGRES_USER:        "prismax_e2e"
				POSTGRES_PASSWORD:    "prismax_e2e"
				POSTGRES_DB:          "prismax_e2e"
				POSTGRES_INITDB_ARGS: "--encoding=UTF8 --locale=C"
			}
			ports:   ["5432/tcp"]
			options: "--health-cmd \"pg_isready -h 127.0.0.1 -U prismax_e2e -d prismax_e2e\" --health-interval 5s --health-timeout 3s --health-retries 12"
		}
		steps: [
			{uses: _actions.checkout, with: {"persist-credentials": false}},
			{uses: _actions.mise, with: {version: "2026.12.1", install: false, cache: false}},
			{run: "mise install node pnpm python rust go"},
			{run: "mise exec -- pnpm install --frozen-lockfile"},
			{run: "mise exec -- pnpm build"},
			{
				name: "Install PostgreSQL client headers"
				run: """
					sudo apt-get update
					sudo apt-get install -y --no-install-recommends libpq-dev
					"""
			},
			{
				name: "Run generated SQLAlchemy models against PostgreSQL (pytest)"
				env: PRISMAX_PRISMA8_POSTGRES_PORT: "${{ job.services.postgres.ports[5432] }}"
				run: """
					mise exec python -- python3 -m venv "$RUNNER_TEMP/prismax-sqlalchemy"
					"$RUNNER_TEMP/prismax-sqlalchemy/bin/python" -m pip install --only-binary :all: --require-hashes -r test/prisma8-sqlalchemy-e2e/requirements.txt
					mise exec -- "$RUNNER_TEMP/prismax-sqlalchemy/bin/python" -m pytest -v test/prisma8-sqlalchemy-e2e/test_postgres.py
					"""
			},
			{
				name: "Run generated Diesel models against PostgreSQL"
				env: PGPORT: "${{ job.services.postgres.ports[5432] }}"
				run: "mise exec -- python3 scripts/check_prisma8_diesel_postgres.py --port \"$PGPORT\""
			},
			{
				name: "Run generated Drizzle models against PostgreSQL (Vitest)"
				env: PRISMAX_DRIZZLE_POSTGRES_PORT: "${{ job.services.postgres.ports[5432] }}"
				run: "mise exec -- pnpm test:drizzle-postgres"
			},
			{
				name: "Run generated Ent models against PostgreSQL (go test)"
				env: PGPORT: "${{ job.services.postgres.ports[5432] }}"
				run: "mise exec -- python3 scripts/check_ent.py --postgres-port \"$PGPORT\""
			},
		]
	}
	jobs: "mongoose-mongodb": {
		name:              "Mongoose runtime (MongoDB)"
		"runs-on":         "ubuntu-24.04"
		"timeout-minutes": 10
		services: mongo: {
			image: "mongo:8.0.40-noble@sha256:6fe1fa3359df93c70add59458a3b799dfb9bed3354909ce77d8026227986248e"
			env: {
				MONGO_INITDB_ROOT_USERNAME: "prismax_e2e"
				MONGO_INITDB_ROOT_PASSWORD: "prismax_e2e"
			}
			ports:   ["27017/tcp"]
			options: "--health-cmd \"mongosh --quiet --norc --host 127.0.0.1 --username prismax_e2e --password prismax_e2e --authenticationDatabase admin --eval 'quit(db.adminCommand({ping:1}).ok ? 0 : 2)'\" --health-interval 5s --health-timeout 5s --health-retries 24"
		}
		steps: [
			{uses: _actions.checkout, with: {"persist-credentials": false}},
			{uses: _actions.mise, with: {version: "2026.12.1", install: false, cache: false}},
			{run: "mise install node pnpm"},
			{run: "mise exec -- pnpm install --frozen-lockfile"},
			{run: "mise exec -- pnpm build"},
			{name: "Check the MongoDB CLI fixture", run: "mise exec -- node scripts/check-mongodb-cli-e2e.mjs"},
			{
				name: "Run Mongoose CRUD against MongoDB"
				env: PRISMAX_MONGODB_PORT: "${{ job.services.mongo.ports[27017] }}"
				run: """
					pack="$RUNNER_TEMP/prismax-mongo-pack"
					app="$RUNNER_TEMP/prismax-mongo-consumer"
					mkdir -p "$pack" "$app"
					mise exec -- pnpm pack --pack-destination "$pack"
					set -- "$pack"/*.tgz
					test "$#" -eq 1 && test -f "$1"
					mise exec -- npm install --prefix "$app" --ignore-scripts --no-audit --no-fund "$1"
					export PRISMAX_E2E_BIN="$app/node_modules/.bin/prismax"
					mise exec -- pnpm exec vitest run --config vitest.mongodb.config.ts
					"""
			},
		]
	}
	jobs: "doctrine-sqlite-e2e": {
		name:              "Doctrine ORM end-to-end (SQLite)"
		"runs-on":         "ubuntu-24.04"
		"timeout-minutes": 25
		steps: [
			{uses: _actions.checkout, with: {"persist-credentials": false}},
			{uses: _actions.mise, with: {version: "2026.12.1", install: false, cache: false}},
			{run: "mise install node pnpm"},
			{run: "mise exec -- pnpm install --frozen-lockfile"},
			{
				name: "Install the pinned PHP build prerequisites"
				run: """
					sudo apt-get update
					sudo apt-get install -y --no-install-recommends build-essential autoconf bison re2c pkg-config \
					  libxml2-dev libonig-dev libicu-dev libsqlite3-dev libpng-dev libreadline-dev \
					  libssl-dev libcurl4-openssl-dev libzip-dev zlib1g-dev
					"""
			},
			{
				name: "Run generated Doctrine against PDO SQLite (legacy and Prisma 8 PHPUnit)"
				"working-directory": "test/fixtures/doctrine"
				run: """
					mise trust mise.toml
					mise install php http:composer
					mise run check:doctrine
					"""
			},
		]
	}

}
