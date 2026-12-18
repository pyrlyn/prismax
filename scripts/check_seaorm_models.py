#!/usr/bin/env python3
"""Generate through the real Prismax CLI and run locked SeaORM SQLite tests."""
import argparse
from pathlib import Path
import os
import shutil
import subprocess
import tempfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--prisma8", action="store_true", help="generate via the official Prisma 8 CLI")
args = parser.parse_args()

root = Path(__file__).resolve().parent.parent
fixture = root / "test" / "seaorm-proof"

with tempfile.TemporaryDirectory(prefix="prismax-seaorm-") as directory:
    work = Path(directory)
    for filename in ("Cargo.toml", "Cargo.lock"):
        shutil.copyfile(fixture / filename, work / filename)
    shutil.copytree(fixture / "src", work / "src")
    cli = ["node", str(root / "dist" / "cli.js"), "generate", "--generator", "seaorm"]
    if args.prisma8:
        sqlite = fixture / "prisma8"
        shutil.copyfile(sqlite / "lib.rs", work / "src" / "lib.rs")
        # Assert the official emit runs but an unsupported bridge default produces no files.
        rejected_out = work / "rejected"
        rejected = subprocess.run(
            [*cli, "--config", str(sqlite / "unsupported.config.ts"), "--out", str(rejected_out)],
            cwd=root, capture_output=True, text=True, check=False,
        )
        if rejected.returncode != 1 or "unsupported Prisma 8 default" not in rejected.stderr or rejected_out.exists():
            raise RuntimeError(f"SQLite default was not rejected losslessly: {rejected}")
        source = ["--config", str(sqlite / "prisma.config.ts")]
    else:
        source = ["--schema", str(fixture / "schema.prisma")]
    subprocess.run([*cli, *source, "--out", str(work / "src")], cwd=root, check=True)
    subprocess.run([
        "cargo", "test", "--locked", "--jobs", os.environ.get("CARGO_BUILD_JOBS", "2"),
    ], cwd=work, env=os.environ.copy(), check=True)
