"""Write the site's data folder (make site-data): ledger/2026-11-25/draft-contract.md section 2."""

# pyarrow ships no type stubs.
# pyright: reportMissingTypeStubs=false, reportUnknownMemberType=false
# pyright: reportUnknownVariableType=false, reportUnknownArgumentType=false

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any, cast

import pyarrow.parquet as pq
import yaml

from sdde.arch.validate import validate_architecture
from sdde.trace.build import BuildError, trace_value

ROOT = Path(__file__).resolve().parents[1]
MAX_SAFE = 2**53 - 1  # larger integers lose digits in JSON.parse
PREVIEW_ROWS = 8
KINDS = ("concept", "question", "walkthrough", "troubleshooting")
STATUSES = ("planned", "draft", "fact-checked", "design-reviewed", "approved")
# The values site/src/content/registry.ts types; the JSON it imports is not type-checked.
ENUMS = {
    "tool": ("iceberg", "delta", "postgres", "kafka"),
    "register": ("explainer",),
    "evidence": ("captured", "docs"),
}
PAGE_FIELDS = (
    "title summary tool register dataset traces cards components versions evidence listing"
)
QUESTION_FIELDS = "prompt_type pattern format minutes architecture"


def _load(path: Path) -> Any:
    return json.loads(path.read_text("utf-8"))


def _dump(value: Any) -> bytes:
    return (json.dumps(value, indent=2, ensure_ascii=False) + "\n").encode("utf-8")


def _exact(value: Any) -> Any:
    """The same JSON value with every unsafe integer written as a string."""
    if isinstance(value, dict):
        return {k: _exact(v) for k, v in cast("dict[str, Any]", value).items()}
    if isinstance(value, list):
        return [_exact(v) for v in cast("list[Any]", value)]
    return str(value) if isinstance(value, int) and value > MAX_SAFE else value


def _cards() -> list[dict[str, Any]]:
    cards: list[dict[str, Any]] = []
    for path in sorted((ROOT / "content" / "sources").glob("*/*.md")):
        front = re.match(r"---\n(.*?)\n---\n", path.read_text("utf-8"), re.S)
        if not front:
            raise BuildError(f"{path.name}: no front matter")
        card = yaml.safe_load(front[1])
        for key in ("fetched", "checked"):  # YAML reads them as dates
            if key in card:
                card[key] = str(card[key])
        card.pop("short", None)  # for check_cards.py only
        cards.append(card)
    return cards


def curriculum(root: Path) -> list[dict[str, Any]]:
    """The topic rows of content/curriculum.yaml, in file order."""
    path = root / "content" / "curriculum.yaml"
    data = yaml.safe_load(path.read_text("utf-8"))
    topics = cast("list[dict[str, Any]]", data["topics"])
    tracks = tuple(s["id"] for s in data["sections"])
    for key in ("id", "slug"):
        values = [t[key] for t in topics]
        if repeated := sorted({v for v in values if values.count(v) > 1}):
            raise BuildError(f"{path.name}: duplicate {key} {', '.join(repeated)}")
    for topic in topics:
        for key, allowed in (("type", KINDS), ("status", STATUSES), ("track", tracks)):
            if topic[key] not in allowed:
                raise BuildError(f"{path.name}: {topic['id']}: {key} {topic[key]!r}")
    return topics


def _site_curriculum() -> dict[str, Any]:
    """content/curriculum.yaml without its internal `book` column."""
    data = yaml.safe_load((ROOT / "content" / "curriculum.yaml").read_text("utf-8"))
    for topic in data["topics"]:
        topic.pop("book", None)
    return data


def registry(root: Path) -> list[dict[str, Any]]:
    """content/registry/<slug>.yaml as the site's page entries, in curriculum order.

    kind, slug and status come from the curriculum, so a page worker edits only its own file.
    """
    topics = {t["slug"]: t for t in curriculum(root)}
    pages: dict[str, dict[str, Any]] = {}
    for path in sorted((root / "content" / "registry").glob("*.yaml")):
        topic = topics.get(path.stem)
        if not topic:
            raise BuildError(f"{path.name}: slug is not in the curriculum")
        entry = cast("dict[str, Any]", yaml.safe_load(path.read_text("utf-8")))
        wanted = PAGE_FIELDS + (f" {QUESTION_FIELDS}" if topic["type"] == "question" else "")
        if missing := [f for f in wanted.split() if entry.get(f) in (None, "")]:
            raise BuildError(f"{path.name}: missing {', '.join(missing)}")
        for field, allowed in ENUMS.items():
            if entry[field] not in allowed:
                raise BuildError(f"{path.name}: {field} {entry[field]!r}")
        if not all(isinstance(v, str) for v in entry["versions"].values()):
            raise BuildError(f"{path.name}: versions must be quoted strings")
        status = "draft" if topic["status"] == "planned" else topic["status"]
        pages[path.stem] = {"kind": topic["type"], "slug": path.stem, **entry, "status": status}
        pages[path.stem]["track"] = topic["track"]  # for TrackNav
    return [pages[slug] for slug in topics if slug in pages]


def _rows(parquet: Path) -> dict[str, Any]:
    table = pq.ParquetFile(parquet).read()
    rows = [
        {str(k): trace_value(v) for k, v in record.items()}
        for record in table.slice(0, PREVIEW_ROWS).to_pylist()
    ]
    return {"columns": table.column_names, "rows": rows, "total": table.num_rows}


def _after(path: Path, mark: str) -> str:
    return path.read_text("utf-8").split(mark)[1]


def collect(data: Path) -> dict[str, bytes]:
    """Every file of the site data folder except manifest.json, by its relative path."""
    traces = sorted((data / "captured" / "traces").glob("*.json"))
    if not traces:
        raise BuildError(f"no traces in {data / 'captured' / 'traces'}; run make traces")
    out = {
        "trace.schema.json": (ROOT / "schema" / "trace.schema.json").read_bytes(),
        "modeling/bike-share.json": (
            ROOT / "data/modeling/bike-share/captured/capture.json"
        ).read_bytes(),
        "modeling/saas.json": (ROOT / "data/modeling/saas/captured/capture.json").read_bytes(),
        "modeling/saas-sql.json": _dump(
            {
                name: (ROOT / "sql/modeling/saas" / file).read_text("utf-8")
                for name, file in (
                    ("identity", "003_identity_load.sql"),
                    ("dimension", "004_dim_account.sql"),
                )
            }
        ),
        "patterns/p09.json": (ROOT / "data/patterns/p09/captured/capture.json").read_bytes(),
        "patterns/p06.json": (ROOT / "data/patterns/p06/captured/capture.json").read_bytes(),
        # Simulated, not captured: the page labels every row.
        "modeling/scd-streams.json": (ROOT / "data/cdc/streams/simulated.json").read_bytes(),
        "patterns/p07.json": (ROOT / "data/patterns/p07/captured/capture.json").read_bytes(),
        # The one loader function P07 shows.
        "patterns/p07-loader.json": _dump(
            {"code": "def load_day(" + _after(ROOT / "src/sdde/overwrite.py", "def load_day(")}
        ),
        "patterns/p08.json": (ROOT / "data/patterns/p08/captured/capture.json").read_bytes(),
        "patterns/p05.json": (ROOT / "data/patterns/p05/captured/capture.json").read_bytes(),
        "patterns/p16.json": (ROOT / "data/patterns/p16/captured/capture.json").read_bytes(),
        "patterns/p30.json": (ROOT / "data/patterns/p30/captured/capture.json").read_bytes(),
        "patterns/p01.json": (ROOT / "data/patterns/p01/captured/capture.json").read_bytes(),
        "patterns/p02.json": (ROOT / "data/patterns/p02/captured/capture.json").read_bytes(),
        # A run of our own code on a local disk: no engine, and the page says so.
        "patterns/p03.json": (ROOT / "data/patterns/p03/captured/capture.json").read_bytes(),
        # A simulation of our breaker rules, not a run against a service: the page labels it so.
        "patterns/p04.json": (ROOT / "data/patterns/p04/captured/capture.json").read_bytes(),
        "patterns/p10.json": (ROOT / "data/patterns/p10/captured/capture.json").read_bytes(),
        "patterns/p11.json": (ROOT / "data/patterns/p11/captured/capture.json").read_bytes(),
        # A simulation of the documented join behaviour, not a run of Flink: the page labels it so.
        "patterns/p12.json": (ROOT / "data/patterns/p12/captured/capture.json").read_bytes(),
        "patterns/p13.json": (ROOT / "data/patterns/p13/captured/capture.json").read_bytes(),
        "patterns/p14.json": (ROOT / "data/patterns/p14/captured/capture.json").read_bytes(),
        "patterns/p15.json": (ROOT / "data/patterns/p15/captured/capture.json").read_bytes(),
        "patterns/p17.json": (ROOT / "data/patterns/p17/captured/capture.json").read_bytes(),
        # A simulation of our join rules, not an orchestrator run: the page labels it so.
        "patterns/p18.json": (ROOT / "data/patterns/p18/captured/capture.json").read_bytes(),
        "patterns/p19.json": (ROOT / "data/patterns/p19/captured/capture.json").read_bytes(),
        # A simulation of our concurrency rules, not a scheduler or database run: the page labels it
        # so.
        "patterns/p20.json": (ROOT / "data/patterns/p20/captured/capture.json").read_bytes(),
        "patterns/p22.json": (ROOT / "data/patterns/p22/captured/capture.json").read_bytes(),
        "patterns/p23.json": (ROOT / "data/patterns/p23/captured/capture.json").read_bytes(),
        "patterns/p25.json": (ROOT / "data/patterns/p25/captured/capture.json").read_bytes(),
        "patterns/p26.json": (ROOT / "data/patterns/p26/captured/capture.json").read_bytes(),
        "patterns/p27.json": (ROOT / "data/patterns/p27/captured/capture.json").read_bytes(),
        "patterns/p28.json": (ROOT / "data/patterns/p28/captured/capture.json").read_bytes(),
        "patterns/p29.json": (ROOT / "data/patterns/p29/captured/capture.json").read_bytes(),
        "patterns/p31.json": (ROOT / "data/patterns/p31/captured/capture.json").read_bytes(),
        # A run of our own HyperLogLog beside DuckDB's approx_count_distinct
        # (scripts/capture_p32.py).
        "patterns/p32.json": (ROOT / "data/patterns/p32/captured/capture.json").read_bytes(),
        # The functions of that run the page prints, as written.
        "patterns/p32-code.json": _dump(
            {
                "code": _after(ROOT / "src/sdde/hll.py", "# code: start\n")
                .split("# code: end")[0]
                .rstrip()
            }
        ),
        "patterns/g21.json": (ROOT / "data/patterns/g21/captured/capture.json").read_bytes(),
        "patterns/g21-code.json": _dump(
            {
                "code": _after(ROOT / "src/sdde/event_dedup.py", "# code: start\n")
                .split("# code: end")[0]
                .rstrip()
            }
        ),
        # One ClickHouse server: parts, the sparse index, merges, a rollup, ReplacingMergeTree and
        # the part limit (scripts/capture_a8.py).
        "patterns/a8.json": (ROOT / "data/patterns/a8/captured/capture.json").read_bytes(),
        # The sparse-index rule of that run the page prints, as written.
        "patterns/a8-code.json": _dump(
            {
                "code": _after(ROOT / "src/sdde/olap.py", "# code: start\n")
                .split("# code: end")[0]
                .rstrip()
            }
        ),
        # Point-in-time joins on DuckDB beside a latest-value join (scripts/capture_f6.py).
        "patterns/f6.json": (ROOT / "data/patterns/f6/captured/capture.json").read_bytes(),
        # The feature and the online store of that run, as the page prints them.
        "patterns/f6-code.json": _dump(
            {
                "code": _after(ROOT / "src/sdde/feature_store.py", "# code: start\n")
                .split("# code: end")[0]
                .rstrip()
            }
        ),
        "patterns/p33.json": (ROOT / "data/patterns/p33/captured/capture.json").read_bytes(),
        "patterns/p33-code.json": _dump(
            {
                "code": _after(ROOT / "src/sdde/stream_summaries.py", "# code: start\n")
                .split("# code: end")[0]
                .rstrip()
            }
        ),
        "patterns/a1.json": (ROOT / "data/patterns/a1/captured/capture.json").read_bytes(),
        "patterns/b4.json": (ROOT / "data/patterns/b4/captured/capture.json").read_bytes(),
        # B9: PostgreSQL logical decoding in Docker, a pgoutput consumer and a DuckDB merge
        # (scripts/capture_b9.py).
        "patterns/b9.json": (ROOT / "data/b9/captured/capture.json").read_bytes(),
        # The slot query, the peek and the advance that run sent to PostgreSQL, as written.
        "patterns/b9-slot.json": _dump(
            {
                name: _after(ROOT / "sql/b9/source.sql", f"-- step: {name}\n")
                .split("\n\n")[0]
                .rstrip()
                for name in ("slot", "peek", "advance")
            }
        ),
        "patterns/a7.json": (ROOT / "data/a7/captured/capture.json").read_bytes(),
        "patterns/h4.json": (ROOT / "data/h4/captured/capture.json").read_bytes(),
        "cdc/streams.json": (ROOT / "data/cdc/streams/simulated.json").read_bytes(),
        "cdc/methods.json": (ROOT / "data/cdc/methods/captured/capture.json").read_bytes(),
        "modeling/normalization.json": (
            ROOT / "data/modeling/normalization/captured/capture.json"
        ).read_bytes(),
        "modeling/grain.json": (ROOT / "data/modeling/grain/captured/capture.json").read_bytes(),
        "modeling/scd.json": (ROOT / "data/modeling/scd/captured/capture.json").read_bytes(),
        "modeling/shapes.json": (ROOT / "data/modeling/shapes/captured/capture.json").read_bytes(),
        # Computed by src/sdde/layers.py, not run on an engine: the page labels it so.
        "modeling/layers.json": (ROOT / "data/modeling/layers/computed/computed.json").read_bytes(),
        "modeling/layout.json": (ROOT / "data/modeling/layout/captured/capture.json").read_bytes(),
        # A DuckDB run on a seeded music app (scripts/capture_product_analytics_model.py).
        "modeling/product-analytics.json": (
            ROOT / "data/product-analytics-model/capture.json"
        ).read_bytes(),
        "modeling/events.json": (ROOT / "data/modeling/events/captured/capture.json").read_bytes(),
        # Computed by src/sdde/metrics.py from the SaaS capture, not run on an engine.
        "modeling/metrics.json": (ROOT / "data/modeling/metrics/computed.json").read_bytes(),
        "modeling/normalization-schema.json": _dump(
            {"sql": (ROOT / "sql/modeling/normalization/001_source_3nf.sql").read_text("utf-8")}
        ),
        # The one step of M2's load that the page shows.
        "modeling/grain-load.json": _dump(
            {
                "sql": (ROOT / "sql/modeling/grain/003_snapshot_load.sql")
                .read_text("utf-8")
                .split("-- step: upsert_load")[1]
                .split("-- step:")[0]
            }
        ),
        # A real DuckDB run (scripts/capture_quality_checks.py) and the SQL files it ran, as
        # written.
        "quality/dimensions.json": _dump(
            {
                "checks": _load(ROOT / "data/quality-dimension-checks/checks.json"),
                "edge": _load(ROOT / "data/quality-dimension-checks/edge-cases.json"),
                "sql": {
                    p.stem: p.read_text("utf-8")
                    for p in sorted((ROOT / "sql/quality-dimension-checks").glob("*.sql"))
                },
            }
        ),
        # A real DuckDB run (scripts/capture_observability.py) and the SQL files it ran, as written.
        "observability/lineage.json": _dump(
            {
                "incident": _load(ROOT / "data/pipeline-observability-lineage/incident.json"),
                "edge": _load(ROOT / "data/pipeline-observability-lineage/edge-cases.json"),
                "sql": {
                    p.stem: p.read_text("utf-8")
                    for p in sorted((ROOT / "sql/pipeline-observability-lineage").glob("*.sql"))
                },
            }
        ),
        # A real DuckDB run (scripts/capture_freshness_volume.py) and the SQL files it ran, as
        # written.
        "quality/freshness.json": _dump(
            {
                "week": _load(ROOT / "data/freshness-volume-anomaly-checks/week.json"),
                "edge": _load(ROOT / "data/freshness-volume-anomaly-checks/edge-cases.json"),
                "sql": {
                    p.stem: p.read_text("utf-8")
                    for p in sorted((ROOT / "sql/freshness-volume-anomaly-checks").glob("*.sql"))
                },
            }
        ),
        # A real DuckDB run (scripts/capture_duplicates_in_gold_table.py) on a small sample, and the
        # SQL it ran.
        "quality/duplicates.json": (
            ROOT / "data/duplicates-in-gold-table/incident.json"
        ).read_bytes(),
        # A hand-typed partition run through the loader on DuckDB
        # (scripts/capture_upstream_schema_change.py).
        "quality/schema-change.json": (
            ROOT / "data/upstream-schema-change/incident.json"
        ).read_bytes(),
        # A DuckDB run of the revenue gate and publish statements
        # (scripts/capture_revenue_table_quality_gate.py).
        "quality/revenue-gate.json": (
            ROOT / "data/revenue-table-quality-gate/gate.json"
        ).read_bytes(),
        "quality/revenue-gate-cases.json": (
            ROOT / "data/revenue-table-quality-gate/edge-cases.json"
        ).read_bytes(),
        # A DuckDB run on a hand-set seed (scripts/capture_slow_pipeline_incident.py) and
        # hand-checked arithmetic.
        "quality/slow-pipeline.json": (
            ROOT / "data/slow-pipeline-incident/incident.json"
        ).read_bytes(),
        # A DuckDB run on a hand-set registry (scripts/capture_pipeline_observability_at_500.py):
        # the night, its edge cases and the printed SQL.
        "observability/at-500.json": (
            ROOT / "data/pipeline-observability-at-500/night.json"
        ).read_bytes(),
        "observability/at-500-cases.json": (
            ROOT / "data/pipeline-observability-at-500/edge-cases.json"
        ).read_bytes(),
        "cards.json": _dump(_cards()),
        "registry.json": _dump(registry(ROOT)),  # validates the curriculum too
        "curriculum.json": _dump(_site_curriculum()),
    }
    for path in sorted(ROOT.glob("data/*/derived/estimate.json")):
        out[f"estimate/{path.parts[-3]}.json"] = path.read_bytes()
    for path in sorted(
        ROOT.glob("data/*/derived/reconciliation.json")
    ):  # scripts/reconcile_orders.py
        out[f"reconciliation/{path.parts[-3]}.json"] = path.read_bytes()
    for path in sorted(ROOT.glob("data/*/derived/table_checks.json")):  # scripts/check_table.py
        out[f"checks/{path.parts[-3]}.json"] = path.read_bytes()
    for path in sorted(ROOT.glob("data/*/derived/buckets.json")):  # scripts/bucket_orders.py
        out[f"buckets/{path.parts[-3]}.json"] = path.read_bytes()
    for engine in ("kafka", "cdc"):  # scripts/capture_<engine>.py
        for path in sorted(ROOT.glob(f"data/*/captured/{engine}.json")):
            out[f"{engine}/{path.parts[-3]}.json"] = path.read_bytes()
            for run in sorted((path.parent / "traces").glob("*.json")):
                out[f"traces/{run.name}"] = run.read_bytes()
    flows = {f"architecture/{p.stem}.json": p for p in (data / "architecture").glob("*.yaml")}
    # A topic's default stage is the same file shape, with steps.
    flows |= {f"stage/{p.parent.name}.json": p for p in ROOT.glob("data/*/stage.yaml")}
    for name, path in sorted(flows.items()):
        if problems := validate_architecture(path):
            raise BuildError(f"{path.name}: {'; '.join(problems)}")
        out[name] = _dump(yaml.safe_load(path.read_text("utf-8")))
    for path in sorted(data.glob("captured/iceberg/*/*/verify.json")):
        step = _load(path.with_name("step.json"))
        out[f"verify/{step['variant']}/{step['id']}.json"] = _dump(
            {"extract_rows": step["extract_rows"], "results": _load(path)}
        )
    refs: set[str] = set()
    parquets: set[str] = set()
    for path in traces:
        out[f"traces/{path.name}"] = path.read_bytes()
        trace = _load(path)
        changes = [c for step in trace["steps"] for c in step["diff"]["files"]]
        changes += trace["final"]["files"].values()
        refs |= {c["view"] for c in changes if "view" in c}
        refs |= {step["view"] for step in trace["steps"] if "view" in step}
        refs |= {step["sql"]["path"] for step in trace["steps"] if "sql" in step}
        parquets |= {c["path"] for c in changes if c["kind"] == "data"}
        if path.stem == "concept-commit-overwrite":  # the Iceberg hover preview: the first commit
            # View file names hold commit UUIDs, so the preview imports this one stable file.
            last = [s["id"] for s in trace["steps"]].index("load-0001-commit")
            wanted = [c["view"] for s in trace["steps"][: last + 1] for c in s["diff"]["files"]]
            out["preview/iceberg.json"] = _dump({v: _exact(_load(data / v)) for v in wanted})
    # Traces write views as captured/..., data/orders/captured/... or sql/... (repo relative).
    for name in sorted({ref.removeprefix("data/orders/") for ref in refs}):
        source = (ROOT if name.startswith("sql/") else data) / name
        is_json = name.endswith(".json")
        out[f"views/{name}"] = _dump(_exact(_load(source))) if is_json else source.read_bytes()
    for name in sorted(parquets):
        out[f"views/rows/{name}.json"] = _dump(_rows(data / "captured" / name))
    return out


def write(files: dict[str, bytes], out: Path) -> None:
    manifest = out / "manifest.json"
    # Only files an earlier run listed are removed; others in the folder are not this script's.
    for stale in set(_load(manifest) if manifest.is_file() else {}) - set(files):
        (out / stale).unlink(missing_ok=True)
    for name, content in files.items():
        (out / name).parent.mkdir(parents=True, exist_ok=True)
        (out / name).write_bytes(content)
    manifest.write_bytes(_dump({n: hashlib.sha256(files[n]).hexdigest() for n in sorted(files)}))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "data" / "orders")
    parser.add_argument("--out", type=Path, default=ROOT / "site" / "src" / "generated")
    args = parser.parse_args(argv)
    try:
        files = collect(args.data)  # everything is read before anything is written
        write(files, args.out)
    except (OSError, ValueError, BuildError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    print(f"site-data: {len(files)} files and manifest.json in {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
