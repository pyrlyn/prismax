import assert from 'node:assert/strict';
import { execaSync } from 'execa';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const config = fileURLToPath(new URL('../test/prisma8/prisma.config.ts', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'prismax-prisma8-check-'));
const run = (args) => execaSync(process.execPath, [cli, 'generate', ...args], { reject: false, timeout: 90_000 });
const contents = (adapter, name) => readFileSync(join(work, adapter, name), 'utf8');
try {
  for (const adapter of ['diesel', 'sqlalchemy']) {
    const result = run(['--config', config, '--generator', adapter, '--out', join(work, adapter)]);
    assert.equal(result.exitCode, 0, result.stdout + result.stderr);
  }
  assert.match(contents('diesel', 'schema.rs'), /sql_name = "app_users"/);
  assert.match(contents('diesel', 'schema.rs'), /sql_name = "user_id"/);
  assert.match(contents('diesel', 'models.rs'), /pub struct User/);
  assert.match(contents('sqlalchemy', 'models.py'), /class User\(Base\):/);
  assert.match(contents('sqlalchemy', 'models.py'), /__tablename__ = "app_users"/);
  const rejected = run(['--config', config, '--schema', 'should-not-be-read.prisma', '--generator', 'diesel', '--out', join(work, 'rejected')]);
  assert.equal(rejected.exitCode, 2, rejected.stderr);
  assert.match(rejected.stderr, /use --schema or --config, not both/);
  assert.equal(existsSync(join(work, 'rejected')), false);
  assert.match(contents('diesel', 'schema.rs'), /public\.user/);
  assert.match(contents('sqlalchemy', 'models.py'), /"schema": "public"/);
  const unsupportedConfig = fileURLToPath(new URL('../test/prisma8/unsupported.config.ts', import.meta.url));
  const unsupported = run(['--config', unsupportedConfig, '--generator', 'sqlalchemy', '--out', join(work, 'unsupported')]);
  assert.equal(unsupported.exitCode, 1, unsupported.stdout + unsupported.stderr);
  assert.match(unsupported.stderr, /Unsupported Prisma 8 contract section: execution\./);
  assert.equal(existsSync(join(work, 'unsupported')), false);
  const ambiguous = run(['--generator', 'diesel', '--schema', '--nonsense', '--dry-run']);
  assert.equal(ambiguous.exitCode, 2, ambiguous.stderr);
  assert.match(ambiguous.stderr, /ambiguous argument/);
  console.log('Official Prisma 8 contract emit -> Prismax verified for Diesel and SQLAlchemy PostgreSQL.');
} finally {
  rmSync(work, { recursive: true, force: true });
}
