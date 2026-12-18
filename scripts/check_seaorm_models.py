#!/usr/bin/env python3
"""Generate through the real Prismax CLI and run locked SeaORM SQLite tests."""
from pathlib import Path
import os
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parent.parent
fixture = root / "test" / "seaorm-proof"

with tempfile.TemporaryDirectory(prefix="prismax-seaorm-") as directory:
    work = Path(directory)
    for filename in ("Cargo.toml", "Cargo.lock"):
        shutil.copyfile(fixture / filename, work / filename)
    shutil.copytree(fixture / "src", work / "src")
    subprocess.run([
        "node", str(root / "dist" / "cli.js"), "generate", "--adapter", "seaorm",
        "--schema", str(fixture / "schema.prisma"), "--out", str(work / "src"),
    ], check=True)
    subprocess.run([
        "cargo", "test", "--locked", "--jobs", os.environ.get("CARGO_BUILD_JOBS", "2"),
    ], cwd=work, env=os.environ.copy(), check=True)
