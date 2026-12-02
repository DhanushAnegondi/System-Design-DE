"""P26 sorting and metadata pruning: the cases of content/claims/p26.md on PyIceberg and pyarrow.

`write_sorted`, `files_opened` and `resort` are the page's code cards: printed as they stand and run
as they stand. `drop` swaps one of them for a copy with one guard removed (a mutation run).
"""

# pyarrow ships no type stubs, so everything reached through it is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false
# pyright: reportUnknownParameterType=false

import hashlib
import inspect
import tempfile
from collections.abc import Callable
from datetime import date
from importlib.metadata import version
from pathlib import Path
from typing import Any
from unittest import mock

import pyarrow as pa
import pyarrow.dataset as ds
import pyarrow.parquet as pq
from pyiceberg.catalog import Catalog
from pyiceberg.conversions import from_bytes
from pyiceberg.exceptions import CommitFailedException, ValidationException
from pyiceberg.expressions import AlwaysTrue, And, EqualTo
from pyiceberg.table import Table, Transaction
from pyiceberg.table.sorting import SortField, SortOrder
from pyiceberg.transforms import IdentityTransform

from sdde.capture.iceberg import open_catalog
from sdde.partitions import SCHEMA, rides


def write_sorted(table: Table, rides: pa.Table, order: list[str]) -> None:
    """Sort first, then write 50 rides to a file, all in one commit."""
    rides = rides.sort_by([(column, "ascending") for column in [*order, "ride_id"]])
    with table.transaction() as tx:
        for start in range(0, rides.num_rows, 50):
            tx.append(rides.slice(start, 50))


def files_opened(table: Table, row_filter: Any = "true") -> list[dict[str, Any]]:
    """The files a scan with this filter would open, with the bounds the table keeps for each."""
    files = []
    for task in table.scan(row_filter=row_filter).plan_files():
        low, high = task.file.lower_bounds or {}, task.file.upper_bounds or {}
        bounds = {
            f.name: (
                from_bytes(f.field_type, low[f.field_id]),
                from_bytes(f.field_type, high[f.field_id]),
            )
            for f in table.schema().fields
            if f.field_id in low and f.field_id in high
        }
        files.append(
            {"path": task.file.file_path, "rows": task.file.record_count, "bounds": bounds}
        )
    return files


def resort(table: Table, order: list[str]) -> None:
    """Pass a freshly loaded table: if it changes after that load, the commit is refused."""
    rides = table.scan().to_arrow()
    rides = rides.sort_by([(column, "ascending") for column in [*order, "ride_id"]])
    with table.transaction() as tx:
        tx.delete(AlwaysTrue())
        for start in range(0, rides.num_rows, 50):
            tx.append(rides.slice(start, 50))


CARDS = (write_sorted, files_opened, resort)
# printed above each card so a copied card runs; tests/test_patterns_p26.py execs them as printed
CARD_IMPORTS = {
    "write_sorted": "import pyarrow as pa\nfrom pyiceberg.table import Table\n",
    "files_opened": (
        "from typing import Any\n"
        "from pyiceberg.conversions import from_bytes\n"
        "from pyiceberg.table import Table\n"
    ),
    "resort": "from pyiceberg.expressions import AlwaysTrue\nfrom pyiceberg.table import Table\n",
}
# a job that loads the table again between reading and committing
RELOAD = ("with table.transaction() as tx:", "with table.refresh().transaction() as tx:")
# guard -> (function, text to replace, replacement)
MUTATIONS = {
    "one_load": (resort, *RELOAD),
    "one_transaction": (resort, "tx.delete(AlwaysTrue())", "table.delete(AlwaysTrue())"),
    "sort_before_write": (write_sorted, '[*order, "ride_id"]', '["ride_id"]'),
}
GUARDS = tuple(MUTATIONS)

DAY1 = date(2026, 3, 1)
FILTERS: dict[str, Any] = {
    "day": EqualTo("ride_day", DAY1.isoformat()),  # pyright: ignore[reportCallIssue]
    "r007": EqualTo("rider_id", "r007"),  # pyright: ignore[reportCallIssue]
    "r009": EqualTo("rider_id", "r009"),  # pyright: ignore[reportCallIssue]
    "both": And(EqualTo("ride_day", DAY1.isoformat()), EqualTo("rider_id", "r007")),  # pyright: ignore[reportCallIssue]
    "fare": EqualTo("fare", 12.0),  # pyright: ignore[reportCallIssue]
    "r007m": EqualTo("rider_id", "r007m"),  # pyright: ignore[reportCallIssue]  # in a range, on no ride
    "day4": EqualTo("ride_day", "2026-03-04"),  # pyright: ignore[reportCallIssue]
}
LAYOUTS = {"arrival": [], "rider": ["rider_id"], "day_rider": ["ride_day", "rider_id"]}
NONE = {"write.metadata.metrics.default": "none"}
FULL = {"write.metadata.metrics.default": "full"}


def variant(function: Callable[..., Any], old: str, new: str) -> Callable[..., Any]:
    text = inspect.getsource(function)
    assert text.count(old) == 1, old
    namespace = dict(globals())
    exec(text.replace(old, new), namespace)
    return namespace[function.__name__]


class Crash(Exception):
    pass


class P26:
    def __init__(self, catalog: Catalog, directory: Path, drop: str = "") -> None:
        assert drop in ("", *GUARDS)
        self.catalog, self.directory, self.number = catalog, directory, 0
        self.write, self.resort = write_sorted, resort
        if drop:
            function, old, new = MUTATIONS[drop]
            changed = variant(function, old, new)
            if function is resort:
                self.resort = changed
            else:
                self.write = changed

    # --- helpers ---------------------------------------------------------------------------------

    def create(self, **kwargs: Any) -> str:
        self.number += 1
        name = f"p26.t{self.number}"
        self.catalog.create_table(name, SCHEMA, **kwargs)
        return name

    def load(self, name: str) -> Table:
        return self.catalog.load_table(name)

    def table(self, order: list[str], rows: pa.Table | None = None, **kwargs: Any) -> str:
        name = self.create(**kwargs)
        self.write(self.load(name), rides("x") if rows is None else rows, order)
        return name

    def plan(self, name: str, order: list[str]) -> dict[str, Any]:
        """Every file's bounds, listed in the write's sort order, and what each filter opens."""
        table = self.load(name)
        every = {f["path"]: f for f in files_opened(table)}
        first = {
            p: min(
                tuple(row[c] for c in [*order, "ride_id"]) for row in pq.read_table(p).to_pylist()
            )
            for p in every
        }
        paths = sorted(first, key=first.__getitem__)
        files = [
            {
                "rows": every[p]["rows"],
                "bounds": {
                    c: [day(v) if c == "ride_day" else v for v in every[p]["bounds"][c]]
                    for c in ("ride_id", "ride_day", "rider_id", "fare")
                    if c in every[p]["bounds"]
                },
            }
            for p in paths
        ]
        filters: dict[str, Any] = {}
        for label, row_filter in FILTERS.items():
            found = files_opened(table, row_filter)
            rows = table.scan(row_filter=row_filter).to_arrow()
            filters[label] = {
                "opened": sorted(paths.index(f["path"]) for f in found),
                "opened_rows": sum(f["rows"] for f in found),
                "returned": rows.num_rows,
                "ids": sorted(rows.column("ride_id").to_pylist()),
            }
        return {"files": files, "filters": filters}

    def state(self, table: Table) -> dict[str, Any]:
        rows = table.scan().to_arrow()
        ids = sorted(rows.column("ride_id").to_pylist())
        return {
            "files": len(files_opened(table)),
            "rows": rows.num_rows,
            "late": "late" in ids,
            "ids_sha256": hashlib.sha256(",".join(ids).encode()).hexdigest(),
        }

    def now(self, name: str) -> dict[str, Any]:
        return self.state(self.load(name))

    def r007_files(self, name: str) -> int:
        return len(files_opened(self.load(name), FILTERS["r007"]))

    @staticmethod
    def outcome(job: Callable[[], Any]) -> str:
        try:
            job()
        except (ValidationException, CommitFailedException) as exc:
            return type(exc).__name__
        except Crash:
            return "crashed"
        return "committed"

    def late_ride(self, name: str) -> None:
        self.load(name).append(
            rides("x").slice(6, 1).set_column(0, "ride_id", pa.array(["late"], pa.string()))
        )

    # --- planning cases --------------------------------------------------------------------------

    def layouts(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for label, order in LAYOUTS.items():
            out[label] = self.plan(self.table(order), order)
        return out

    def metrics_none(self) -> dict[str, Any]:
        name = self.table(LAYOUTS["day_rider"], properties=NONE)
        order = LAYOUTS["day_rider"]
        out = {"written": self.plan(name, order)}
        with self.load(name).transaction() as tx:
            tx.set_properties(FULL)
        out["set_to_full"] = self.plan(name, order)
        self.resort(self.load(name), order)
        out["rewritten"] = self.plan(name, order)
        return out

    def long_prefix(self) -> dict[str, Any]:
        ids = [f"bike-share-ride-2026-{n:06d}" for n in range(300)]
        rows = rides("x").set_column(0, "ride_id", pa.array(ids, pa.string()))
        one = EqualTo("ride_id", ids[57])  # pyright: ignore[reportCallIssue]
        out: dict[str, Any] = {}
        for label, properties in (("default", {}), ("full", FULL)):
            table = self.load(self.table([], rows, properties=properties))
            every = [f["bounds"]["ride_id"] for f in files_opened(table)]
            out[label] = {
                "lower": sorted(low for low, _ in every),
                "upper": sorted(high for _, high in every),
                "opened": len(files_opened(table, one)),
                "returned": table.scan(row_filter=one).to_arrow().num_rows,
            }
        return out

    def declared_order(self) -> dict[str, Any]:
        order = SortOrder(SortField(source_id=3, transform=IdentityTransform()))
        name = self.create(sort_order=order)
        given = rides("x").sort_by([("ride_id", "descending")])
        self.load(name).append(given)
        table = self.load(name)
        files = files_opened(table)
        stored = pq.read_table(files[0]["path"]).column("rider_id").to_pylist()
        return {
            "declared": [
                table.schema().find_column_name(f.source_id) for f in table.sort_order().fields
            ],
            "files": len(files),
            "stored_first": stored[:3],
            "stored_as_given": stored == given.column("rider_id").to_pylist(),
            "sorted_by_rider": stored == sorted(stored),
        }

    def appends(self) -> dict[str, Any]:
        name = self.table(LAYOUTS["rider"])
        count = lambda: [self.r007_files(name), len(files_opened(self.load(name)))]  # noqa: E731
        before = count()
        new = rides("y").slice(0, 100)
        new = new.set_column(1, "ride_day", pa.array([date(2026, 3, 4)] * 100, pa.date32()))
        for start in (0, 50):
            self.load(name).append(new.slice(start, 50))
        return {"before": before, "after": count()}

    def one_file(self) -> dict[str, Any]:
        name = self.table([])
        self.load(name).overwrite(rides("x").sort_by([("rider_id", "ascending")]))
        return self.plan(name, [])

    def row_groups(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        cases = [(n, o, True) for n, o in LAYOUTS.items()]
        cases.append(("no_statistics", LAYOUTS["day_rider"], False))
        for label, order, statistics in cases:
            path = self.directory / f"{label}.parquet"
            rows = rides("x").sort_by([(c, "ascending") for c in [*order, "ride_id"]])
            pq.write_table(rows, path, row_group_size=50, write_statistics=statistics)
            fragment = next(iter(ds.dataset(path, format="parquet").get_fragments()))
            out[label] = {
                "total": len(fragment.split_by_row_group()),
                "r007": len(fragment.split_by_row_group(ds.field("rider_id") == "r007")),
                "day": len(fragment.split_by_row_group(ds.field("ride_day") == DAY1)),
            }
        return out

    # --- the rewrite ------------------------------------------------------------------------------

    def refused_after(self, other: str) -> dict[str, Any]:
        """The job loads, another writer commits, the job reads from its load and commits."""
        name = self.table([])
        job = self.load(name)
        if other == "append":
            self.late_ride(name)
        else:
            gone = ["x006"] if other == "delete_one" else [f"x{n:03d}" for n in range(50)]
            self.load(name).delete(f"ride_id in ({', '.join(repr(i) for i in gone)})")
        after_other = self.now(name)
        result = self.outcome(lambda: self.resort(job, LAYOUTS["rider"]))
        return {"job": result, "after_other": after_other, "after_job": self.now(name)}

    def during(self, job: Callable[[], Any], at: Callable[[], None]) -> str:
        """Run `job`, calling `at` just before its third append inside the transaction."""
        real, calls = Transaction.append, []

        def append(tx: Transaction, *args: Any, **kwargs: Any) -> None:
            calls.append(1)
            if len(calls) == 3:
                at()
            real(tx, *args, **kwargs)

        with mock.patch.object(Transaction, "append", append):
            return self.outcome(job)

    def quiet(self) -> dict[str, Any]:
        name = self.table([])
        old, job, seen = self.load(name), self.load(name), {}
        before = self.state(old)
        result = self.during(
            lambda: self.resort(job, LAYOUTS["rider"]),
            lambda: seen.update(self.now(name)),
        )
        return {
            "job": result,
            "before": before,
            "reader_during": seen,
            "reader_loaded_before": self.state(old),
            "after": self.now(name),
            "r007_files": self.r007_files(name),
        }

    def two_jobs(self) -> dict[str, Any]:
        name = self.table([])
        first, second = self.load(name), self.load(name)
        return {
            "first": self.outcome(lambda: self.resort(first, LAYOUTS["rider"])),
            "second": self.outcome(lambda: self.resort(second, LAYOUTS["day_rider"])),
            "after": self.now(name),
            "r007_files": self.r007_files(name),
        }

    def crash(self) -> dict[str, Any]:
        name = self.table([])
        before = self.now(name)

        def stop() -> None:
            raise Crash

        result = self.during(lambda: self.resort(self.load(name), LAYOUTS["rider"]), stop)
        return {"job": result, "before": before, "after": self.now(name)}

    def rerun(self) -> dict[str, Any]:
        name = self.table([])
        job = self.load(name)
        self.late_ride(name)
        return {
            "first": self.outcome(lambda: self.resort(job, LAYOUTS["rider"])),
            "second": self.outcome(lambda: self.resort(self.load(name), LAYOUTS["rider"])),
            "after": self.now(name),
        }

    def empty(self) -> dict[str, Any]:
        name = self.create()
        result = self.outcome(lambda: self.resort(self.load(name), LAYOUTS["rider"]))
        return {"job": result, "after": self.now(name)}

    def reload_before_commit(self) -> dict[str, Any]:
        wrong = variant(resort, *RELOAD)
        name = self.table([])
        job = self.load(name)
        self.late_ride(name)
        after_other = self.now(name)
        result = self.outcome(lambda: wrong(job, LAYOUTS["rider"]))
        return {"job": result, "after_other": after_other, "after_job": self.now(name)}

    def capture(self) -> dict[str, Any]:
        self.catalog.create_namespace_if_not_exists("p26")
        seed = rides("x")
        return {
            "pyiceberg": version("pyiceberg"),
            "pyarrow": version("pyarrow"),
            "fixture": {
                "rides": seed.num_rows,
                "days": len(set(seed.column("ride_day").to_pylist())),
                "riders": len(set(seed.column("rider_id").to_pylist())),
                "files": len(files_opened(self.load(self.table([])))),
            },
            "layouts": self.layouts(),
            "metrics_none": self.metrics_none(),
            "long_prefix": self.long_prefix(),
            "declared_order": self.declared_order(),
            "appends": self.appends(),
            "one_file": self.one_file(),
            "row_groups": self.row_groups(),
            "rewrite": {
                **{o: self.refused_after(o) for o in ("append", "delete_one", "delete_file")},
                "quiet": self.quiet(),
                "two_jobs": self.two_jobs(),
                "crash": self.crash(),
                "rerun": self.rerun(),
                "empty": self.empty(),
            },
            "reload_before_commit": self.reload_before_commit(),
            "cards": {
                f.__name__: f"{CARD_IMPORTS[f.__name__]}\n{inspect.getsource(f)}" for f in CARDS
            },
        }


def day(value: int) -> str:
    """Iceberg keeps a date bound as days since 1970-01-01."""
    return date.fromordinal(date(1970, 1, 1).toordinal() + value).isoformat()


def capture(drop: str = "") -> dict[str, Any]:
    with tempfile.TemporaryDirectory() as directory, open_catalog(Path(directory)) as catalog:
        return P26(catalog, Path(directory), drop).capture()
