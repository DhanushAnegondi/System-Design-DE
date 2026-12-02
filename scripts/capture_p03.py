"""P03 readiness markers and triggers on a local disk, in a temporary folder.

`uv run python scripts/capture_patterns.py p03` (add `--mutate` to skip the SHA-256 comparison and
write results/batch9/mutant-p03.json). No Docker. Writes data/patterns/p03/captured/capture.json.
The clock is scripted; Airflow, S3 and Spark are not run.
"""

import json
import random
import shutil
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sdde import markers

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "p03" / "captured" / "capture.json"
BATCH = "2026-11-20"
NAMES = ["part-1.csv", "part-2.csv", "part-3.csv"]


class Stop(Exception):
    """The job is stopped on purpose between the output and the done record."""


def stop() -> None:
    raise Stop


def parts() -> list[list[str]]:
    """Three files of 100 seeded rides: a header line and ride_id,fare rows."""
    pick = random.Random(3)
    return [
        ["ride_id,fare\n"]
        + [f"r{n:03d},{pick.randint(200, 2000) / 100:.2f}\n" for n in range(first, first + 100)]
        for first in (1, 101, 201)
    ]


def put(folder: Path, name: str, lines: list[str]) -> None:
    (folder / name).write_bytes("".join(lines).encode())


def look(step: str, folder: Path) -> dict[str, Any]:
    return {
        "step": step,
        "files": sorted(p.name for p in folder.iterdir()),
        "fixed_time": markers.fixed_time(folder),
        "any_file": markers.any_file(folder),
        "marker": markers.check(folder),
    }


def writer(folder: Path) -> list[dict[str, Any]]:
    """The writer's seven steps, w0 to w6; each starter looks after every step."""
    one, two, three = parts()
    folder.mkdir(parents=True)
    steps = [look("w0", folder)]
    for step, name, lines in (
        ("w1", NAMES[0], one),
        ("w2", NAMES[1], two[:51]),  # header and 50 rows, cut at a line end
        ("w3", NAMES[1], two),
        ("w4", NAMES[2], three),
    ):
        put(folder, name, lines)
        steps.append(look(step, folder))
    text = markers.marker_text(folder, BATCH, NAMES)
    temporary = folder / f"{markers.MARKER}.tmp"
    temporary.write_bytes(text.encode())
    steps.append(look("w5", folder))
    temporary.replace(folder / markers.MARKER)
    steps.append(look("w6", folder))
    return steps


def damaged(whole: Path, root: Path) -> dict[str, Any]:
    """Each fault on a fresh copy of the finished batch."""
    out: dict[str, Any] = {}
    for fault, name in (("removed", NAMES[2]), ("short", NAMES[1]), ("changed_digit", NAMES[0])):
        folder = Path(shutil.copytree(whole, root / fault))
        path = folder / name
        if fault == "removed":
            path.unlink()
        elif fault == "short":
            path.write_bytes(b"".join(path.read_bytes().splitlines(keepends=True)[:-1]))
        else:
            data = path.read_bytes()
            path.write_bytes(data[:-2] + (b"1" if data[-2:-1] != b"1" else b"2") + data[-1:])
        out[fault] = markers.check(folder) | {"rows_in_file": markers.count(path)
                                               if path.exists() else None}  # fmt: skip
    return out


def triggers(whole: Path, root: Path) -> dict[str, Any]:
    ledger, output = root / "ledger", root / "output"
    calls: list[str] = []

    def write(folder: Path, target: Path) -> None:
        calls.append(target.name)
        markers.write_output(folder, target)

    def send(folder: Path) -> dict[str, Any]:
        before = len(calls)
        result = markers.trigger(folder, ledger, output, write)
        return result | {"writer_called": len(calls) > before}

    other = Path(shutil.copytree(whole, root / "other"))
    put(other, NAMES[2], parts()[2][:-1])
    (other / markers.MARKER).write_bytes(markers.marker_text(other, BATCH, NAMES).encode())
    return {"first": send(whole), "again": send(whole), "other_marker": send(other)}


def stopped(whole: Path, root: Path) -> dict[str, Any]:
    ledger, output = root / "ledger", root / "output"
    target = output / f"{BATCH}.csv"
    records = lambda: len(list(ledger.glob("*.done.json")))  # noqa: E731
    try:
        markers.trigger(whole, ledger, output, after_output=stop)
        raise RuntimeError("the job was not stopped")
    except Stop:
        after = {
            "output_rows": len(target.read_bytes().splitlines()),
            "output_sha256": markers.sha256(target),
            "done_records": records(),
        }
    return {
        "after_stop": after,
        "rerun": markers.trigger(whole, ledger, output),
        "rerun_output_sha256": markers.sha256(target),
        "done_records": records(),
    }


def capture(root: Path) -> dict[str, Any]:
    whole = root / "batch"
    steps = writer(whole)
    empty = root / "empty"
    empty.mkdir()
    (empty / markers.MARKER).write_bytes(markers.marker_text(empty, BATCH, []).encode())
    nothing = root / "nothing"
    nothing.mkdir()
    return {
        "batch_id": BATCH,
        "marker": json.loads((whole / markers.MARKER).read_bytes()),
        "steps": steps,
        "checks": damaged(whole, root / "faults"),
        "triggers": triggers(whole, root / "triggers"),
        "stopped": stopped(whole, root / "stopped"),
        "empty": markers.check(empty),
        "deadline": markers.wait(lambda: markers.check(nothing)),
        "estimate": markers.estimate(),
    }


def main(mutate: bool = False) -> int:
    out = ROOT / "results" / "batch9" / "mutant-p03.json" if mutate else OUT
    if mutate:
        markers.same_content = lambda path, expected: True
    with tempfile.TemporaryDirectory() as folder:
        result = capture(Path(folder))
    head = {"captured_at": datetime.now(UTC).isoformat(timespec="seconds")}
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(head | result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
