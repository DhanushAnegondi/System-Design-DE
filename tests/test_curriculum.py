"""Curriculum v3 data (docs/plan/14-curriculum-v3.md, ticket T1)."""

import json
import sys
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from site_data import collect, curriculum  # noqa: E402

SOURCE = yaml.safe_load((ROOT / "content/curriculum.yaml").read_text("utf-8"))
BY_ID = {t["id"]: t for t in SOURCE["topics"]}
SECTIONS = [
    "storage",
    "ingestion",
    "modeling",
    "streaming",
    "quality",
    "platform",
    "method",
    "questions",
    "patterns",
]
# Plan 14 sections 1-3, by hand.
NEW = {
    "method": ["Q0", "Q1", "Q2"],
    "modeling": [f"M{n}" for n in range(10)],
    "patterns": [f"P{n:02}" for n in range(1, 32)],
    "storage": ["A0"],
    "ingestion": ["B8", "B9"],
    "streaming": ["C1b"],
    "questions": ["G16", "G17", "G18"],
}
FAMILIES = {
    "Ingestion": 3,
    "Errors": 3,
    "Idempotency": 5,
    "Value": 7,
    "Flow": 4,
    "Security": 4,
    "Storage": 3,
    "Quality": 2,
    "Observability": 2,
}


REGISTRY = ROOT / "content" / "registry"
AFTER_BOOK = ["P32", "P33"]


def test_sections_in_menu_order() -> None:
    assert [s["id"] for s in SOURCE["sections"]] == SECTIONS


def test_every_new_id_sits_in_its_section_as_planned() -> None:
    for track, ids in NEW.items():
        assert [(i, BY_ID.get(i, {}).get("track")) for i in ids] == [(i, track) for i in ids]
    # A topic with a page entry is a draft; one without is planned.
    for i in (i for ids in NEW.values() for i in ids):
        built = (REGISTRY / f"{BY_ID[i]['slug']}.yaml").exists()
        assert BY_ID[i]["status"] == ("draft" if built else "planned"), i


def test_patterns_are_grouped_in_nine_families_in_order() -> None:
    groups = [t["group"] for t in SOURCE["topics"] if t["track"] == "patterns"]
    assert groups == [family for family, count in FAMILIES.items() for _ in range(count)]


def test_scd2_is_now_dimension_history() -> None:
    assert "B3" not in BY_ID
    assert not [t for t in SOURCE["topics"] if t["slug"] == "scd2-with-merge"]
    assert (BY_ID["M4"]["slug"], BY_ID["M4"]["evidence"]) == ("dimension-history", "cap?")


def test_ids_slugs_and_build_order_are_unique_and_valid() -> None:
    topics = curriculum(ROOT)  # raises on a duplicate id or slug, or an unknown track
    assert len({t["ord"] for t in topics}) == len(topics)


def test_no_duckdb_left_in_the_curriculum() -> None:
    assert "duckdb" not in (ROOT / "content/curriculum.yaml").read_text("utf-8").lower()


def test_the_book_column_stays_out_of_the_site() -> None:
    patterns: list[dict[str, Any]] = [t for t in SOURCE["topics"] if t["track"] == "patterns"]
    assert all(t.get("book") for t in patterns)
    # Patterns added after the book (gap audit of 2026-12-14) say so instead of naming a chapter.
    assert [t["id"] for t in patterns if t["book"] == "none"] == AFTER_BOOK
    out = collect(ROOT / "data" / "orders")["curriculum.json"]
    assert not [t for t in json.loads(out)["topics"] if "book" in t]
    committed = (ROOT / "site/src/generated/curriculum.json").read_bytes()
    assert committed == out, "run make site-data"
