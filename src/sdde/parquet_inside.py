"""A1 Parquet inside: write 600 seeded rides with PyArrow and read back what the footer says.

Shows row-group selection by PyArrow and chunk sizes from the footer; not bytes read from storage,
not speed.
"""

# pyarrow and deltalake ship partial type stubs, so much reached through them is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false
# pyright: reportUnknownParameterType=false, reportUnknownLambdaType=false

import contextlib
import io
import random
import tempfile
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.parquet as pq

DAY4 = date(2026, 3, 4)
ZONES = ("north", "south", "east", "west", "central")
GUARDS = ("unsorted",)  # mutation: the "day order" file is written from the shuffled rows

# the same three questions twice: as an Arrow expression and as plain Python on the original rows
FILTERS: dict[str, Any] = {
    "day": (pc.field("day") == DAY4, lambda r: r["day"] == DAY4),
    "zone": (pc.field("zone") == "north", lambda r: r["zone"] == "north"),
    "high_fare": (pc.field("fare_cents") > 99999, lambda r: r["fare_cents"] > 99999),
}

PRINTED = """pq.write_table(table, path, row_group_size=100)
meta = pq.ParquetFile(path).metadata
for i in range(meta.num_row_groups):
    group = meta.row_group(i)
    day, fare = group.column(1), group.column(3)
    print(i + 1, day.statistics.min, day.statistics.max, fare.total_compressed_size)
"""


def rides() -> list[dict[str, Any]]:
    rng = random.Random(7)
    return [
        {
            "ride_id": n,
            "day": date(2026, 3, 1) + timedelta(days=(n - 1) // 100),
            "zone": ZONES[(n - 1) % 5],
            "fare_cents": rng.randrange(150, 2401),
            "note": "refund" if n % 10 == 0 else None,
        }
        for n in range(1, 601)
    ]


def _plain(value: Any) -> Any:
    return value.isoformat() if isinstance(value, date) else value


def _footer_length(data: bytes) -> int:
    return int.from_bytes(data[-8:-4], "little")


def _chunks(path: Path) -> dict[str, Any]:
    data = path.read_bytes()
    meta = pq.ParquetFile(path).metadata
    groups = []
    for i in range(meta.num_row_groups):
        group = meta.row_group(i)
        columns = []
        for j in range(group.num_columns):
            c = group.column(j)
            s = c.statistics
            columns.append(
                {
                    "name": c.path_in_schema,
                    "data_page_offset": c.data_page_offset,
                    "dictionary_page_offset": c.dictionary_page_offset,
                    "compressed_bytes": c.total_compressed_size,
                    "uncompressed_bytes": c.total_uncompressed_size,
                    "encodings": list(c.encodings),
                    "min": _plain(s.min),
                    "max": _plain(s.max),
                    "null_count": s.null_count,
                }
            )
        groups.append({"rows": group.num_rows, "columns": columns})
    return {
        "file_bytes": len(data),
        "magic_start": data[:4].decode(),
        "magic_end": data[-4:].decode(),
        "footer_length": _footer_length(data),
        "serialized_size": meta.serialized_size,
        "created_by": meta.created_by,
        "groups": groups,
    }


def _day_ranges(path: Path) -> list[list[str] | None]:
    meta = pq.ParquetFile(path).metadata
    stats = [meta.row_group(i).column(1).statistics for i in range(meta.num_row_groups)]
    return [None if s is None else [_plain(s.min), _plain(s.max)] for s in stats]


def _selected(path: Path, expr: Any) -> list[int]:
    return sorted(
        group.id
        for fragment in ds.dataset(path, format="parquet").get_fragments()
        for part in fragment.split_by_row_group(filter=expr)
        for group in part.row_groups
    )


def _printed(table: pa.Table, path: Path) -> dict[str, str]:
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        exec(PRINTED, {"pq": pq, "table": table, "path": path})  # the page's code card, as written
    return {"code": PRINTED, "output": out.getvalue()}


def capture(guard: str = "") -> dict[str, Any]:
    rows = rides()
    mixed = rows.copy()
    random.Random(11).shuffle(mixed)
    table, shuffled = pa.Table.from_pylist(rows), pa.Table.from_pylist(mixed)
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        files = {name: root / f"{name}.parquet" for name in ("day_order", "shuffled", "no_stats")}
        base = shuffled if guard == "unsorted" else table
        pq.write_table(base, files["day_order"], row_group_size=100)
        pq.write_table(shuffled, files["shuffled"], row_group_size=100)
        pq.write_table(base, files["no_stats"], row_group_size=100, write_statistics=False)

        codecs = {}
        for codec in ("none", "snappy", "gzip", "zstd"):
            path = root / f"codec-{codec}.parquet"
            pq.write_table(table, path, row_group_size=100, compression=codec)
            codecs[codec] = {
                "file_bytes": path.stat().st_size,
                "read_back_equal": pq.read_table(path).equals(table),
            }

        groups = {}
        for size in (10, 100, 600):
            path = root / f"groups-{size}.parquet"
            pq.write_table(table, path, row_group_size=size)
            groups[str(size)] = {
                "row_groups": pq.ParquetFile(path).metadata.num_row_groups,
                "file_bytes": path.stat().st_size,
                "footer_bytes": _footer_length(path.read_bytes()),
            }

        whole = files["day_order"].read_bytes()
        broken = []
        for cut, data in (("last byte", whole[:-1]), ("second half", whole[: len(whole) // 2])):
            try:
                pq.ParquetFile(pa.BufferReader(data))
                broken.append({"cut": cut, "error": None, "message": None})
            except pa.ArrowException as exc:
                broken.append({"cut": cut, "error": type(exc).__name__, "message": str(exc)})

        return {
            "pyarrow": pa.__version__,
            "fixture": {"rides": len(rows), "days": 6, "row_group_size": 100},
            "chunks": _chunks(files["day_order"]),
            "codecs": codecs,
            "day_ranges": {name: _day_ranges(path) for name, path in files.items()},
            "prune": {
                name: {f: _selected(path, expr) for f, (expr, _) in FILTERS.items()}
                for name, path in files.items()
            },
            "expected_ids": {
                f: sorted(r["ride_id"] for r in rows if keep(r)) for f, (_, keep) in FILTERS.items()
            },
            "answers": {
                name: {
                    f: sorted(pq.read_table(path, filters=expr)["ride_id"].to_pylist())
                    for f, (expr, _) in FILTERS.items()
                }
                for name, path in files.items()
            },
            "groups": groups,
            "broken": broken,
            "printed": _printed(table, root / "printed.parquet"),
        }
