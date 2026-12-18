#!/usr/bin/env python3
"""Build CLI first, then compile and test its SQLite GORM models in a throwaway module."""

import shutil
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
fixture = root / "scripts" / "fixtures" / "gorm"
with tempfile.TemporaryDirectory(prefix="prismax-gorm-") as temp:
    workspace = Path(temp)
    for filename in ("go.mod", "go.sum", "models_test.go"):
        shutil.copyfile(fixture / filename, workspace / filename)
    subprocess.run(
        ["node", str(root / "dist" / "cli.js"), "generate", "--adapter", "gorm",
         "--schema", str(fixture / "schema.prisma"), "--out", str(workspace)],
        check=True, cwd=workspace, timeout=30,
    )
    subprocess.run(
        ["go", "test", "-mod=readonly", "-count=1", "-v", "./..."],
        check=True, cwd=workspace, timeout=240,
    )
