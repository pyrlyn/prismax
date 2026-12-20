"""Run the built official Prisma 8 bridge and SearchLight's real SQLite adapter."""
from pathlib import Path
import subprocess
import tempfile

root = Path(__file__).resolve().parent.parent
fixture = root / "test" / "prisma8-searchlight-e2e"
with tempfile.TemporaryDirectory(prefix="prismax-searchlight-") as directory:
    work = Path(directory)
    subprocess.run([
        "node", str(root / "dist" / "cli.js"), "generate",
        "--config", str(fixture / "prisma.config.ts"), "--generator", "searchlight", "--out", str(work),
    ], cwd=root, timeout=45, check=True)
    subprocess.run([
        "julia", "--startup-file=no", "--compiled-modules=no", "--compile=min", "-O0", f"--project={fixture}",
        str(fixture / "runtests.jl"), str(work / "models.jl"), str(work / "proof.sqlite"),
    ], cwd=root, timeout=180, check=True)
