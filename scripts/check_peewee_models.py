#!/usr/bin/env python3
"""Run Prismax's built CLI and exercise the emitted models in real Peewee."""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent
FIXTURE = ROOT / "test" / "fixtures" / "peewee"

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--prisma8", action="store_true", help="Generate from the official Prisma 8 emitted SQLite contract.")
args = parser.parse_args()
source = (
    ["--config", str(FIXTURE / "prisma.config.ts"), "--generator", "peewee"]
    if args.prisma8 else ["--schema", str(FIXTURE / "schema.prisma"), "--adapter", "peewee"]
)

with tempfile.TemporaryDirectory(prefix="prismax-peewee-") as d:
    work = Path(d)
    subprocess.run([
        "node", str(ROOT / "dist" / "cli.js"), "generate", *source, "--out", str(work),
    ], check=True)
    shutil.copyfile(FIXTURE / "test_models.py", work / "test_models.py")
    subprocess.run([sys.executable, "-m", "pytest", "-v", "--basetemp", str(work / "pytest-tmp"), str(work / "test_models.py")], cwd=work, check=True)
