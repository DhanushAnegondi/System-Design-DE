"""scripts/estimate.py: every expectation here is hand arithmetic, not the code's own output."""

import json
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "estimate.py"
OUT = ROOT / "data" / "orders" / "derived" / "estimate.json"

# Distinct values, so that swapping any two inputs changes at least one result.
VALUES = {
    "orders_per_day": 1200,
    "changes_per_order": 5,
    "peak_to_average_ratio": 4,
    "bytes_per_row_parquet": 100,
    "loads_per_day": 12,
    "data_files_per_load": 3,
    "snapshots_per_load": 2,
    "metadata_bytes_per_snapshot": 7000,
    "days_per_month": 28,
    "snapshot_retention_days": 6,
}


def run(*args: str | Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(SCRIPT), *map(str, args)],
        capture_output=True,
        text=True,
        cwd=ROOT / "tests",  # defaults must not depend on the working directory
    )


# Written by hand, in the order the results must appear.
FORMULAS = """estimates:
  change_rows_per_day: {expr: orders_per_day * changes_per_order, unit: rows/day}
  rows_per_hour_mean: {expr: change_rows_per_day / hours_per_day, unit: rows/hour}
  rows_per_hour_peak: {expr: rows_per_hour_mean * peak_to_average_ratio, unit: rows/hour}
  bytes_per_row: {expr: bytes_per_row_parquet, unit: bytes/row}
  change_volume_proxy_at_assumed_parquet_row_size:
    {expr: change_rows_per_day * bytes_per_row, unit: bytes/day}
  data_files_per_day: {expr: loads_per_day * data_files_per_load, unit: files/day}
  snapshots_per_day: {expr: loads_per_day * snapshots_per_load, unit: snapshots/day}
  snapshots_retained: {expr: snapshots_per_day * snapshot_retention_days, unit: snapshots}
  metadata_bytes_per_month:
    expr: snapshots_per_day * metadata_bytes_per_snapshot * days_per_month
    unit: bytes/month
"""


def yaml_text(values: dict[str, object], formulas: str = FORMULAS) -> str:
    return "estimation:\n" + "".join(f"  {k}: {v}\n" for k, v in values.items()) + formulas


def by_id(path: Path) -> dict[str, dict[str, Any]]:
    return {e["id"]: e for e in json.loads(path.read_bytes())["estimates"]}


def values_of(path: Path) -> dict[str, float]:
    return {k: e["value"] for k, e in by_id(path).items()}


def test_default_run_matches_hand_arithmetic() -> None:
    result = run()
    assert result.returncode == 0, result.stderr
    assert values_of(OUT) == {
        "change_rows_per_day": 1_500_000,  # 500000 * 3
        "rows_per_hour_mean": 62_500,  # 1500000 / 24
        "rows_per_hour_peak": 187_500,  # 62500 * 3
        "bytes_per_row": 120,
        "change_volume_proxy_at_assumed_parquet_row_size": 180_000_000,  # 1500000 * 120
        "data_files_per_day": 48,  # 24 * 2
        "snapshots_per_day": 24,  # 24 * 1
        "snapshots_retained": 168,  # 24 * 7
        "metadata_bytes_per_month": 14_400_000,  # 24 * 20000 * 30
    }
    data = OUT.read_bytes()
    assert b"\r" not in data and data.endswith(b"\n")
    assert run().returncode == 0
    assert OUT.read_bytes() == data


def test_every_input_reaches_the_right_formula(tmp_path: Path) -> None:
    source, out = tmp_path / "a b (c).yaml", tmp_path / "new" / "estimate.json"
    source.write_text(yaml_text(dict(VALUES)), encoding="utf-8")
    result = run("--assumptions", source, "--out", out)
    assert result.returncode == 0, result.stderr
    assert values_of(out) == {
        "change_rows_per_day": 6000,  # 1200 * 5
        "rows_per_hour_mean": 250,  # 6000 / 24
        "rows_per_hour_peak": 1000,  # 250 * 4
        "bytes_per_row": 100,
        "change_volume_proxy_at_assumed_parquet_row_size": 600_000,  # 6000 * 100
        "data_files_per_day": 36,  # 12 * 3
        "snapshots_per_day": 24,  # 12 * 2
        "snapshots_retained": 144,  # 24 * 6
        "metadata_bytes_per_month": 4_704_000,  # 24 * 7000 * 28
    }
    assert {k: (e["unit"], e["formula"], e["inputs"]) for k, e in by_id(out).items()} == {
        "change_rows_per_day": (
            "rows/day",
            "orders_per_day * changes_per_order",
            {"orders_per_day": 1200, "changes_per_order": 5},
        ),
        "rows_per_hour_mean": (
            "rows/hour",
            "change_rows_per_day / hours_per_day",
            {"change_rows_per_day": 6000, "hours_per_day": 24},
        ),
        "rows_per_hour_peak": (
            "rows/hour",
            "rows_per_hour_mean * peak_to_average_ratio",
            {"rows_per_hour_mean": 250, "peak_to_average_ratio": 4},
        ),
        "bytes_per_row": ("bytes/row", "bytes_per_row_parquet", {"bytes_per_row_parquet": 100}),
        "change_volume_proxy_at_assumed_parquet_row_size": (
            "bytes/day",
            "change_rows_per_day * bytes_per_row",
            {"change_rows_per_day": 6000, "bytes_per_row": 100},
        ),
        "data_files_per_day": (
            "files/day",
            "loads_per_day * data_files_per_load",
            {"loads_per_day": 12, "data_files_per_load": 3},
        ),
        "snapshots_per_day": (
            "snapshots/day",
            "loads_per_day * snapshots_per_load",
            {"loads_per_day": 12, "snapshots_per_load": 2},
        ),
        "snapshots_retained": (
            "snapshots",
            "snapshots_per_day * snapshot_retention_days",
            {"snapshots_per_day": 24, "snapshot_retention_days": 6},
        ),
        "metadata_bytes_per_month": (
            "bytes/month",
            "snapshots_per_day * metadata_bytes_per_snapshot * days_per_month",
            {"snapshots_per_day": 24, "metadata_bytes_per_snapshot": 7000, "days_per_month": 28},
        ),
    }


def test_a_value_under_one_keeps_four_significant_digits(tmp_path: Path) -> None:
    source, out = tmp_path / "a.yaml", tmp_path / "estimate.json"
    source.write_text(yaml_text({**VALUES, "orders_per_day": 1}), encoding="utf-8")
    assert run("--assumptions", source, "--out", out).returncode == 0
    assert values_of(out)["rows_per_hour_mean"] == 0.2083  # 5 / 24 = 0.208333...


def without(name: str) -> dict[str, object]:
    return {k: v for k, v in VALUES.items() if k != name}


@pytest.mark.parametrize(
    ("content", "named"),
    [
        (None, "bad.yaml"),  # missing file
        ("estimation: [unclosed\n", "bad.yaml"),
        ("generator:\n  seed: 1\n", "estimation"),
        (yaml_text(without("loads_per_day")), "loads_per_day"),
        (yaml_text({**VALUES, "orders_per_day": 0}), "orders_per_day"),
        (yaml_text({**VALUES, "days_per_month": -30}), "days_per_month"),
        (yaml_text({**VALUES, "changes_per_order": "three"}), "changes_per_order"),
        (yaml_text({**VALUES, "snapshots_per_load": "true"}), "snapshots_per_load"),
        (yaml_text({**VALUES, "bytes_per_row_parquet": ".inf"}), "bytes_per_row_parquet"),
        (yaml_text({**VALUES, "loads_per_day": ".nan"}), "loads_per_day"),
        (yaml_text({**VALUES, "data_files_per_load": "null"}), "data_files_per_load"),
        ("- estimation\n", "estimation"),
        (b"estimation: \xff\xfe\n", "bad.yaml"),
    ],
)
def test_bad_input_exits_2_and_writes_nothing(
    tmp_path: Path, content: str | bytes | None, named: str
) -> None:
    source, out = tmp_path / "bad.yaml", tmp_path / "new" / "estimate.json"
    if content is not None:
        source.write_bytes(content if isinstance(content, bytes) else content.encode())
    result = run("--assumptions", source, "--out", out)
    assert result.returncode == 2
    assert named in result.stderr
    assert "Traceback" not in result.stderr
    assert not out.parent.exists()


def test_unwritable_out_exits_1_without_a_traceback(tmp_path: Path) -> None:
    blocker = tmp_path / "a file"
    blocker.write_text("x", encoding="utf-8")
    result = run("--out", blocker / "estimate.json")
    assert result.returncode == 1
    assert "cannot write" in result.stderr
    assert "Traceback" not in result.stderr


def test_unknown_flag_exits_2() -> None:
    result = run("--nope")
    assert result.returncode == 2
    assert "--nope" in result.stderr


def test_page_words_are_copied_into_the_output(tmp_path: Path) -> None:
    source, out = tmp_path / "a.yaml", tmp_path / "estimate.json"
    source.write_text(
        "estimation: {a: 2}\n"
        "terms: {a: things}\n"
        "estimates:\n"
        "  b: {expr: a * a, unit: rows, label: squared, decides: {headline: rows, text: so}}\n",
        "utf-8",
    )
    assert run("--assumptions", source, "--out", out).returncode == 0
    assert json.loads(out.read_bytes())["terms"] == {"a": "things"}
    result = by_id(out)["b"]
    assert (result["label"], result["decides"]) == ("squared", {"headline": "rows", "text": "so"})


@pytest.mark.parametrize(
    ("extra", "expected"),
    [
        ("label: 3", "label"),
        ("decides: {headline: rows}", "decides"),
        ("decides: words", "decides"),
    ],
)
def test_bad_page_words_exit_2(tmp_path: Path, extra: str, expected: str) -> None:
    source, out = tmp_path / "a.yaml", tmp_path / "estimate.json"
    source.write_text(
        f"estimation: {{a: 2}}\nestimates:\n  b: {{expr: a, unit: rows, {extra}}}\n", "utf-8"
    )
    result = run("--assumptions", source, "--out", out)
    assert result.returncode == 2 and expected in result.stderr, result.stderr
    assert not out.exists()
