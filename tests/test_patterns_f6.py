"""F6 feature stores: the online store's rules, the scores, and the committed run.

Expected values are worked by hand in comments, from the fixed input of content/claims/f6.md.

`SDDE_CAPTURE=results/f6/mutant-f6.json` points the capture tests at the mutated run (an online
store that ignores its TTL), which must fail them.
"""

import json
import os
import random
import sys
from datetime import datetime, timedelta
from itertools import product
from pathlib import Path
from typing import Any

import pytest

from sdde.feature_store import OnlineStore, Row, auc, flag_rule, score, window_counts

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "f6" / "captured" / "capture.json"
sys.path.insert(0, str(ROOT / "scripts"))

import capture_f6  # noqa: E402

T0 = datetime(2026, 12, 7, 10, 0)
TEN = timedelta(minutes=10)


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def minutes(*ms: float) -> list[datetime]:
    return [T0 + timedelta(minutes=m) for m in ms]


def test_window_counts_keep_the_last_ten_minutes_and_the_payment_itself() -> None:
    # 10:00 -> 1; 10:05 -> 2; 10:09 -> 3; 10:10 drops 10:00 (exactly 10 minutes back) -> 3;
    # 10:30 -> 1.
    assert window_counts(minutes(0, 5, 9, 10, 30), TEN) == [1, 2, 3, 3, 1]


def test_practice_one_rows_count_the_ten_minutes_up_to_each_payment() -> None:
    # Practice 1: 10:00, 10:05, 10:09 -> 1, 2, 3 (10:09 - 10:00 = 9 minutes, inside the window).
    # A third row at 10:12 would count 2, not 3: 10:00 is 12 minutes back.
    assert window_counts(minutes(0, 5, 9), TEN) == [1, 2, 3]
    assert window_counts(minutes(0, 5, 12), TEN) == [1, 2, 2]


def test_a_corrected_value_with_the_same_event_time_is_refused() -> None:
    # A fix recomputes the value for the same payment, so the newer-only rule refuses it: a fix
    # is a new feature version, not a rewrite.
    store = OnlineStore(TEN)
    store.write(Row("c", T0, T0 + timedelta(seconds=6), 9))
    assert store.write(Row("c", T0, T0 + timedelta(days=1), 1)) is False
    assert store.rows["c"].value == 9


def test_the_online_store_never_moves_a_card_back_in_time() -> None:
    store = OnlineStore(TEN)
    new = Row("c", T0 + timedelta(minutes=5), T0 + timedelta(minutes=5, seconds=9), 2)
    old = Row("c", T0, T0 + timedelta(minutes=6), 1)  # older event, written later
    assert store.write(new) is True
    assert store.write(old) is False
    assert store.write(new) is False  # a replay of the same row
    assert store.rows["c"] == new


def test_a_read_past_the_ttl_gets_zero() -> None:
    store = OnlineStore(TEN)
    store.write(Row("c", T0, T0 + timedelta(seconds=6), 3))
    assert store.read("c", T0 + TEN) == 3  # exactly 10 minutes old is still fresh
    assert store.read("c", T0 + TEN + timedelta(milliseconds=1)) == 0
    assert store.read("unknown", T0) == 0


def test_auc_counts_wins_and_half_ties() -> None:
    assert auc([3, 2, 1, 0], [True, True, False, False]) == 1.0
    assert auc([1, 1, 1, 1], [True, False, True, False]) == 0.5
    # Pairs (fraud, good): (2,1) win, (2,2) tie, (0,1) loss, (0,2) loss -> 1.5 / 4.
    assert auc([2, 0, 1, 2], [True, True, False, False]) == 0.375


def test_auc_matches_counting_every_pair() -> None:
    pick = random.Random(6)
    scores = [pick.randint(0, 6) for _ in range(300)]
    labels = [pick.random() < 0.2 for _ in scores]
    pairs = [
        (1.0 if s > t else 0.5 if s == t else 0.0)
        for (s, y), (t, z) in product(zip(scores, labels, strict=True), repeat=2)
        if y and not z
    ]
    assert auc(scores, labels) == pytest.approx(sum(pairs) / len(pairs))


def test_flag_rule_picks_the_best_f1() -> None:
    # k=1 flags all 6 (3 hits): P 0.5, R 1, F1 0.667. k=2 flags 4 (3 hits): P 0.75, R 1, F1 0.857.
    # k=3 flags 2 (2 hits): P 1, R 0.667, F1 0.8.
    rule = flag_rule([1, 1, 2, 2, 3, 3], [False, False, False, True, True, True])
    assert rule["k"] == 2
    assert (rule["precision"], rule["recall"]) == (0.75, 1.0)
    assert score([1, 1, 2, 2, 3, 3], [False, False, False, True, True, True], 3)["recall"] == (
        pytest.approx(2 / 3)
    )


# The committed run.


def test_three_days_of_payments(cap: Any) -> None:
    assert [d["payments"] for d in cap["per_day"]] == [12533, 12274, 12323]
    assert [d["fraud"] for d in cap["per_day"]] == [397, 388, 386]
    assert cap["feature_rows"] == sum(d["payments"] for d in cap["per_day"])  # one row a payment
    # The online store at midnight holds one row per card that paid on day 1.
    assert cap["online_keys_at_midnight"] == cap["per_day"][0]["cards"] == 3645


def test_the_example_payment_gets_three_values(cap: Any) -> None:
    ex = cap["example"]
    assert (ex["card_id"], ex["ts"], ex["is_fraud"]) == ("card-2542", "00:53:33", True)
    rows = ex["rows"]
    # Latest: the card's last row of the day. As of event time: the newest row whose event is
    # before 00:53:33. As of created time: the newest row already written at 00:53:33.
    assert ex["latest"] == {"event": rows[-1]["event"], "value": 7}
    assert ex["as_of_event"] == {"event": "00:53:21", "value": 3}
    assert ex["as_of_created"] == {"event": "00:52:57", "created": "00:53:07", "value": 2}
    earlier = [r for r in rows if r["event"] < ex["ts"]]
    assert earlier[-1]["event"] == "00:53:21" and earlier[-1]["created"] > ex["ts"]
    assert [r["value"] for r in rows] == [1, 2, 3, 4, 5, 6, 7]


def test_the_latest_value_join_leaks_and_the_point_in_time_join_does_not(cap: Any) -> None:
    latest, _, event, created = cap["training"]
    assert [t["join"] for t in cap["training"]] == ["latest", "feast", "event", "created"]
    # The day-1 rows of the created-time join are exactly what the online store served on day 1.
    assert created["differs_from_served_day1"] == 0
    assert event["differs_from_served_day1"] == 37
    assert (latest["auc"], event["auc"], created["auc"], created["served_auc"]) == (
        0.995,
        0.854,
        0.839,
        0.839,
    )
    # The leaky rule promises 89% of fraud and catches 22% of it the next day.
    assert (latest["rule"]["k"], latest["rule"]["recall"], latest["served"]["recall"]) == (
        4,
        0.894,
        0.216,
    )
    assert (created["rule"]["k"], created["rule"]["recall"], created["served"]["recall"]) == (
        2,
        0.579,
        0.572,
    )


def test_feasts_default_join_counts_the_payment_being_scored(cap: Any) -> None:
    # Event time <= the label's time: each label's own row (same timestamp) is joined, so the
    # count includes the payment. It differs from what was served on almost every payment.
    feast, created = cap["training"][1], cap["training"][3]
    assert feast["differs_from_served_day1"] == 12497
    assert (feast["auc"], feast["rule"]["k"], feast["served"]["recall"]) == (0.855, 3, 0.369)
    assert feast["served"]["recall"] < created["served"]["recall"]


def test_rows_land_out_of_order_and_the_last_row_written_is_not_what_was_served(cap: Any) -> None:
    assert (cap["out_of_order_rows"], cap["out_of_order_rows_day1"]) == (61, 15)
    assert cap["replay"]["rows"] == 544
    last = cap["last_written"]
    assert (last["out_of_order"], last["replay"]) == (12, 2)
    # card-2141: the 04:07:49 row (count 3) landed before the 04:07:19 row (count 2).
    late = last["out_of_order_example"]
    assert late["last_written"]["event"] < late["store_held"]["event"]
    assert late["last_written"]["created"] > late["store_held"]["created"]
    assert (late["last_written"]["answer"], late["store_held"]["answer"]) == (2, 3)
    # The replay rewrote 13:04:54 at 14:00:49; 14:01:54 - 13:04:54 is past the TTL.
    again = last["replay_example"]
    assert (again["last_written"]["answer"], again["store_held"]["answer"]) == (0, 1)
    # card-2542's own rows: 00:53:21 lands after 00:53:33.
    rows = {r["event"]: r for r in cap["example"]["rows"]}
    assert rows["00:53:21"]["created"] > rows["00:53:33"]["created"]


def test_the_serving_log_matches_the_join_until_the_ttl_check_is_dropped(cap: Any) -> None:
    assert cap["skew"] == [
        {"app_version": "v1", "reads": 18444, "mismatches": 0},
        {"app_version": "v2", "reads": 6153, "mismatches": 4730},
    ]
    # Days 2 and 3 are logged.
    assert sum(s["reads"] for s in cap["skew"]) == sum(d["payments"] for d in cap["per_day"][1:])


def test_freshness_meets_its_slo(cap: Any) -> None:
    fresh = cap["freshness"]
    assert fresh["rows"] == cap["feature_rows"]
    assert (fresh["p50_s"], fresh["p99_s"], fresh["max_s"]) == (11.939, 59.705, 179.822)
    assert fresh["within_slo"] / fresh["rows"] >= 0.99  # 36,858 of 37,130 within 90 s


def test_a_stalled_job_is_a_fallback_not_a_quiet_card(cap: Any) -> None:
    stall = cap["stall"]
    # Served as is, the stop reads as "no payments": no fraud reaches count >= 2.
    assert (stall["reads"], stall["reads_served_0"]) == (195, 187)
    assert (stall["fraud"], stall["fraud_flagged_normally"], stall["fraud_flagged_in_stop"]) == (
        10,
        5,
        0,
    )
    # With the 2-minute freshness limit every fraud payment of the stop goes to the fallback, and no
    # read of the rest of the day does (the newest row is at most 79.1 s old).
    assert (stall["to_fallback"], stall["fraud_to_fallback"], stall["fallback_otherwise"]) == (
        181,
        10,
        0,
    )
    assert stall["max_age_s_otherwise"] < stall["stale_after_s"]
    # After the restart the backlog lands up to 20 minutes late, and day 2 misses the SLO.
    assert stall["max_lag_s"] > 1200
    assert stall["day_within_slo"] / stall["day_rows"] < 0.99  # 12,008 / 12,274 = 97.8%


def test_a_backfill_cannot_move_a_card_back(cap: Any) -> None:
    back = cap["backfill"]
    assert back["refused"] == back["replayed"] == cap["feature_rows_day1"]
    assert back["cards_moved_back_by_overwrite"] == 3543
    assert back["corrections_refused"] == back["cards"] == 3997


def test_the_cards_file_names_each_step_the_run_executes(cap: Any) -> None:
    assert list(cap["sql"]) == [
        "schema",
        "materialize",
        "latest_value",
        "feast_default",
        "as_of_event",
        "last_written",
        "as_of_created",
        "skew_check",
        "freshness",
    ]
    assert cap["sql"] == capture_f6.steps()
    assert "p.ts >= f.event_ts" in cap["sql"]["feast_default"]
    assert "p.ts > f.event_ts" in cap["sql"]["as_of_event"]
    assert "p.ts >= f.created_ts" in cap["sql"]["last_written"]
    for step in ("feast_default", "as_of_event", "last_written"):
        assert "asof left join" in cap["sql"][step]
    # The point-in-time join: written by the payment's time, then the newest event time.
    for step in ("as_of_created", "skew_check"):
        assert "created_ts <=" in cap["sql"][step]
        assert "order by f.event_ts desc, f.created_ts desc) = 1" in cap["sql"][step]
    for step in ("feast_default", "as_of_event", "last_written", "as_of_created", "skew_check"):
        assert "interval 10 minute" in cap["sql"][step]


def test_a_rerun_writes_the_committed_file() -> None:
    fresh = json.dumps(capture_f6.capture(), indent=1) + "\n"
    assert fresh == CAPTURE.read_text(encoding="utf-8")
