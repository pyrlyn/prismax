import { existsSync } from 'node:fs';

// Resolve git from fixed system directories instead of searching PATH.
export function gitExecutable() {
  const candidates = ['/usr/bin/git', '/bin/git', '/usr/local/bin/git', '/opt/homebrew/bin/git'];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error('git was not found in the standard system directories');
  return found;
}
