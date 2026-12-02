"""P03 readiness markers: a marker written last, the reader's checks, and idempotent triggers."""

import hashlib
import json
from collections.abc import Callable
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

MARKER = "_READY.json"
Result = dict[str, Any]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def count(path: Path) -> int:
    """Data lines: every line but the header."""
    return max(len(path.read_bytes().splitlines()) - 1, 0)


def same_content(path: Path, expected: str) -> bool:
    return sha256(path) == expected


def publish(path: Path, text: str) -> None:
    """Write under a temporary name, then rename (a local disk; claim 7)."""
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_bytes(text.encode())
    temporary.replace(path)


def marker_text(folder: Path, batch_id: str, names: list[str]) -> str:
    files = [{"name": n, "rows": count(folder / n), "sha256": sha256(folder / n)} for n in names]
    return json.dumps({"batch_id": batch_id, "files": files}, indent=1) + "\n"


def check(folder: Path) -> Result:
    """waiting (no marker), held (a listed file is missing, short or changed) or ready."""
    marker = folder / MARKER
    if not marker.exists():
        return {"state": "waiting"}
    rows = 0
    for entry in json.loads(marker.read_bytes())["files"]:
        path = folder / entry["name"]
        reason = None
        if not path.exists():
            reason = "missing"
        elif count(path) != entry["rows"]:
            reason = "rows"
        elif not same_content(path, entry["sha256"]):
            reason = "sha256"
        if reason:
            return {"state": "held", "file": entry["name"], "reason": reason}
        rows += entry["rows"]
    return {"state": "ready", "rows": rows}


def fixed_time(folder: Path) -> int:
    """What a job started by the clock reads: whatever data files are there."""
    return sum(count(p) for p in folder.glob("part-*.csv"))


def any_file(folder: Path) -> int | None:
    """Imitation of FileSensor's folder rule (any file inside); None while it would wait."""
    return fixed_time(folder) if any(folder.iterdir()) else None


def write_output(folder: Path, output: Path) -> None:
    """One file per batch, rewritten whole, in the marker's file order."""
    names = [f["name"] for f in json.loads((folder / MARKER).read_bytes())["files"]]
    lines = [line for n in names for line in (folder / n).read_text().splitlines()[1:]]
    publish(output, "".join(f"{line}\n" for line in lines))


def trigger(
    folder: Path,
    ledger: Path,
    output: Path,
    write: Callable[[Path, Path], None] = write_output,
    after_output: Callable[[], None] = lambda: None,
) -> Result:
    """One trigger. One at a time: two at the same instant are not handled (claim limits).

    `after_output` is where the capture stops the job, between the output and the done record.
    """
    if not (folder / MARKER).exists():
        return {"state": "waiting"}
    marker_hash = sha256(folder / MARKER)
    batch = json.loads((folder / MARKER).read_bytes())["batch_id"]
    done = ledger / f"{batch}.done.json"
    if done.exists():
        if json.loads(done.read_bytes())["marker_sha256"] == marker_hash:
            return {"state": "duplicate"}
        result: Result = {"state": "held", "reason": "conflict"}
    else:
        result = check(folder)
    ledger.mkdir(parents=True, exist_ok=True)
    if result["state"] == "held":
        publish(ledger / f"{batch}.held.json", json.dumps(result | {"marker_sha256": marker_hash}))
        return result
    output.mkdir(parents=True, exist_ok=True)
    write(folder, output / f"{batch}.csv")
    after_output()
    publish(done, json.dumps({"batch_id": batch, "marker_sha256": marker_hash}))
    return {"state": "done", "rows": result["rows"]}


def wait(
    look: Callable[[], Result], start: str = "02:00", end: str = "05:00", minutes: int = 5
) -> Result:
    """Scripted clock: one check every `minutes` from start to end inclusive."""
    now, last = (datetime.strptime(t, "%H:%M") for t in (start, end))
    checks, state, at = 0, "timed_out", start
    while now <= last:
        checks, at = checks + 1, now.strftime("%H:%M")
        if look()["state"] == "ready":
            state = "ready"
            break
        now += timedelta(minutes=minutes)
    return {"state": state, "checks": checks, "first": start, "last": at}


def estimate() -> dict[str, float]:
    """Assumed: 40 waits of 3 hours, a check every 5 minutes, 2 seconds a check."""
    waits, hours = 40, 3
    checks = hours * 60 // 5
    return {
        "poke_slot_hours": float(waits * hours),
        "checking_slot_hours": round(waits * checks * 2 / 3600, 1),
    }
