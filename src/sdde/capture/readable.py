"""Readable copies of what an Iceberg step left on disk, with the machine prefix removed.

The raw files under warehouse/ are not touched. Apache Spark runs sql/verify/ over the data files
of the table's current snapshot.
"""

# pyarrow ships no type stubs, so everything reached through it is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false

import json
import platform
import re
import sqlite3
from contextlib import closing
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from importlib.metadata import version
from pathlib import Path
from typing import Any
from urllib.parse import quote

from pyiceberg.manifest import ManifestEntry, ManifestFile
from pyiceberg.table import Table

from sdde.capture import spark

SQL = Path(__file__).resolve().parents[3] / "sql" / "verify"
# Spark column types for the source snapshots and extracts, in file order.
CSV_TYPES = {
    "order_id": "string",
    "customer_id": "string",
    "sku": "string",
    "quantity": "int",
    "unit_price": "decimal(10,2)",
    "amount": "decimal(10,2)",
    "currency": "string",
    "status": "string",
    "placed_at": "timestamp",
    "updated_at": "timestamp",
}
# The target holds the source columns, the two the load stamps and whether the order counts.
TARGET_TYPES = {
    **CSV_TYPES,
    "_load_id": "string",
    "_extracted_at": "timestamp",
    "counted": "boolean",
}


def _plain(value: Any) -> Any:
    if isinstance(value, datetime):
        return value.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    if isinstance(value, date | Decimal):
        return str(value)
    raise TypeError(f"{type(value).__name__} is not captured")


def files_under(directory: Path) -> set[str]:
    warehouse = directory.resolve().parent
    return {
        f"warehouse/{path.resolve().relative_to(warehouse).as_posix()}"
        for path in directory.rglob("*")
        if path.is_file()
    }


def _entries(table: Table, manifest: ManifestFile) -> list[ManifestEntry]:
    return manifest.fetch_manifest_entry(table.io, discard_deleted=False)


def referenced_files(table: Table) -> set[str]:
    """Manifest lists, manifests and live data files reachable from any snapshot."""
    warehouse = Path(table.location()).resolve().parents[2]
    found: set[str] = set()
    for snapshot in table.metadata.snapshots:
        found.add(snapshot.manifest_list)
        for manifest in snapshot.manifests(table.io):
            found.add(manifest.manifest_path)
            found |= {
                entry.data_file.file_path
                for entry in manifest.fetch_manifest_entry(table.io, discard_deleted=True)
            }
    return {f"warehouse/{Path(p).resolve().relative_to(warehouse).as_posix()}" for p in found}


class Writer:
    """Writes JSON and logs, replacing the warehouse's absolute path with `warehouse/`."""

    def __init__(self, warehouse: Path) -> None:
        self.written = 0
        # Any separator (also JSON-doubled), an optional file: scheme, plain or %-encoded names.
        parts = re.split(r"[\\/]+", str(warehouse))
        body = r"[\\/]+".join(
            f"(?:{re.escape(p)}|{re.escape(quote(p, safe=':'))}|{re.escape(quote(p, safe=':()'))})"
            for p in parts
        )
        self._prefix = re.compile(rf"(?:file:/*)?{body}(?:[\\/]+|(?![\w.-]))", re.IGNORECASE)

    def text(self, path: Path, text: str) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(self._prefix.sub("warehouse/", text).encode("utf-8"))
        self.written += 1

    def json(self, path: Path, value: object) -> None:
        # Dumped then parsed so the prefix is replaced in unescaped strings, not in JSON text.
        parsed = json.loads(json.dumps(value, default=_plain))
        self.text(path, json.dumps(self._clean(parsed), indent=2, ensure_ascii=False) + "\n")

    def _clean(self, value: Any) -> Any:
        if isinstance(value, str):
            return self._prefix.sub("warehouse/", value)
        if isinstance(value, list):
            return [self._clean(item) for item in value]  # pyright: ignore[reportUnknownVariableType]
        if isinstance(value, dict):
            return {
                self._clean(k): self._clean(v)
                for k, v in value.items()  # pyright: ignore[reportUnknownVariableType]
            }
        return value

    def step(
        self, folder: Path, table: Table, data: Path, summary: dict[str, Any], log: str
    ) -> None:
        metadata = Path(table.metadata_location).read_text(encoding="utf-8")
        self.json(folder / "metadata.json", json.loads(metadata))
        lists: list[dict[str, Any]] = []
        files: dict[str, list[dict[str, Any]]] = {}
        manifests: dict[str, dict[str, Any]] = {}
        for snapshot in table.metadata.snapshots:
            members: list[dict[str, Any]] = []
            live: list[dict[str, Any]] = []
            for manifest in snapshot.manifests(table.io):
                members.append(_manifest_row(manifest))
                entries = [_entry_row(e) for e in _entries(table, manifest)]
                name = Path(manifest.manifest_path).stem
                manifests[name] = {"manifest_path": manifest.manifest_path, "entries": entries}
                live += [
                    {
                        "path": e["file_path"],
                        "records": e["record_count"],
                        "bytes": e["file_size_in_bytes"],
                        "partition": e["partition"],
                    }
                    for e in entries
                    if e["status"] != "DELETED"
                ]
            lists.append(
                {
                    "snapshot_id": snapshot.snapshot_id,
                    "parent_snapshot_id": snapshot.parent_snapshot_id,
                    "manifest_list": snapshot.manifest_list,
                    "manifests": members,
                }
            )
            files[str(snapshot.snapshot_id)] = sorted(live, key=lambda f: f["path"])
        self.json(folder / "manifest-list.json", lists)
        for name, content in manifests.items():
            self.json(folder / "manifests" / f"{name}.json", content)
        self.json(folder / "files.json", files)
        self.json(folder / "catalog.json", _catalog_rows(data / "catalog.db"))
        tree = [
            {"path": name, "bytes": (data.parent / name.removeprefix("warehouse/")).stat().st_size}
            for name in sorted(files_under(data))
        ]
        self.json(folder / "tree.json", tree)
        self.json(folder / "step.json", summary)
        self.text(folder / "run.out", log)

    def root_files(self, captures: Path, spark_version: str) -> None:
        packages = ("pyiceberg", "pyiceberg-core", "pyarrow")
        versions = {name: version(name) for name in packages}
        versions = {"python": platform.python_version(), **versions, "spark": spark_version}
        self.json(captures / "versions.json", versions)
        self.json(
            captures / "normalise.json",
            {
                "rewritten": "readable copies under iceberg/ only; files in warehouse/ are raw",
                "from": "<absolute path of the warehouse directory on the capture machine>",
                "to": "warehouse/",
            },
        )


def _manifest_row(manifest: ManifestFile) -> dict[str, Any]:
    return {
        "manifest_path": manifest.manifest_path,
        "manifest_length": manifest.manifest_length,
        "partition_spec_id": manifest.partition_spec_id,
        "content": manifest.content.name,
        "sequence_number": manifest.sequence_number,
        "added_snapshot_id": manifest.added_snapshot_id,
        "added_files_count": manifest.added_files_count,
        "existing_files_count": manifest.existing_files_count,
        "deleted_files_count": manifest.deleted_files_count,
        "added_rows_count": manifest.added_rows_count,
        "existing_rows_count": manifest.existing_rows_count,
        "deleted_rows_count": manifest.deleted_rows_count,
    }


def _entry_row(entry: ManifestEntry) -> dict[str, Any]:
    data_file = entry.data_file
    return {
        "status": entry.status.name,
        "snapshot_id": entry.snapshot_id,
        "sequence_number": entry.sequence_number,
        "file_path": data_file.file_path,
        "file_format": data_file.file_format.name,
        # day(placed_at) is stored as days since 1970-01-01.
        "partition": {"placed_at_day": date(1970, 1, 1) + timedelta(days=data_file.partition[0])},
        "record_count": data_file.record_count,
        "file_size_in_bytes": data_file.file_size_in_bytes,
    }


def _catalog_rows(database: Path) -> list[dict[str, Any]]:
    with closing(sqlite3.connect(database)) as connection:
        connection.row_factory = sqlite3.Row
        # The whole pointer table is the artifact, so every column is wanted.
        return [dict(row) for row in connection.execute("select * from iceberg_tables")]


def _verify_job(
    folder: Path, source: Path | None, extract: Path | None, queries: dict[str, str]
) -> spark.Job:
    current = json.loads((folder / "metadata.json").read_text("utf-8")).get("current-snapshot-id")
    listed = json.loads((folder / "files.json").read_text("utf-8"))
    live = [] if current in (None, -1) else listed[str(current)]
    # folder is <out>/iceberg/<variant>/<step>; a listed path starts at <out>.
    files = [folder.parents[2] / entry["path"] for entry in live]
    tables: dict[str, Any] = {"target": {"parquet": files, "columns": TARGET_TYPES}}
    for name, path in (("source", source), ("extract", extract)):
        empty: dict[str, Any] = {"parquet": [], "columns": CSV_TYPES}
        tables[name] = empty if path is None else {"csv": path, "columns": CSV_TYPES}
    return {"tables": tables, "queries": queries}


def verify(
    writer: Writer, captures: Path, sources: dict[str, Path], extracts: dict[str, Path]
) -> str:
    """Write each step's verify.json: sql/verify/ run by Spark over `target`, `source`, `extract`.

    Reads only what the step folders list, so it also re-runs over a saved capture. All steps go
    to one Spark session. Returns the Spark version.
    """
    queries = {path.stem: path.read_text("utf-8") for path in sorted(SQL.glob("*.sql"))}
    if not queries:
        raise FileNotFoundError(f"no verify queries in {SQL}")
    folders = sorted(captures.glob("*/step_*"))
    jobs: list[spark.Job] = []
    loaded: dict[Path, str] = {}  # variant folder -> the last load it has run
    for folder in folders:
        load_id = json.loads((folder / "step.json").read_text("utf-8"))["load_id"]
        if load_id:
            loaded[folder.parent] = load_id
        last = loaded.get(folder.parent)
        source = sources[last] if last else None
        jobs.append(_verify_job(folder, source, extracts[load_id] if load_id else None, queries))
    spark_version, results = spark.run(jobs)
    for folder, found in zip(folders, results, strict=True):
        writer.json(folder / "verify.json", {n: spark.records(found[n]) for n in queries})
    return spark_version
