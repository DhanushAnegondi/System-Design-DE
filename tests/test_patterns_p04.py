"""P04 circuit breaker: a simulation of our rules. Expected ticks typed by hand."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import breaker

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p04" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def summary(run: dict[str, Any]) -> tuple[int, int, int, int, int]:
    """sent, failed, refused, wait seconds, first good tick after recovery"""
    return (
        run["sent"],
        run["failed"],
        run["refused"],
        run["wait_seconds"],
        run["first_ok_after_recovery"],
    )


def at(run: dict[str, Any], action: str) -> list[int]:
    return [tick["t"] for tick in run["ticks"] if tick["action"] == action]


def test_marked_as_simulation(cap: Any) -> None:
    assert cap["kind"] == "simulation"


def test_scenario_a_three_policies(cap: Any) -> None:
    a = cap["a"]
    assert summary(a["none"]) == (30, 14, 0, 42, 200)
    assert summary(a["retry"]) == (58, 42, 0, 126, 200)
    assert summary(a["breaker"]) == (20, 4, 10, 12, 200)
    assert [t["t"] for t in a["breaker"]["ticks"]] == list(range(0, 300, 10))


def test_scenario_a_breaker_per_tick(cap: Any) -> None:
    run = cap["a"]["breaker"]
    assert at(run, "failed") == [60, 70, 80, 140]
    assert at(run, "refused") == [90, 100, 110, 120, 130, 150, 160, 170, 180, 190]
    assert at(run, "ok") == [0, 10, 20, 30, 40, 50, *range(200, 300, 10)]
    states = [t["state"] for t in run["ticks"]]
    # 0-70 closed, 80-190 open (the failed trial at 140 opens it again), 200 half-open, then closed
    assert states == ["closed"] * 8 + ["open"] * 12 + ["half-open"] + ["closed"] * 9
    cursors = [t["cursor"] for t in run["ticks"]]
    assert cursors[:6] == [0, 10, 20, 30, 40, 50]
    assert cursors[6:20] == [50] * 14
    assert cursors[20:] == list(range(200, 300, 10))
    assert run["ticks"][20]["read_from"] == 50


def test_second_open_period(cap: Any) -> None:
    ticks = {t["t"]: t for t in cap["a"]["breaker"]["ticks"]}
    assert (ticks[80]["open_until"], ticks[140]["open_until"]) == (140, 200)
    assert (ticks[140]["state"], ticks[150]["action"]) == ("open", "refused")


def test_scenario_b(cap: Any) -> None:
    assert cap["b"]["none"]["first_ok_after_recovery"] == 150
    assert cap["b"]["breaker"]["first_ok_after_recovery"] == 200


def test_practice(cap: Any) -> None:
    run, none = cap["practice"]["breaker"], cap["practice"]["none"]
    assert at(run, "failed") == [20, 30, 40]
    assert at(run, "refused") == [50, 60, 70, 80, 90]
    assert (run["sent"], len(run["ticks"])) == (15, 20)
    ticks = {t["t"]: t for t in run["ticks"]}
    assert (ticks[40]["state"], ticks[40]["open_until"]) == ("open", 100)
    assert (run["first_ok_after_recovery"], none["first_ok_after_recovery"]) == (100, 90)
    assert (ticks[100]["state"], ticks[110]["state"]) == ("half-open", "closed")


def test_a_success_resets_the_failure_count() -> None:
    b = breaker.Breaker()
    for now, ok in enumerate([False, False, True, False, False]):
        b.record(now, ok)
    assert b.state == "closed"


def test_estimate() -> None:
    assert breaker.estimate() == {"separate_failing_calls": 150, "shared_failing_calls": 3}
