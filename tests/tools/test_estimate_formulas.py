"""The formula evaluator behind scripts/estimate.py. Expected values are hand arithmetic."""

from pathlib import Path

import pytest
from test_estimate import OUT, ROOT, by_id, run, values_of, yaml_text


def one(expr: str, unit: str = "rows") -> str:
    return yaml_text({"a": 7, "b": 2}, f"estimates:\n  r: {{expr: '{expr}', unit: {unit}}}\n")


@pytest.mark.parametrize(
    ("expr", "value"),
    [
        ("a + b", 9),
        ("a - b", 5),
        ("a ** b", 49),
        ("ceil(a / b)", 4),  # 3.5
        ("min(a, b, 5)", 2),
        ("max(a, b, 5)", 7),
        ("(a + b) * b", 18),
        ("a + b * b", 11),
        ("a * 1.5", 10.5),
    ],
)
def test_allowed_arithmetic(tmp_path: Path, expr: str, value: float) -> None:
    source, out = tmp_path / "a.yaml", tmp_path / "estimate.json"
    source.write_text(one(expr), encoding="utf-8")
    result = run("--assumptions", source, "--out", out)
    assert result.returncode == 0, result.stderr
    assert values_of(out) == {"r": value}


def formulas(body: str) -> str:
    return yaml_text({"a": 1}, "estimates:\n" + body)


@pytest.mark.parametrize(
    ("content", "named"),
    [
        (one("a * missing"), "missing"),
        (one("a", "furlongs/day"), "furlongs"),
        (one("a", "rows/fortnight"), "fortnight"),
        (one("a // b"), "r:"),
        (one("a % b"), "r:"),
        (one("-a"), "r:"),
        (one("a.real"), "r:"),
        (one("abs(a)"), "abs"),
        (one('__import__("os")'), "r:"),
        (one("min(a, b, key=a)"), "r:"),
        (one("min(a)"), "r:"),
        (one("a * True"), "r:"),
        (one("a +"), "r:"),
        (one("a / (b - b)"), "r:"),
        (one("a ** a ** a ** a"), "r:"),  # must fail fast, not build a huge integer
        (one("(b - a) ** 0.5"), "r:"),  # complex
        (formulas("  r: {unit: rows}\n"), "r:"),
        (formulas("  a: {expr: a, unit: rows}\n"), "a:"),  # would overwrite an assumption
        (formulas("  r: {expr: s, unit: rows}\n  s: {expr: a, unit: rows}\n"), "'s'"),
        (formulas("  r: {expr: a}\n"), "r:"),
        (yaml_text({"a": 1}, ""), "estimates"),
    ],
)
def test_bad_formula_exits_2_and_writes_nothing(tmp_path: Path, content: str, named: str) -> None:
    source, out = tmp_path / "bad.yaml", tmp_path / "new" / "estimate.json"
    source.write_text(content, encoding="utf-8")
    result = run("--assumptions", source, "--out", out)
    assert result.returncode == 2, result.stderr
    assert named in result.stderr
    assert "Traceback" not in result.stderr
    assert not out.parent.exists()


def test_note_is_kept_in_the_output(tmp_path: Path) -> None:
    source, out = tmp_path / "a.yaml", tmp_path / "estimate.json"
    source.write_text(formulas("  r: {expr: a, unit: rows, note: assumed}\n"), encoding="utf-8")
    assert run("--assumptions", source, "--out", out).returncode == 0
    assert by_id(out)["r"]["note"] == "assumed"


def test_topic_reads_under_data_slug(tmp_path: Path) -> None:
    out = tmp_path / "estimate.json"
    result = run("--topic", "orders", "--out", out)
    assert result.returncode == 0, result.stderr
    assert out.read_bytes() == OUT.read_bytes()
    missing = run("--topic", "no-such-topic")
    assert missing.returncode == 2
    assert "no-such-topic" in missing.stderr
    assert not (ROOT / "data" / "no-such-topic").exists()
    traversal = run("--topic", "../data/orders")
    assert traversal.returncode == 2
    assert "slug" in traversal.stderr


def test_a_later_formula_gets_the_unrounded_value(tmp_path: Path) -> None:
    source, out = tmp_path / "a.yaml", tmp_path / "estimate.json"
    # 100 events a day is 100/86400 = 0.00115740... a second, and back again is 100 a day.
    body = (
        "estimates:\n"
        "  per_s: {expr: 'events / (hours_per_day * 3600)', unit: events/second}\n"
        "  per_day: {expr: 'per_s * hours_per_day * 3600', unit: events/day}\n"
        "  up: {expr: 'ceil(per_day / events)', unit: events}\n"
    )
    source.write_text(yaml_text({"events": 100}, body), encoding="utf-8")
    result = run("--assumptions", source, "--out", out)
    assert result.returncode == 0, result.stderr
    assert values_of(out) == {"per_s": 0.001157, "per_day": 100, "up": 1}
