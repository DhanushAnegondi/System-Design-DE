"""make site-data (P1-13, site data part): ledger/2026-11-25/draft-contract.md section 2.

Expected values are hand-copied from the contract, a source card and the capture files.
"""

# pyarrow ships no type stubs.
# pyright: reportMissingTypeStubs=false, reportUnknownMemberType=false
# pyright: reportUnknownVariableType=false, reportUnknownArgumentType=false

import hashlib
import importlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from types import ModuleType
from typing import Any, cast

import pyarrow.parquet as pq
import pytest
import yaml

ROOT = Path(__file__).parents[2]
ORDERS = ROOT / "data" / "orders"
TRACES = ["concept-commit", "concept-commit-overwrite", "question-loads", "question-naive"]
STEP_02 = "views/captured/iceberg/idempotent/step_02_load_0001"
EDD = (
    "warehouse/idempotent/db/orders/data/placed_at_day=2026-11-23/"
    "00000-0-edd0a0d3-de31-48be-ba42-253ea014b274.parquet"
)


def script() -> ModuleType:
    if str(ROOT / "scripts") not in sys.path:
        sys.path.insert(0, str(ROOT / "scripts"))
    return importlib.import_module("site_data")


@pytest.fixture(scope="module")
def out(tmp_path_factory: pytest.TempPathFactory) -> Path:
    folder = tmp_path_factory.mktemp("generated")
    assert script().main(["--out", str(folder)]) == 0
    return folder


def load(path: Path) -> Any:
    return json.loads(path.read_text("utf-8"))


def files_under(folder: Path) -> set[str]:
    return {p.relative_to(folder).as_posix() for p in folder.rglob("*") if p.is_file()}


def test_manifest_holds_the_sha256_of_every_written_file(out: Path) -> None:
    manifest = load(out / "manifest.json")
    assert set(manifest) == files_under(out) - {"manifest.json"}
    for name, digest in manifest.items():
        assert hashlib.sha256((out / name).read_bytes()).hexdigest() == digest, name


def test_schema_traces_and_derived_numbers_are_byte_copies(out: Path) -> None:
    copies = {f"traces/{t}.json": ORDERS / f"captured/traces/{t}.json" for t in TRACES}
    copies["trace.schema.json"] = ROOT / "schema/trace.schema.json"
    for source in ROOT.glob("data/*/derived/estimate.json"):
        copies[f"estimate/{source.parts[-3]}.json"] = source
    assert "estimate/orders.json" in copies
    copies["reconciliation/source-target-reconciliation.json"] = (
        ROOT / "data/source-target-reconciliation/derived/reconciliation.json"
    )
    copies["checks/orders.json"] = ORDERS / "derived/table_checks.json"
    for name, source in copies.items():
        assert (out / name).read_bytes() == source.read_bytes(), name


def test_every_reference_of_every_trace_has_a_view(out: Path) -> None:
    refs: set[str] = set()
    data: set[str] = set()
    # Every trace in the folder: scripts/capture_delta.py writes one beside the four built ones.
    for name in (p.stem for p in (ORDERS / "captured/traces").glob("*.json")):
        trace = load(ORDERS / f"captured/traces/{name}.json")
        changes = [c for s in trace["steps"] for c in s["diff"]["files"]]
        changes += trace["final"]["files"].values()
        refs |= {c["view"] for c in changes if "view" in c}
        refs |= {s["view"] for s in trace["steps"] if "view" in s}
        refs |= {s["sql"]["path"] for s in trace["steps"] if "sql" in s}
        data |= {c["path"] for c in changes if c["kind"] == "data"}
    wanted = {f"views/{r.removeprefix('data/orders/')}" for r in refs}
    wanted |= {f"views/rows/{path}.json" for path in data}
    assert "views/sql/source/010_extract_window.sql" in wanted
    assert "views/captured/extract/load_0001.csv" in wanted
    assert files_under(out / "views") == {w.removeprefix("views/") for w in wanted}


def test_snapshot_ids_in_json_views_are_strings_with_exact_digits(out: Path) -> None:
    metadata = load(out / STEP_02 / "metadata.json")
    assert metadata["current-snapshot-id"] == "1673427146111657993"
    assert metadata["snapshots"][0]["snapshot-id"] == "1673427146111657993"
    assert isinstance(metadata["last-updated-ms"], int)  # below 2^53: stays a number

    def numbers(value: Any) -> list[int]:
        if isinstance(value, dict | list):
            children = value.values() if isinstance(value, dict) else value
            return [n for child in cast("list[Any]", list(children)) for n in numbers(child)]
        return [value] if isinstance(value, int) else []

    for path in (out / "views").rglob("*.json"):
        assert all(n <= 2**53 - 1 for n in numbers(load(path))), path


def test_rows_view_holds_the_first_eight_rows_as_trace_rows(out: Path) -> None:
    view = load(out / f"views/rows/{EDD}.json")
    assert set(view) == {"columns", "rows", "total"}
    assert view["total"] == 155
    assert len(view["rows"]) == 8
    fields = load(out / STEP_02 / "metadata.json")["schemas"][0]["fields"]
    assert view["columns"] == [f["name"] for f in fields]
    assert all(list(row) == view["columns"] for row in view["rows"])
    table = pq.ParquetFile(ORDERS / "captured" / EDD).read()
    assert [r["order_id"] for r in view["rows"]] == table.column("order_id").to_pylist()[:8]
    assert re.fullmatch(r"\d+\.\d\d", view["rows"][0]["amount"])
    assert view["rows"][0]["updated_at"].endswith("Z")
    short = EDD.replace(
        "2026-11-23/00000-0-edd0a0d3-de31-48be-ba42-253ea014b274",
        "2026-11-24/00000-0-283d6f3d-3dc5-4bea-b1e9-73048bd7237a",
    )
    small = load(out / f"views/rows/{short}.json")
    assert (small["total"], len(small["rows"])) == (3, 3)


def test_cards_are_every_source_card(out: Path) -> None:
    cards = load(out / "cards.json")
    assert len(cards) == len(list((ROOT / "content/sources").rglob("*.md")))
    card = next(c for c in cards if c["id"] == "iceberg--files-immutable")
    assert card == {
        "id": "iceberg--files-immutable",
        "tool": "iceberg",
        "claim": "Data and metadata files are never edited; they stay immutable until deleted.",
        "url": "https://iceberg.apache.org/spec/#file-system-operations",
        "version": "latest (1.12.0); spec format versions 1-3 adopted, 4 in development",
        "fetched": "2026-11-25",
        "quote": "Once written, data and metadata files are immutable until they are deleted.",
        "answers": ["IC-04"],
    }


def test_a_second_run_gives_the_same_manifest_and_drops_stale_files_only(tmp_path: Path) -> None:
    assert script().main(["--out", str(tmp_path)]) == 0
    first = (tmp_path / "manifest.json").read_bytes()
    (tmp_path / "lab-status.json").write_text("{}", "utf-8")  # another script's file
    (tmp_path / "traces" / "gone.json").write_text("{}", "utf-8")
    listed = json.loads(first) | {"traces/gone.json": "0"}
    (tmp_path / "manifest.json").write_text(json.dumps(listed), "utf-8")
    assert script().main(["--out", str(tmp_path)]) == 0
    assert (tmp_path / "manifest.json").read_bytes() == first
    assert not (tmp_path / "traces" / "gone.json").exists()
    assert (tmp_path / "lab-status.json").exists()


def test_a_referenced_view_that_is_missing_fails_and_writes_nothing(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    data = shutil.copytree(ORDERS, tmp_path / "orders", ignore=shutil.ignore_patterns("generated"))
    (data / "captured/iceberg/idempotent/step_06_read/scan.json").unlink()
    assert script().main(["--data", str(data), "--out", str(tmp_path / "out")]) == 1
    error = capsys.readouterr().err
    assert error.startswith("error: ") and "scan.json" in error, error
    assert not (tmp_path / "out").exists()


def test_a_data_folder_without_traces_fails(tmp_path: Path) -> None:
    assert script().main(["--data", str(tmp_path), "--out", str(tmp_path / "out")]) == 1
    assert not (tmp_path / "out").exists()


def test_make_site_data_runs_the_script(tmp_path: Path) -> None:
    result = subprocess.run(
        ["make", "site-data", f"OUT={(tmp_path / 'out').as_posix()}"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert (tmp_path / "out" / "manifest.json").is_file()


def test_verify_results_hold_each_captured_verify_file_and_its_extract_rows(out: Path) -> None:
    rerun = load(out / "verify/naive/load_0003_run2.json")
    source = ORDERS / "captured/iceberg/naive/step_05_load_0003_run2/verify.json"
    assert rerun == {"extract_rows": 9, "results": load(source)}
    assert rerun["results"]["010_totals"] == [
        {"row_count": 180, "order_count": 160, "amount": "31087.78"}
    ]
    assert load(out / "verify/idempotent/backfill.json")["extract_rows"] is None
    assert "verify/idempotent/backfill.json" in load(out / "manifest.json")


def test_the_registry_is_generated_from_content_registry_in_curriculum_order(out: Path) -> None:
    pages = load(out / "registry.json")
    files = {p.stem for p in (ROOT / "content/registry").glob("*.yaml")}
    topics = yaml.safe_load((ROOT / "content/curriculum.yaml").read_text("utf-8"))["topics"]
    assert [p["slug"] for p in pages] == [t["slug"] for t in topics if t["slug"] in files]
    by_slug = {p["slug"]: p for p in pages}
    concept = by_slug["iceberg-one-commit"]
    question = by_slug["idempotent-hourly-orders-load"]
    assert [(p["kind"], p["status"]) for p in (concept, question)] == [
        ("concept", "draft"),
        ("question", "draft"),
    ]
    source = ROOT / "content/registry/iceberg-one-commit.yaml"
    assert concept["cards"] == yaml.safe_load(source.read_text("utf-8"))["cards"]
    assert question["versions"]["postgres"] == "19"
    assert "registry.json" in load(out / "manifest.json")
    in_site = ROOT / "site/src/generated/registry.json"
    assert in_site.read_bytes() == (out / "registry.json").read_bytes(), "run make site-data"


@pytest.mark.parametrize(
    "old,new,expected",
    [
        ("title: Demo", "heading: Demo", "title"),
        ("tool: iceberg", "tool: icebrg", "tool"),
        ("iceberg: 1.12.0", "iceberg: 19", "versions"),
    ],
)
def test_a_broken_registry_entry_fails(tmp_path: Path, old: str, new: str, expected: str) -> None:
    from test_check_site import make_repo

    path = make_repo(tmp_path) / "content/registry/demo.yaml"
    text = path.read_text("utf-8")
    assert old in text
    path.write_text(text.replace(old, new), "utf-8")
    with pytest.raises(script().BuildError, match=rf"demo\.yaml.*{expected}"):
        script().registry(tmp_path)


def test_a_registry_entry_outside_the_curriculum_fails(tmp_path: Path) -> None:
    from test_check_site import make_repo

    root = make_repo(tmp_path)
    (root / "content/registry/demo.yaml").rename(root / "content/registry/stray.yaml")
    with pytest.raises(script().BuildError, match=r"stray\.yaml.*curriculum"):
        script().registry(root)


def test_curriculum_json_is_every_section_and_topic_of_the_curriculum(out: Path) -> None:
    source = yaml.safe_load((ROOT / "content" / "curriculum.yaml").read_text("utf-8"))
    for topic in source["topics"]:
        topic.pop("book", None)  # internal, never reaches the site
    assert json.loads((out / "curriculum.json").read_text("utf-8")) == source


def test_a_topic_stage_file_is_copied_as_json(out: Path) -> None:
    source = ROOT / "data" / "source-target-reconciliation" / "stage.yaml"
    assert load(out / "stage" / "source-target-reconciliation.json") == yaml.safe_load(
        source.read_text("utf-8")
    )


def test_a_stage_step_that_names_no_node_or_edge_is_refused(tmp_path: Path) -> None:
    from sdde.arch.validate import validate_architecture

    source = ROOT / "data" / "source-target-reconciliation" / "stage.yaml"
    data: Any = yaml.safe_load(source.read_text("utf-8"))
    data["steps"]["load-0001"] = ["nowhere"]
    broken = tmp_path / "stage.yaml"
    broken.write_text(yaml.safe_dump(data), "utf-8")
    assert validate_architecture(broken) == ["step load-0001: nowhere is not a node or edge"]


def test_the_iceberg_preview_data_has_a_stable_name_and_follows_the_trace(out: Path) -> None:
    view = load(out / "preview/iceberg.json")
    trace = load(ORDERS / "captured/traces/concept-commit-overwrite.json")
    last = [s["id"] for s in trace["steps"]].index("load-0001-commit")
    steps = trace["steps"][: last + 1]
    wanted = {f["view"] for s in steps for f in s["diff"]["files"] if "view" in f}
    assert set(view) == wanted and len(wanted) == 7
    for name, content in view.items():
        assert content == load(out / "views" / name), name
    # The writer names a manifest after its commit's UUID, so the site must not import it by name.
    model = (ROOT / "site/src/components/preview/models/iceberg.tsx").read_text("utf-8")
    assert "@/generated/preview/iceberg.json" in model
    assert "@/generated/views/" not in model
