// Authoritative description of the non-publishing workflow. The release workflow is separate.
//
// Order: the drift check and the typecheck, then every test job. A failed job stops the rest.
// A pull request starts CI once, when it is opened or marked ready for review; drafts and later
// pushes start nothing. Comment `/ci` or `run ci` on the pull request to run it for the last commit
// (.github/workflows/ci-command.yml). GitHub does not count such a run on the pull request, so
// `manual-result` copies its result to the commit.
package ci

_actions: {
	checkout: "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1" // v7.0.1
	mise:     "jdx/mise-action@138657d3802327733c2c415677eb495ff96a46ca"  // v5.6.0
}

// Pinned commit of pyrlyn/ci.
_shared: "6ef9d2e4bb1b1e1bcd3b33fad962d0de7e29d106"

// A test job starts after the lint job and, when it fails, stops the jobs beside it. `_stop` is its last step.
_test: {
	needs: "lint"
	permissions: {contents: "read", actions: "write"}
	...
}
_stop: {if: "failure()", uses: "pyrlyn/ci/.github/actions/stop-run@\(_shared)"}

workflow: {
	name: "CI"
	on: {
		pull_request: types: ["opened", "reopened", "ready_for_review"]
		push: branches: ["main"]
		workflow_dispatch: {}
	}
	permissions: contents: "read"
	// A pull request and the manual runs on its branch share a group, so a new run replaces the old one.
	concurrency: {
		group:                "prismax-ci-${{ github.event_name == 'push' && github.ref || github.event.pull_request.head.label || format('{0}:{1}', github.repository_owner, github.ref_name) }}"
		"cancel-in-progress": "${{ github.event_name != 'push' }}"
	}
	jobs: lint: {
		name:              "Generated workflow and typecheck"
		if:                "github.event_name != 'pull_request' || !github.event.pull_request.draft"
		"runs-on":         "ubuntu-24.04"
		"timeout-minutes": 15
		steps: [
			{uses: _actions.checkout, with: {"persist-credentials": false}},
			{uses: _actions.mise, with: {version: "2026.12.1", install: false, cache: false}},
			{run: "mise install node pnpm cue"},
			{name: "Check generated workflow", run: "mise run ci:check"},
			{run: "mise exec -- pnpm install --frozen-lockfile"},
			{run: "mise exec -- pnpm typecheck"},
		]
	}

	jobs: checks: _test & {
		name:              "Test, build and adapter fixtures (Linux)"
		"runs-on":         "ubuntu-24.04"
		"timeout-minutes": 20
		steps: [
			{uses: _actions.checkout, with: {"persist-credentials": false}},
			{uses: _actions.mise, with: {version: "2026.12.1", install: true, cache: false}},
			{run: "mise exec -- pnpm install --frozen-lockfile"},
			{run: "mise exec -- pnpm test"},
			{run: "mise exec -- pnpm build"},
			{name: "Generate ORM output through Prisma 8 contract emit", run: "mise exec -- pnpm check:prisma8"},
			{name: "Check comprehensive PostgreSQL schema generation", run: "mise exec -- node scripts/check-postgresql-cli-e2e.mjs"},
			{name: "Check Prisma 8 PostgreSQL contract coverage", run: "mise exec -- node scripts/check-prisma8-postgresql-coverage.mjs"},
			{name: "Run generated Ebean entities against SQLite (JUnit)", run: "mise exec -- bash scripts/check_ebean.sh"},
			{name: "Run generated Ktorm tables against SQLite (JUnit)", run: "mise exec -- bash scripts/check_ktorm.sh"},
			{name: "Run generated Cycle ORM entities against SQLite", run: "sudo apt-get update && cd test/fixtures/cycle && mise install php http:composer && mise run check:cycle"},
			{name: "Run generated MikroORM entities against SQLite", run: "mise exec -- node --test test/fixtures/mikroorm/crud.e2e.mjs"},
			{name: "Run generated Exposed models against SQLite (JUnit)", run: "mise exec -- bash scripts/check_exposed.sh"},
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
				name: "Run generated TypeORM entities against SQLite (Vitest)"
				run: "mise exec -- pnpm test:typeorm-sqlite"
			}, {
				name: "Run generated GORM models against SQLite (Go)"
				run: """
					mise exec -- python3 scripts/check_gorm.py
					mise exec -- python3 scripts/check_gorm.py --prisma8
					"""
			},
			{name: "Run generated Toasty models against SQLite", run: "mise exec -- python3 scripts/check_toasty_sqlite.py"},
			{name: "Run generated RBatis models against SQLite", run: "mise exec -- python3 scripts/check_rbatis_sqlite.py"},
			{name: "Run generated upper/db models against SQLite", run: "mise exec -- python3 scripts/check_upper_db_sqlite.py"},
			{
				name: "Run generated Bun Go models against SQLite"
				run: "mise exec -- python3 scripts/check_bun_sqlite.py"
			},
			{
				name: "Run generated Sequelize models against native SQLite (Vitest)"
				run: """
					mise exec -- python3 scripts/provision_sequelize_sqlite.py
					mise exec -- pnpm test:sequelize-sqlite
					PRISMAX_SEQUELIZE_SQLITE_SMOKE=1 mise exec -- pnpm exec vitest run test/adapters/sequelize.test.ts
					"""
			},
			{
				name: "Run generated Tortoise ORM models against SQLite (pytest)"
				run: """
					mise exec python -- python3 -m venv "$RUNNER_TEMP/prismax-tortoise"
					"$RUNNER_TEMP/prismax-tortoise/bin/python" -m pip install --only-binary :all: --require-hashes -r test/prisma8-tortoise-e2e/requirements.txt
					mise exec -- "$RUNNER_TEMP/prismax-tortoise/bin/python" scripts/check_prisma8_tortoise_sqlite.py
					"""
			},
			{
				name: "Run generated SearchLight models against SQLite (Julia Test)"
				run: "mise run test:searchlight"
			},
			{
				name: "Check generated SQLAlchemy models"
				run: """
					mise exec -- "$RUNNER_TEMP/prismax-fixtures/bin/python" scripts/check_sqlalchemy_models.py
					"""
			},
			_stop,
		]
	}

	jobs: "prisma8-postgres-e2e": _test & {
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
			{run: "mise install node pnpm python rust go java gradle sqlc"},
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
			{
				name: "Run generated Hibernate entities against H2 (legacy schema)"
				run: "mise exec -- bash scripts/check_hibernate.sh"
			},
			{
				name: "Run generated Hibernate entities against PostgreSQL (JUnit)"
				env: PRISMAX_HIBERNATE_POSTGRES_PORT: "${{ job.services.postgres.ports[5432] }}"
				run: "mise exec -- bash scripts/check_hibernate.sh --prisma8"
			},
			{
				name: "Run legacy jOOQ codegen and typed PostgreSQL CRUD (JUnit)"
				"working-directory": "test/fixtures/jooq"
				env: PRISMAX_JOOQ_POSTGRES_PORT: "${{ job.services.postgres.ports[5432] }}"
				run: """
					mise trust mise.toml
					mise install java gradle
					mise exec -- bash ../../../scripts/check_jooq.sh
					mise exec -- bash ../../../scripts/check_jooq.sh --prisma8
					"""
			},
			{
				name: "Run generated MyBatis-Plus mappers against H2 (legacy schema)"
				run: "mise exec -- bash scripts/check_mybatis_plus.sh"
			},
			{
				name: "Run generated MyBatis-Plus mappers against PostgreSQL (JUnit)"
				env: PRISMAX_MYBATIS_POSTGRES_PORT: "${{ job.services.postgres.ports[5432] }}"
				run: "mise exec -- bash scripts/check_mybatis_plus.sh --prisma8"
			},
			{
				name: "Run sqlc-generated queries against PostgreSQL (go test)"
				env: PGPORT: "${{ job.services.postgres.ports[5432] }}"
				run: "mise exec -- python3 scripts/check_prisma8_sqlc_postgres.py --port \"$PGPORT\""
			},
			_stop,
		]
	}
	jobs: "mongoose-mongodb": _test & {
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
			{run: "mise install node pnpm python"},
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
			{
				name: "Run generated Mongoid against authenticated MongoDB"
				"working-directory": "test/fixtures/mongoid"
				env: PRISMAX_MONGODB_PORT: "${{ job.services.mongo.ports[27017] }}"
				run: """
					mise trust mise.toml
					sudo apt-get update
					sudo apt-get install -y --no-install-recommends libyaml-dev
					mise install ruby
					BUNDLE_FROZEN=true mise exec -- bundle install
					mise exec -- bash ../../../scripts/check_mongoid.sh
					"""
			},
			{
				name: "Run Beanie CRUD against MongoDB (pytest)"
				env: PRISMAX_MONGODB_PORT: "${{ job.services.mongo.ports[27017] }}"
				run: """
					mise exec python -- python3 -m venv "$RUNNER_TEMP/prismax-beanie"
					"$RUNNER_TEMP/prismax-beanie/bin/python" -m pip install --only-binary :all: --require-hashes -r test/prisma8-beanie-e2e/requirements.txt
					mise exec -- "$RUNNER_TEMP/prismax-beanie/bin/python" scripts/check_prisma8_beanie.py
					"""
			},
			{
				name: "Run MongoEngine CRUD against MongoDB (pytest)"
				env: PRISMAX_MONGODB_PORT: "${{ job.services.mongo.ports[27017] }}"
				run: """
					mise exec python -- python3 -m venv "$RUNNER_TEMP/prismax-mongoengine"
					"$RUNNER_TEMP/prismax-mongoengine/bin/python" -m pip install --only-binary :all: --require-hashes -r test/prisma8-mongoengine-e2e/requirements.txt
					mise exec -- "$RUNNER_TEMP/prismax-mongoengine/bin/python" scripts/check_prisma8_mongoengine.py
					"""
			},
			_stop,
		]
	}
	jobs: "prisma8-mysql-e2e": _test & {
		name:              "Prisma 8 SQLAlchemy end-to-end (MySQL)"
		"runs-on":         "ubuntu-24.04"
		"timeout-minutes": 12
		steps: [
			{uses: _actions.checkout, with: {"persist-credentials": false}},
			{uses: _actions.mise, with: {version: "2026.12.1", install: false, cache: false}},
			{run: "mise install node pnpm python"},
			{run: "mise exec -- pnpm install --frozen-lockfile"},
			{run: "mise exec -- pnpm build"},
			{
				name: "Run generated SQLAlchemy models against Oracle MySQL (pytest)"
				run: """
					set -euo pipefail
					venv="$RUNNER_TEMP/prismax-mysql-venv"
					mise exec python -- python3 -m venv "$venv"
					"$venv/bin/python" -m pip install --only-binary :all: --require-hashes -r test/prisma8-mysql-e2e/requirements.txt
					export PRISMAX_MYSQL_E2E_PASSWORD=prismax_e2e_fixture_only
					image='mysql:8.4.13@sha256:2eefa37102820b382a2655dd5f0d3c237dc9e7101881cf8606f0552b134676ac'
					container=$(docker run --detach --publish 127.0.0.1::3306 --env "MYSQL_ROOT_PASSWORD=$PRISMAX_MYSQL_E2E_PASSWORD" --env 'MYSQL_ROOT_HOST=%' "$image")
					trap 'docker rm -f -v "$container" >/dev/null' EXIT
					for attempt in $(seq 1 60); do
					  if docker exec "$container" sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --protocol=tcp -h 127.0.0.1 -u root -Nse "SELECT 1"' >/dev/null 2>&1; then
					    break
					  fi
					  if [ "$attempt" = 60 ]; then docker logs "$container"; exit 1; fi
					  sleep 2
					done
					binding=$(docker port "$container" 3306/tcp)
					case "$binding" in 127.0.0.1:*) ;; *) echo "Unexpected MySQL binding: $binding"; exit 1 ;; esac
					export PRISMAX_MYSQL_E2E_PORT=${binding#127.0.0.1:}
					export PRISMAX_MYSQL_E2E_CA="$RUNNER_TEMP/prismax-mysql-ca.pem"
					docker exec "$container" cat /var/lib/mysql/ca.pem > "$PRISMAX_MYSQL_E2E_CA"
					mise exec -- "$venv/bin/python" -m pytest -v test/prisma8-mysql-e2e/test_mysql.py
					"""
			},
			_stop,
		]
	}
	jobs: "doctrine-sqlite-e2e": _test & {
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
			_stop,
		]
	}

	jobs: "efcore-sqlite-e2e": _test & {
		name:              "EF Core end-to-end (SQLite)"
		"runs-on":         "ubuntu-24.04"
		"timeout-minutes": 15
		steps: [
			{uses: _actions.checkout, with: {"persist-credentials": false}},
			{uses: _actions.mise, with: {version: "2026.12.1", install: false, cache: false}},
			{run: "mise install node pnpm"},
			{run: "mise exec -- pnpm install --frozen-lockfile"},
			{run: "mise exec -- pnpm build"},
			{
				name: "Run generated EF Core SQLite CRUD"
				"working-directory": "test/fixtures/efcore"
				run: """
					mise trust mise.toml
					mise install dotnet
					mise exec -- bash ../../../scripts/check_efcore.sh
					"""
			},
			_stop,
		]
	}

	jobs: "sqlite-net-e2e": _test & {
		name:              "sqlite-net end-to-end (SQLite)"
		"runs-on":         "ubuntu-24.04"
		"timeout-minutes": 15
		steps: [
			{uses: _actions.checkout, with: {"persist-credentials": false}},
			{uses: _actions.mise, with: {version: "2026.12.1", install: false, cache: false}},
			{run: "mise install node pnpm"},
			{run: "mise exec -- pnpm install --frozen-lockfile"},
			{run: "mise exec -- pnpm build"},
			{
				name: "Run generated sqlite-net SQLite CRUD"
				"working-directory": "test/fixtures/sqlite-net"
				run: """
					mise trust mise.toml
					mise install dotnet
					mise exec -- bash ../../../scripts/check_sqlite_net.sh
					"""
			},
			_stop,
		]
	}

	jobs: "fluent-sqlite-e2e": _test & {
		name:              "Vapor Fluent end-to-end (SQLite)"
		"runs-on":         "ubuntu-24.04"
		"timeout-minutes": 25
		steps: [
			{uses: _actions.checkout, with: {"persist-credentials": false}},
			{uses: _actions.mise, with: {version: "2026.12.1", install: false, cache: false}},
			{run: "mise install node pnpm"},
			{run: "mise exec -- pnpm install --frozen-lockfile"},
			{run: "mise exec -- pnpm build"},
			{
				name: "Run generated Fluent models against SQLite"
				"working-directory": "test/fixtures/fluent"
				run: """
					mise trust mise.toml
					mise install swift
					mise exec -- bash ../../../scripts/check_fluent.sh
					"""
			},
			_stop,
		]
	}

	jobs: "manual-result": {
		name: "manual result"
		needs: ["lint", "checks", "prisma8-postgres-e2e", "mongoose-mongodb", "prisma8-mysql-e2e", "doctrine-sqlite-e2e", "efcore-sqlite-e2e", "sqlite-net-e2e", "fluent-sqlite-e2e"]
		if: "always() && github.event_name == 'workflow_dispatch'"
		permissions: statuses: "write"
		uses: "pyrlyn/ci/.github/workflows/ci-report.yml@\(_shared)"
		with: needs: "${{ toJSON(needs) }}"
	}
}
