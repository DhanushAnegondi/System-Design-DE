"""`make doctor`: tool versions, and proof that a path with spaces survives make and its shell."""

import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ("uv", "make", "docker", "node")


def tool_version(name: str) -> str | None:
    exe = shutil.which(name)
    if exe is None:
        return None
    result = subprocess.run([exe, "--version"], capture_output=True, text=True, timeout=30)
    match = re.search(r"\d+\.\d+(\.\d+)?", result.stdout)  # GNU Make 4.3 has two parts
    return match.group() if result.returncode == 0 and match else None


def check_path_quoting(root: Path) -> None:
    """Write a probe in root/data, read it back through a make recipe using "$(CURDIR)"."""
    data = root / "data"
    created = not data.exists()
    data.mkdir(exist_ok=True)
    probe = data / ".doctor-probe"
    try:
        probe.write_text("quoted", encoding="utf-8")
        python = Path(sys.executable).as_posix()
        code = "import sys; sys.stdout.write(open(sys.argv[1]).read())"
        makefile = f'read:\n\t@"{python}" -c "{code}" "$(CURDIR)/data/{probe.name}"\n'
        result = subprocess.run(
            ["make", "-s", "--no-print-directory", "-f", "-", "read"],
            cwd=root,
            input=makefile,
            capture_output=True,
            text=True,
            timeout=60,
        )
        if result.returncode != 0 or result.stdout != "quoted":
            raise RuntimeError(f"make could not read {probe}: {result.stderr.strip()}")
    finally:
        probe.unlink(missing_ok=True)
        if created:
            data.rmdir()


def main() -> int:
    versions = {"python": platform.python_version()} | {t: tool_version(t) for t in TOOLS}
    for name, version in versions.items():
        print(f"{name:<14}{version or 'MISSING'}")
    ok = None not in versions.values()
    try:
        check_path_quoting(ROOT)
        print(f'{"path quoting":<14}OK  wrote and read data/.doctor-probe under "{ROOT}"')
    except (OSError, RuntimeError) as exc:
        print(f"{'path quoting':<14}FAIL  {exc}")
        ok = False
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
