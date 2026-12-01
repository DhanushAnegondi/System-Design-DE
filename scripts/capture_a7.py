"""A7 small files and compaction on delta-rs. No engine server, no Docker.

`uv run python scripts/capture_a7.py` writes data/a7/captured/capture.json; `--mutate` skips the
compaction and writes results/batch20/mutant-a7.json. Cases follow content/claims/a7.md.
The "stale handle" cases run one after the other: no overlapping commit is observed.
No file names or temp paths are recorded, so a rerun can be compared.
"""

# pyarrow and deltalake ship partial type stubs, so much reached through them is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false
# pyright: reportUnknownParameterType=false, reportUnknownLambdaType=false

import contextlib
import io
import json
import shutil
import sys
import tempfile
from collections import Counter
from collections.abc import Callable
from pathlib import Path
from typing import Any

import deltalake
import pyarrow as pa
from deltalake import DeltaTable, write_deltalake

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "a7" / "captured" / "capture.json"
DAYS = ("2026-03-01", "2026-03-02", "2026-03-03")
DAY1 = [("ride_day", "=", DAYS[0])]

PRINTED = """dt = DeltaTable(path)
print(len(dt.file_uris()))
print(dt.optimize.compact()["numFilesAdded"])
print(len(dt.vacuum()))  # a dry run: lists files, deletes nothing
"""

Row = tuple[int, str, int]


def batch(day: int, n: int) -> list[Row]:
    first = day * 100 + n * 10
    return [(i, DAYS[day], 150 + (i * 37) % 900) for i in range(first, first + 10)]


def appends() -> list[list[Row]]:
    """Ten a day; the last one of the first day repeats that day's first batch."""
    return [batch(d, 0 if (d, n) == (0, 9) else n) for d in range(3) for n in range(10)]


def write(path: Path, rows: list[Row]) -> None:
    ids, days, fares = zip(*rows, strict=True)
    table = pa.table({"ride_id": ids, "ride_day": days, "fare": fares})
    write_deltalake(path, table, mode="append", partition_by=["ride_day"])


def build(path: Path) -> list[Row]:
    for rows in appends():
        write(path, rows)
    return sorted(row for rows in appends() for row in rows)


def read(dt: DeltaTable) -> list[Row]:
    t = dt.to_pyarrow_table().to_pydict()
    return sorted(zip(t["ride_id"], t["ride_day"], t["fare"], strict=True))


def on_disk(path: Path) -> dict[str, int]:
    return {
        p.relative_to(path).as_posix(): p.stat().st_size
        for p in path.rglob("*.parquet")
        if "_delta_log" not in p.parts
    }


def live(dt: DeltaTable) -> dict[str, int]:
    a = pa.table(dt.get_add_actions(flatten=True)).to_pydict()
    return dict(zip(a["path"], a["size_bytes"], strict=True))


def actions(path: Path, version: int | None = None) -> list[tuple[str, dict[str, Any]]]:
    """(kind, body) of add and remove actions, from one commit file or all of them."""
    pattern = "*.json" if version is None else f"{version:020d}.json"
    return [
        (kind, body)
        for log in sorted((path / "_delta_log").glob(pattern))
        for line in log.read_text(encoding="utf-8").splitlines()
        for kind, body in json.loads(line).items()
        if kind in ("add", "remove")
    ]


def stale(path: Path, handle: DeltaTable, call: Callable[[], Any]) -> dict[str, Any]:
    """Run `call` on a handle that has not seen the commits made after it was opened."""
    found = {
        "stale_handle_version": handle.version(),
        "table_version_before_stale_call": DeltaTable(path).version(),
    }
    try:
        call()
    except Exception as exc:  # the type and text are the observation
        message = str(exc).replace(str(path), "<table>").replace(path.as_posix(), "<table>")
        return found | {
            "outcome": "failed",
            "error": {"type": type(exc).__name__, "message": message},
        }
    return found | {"outcome": "committed", "error": None}


def checked(path: Path, found: dict[str, Any], expected: list[Row]) -> dict[str, Any]:
    rows = read(DeltaTable(path))
    return found | {"rows": len(rows), "rows_as_expected": rows == sorted(expected)}


def stale_cases(root: Path) -> dict[str, Any]:
    out: dict[str, Any] = {}

    path = root / "c7a"
    rows = build(path)
    handle = DeltaTable(path)
    extra = batch(0, 20)
    write(path, extra)
    found = stale(path, handle, handle.optimize.compact)
    out["c7a"] = checked(path, found, rows + extra)

    path = root / "c7b"
    rows = build(path)
    first, second = DeltaTable(path), DeltaTable(path)
    first.optimize.compact()
    before = set(on_disk(path))
    found = stale(path, second, second.optimize.compact)
    out["c7b"] = checked(path, found, rows)
    new = set(on_disk(path)) - before
    referenced = {body["path"] for _, body in actions(path)}
    out["c8"] = {
        "second_compaction": found["outcome"],
        "new_data_files": len(new),
        "new_unreferenced_files": len(new - referenced),
    }

    path = root / "c7c"
    rows = build(path)
    first, second = DeltaTable(path), DeltaTable(path)
    first.delete("ride_id = 15")  # one row of the first day
    found = stale(path, second, lambda: second.optimize.compact(partition_filters=DAY1))
    out["c7c"] = checked(path, found, [r for r in rows if r[0] != 15])
    return out


def capture(guard: str = "") -> dict[str, Any]:
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        path = root / "rides"
        original = build(path)
        dt = DeltaTable(path)
        small = live(dt)
        c1 = {
            "live_files": len(small),
            "files_per_day": dict(
                sorted(Counter(p.split("/")[0].split("=")[1] for p in small).items())
            ),
            "live_bytes": sum(small.values()),
            "disk_bytes": sum(on_disk(path).values()),
            "version": dt.version(),
            "rows": len(original),
            "distinct_ride_ids": len({r[0] for r in original}),
        }

        once = root / "once"
        write(once, [row for rows in appends() for row in rows])
        written = DeltaTable(once)
        c2 = {"live_files": len(live(written)), "live_bytes": sum(live(written).values())}
        c2b = {
            "day": DAYS[0],
            "small_appends": len(dt.file_uris(partition_filters=DAY1)),
            "written_once": len(written.file_uris(partition_filters=DAY1)),
        }

        pre = dt.version()
        metrics = {} if guard == "no_compact" else dt.optimize.compact()
        after = DeltaTable(path)
        rows = read(after)
        c3 = {
            "live_files": len(live(after)),
            "metrics": {k: metrics.get(k) for k in ("numFilesAdded", "numFilesRemoved")},
            "disk_bytes": sum(on_disk(path).values()),
            "live_bytes": sum(live(after).values()),
            "rows": len(rows),
            "distinct_ride_ids": len({r[0] for r in rows}),
            "rows_equal_before": rows == original,
            "data_change_flags": sorted(
                {b["dataChange"] for _, b in actions(path, after.version())}
            ),
        }

        old = read(DeltaTable(path, version=pre))
        c4 = {"version": pre, "rows": len(old), "rows_equal_original": old == original}

        again = DeltaTable(path).optimize.compact()
        c5 = {k: again[k] for k in ("numFilesAdded", "numFilesRemoved")}

        default_dry_run = DeltaTable(path).vacuum()
        # zero retention with the check off: on a throwaway copy only, never printed on the page
        copy = root / "copy"
        shutil.copytree(path, copy)
        unreferenced = set(on_disk(copy)) - set(live(DeltaTable(copy)))
        bytes_before = sum(on_disk(copy).values())
        had = set(on_disk(copy))
        DeltaTable(copy).vacuum(retention_hours=0, dry_run=False, enforce_retention_duration=False)
        removed = had - set(on_disk(copy))
        try:
            read(DeltaTable(copy, version=pre))
            error = None
        except Exception as exc:  # the type and text are the observation
            text = str(exc)
            error = {
                "type": type(exc).__name__,
                "needs_removed_path": any(p.rsplit("/", 1)[-1] in text for p in removed),
            }
        c6 = {
            "default_dry_run": default_dry_run,
            "removed_files": len(removed),
            "removed_are_the_unreferenced": removed == unreferenced,
            "disk_bytes_before": bytes_before,
            "disk_bytes_after": sum(on_disk(copy).values()),
            "current_rows_equal": read(DeltaTable(copy)) == original,
            "old_version_error": error,
        }

        table = DeltaTable(path)
        version = table.version()
        empty = table.optimize.compact(partition_filters=[("ride_day", "=", "2026-03-09")])
        c9 = {k: empty[k] for k in ("numFilesAdded", "numFilesRemoved")} | {
            "version_unchanged": DeltaTable(path).version() == version
        }

        write(path, batch(0, 21))
        table = DeltaTable(path)
        more = table.optimize.compact(partition_filters=DAY1)
        done = [b for k, b in actions(path, DeltaTable(path).version()) if k == "add"]
        c10 = {
            "numFilesRemoved": more["numFilesRemoved"],
            "numFilesAdded": more["numFilesAdded"],
            "bytes_rewritten": sum(b["size"] for b in done),
            "rows_rewritten": sum(json.loads(b["stats"])["numRecords"] for b in done),
        }

        printed = root / "printed"
        build(printed)
        stdout = io.StringIO()
        with contextlib.redirect_stdout(stdout):
            exec(PRINTED, {"DeltaTable": DeltaTable, "path": printed})  # the code card, as written

        return {
            "deltalake": deltalake.__version__,
            "c1": c1,
            "c2": c2,
            "c2b": c2b,
            "c3": c3,
            "c4": c4,
            "c5": c5,
            "c6": c6,
            **stale_cases(root),
            "c9": c9,
            "c10": c10,
            "printed": {"code": PRINTED, "output": stdout.getvalue()},
        }


def main(mutate: bool = False) -> int:
    out, guard = (
        (ROOT / "results" / "batch20" / "mutant-a7.json", "no_compact") if mutate else (OUT, "")
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(capture(guard), indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
