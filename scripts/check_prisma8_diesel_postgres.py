#!/usr/bin/env python3
"""Test actual Prisma 8 contract -> Prismax CLI -> Diesel -> PostgreSQL CRUD."""

import argparse
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIXTURE = ROOT / "test" / "prisma8-diesel-e2e"
CONFIG = ROOT / "test" / "prisma8" / "prisma.config.ts"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, required=True, help="loopback port of the disposable PostgreSQL service")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535")
    cli = ROOT / "dist" / "cli.js"
    if not cli.is_file():
        parser.error("dist/cli.js is missing; run pnpm build first")
    url = f"postgresql://prismax_e2e:prismax_e2e@127.0.0.1:{args.port}/prismax_e2e?sslmode=disable"
    with tempfile.TemporaryDirectory(prefix="prismax-prisma8-diesel-") as directory:
        project = Path(directory)
        for name in ("Cargo.toml", "Cargo.lock"):
            shutil.copy2(FIXTURE / name, project / name)
        shutil.copytree(FIXTURE / "src", project / "src")
        subprocess.run(
            ["node", str(cli), "generate", "--config", str(CONFIG),
             "--generator", "diesel", "--out", str(project / "src")],
            check=True,
        )
        subprocess.run(
            ["cargo", "test", "--locked", "--lib"], cwd=project,
            env={**os.environ, "PRISMAX_PRISMA8_POSTGRES_URL": url}, check=True,
        )


if __name__ == "__main__":
    main()
