#!/usr/bin/env node
// Prepares a release pull request for the "Prepare release" workflow.
//
//   node scripts/release/prepare-release.mjs <major|minor|patch> [--dry-run]
//
// Bumps the version of every public package.json, reports when pnpm-lock.yaml records the
// root version and needs a refresh, adds a CHANGELOG.md section with the commits since
// the last tag, and writes the release notes of that version to the file named by
// RELEASE_NOTES_FILE (default: release-notes.md). With --dry-run nothing is written.
// Outputs `version`, `tag` and `branch` to GITHUB_OUTPUT when it is set.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gitExecutable } from './git.mjs';

const BUMPS = ['major', 'minor', 'patch'];
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const CHANGELOG = 'CHANGELOG.md';
const CHANGELOG_HEADER = '# Changelog\n\nAll notable changes to this project are documented in this file.\n';

function git(...args) {
  return execFileSync(gitExecutable(), args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

export function nextVersion(current, bump) {
  const match = SEMVER.exec(current);
  if (!match) throw new Error(`version ${current} is not a plain major.minor.patch version`);
  const [major, minor, patch] = match.slice(1).map(Number);
  if (bump === 'major') return `${major + 1}.0.0`;
  if (bump === 'minor') return `${major}.${minor + 1}.0`;
  if (bump === 'patch') return `${major}.${minor}.${patch + 1}`;
  throw new Error(`bump must be one of ${BUMPS.join(', ')}`);
}

function publicManifests() {
  const files = git('ls-files', '*package.json').split('\n').filter(Boolean);
  return files
    .filter((file) => file === 'package.json' || file.endsWith('/package.json'))
    .map((file) => ({ file, json: JSON.parse(readFileSync(file, 'utf8')) }))
    .filter(({ json }) => json.private !== true && typeof json.version === 'string');
}

function lastTag() {
  try {
    return git('describe', '--tags', '--abbrev=0', '--match', 'v*');
  } catch {
    return '';
  }
}

function commitsSince(tag) {
  const range = tag ? `${tag}..HEAD` : 'HEAD';
  const log = git('log', '--no-merges', '--format=%s%x09%h', range);
  return log ? log.split('\n') : [];
}

function changelogSection(version, date, commits) {
  const lines = commits.length ? commits.map((entry) => {
    const [subject, hash] = entry.split('\t');
    return `- ${subject} (${hash})`;
  }) : ['- No changes recorded.'];
  return `## [${version}] - ${date}\n\n${lines.join('\n')}\n`;
}

function insertSection(existing, section) {
  if (!existing.trim()) return `${CHANGELOG_HEADER}\n${section}`;
  const firstSection = existing.search(/^## /m);
  if (firstSection === -1) return `${existing.trimEnd()}\n\n${section}`;
  return `${existing.slice(0, firstSection)}${section}\n${existing.slice(firstSection)}`;
}

function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const bump = args.find((arg) => !arg.startsWith('--'));
  if (!BUMPS.includes(bump)) fail(`bump must be one of ${BUMPS.join(', ')}, got '${bump ?? ''}'`);

  const manifests = publicManifests();
  if (manifests.length === 0) fail('no public package.json found');
  const root = manifests.find(({ file }) => file === 'package.json');
  if (!root) fail('the root package.json is missing or private');

  const current = root.json.version;
  let version;
  try {
    version = nextVersion(current, bump);
  } catch (error) {
    fail(error.message);
  }
  const tag = `v${version}`;
  if (git('tag', '--list', tag)) fail(`tag ${tag} already exists`);

  const tagBefore = lastTag();
  const date = new Date().toISOString().slice(0, 10);
  const section = changelogSection(version, date, commitsSince(tagBefore));
  const changelog = insertSection(existsSync(CHANGELOG) ? readFileSync(CHANGELOG, 'utf8') : '', section);

  console.log(`Current version: ${current}`);
  console.log(`Next version:    ${version} (${bump})`);
  console.log(`Previous tag:    ${tagBefore || '(none)'}`);
  console.log(`Packages:        ${manifests.map(({ file }) => file).join(', ')}`);
  console.log(`\n${section}`);

  let refreshLockfile = false;
  if (!dryRun) {
    for (const { file, json } of manifests) {
      const source = readFileSync(file, 'utf8');
      const updated = source.replace(/("version"\s*:\s*")[^"]+(")/, `$1${version}$2`);
      if (updated === source && json.version !== version) fail(`could not update version in ${file}`);
      writeFileSync(file, updated);
    }
    refreshLockfile = existsSync('pnpm-lock.yaml') && /^  \.:\n(?:.*\n)*?    version: /m.test(readFileSync('pnpm-lock.yaml', 'utf8'));
    writeFileSync(CHANGELOG, changelog);
    writeFileSync(process.env.RELEASE_NOTES_FILE ?? 'release-notes.md', section);
  }

  if (refreshLockfile) console.log('pnpm-lock.yaml records a root version; run pnpm install --lockfile-only to refresh it.');

  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, 'refresh_lockfile=' + String(refreshLockfile) + '\n');
    appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\ntag=${tag}\nbranch=release/${tag}\n`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
