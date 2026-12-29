"""Tests for the release automation (scripts/release and the generated workflows).

The "Release" workflow must run only when a release/vX.Y.Z pull request is merged
into main, and the helper scripts must bump versions and pick release notes correctly.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github" / "workflows"
RELEASE_CONDITION = (
    "github.event.pull_request.merged == true && "
    "startsWith(github.event.pull_request.head.ref, 'release/')"
)


def workflow_text(name: str) -> str:
    return (WORKFLOWS / name).read_text(encoding="utf-8")


def top_level_triggers(text: str) -> list[str]:
    """Keys directly under the `"on":` mapping of a generated workflow."""
    lines = text.splitlines()
    start = lines.index('"on":')
    triggers = []
    for line in lines[start + 1 :]:
        if line and not line.startswith(" "):
            break
        match = re.match(r"^  ([a-z_]+):", line)
        if match:
            triggers.append(match.group(1))
    return triggers


class ReleaseWorkflowTest(unittest.TestCase):
    def test_release_runs_only_on_closed_pull_requests_to_main(self) -> None:
        text = workflow_text("release.yml")
        self.assertEqual(top_level_triggers(text), ["pull_request"])
        self.assertRegex(text, r"(?m)^  pull_request:\n    types:\n      - closed\n    branches:\n      - main\n")

    def test_release_job_requires_a_merged_release_branch(self) -> None:
        text = workflow_text("release.yml")
        conditions = re.findall(r"(?m)^    if: (.+)$", text)
        self.assertEqual(conditions, [RELEASE_CONDITION])

    def test_release_publishes_with_provenance_and_oidc(self) -> None:
        text = workflow_text("release.yml")
        self.assertIn("npm publish --provenance --access public", text)
        self.assertIn("id-token: write", text)
        self.assertIn("secrets.NPM_TOKEN", text)

    def test_legacy_publish_does_not_react_to_github_releases(self) -> None:
        self.assertEqual(top_level_triggers(workflow_text("publish.yml")), ["workflow_dispatch"])

    def test_prepare_release_is_manual_with_a_bump_choice(self) -> None:
        text = workflow_text("prepare-release.yml")
        self.assertEqual(top_level_triggers(text), ["workflow_dispatch"])
        self.assertRegex(text, r"(?m)^      bump:\n(?:.*\n)*?        options:\n          - patch\n          - minor\n          - major\n")
        self.assertIn('gh pr create --base main --head "$BRANCH" --title "chore(release): v$VERSION"', text)
        self.assertIn('gh pr merge "$BRANCH" --squash --auto', text)


    def test_mise_matches_minimum_version(self) -> None:
        minimum = re.search(r'(?m)^min_version = "([^"]+)"', (ROOT / "mise.toml").read_text()).group(1)
        for name in ("prepare-release.yml", "release.yml", "ci.yml"):
            versions = re.findall(r'jdx/mise-action@[^\n]+\n\s+with:\n\s+version: "([^"]+)"', workflow_text(name))
            self.assertTrue(versions, name)
            self.assertEqual(set(versions), {minimum}, name)

    def test_tag_targets_the_merged_commit(self) -> None:
        text = workflow_text("release.yml")
        self.assertIn("TARGET: " + "$" + "{{ github.event.pull_request.merge_commit_sha }}", text)
        self.assertIn('--target "$TARGET"', text)
        self.assertNotIn("$GITHUB_SHA", text)
        self.assertIn("release-plan.mjs --verify-event", text)


def node(*args: str, cwd: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(["node", *args], cwd=cwd, text=True, capture_output=True, check=False)


@unittest.skipUnless(shutil.which("node"), "node is not installed")
class ReleaseScriptsTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        (self.tmp / "scripts").mkdir()
        shutil.copytree(ROOT / "scripts" / "release", self.tmp / "scripts" / "release")
        (self.tmp / "package.json").write_text('{\n  "name": "prisma-x",\n  "version": "1.2.3"\n}\n')
        subprocess.run(["git", "init", "-q"], cwd=self.tmp, check=True)
        subprocess.run(["git", "add", "."], cwd=self.tmp, check=True)
        subprocess.run(
            ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-m", "feat: start"],
            cwd=self.tmp,
            check=True,
        )

    def prepare(self, bump: str, *extra: str) -> subprocess.CompletedProcess[str]:
        return node("scripts/release/prepare-release.mjs", bump, *extra, cwd=self.tmp)

    def test_bumps(self) -> None:
        for bump, expected in (("patch", "1.2.4"), ("minor", "1.3.0"), ("major", "2.0.0")):
            result = self.prepare(bump, "--dry-run")
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(f"Next version:    {expected}", result.stdout)
        self.assertEqual(json.loads((self.tmp / "package.json").read_text())["version"], "1.2.3")

    def test_rejects_unknown_bump(self) -> None:
        self.assertNotEqual(self.prepare("huge", "--dry-run").returncode, 0)

    def test_writes_version_and_changelog(self) -> None:
        result = self.prepare("minor")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads((self.tmp / "package.json").read_text())["version"], "1.3.0")
        changelog = (self.tmp / "CHANGELOG.md").read_text()
        self.assertIn("## [1.3.0] - ", changelog)
        self.assertIn("- feat: start (", changelog)
        self.assertIn("Next version:    1.3.0 (minor)", result.stdout)

    def test_release_notes_come_from_the_changelog_section(self) -> None:
        (self.tmp / "notes.mjs").write_text(
            "import { releaseNotes } from './scripts/release/release-plan.mjs';\n"
            "const log = '# Changelog\\n\\n## [1.3.0] - 2026-12-29\\n\\n- feat: newer\\n\\n'\n"
            "  + '## [1.2.3] - 2026-12-01\\n\\n- feat: older\\n';\n"
            "console.log(JSON.stringify([releaseNotes(log, '1.3.0'), releaseNotes(log, '1.2.3'), releaseNotes(log, '9.9.9')]));\n"
        )
        result = node("notes.mjs", cwd=self.tmp)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), ["- feat: newer", "- feat: older", "Release 9.9.9."])


    def test_release_event_verification(self) -> None:
        runner = self.tmp / "verify.mjs"
        runner.write_text(
            "import { verifyReleaseEvent } from './scripts/release/release-plan.mjs';\n"
            "import { readFileSync } from 'node:fs';\n"
            "const cases = JSON.parse(readFileSync('cases.json', 'utf8'));\n"
            "console.log(JSON.stringify(cases.map(c => { try { verifyReleaseEvent(c.name, c.event, '1.2.3'); return true; } catch { return false; } })));\n"
        )
        def event(merged=True, ref="release/v1.2.3", base="main", head_repo="pyrlyn/prismax"):
            return {"pull_request": {
                "merged": merged,
                "head": {"ref": ref, "repo": {"full_name": head_repo}},
                "base": {"ref": base, "repo": {"full_name": "pyrlyn/prismax"}},
            }}
        cases = [
            {"name": "pull_request", "event": event()},
            {"name": "pull_request", "event": event(merged=False)},
            {"name": "pull_request", "event": event(ref="feature/change")},
            {"name": "pull_request", "event": event(base="develop")},
            {"name": "pull_request", "event": event(head_repo="someone/prismax")},
            {"name": "pull_request", "event": event(ref="release/v9.9.9")},
            {"name": "push", "event": event()},
            {"name": "pull_request", "event": {}},
        ]
        (self.tmp / "cases.json").write_text(json.dumps(cases))
        result = node("verify.mjs", cwd=self.tmp)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), [True] + [False] * (len(cases) - 1))


    def test_reports_when_lockfile_needs_refresh(self) -> None:
        output = self.tmp / "output.txt"
        env = dict(os.environ, GITHUB_OUTPUT=str(output))
        (self.tmp / "pnpm-lock.yaml").write_text("lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies: {}\n")
        command = ["node", "scripts/release/prepare-release.mjs", "patch"]
        result = subprocess.run(command, cwd=self.tmp, env=env, text=True, capture_output=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("refresh_lockfile=false", output.read_text())
        output.write_text("")
        (self.tmp / "pnpm-lock.yaml").write_text("lockfileVersion: '9.0'\nimporters:\n  .:\n    version: 1.2.3\n")
        result = subprocess.run(command, cwd=self.tmp, env=env, text=True, capture_output=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("refresh_lockfile=true", output.read_text())
        self.assertIn("pnpm install --lockfile-only", workflow_text("prepare-release.yml"))


if __name__ == "__main__":
    unittest.main()
