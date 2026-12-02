"""Run SQL in Apache Spark in a throwaway Docker container (needs Docker).

One call is one container and one Spark session start, so callers send all their jobs together.
A job is {"tables": {view: spec}, "setup": [statement], "queries": {name: sql}}. A spec is
{"csv": path, "columns": {name: type}}, {"parquet": [paths], "columns": {...}} (the columns only
type an empty list) or {"sql": "select ..."}. Input files are copied into the mounted job folder,
so the container sees nothing else of this machine.
"""

import json
import shutil
import subprocess
import tempfile
import uuid
from pathlib import Path
from typing import Any

IMAGE = (
    "apache/spark:4.1.4-scala2.13-java17-python3-ubuntu"
    "@sha256:c67c7b23fc68fad1d7fd175fa22680722635feccea68dec97afb9f3ff9deeda5"
)
JOB = Path(__file__).with_name("spark_job.py")
TIMEOUT_S = 600

Job = dict[str, Any]
Result = dict[str, Any]  # {"columns": [name], "rows": [[value]]}


class SparkError(RuntimeError):
    """Docker or Spark did not run the jobs."""


def records(result: Result) -> list[dict[str, Any]]:
    return [dict(zip(result["columns"], row, strict=True)) for row in result["rows"]]


def _staged(jobs: list[Job], folder: Path) -> list[Job]:
    """The same jobs with every input file copied into `folder` and named from inside it."""
    copied: dict[Path, str] = {}

    def copy(path: str | Path) -> str:
        source = Path(path).resolve()
        if source not in copied:
            name = f"in{len(copied):04d}{source.suffix}"
            shutil.copyfile(source, folder / name)
            copied[source] = f"file:///job/{name}"
        return copied[source]

    staged: list[Job] = []
    for job in jobs:
        tables: dict[str, Any] = {}
        for view, spec in job["tables"].items():
            if "csv" in spec:
                spec = {**spec, "csv": copy(spec["csv"])}
            elif "parquet" in spec:
                spec = {**spec, "parquet": [copy(p) for p in spec["parquet"]]}
            tables[view] = spec
        staged.append({**job, "tables": tables})
    return staged


def run(jobs: list[Job]) -> tuple[str, list[dict[str, Result]]]:
    """The Spark version and, per job, each query's columns and rows."""
    with tempfile.TemporaryDirectory(prefix="sdde-spark-", ignore_cleanup_errors=True) as name:
        folder = Path(name)
        folder.chmod(0o777)  # the image runs as its own user
        request = json.dumps({"jobs": _staged(jobs, folder)})
        (folder / "request.json").write_text(request, encoding="utf-8")
        shutil.copyfile(JOB, folder / "job.py")
        container = f"sdde-spark-{uuid.uuid4().hex[:8]}"
        command = ["docker", "run", "--rm", "--name", container]
        command += ["--network", "none", "--hostname", "localhost"]
        command += ["-e", "TZ=UTC", "-v", f"{folder}:/job", IMAGE]
        command += ["/opt/spark/bin/spark-submit", "--master", "local[2]", "/job/job.py"]
        try:
            done = subprocess.run(
                command, capture_output=True, text=True, errors="replace", timeout=TIMEOUT_S
            )
        except FileNotFoundError as exc:
            raise SparkError("docker is not on PATH") from exc
        except subprocess.TimeoutExpired as exc:
            subprocess.run(["docker", "rm", "-f", container], capture_output=True)
            raise SparkError(f"Spark did not finish in {TIMEOUT_S} s") from exc
        response = folder / "response.json"
        if done.returncode != 0 or not response.is_file():
            # spark-submit puts the job's Python traceback on stdout, the JVM's errors on stderr.
            start = done.stdout.find("Traceback")
            lines = done.stderr.splitlines()
            errors = [line for line in lines if "Exception" in line or "Error" in line]
            message = done.stdout[start:][-2000:] if start >= 0 else "\n".join(errors[:5])
            raise SparkError(message or "\n".join(lines[-15:]))
        found = json.loads(response.read_text(encoding="utf-8"))
        return found["spark"], found["results"]
