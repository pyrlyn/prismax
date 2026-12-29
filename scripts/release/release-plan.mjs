#!/usr/bin/env node
// Decides what the "Release" workflow still has to do for the version in package.json.
//
//   node scripts/release/release-plan.mjs
//
// Reads the version from the root package.json, checks whether tag vX.Y.Z exists on the
// remote and whether prisma-x@X.Y.Z is already on npm, and writes `version`, `tag`,
// `create_release` and `publish` to GITHUB_OUTPUT (and to stdout). Idempotent: an existing
// tag skips the tag and GitHub Release, a published version skips `npm publish`.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gitExecutable } from './git.mjs';

const REGISTRY = 'https://registry.npmjs.org';

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

export function tagExists(tag) {
  const out = execFileSync(gitExecutable(), ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`], { encoding: 'utf8' });
  return out.trim().length > 0;
}

export async function publishedOnNpm(name, version) {
  const response = await fetch(`${REGISTRY}/${name.replace('/', '%2F')}/${version}`, {
    headers: { accept: 'application/json' },
  });
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`npm registry answered ${response.status} for ${name}@${version}`);
  return true;
}

/** Release notes: the CHANGELOG.md section of this version, or a short fallback. */
export function releaseNotes(changelog, version) {
  const heading = new RegExp(`^## \\[?${version.replace(/\./g, '\\.')}\\]?[^\n]*$`, 'm');
  const start = changelog.search(heading);
  if (start === -1) return `Release ${version}.`;
  const rest = changelog.slice(start).split('\n').slice(1).join('\n');
  const next = rest.search(/^## /m);
  const body = (next === -1 ? rest : rest.slice(0, next)).trim();
  return body || `Release ${version}.`;
}

/** Reject events other than a merged release pull request from this repository into main. */
export function verifyReleaseEvent(eventName, event, version) {
  const pr = event?.pull_request;
  if (
    eventName !== 'pull_request' ||
    pr?.merged !== true ||
    pr?.base?.ref !== 'main' ||
    typeof pr?.head?.ref !== 'string' ||
    !pr.head.ref.startsWith('release/')
  ) {
    throw new Error('Release requires a merged release/ pull request into main');
  }
  if (!pr.head.repo?.full_name || pr.head.repo.full_name !== pr.base?.repo?.full_name) {
    throw new Error('Release requires a release branch in the same repository');
  }
  if (pr.head.ref !== 'release/v' + version) {
    throw new Error('branch ' + pr.head.ref + ' does not match package version v' + version);
  }
}

async function main() {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
  if (manifest.private === true) fail(`${manifest.name} is private`);
  const version = manifest.version;
  if (!/^\d+\.\d+\.\d+$/.test(version)) fail(`version ${version} is not a plain major.minor.patch version`);
  const tag = `v${version}`;

  if (process.argv.includes('--verify-event')) {
    try {
      const eventPath = process.env.GITHUB_EVENT_PATH;
      if (!eventPath) throw new Error('GITHUB_EVENT_PATH is not set');
      verifyReleaseEvent(process.env.GITHUB_EVENT_NAME, JSON.parse(readFileSync(eventPath, 'utf8')), version);
    } catch (error) {
      fail(error.message);
    }
  }

  const hasTag = tagExists(tag);
  let onNpm;
  try {
    onNpm = await publishedOnNpm(manifest.name, version);
  } catch (error) {
    fail(error.message);
  }

  let changelog = '';
  try {
    changelog = readFileSync('CHANGELOG.md', 'utf8');
  } catch {
    changelog = '';
  }
  writeFileSync(process.env.RELEASE_NOTES_FILE ?? 'release-notes.md', `${releaseNotes(changelog, version)}\n`);

  const outputs = {
    version,
    tag,
    name: manifest.name,
    create_release: String(!hasTag),
    publish: String(!onNpm),
  };
  for (const [key, value] of Object.entries(outputs)) console.log(`${key}=${value}`);
  if (hasTag) console.log(`Tag ${tag} already exists; the tag and GitHub Release are skipped.`);
  if (onNpm) console.log(`${manifest.name}@${version} is already on npm; publishing is skipped.`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      Object.entries(outputs).map(([key, value]) => `${key}=${value}\n`).join(''),
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
