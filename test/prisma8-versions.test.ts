import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

// The Prisma CLI refuses to run `prisma contract emit` when the project resolves a
// different copy of @prisma/orm-toolchain or @prisma/orm-framework than the CLI
// itself uses (CLI.SECOND_PACKAGE_COPY). Renovate once bumped the @prisma/orm-*
// packages one by one to older dev builds, which broke main. These checks fail
// as soon as the pinned Prisma packages stop matching the CLI again.

const require = createRequire(import.meta.url);
const root = new URL('..', import.meta.url);

interface Manifest {
  version: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as Manifest;
const lockfile = readFileSync(new URL('pnpm-lock.yaml', root), 'utf8');
const cli = require('prisma/package.json') as Manifest;

const ORM_PACKAGE = /^@prisma\/orm-/;
const EARLY_ACCESS_SUFFIX = /-ea\.\d+$/;

/** Early-access builds such as 8.0.1-ea.0 belong to the 8.0.1 release line. */
function releaseLine(version: string): string {
  return version.replace(EARLY_ACCESS_SUFFIX, '');
}

function pinnedOrmPackages(): [string, string][] {
  const all = { ...manifest.dependencies, ...manifest.devDependencies };
  return Object.entries(all).filter(([name]) => ORM_PACKAGE.test(name));
}

/** Versions of one package recorded in the pnpm lockfile, e.g. "@prisma/orm-toolchain@8.0.1". */
function lockedVersions(name: string): string[] {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^  '?${escaped}@([^'(:]+)'?[:(]`, 'gm');
  return [...new Set([...lockfile.matchAll(pattern)].flatMap((match) => (match[1] === undefined ? [] : [match[1]])))].sort();
}

const cliOrmDependencies = Object.entries(cli.dependencies ?? {}).filter(([name]) =>
  ORM_PACKAGE.test(name),
);
const cliOrmVersions = cliOrmDependencies.map(([, version]) => version);
/** Release line of the @prisma/orm-* packages bundled with the installed Prisma CLI. */
const cliOrmLine = releaseLine(cli.dependencies?.['@prisma/orm-toolchain'] ?? '');

describe('Prisma 8 package versions', () => {
  it('pins the Prisma CLI and every @prisma/orm-* package exactly', () => {
    const pinned = pinnedOrmPackages();
    expect(pinned.length).toBeGreaterThan(0);
    for (const [name, version] of [['prisma', manifest.devDependencies?.['prisma'] ?? ''], ...pinned]) {
      expect(version, name).toMatch(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
    }
  });

  it('matches the @prisma/orm-* versions that the installed Prisma CLI depends on', () => {
    expect(cliOrmVersions.length).toBeGreaterThan(0);
    expect(cliOrmLine).not.toBe('');
    expect([...new Set(cliOrmVersions.map(releaseLine))]).toEqual([cliOrmLine]);
    for (const [name, version] of pinnedOrmPackages()) {
      expect(releaseLine(version), name).toBe(cliOrmLine);
    }
  });

  it('resolves a single copy of @prisma/orm-toolchain and @prisma/orm-framework in the lockfile', () => {
    for (const name of ['@prisma/orm-toolchain', '@prisma/orm-framework']) {
      expect(lockedVersions(name), name).toEqual([cliOrmLine]);
    }
  });

  it('resolves no second release line of any @prisma/orm-* package in the lockfile', () => {
    const names = new Set(
      [...lockfile.matchAll(/^  '?(@prisma\/orm-[a-z-]+)@/gm)].flatMap((match) => (match[1] === undefined ? [] : [match[1]])),
    );
    expect(names.size).toBeGreaterThan(0);
    for (const name of names) {
      const lines = new Set(lockedVersions(name).map(releaseLine));
      expect([...lines], name).toEqual([cliOrmLine]);
    }
  });
});
