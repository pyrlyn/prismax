#!/usr/bin/env python3
"""Provision only the checksum-locked Linux x64 sqlite3 addon for the test."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import platform
import subprocess
import tarfile
from urllib.request import urlopen

VERSION = "6.0.1"
URL = (
    f"https://github.com/TryGhost/node-sqlite3/releases/download/v{VERSION}/"
    f"sqlite3-v{VERSION}-napi-v6-linux-x64.tar.gz"
)
DIGEST = "3b2aba05ec737aeed4d686b7309df57b1c93a217c8d7f3a09aa952a87db071b6"
MAX_ARCHIVE_SIZE = 8 * 1024 * 1024
MAX_ADDON_SIZE = 16 * 1024 * 1024
MEMBER = "build/Release/node_sqlite3.node"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Check and use an already downloaded official release archive.")
    args = parser.parse_args()
    if platform.system() != "Linux" or platform.machine() != "x86_64" or platform.libc_ver()[0] != "glibc":
        raise SystemExit("The pinned sqlite3 test artifact is for Linux x64 (glibc) only.")
    root = Path(__file__).resolve().parent.parent
    manifest = Path(subprocess.check_output([
        "node", "-p", "require.resolve('sqlite3/package.json')",
    ], cwd=root, text=True).strip()).resolve()
    if not manifest.is_relative_to(root / "node_modules") or json.loads(manifest.read_text())["version"] != VERSION:
        raise SystemExit("sqlite3 must be the pinned local test dependency.")
    with (args.archive.open("rb") if args.archive else urlopen(URL, timeout=25)) as response:
        archive = response.read(MAX_ARCHIVE_SIZE + 1)
    if len(archive) > MAX_ARCHIVE_SIZE or sha256(archive).hexdigest() != DIGEST:
        raise SystemExit("sqlite3 official archive failed SHA-256 verification.")
    with tarfile.open(fileobj=BytesIO(archive), mode="r:gz") as verified:
        member = verified.next()
        if member is None or member.name != MEMBER or not member.isfile() or not 0 < member.size <= MAX_ADDON_SIZE:
            raise SystemExit("Unexpected sqlite3 archive member.")
        source = verified.extractfile(member)
        if source is None:
            raise SystemExit("The sqlite3 archive is missing the native addon.")
        with source:
            binary = source.read(MAX_ADDON_SIZE + 1)
    target = (manifest.parent / MEMBER)
    if not target.resolve().is_relative_to(manifest.parent):
        raise SystemExit("The sqlite3 binding path leaves the local dependency.")
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.is_symlink() or (target.exists() and target.read_bytes() != binary):
        raise SystemExit("Refusing to replace an existing sqlite3 binding.")
    if not target.exists():
        with target.open("xb") as output:
            output.write(binary)
    print(f"Verified sqlite3 {VERSION} x64 N-API v6 release asset ({DIGEST}).")


if __name__ == "__main__":
    main()
