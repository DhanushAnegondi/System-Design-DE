"""G19 product analytics model: the seeded music app, its DuckDB model and the page's metrics.

The capture tests recount the main metrics in plain Python from the generated rows, with zoneinfo
for local days, and compare them with what DuckDB returned. Hand-worked values are in comments.

`SDDE_CAPTURE=results/g19/mutant-g19-<name>.json` points the capture tests at a mutated run, which
must fail them: `stream` counts every play as a stream, `late-rule` marks only the days of a
batch's plays, `repeats` keeps every resent source row, `stamp` takes a batch by the source's stamp
instead of the load, `high-water` takes the loads above the highest id built and records them before
the build, `horizon` deletes old raw events without telling the build
(scripts/capture_product_analytics_model.py --mutate <name>).
"""

import json
import os
import sys
from collections import Counter, defaultdict
from datetime import UTC, date, datetime, timedelta
from functools import cache
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import duckdb
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
CAPTURE = ROOT / "data" / "product-analytics-model" / "capture.json"

import capture_product_analytics_model as capture_g19  # noqa: E402

from sdde import product_analytics as pam  # noqa: E402

NOVEMBER = (date(2026, 11, 1), date(2026, 11, 30))
Row = dict[str, Any]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


@cache
def data() -> dict[str, list[Row]]:
    return pam.generate()


@cache
def plays() -> dict[str, Row]:
    """Each play recounted in Python: its first copy of each event, local day and time heard.

    The start is the start event's time, or, when that was lost, the earliest later event less the
    time it reports heard.
    """
    seen: set[str] = set()
    out: dict[str, Row] = {}
    for e in sorted(data()["events"], key=lambda e: (e["received_at"], e["event_id"])):
        if e["event_id"] in seen or e["event_type"] not in (
            "play_start",
            "play_progress",
            "play_end",
        ):
            continue
        seen.add(e["event_id"])
        play = out.setdefault(
            e["play_id"],
            {"user": e["user_id"], "tz": e["tz"], "ms": 0, "ended": False, "guess": []},
        )
        if e["event_type"] == "play_start":
            play["start"] = e["event_at"]
        else:
            play["guess"].append(e["event_at"] - timedelta(milliseconds=e["ms_played"]))
        play["ms"] = max(play["ms"], e["ms_played"] or 0)
        if (e["ms_played"] or 0) >= 30_000:
            play["seen"] = min(play.get("seen", e["received_at"]), e["received_at"])
        play["ended"] = play["ended"] or e["event_type"] == "play_end"
        play["reason"] = e["end_reason"] or play.get("reason")
    for play in out.values():
        play["has_start"] = "start" in play
        if not play["has_start"]:
            play["start"] = min(play["guess"])
        play["day"] = play["start"].astimezone(ZoneInfo(play["tz"])).date()
    return out


def november(play: Row) -> bool:
    return NOVEMBER[0] <= play["day"] <= NOVEMBER[1]


def test_the_seed_is_1000_listeners_in_three_zones() -> None:
    accounts = data()["accounts"]
    assert len(accounts) == pam.USERS == 1_000
    zones = Counter(a["home_tz"] for a in accounts)
    assert set(zones) == {"America/Los_Angeles", "Europe/London", "Asia/Kolkata"}
    # Shares of 40, 35 and 25 percent, within 5 points on 1,000 draws.
    for zone, share in pam.ZONES:
        assert abs(zones[zone] / 1_000 - share) < 0.05, zone


def test_every_tracks_credit_weights_add_to_one() -> None:
    weights: defaultdict[str, float] = defaultdict(float)
    for credit in data()["credits"]:
        weights[credit["track_id"]] += float(credit["weight"])
    assert len(weights) == pam.TRACKS
    assert all(abs(w - 1) < 1e-9 for w in weights.values())


def test_a_resend_repeats_the_event_and_arrives_later() -> None:
    by_id: defaultdict[str, list[Row]] = defaultdict(list)
    for e in data()["events"]:
        by_id[e["event_id"]].append(e)
    repeats = [copies for copies in by_id.values() if len(copies) > 1]
    assert repeats
    for first, second in repeats:
        assert {**first, "received_at": None} == {**second, "received_at": None}
        assert second["received_at"] > first["received_at"]


def test_progress_is_sent_only_at_30_seconds_heard() -> None:
    events = data()["events"]
    progress = {e["play_id"] for e in events if e["event_type"] == "play_progress"}
    ends = {e["play_id"]: e["ms_played"] for e in events if e["event_type"] == "play_end"}
    assert all(ms >= 30_000 for p, ms in ends.items() if p in progress)
    assert all(ms < 30_000 for p, ms in ends.items() if p not in progress)


def test_a_local_wall_clock_time_passes_the_los_angeles_clock_change() -> None:
    # 1 November 2026: Los Angeles moves from UTC-7 to UTC-8 at 02:00 local time.
    assert pam.at_local(date(2026, 10, 31), 9 * 60, "America/Los_Angeles").hour == 16
    assert pam.at_local(date(2026, 11, 2), 9 * 60, "America/Los_Angeles").hour == 17


def test_every_play_id_has_one_fact_row_even_without_its_start(cap: Any) -> None:
    # A lost start event is inferred from the progress or end event, so the play stays; a check
    # over start events alone could not see it. Versions are left joins onto the unknown key -1.
    lost = {p for p, play in plays().items() if not play["has_start"]}
    assert cap["orphans"] == {
        "missing": 0,
        "unknown": 0,
        "no_start": len(lost),
        "no_start_streams": sum(plays()[p]["ms"] >= 30_000 for p in lost),
    }
    assert 0 < len(lost) < 0.01 * len(plays())


def test_an_inferred_start_is_the_true_start_in_the_seed() -> None:
    # Progress is sent 30 s after the start and the end after the time heard, so both give it back.
    for play in plays().values():
        if play["has_start"] and play["guess"]:
            assert min(play["guess"]) == play["start"]


def test_daily_builds_end_where_one_full_build_does(cap: Any) -> None:
    daily = cap["daily"]
    assert (daily["rows_differ"], daily["user_days_differ"], daily["off_version"]) == (0, 0, 0)
    assert daily["incomplete"] == daily["shared_keys"] == 0
    assert daily["rows"] == len(plays())
    # Events up to 7 days late, a 24-hour batch and three zones: at most 9 local dates.
    assert daily["days_marked_max"] <= 9
    assert daily["oldest_day_age"] <= 8


def sold_streams() -> tuple[int, int]:
    """November streams of the six sold tracks: before the sale, and from it on (the buyer's)."""
    tracks = {e["play_id"]: e["track_id"] for e in data()["events"] if e["play_id"]}
    sold = {v["track_id"] for v in data()["track_versions"] if v["valid_from"] == pam.SALE}
    streams = [
        pid
        for pid, p in plays().items()
        if p["ms"] >= 30_000 and november(p) and tracks[pid] in sold
    ]
    after = sum(plays()[pid]["start"] >= pam.SALE for pid in streams)
    return len(streams) - after, after


def test_differences_count_each_play_or_listener_day_once() -> None:
    a = [{"play_id": "p1", "ms": 1}, {"play_id": "p2", "ms": 2}]
    b = [{"play_id": "p1", "ms": 9}, {"play_id": "p3", "ms": 3}]
    assert pam.differ(a, b, pam.PLAY) == 3  # p1 changed, p2 and p3 on one side only
    assert pam.differ(a, a, pam.PLAY) == 0


def test_hostile_loads_end_where_one_full_build_does(cap: Any) -> None:
    # Every plan change resent, every row loaded an hour late, one account and the label sale loaded
    # days late, the account and credit files sent twice, u0032's upgrade corrected and the old file
    # sent again, one load committing after a higher id, one build dying and rerun: the daily builds
    # still equal one full build, and each probe gives the recount.
    model = cap["hostile"]["model"]
    assert (model["rows_differ"], model["user_days_differ"]) == (0, 0)
    for clean in (
        "incomplete",
        "off_version",
        "shared_keys",
        "weights_off",
        "missing",
        "streams_old_label",
    ):
        assert model[clean] == 0, clean
    assert model["builds_flagged"] == 0
    assert model["unknown_listener"] == model["unknown_track"] == 0
    resent = [p for p in plays().values() if p["user"] == pam.RESENT]  # 55 over the two months
    corrected = datetime.fromisoformat(cap["hostile"]["input"]["corrected_effective"])
    assert model[pam.RESENT] == {
        "snapshot_plays": len(resent),
        "fact_plays": len(resent),
        "premium_from": corrected.isoformat(),
        "premium_plays": sum(p["start"] >= corrected for p in resent),
    }
    assert model["snapshot_plays"] == model["fact_plays"] == len(plays())
    # The resent account and credit files change neither the cohort nor the weighted streams.
    assert model["retention"] == {k: cap["retention"]["right"][k] for k in ("cohort", "retained")}
    assert model["weighted_streams"] == cap["bridge"]["streams"]
    assert model["buyer_streams"] == sold_streams()[1]  # 1,179 from 16 November on
    assert [r["streams"] for r in cap["track_history"] if r["label_id"] == "lb21"] == [
        sold_streams()[1]
    ]


def test_each_rule_taken_out_fails_on_the_hostile_loads(cap: Any) -> None:
    hostile = cap["hostile"]
    # Versions not deduplicated: the resent upgrade gives u0032 a second row with the same key.
    repeats = hostile["by_repeats"]
    assert repeats[pam.RESENT]["snapshot_plays"] > repeats[pam.RESENT]["fact_plays"]
    assert repeats["shared_keys"] > hostile["input"]["resent_changes"]
    # Every account and credit kept twice: twice the cohort, twice the weighted streams.
    assert repeats["retention"]["cohort"] == 2 * hostile["model"]["retention"]["cohort"]
    assert repeats["weighted_streams"] == 2 * hostile["model"]["weighted_streams"]
    # A high-water mark recorded before the build loses the out-of-order load and the rerun's, for
    # good, and the check over the loads not yet checked flags it.
    high = hostile["by_high_water"]
    assert high["missing"] > 0 and high["builds_flagged"] > 0
    assert high["rows_differ"] >= high["missing"]
    # A batch by stamp loses plays for good, and the completeness check flags it when it happens.
    stamp = hostile["by_stamp"]
    assert stamp["missing"] > 0 and stamp["builds_flagged"] == 1
    assert stamp["rows_differ"] >= stamp["missing"]
    # Days marked by events only: the late account and the late sale are never applied.
    late = hostile["by_events"]
    assert late["unknown_listener"] > 0 and late["rows_differ"] > 0
    assert late["buyer_streams"] + late["streams_old_label"] == hostile["model"]["buyer_streams"]
    assert late["unknown_listener"] <= sum(
        p["user"] == pam.LATE_ACCOUNT[0] for p in plays().values()
    )


def test_expired_raw_events_never_shrink_a_built_day(cap: Any) -> None:
    # Events before 1 November deleted, then a late October track version and plan change: the
    # build rebuilds only days whose events it still holds; the dimensions keep every listener and
    # track, as their source rows are kept.
    kept, told_nothing = cap["past_retention"]["model"], cap["past_retention"]["unannounced"]
    assert kept["after"] == kept["before"]
    assert kept["before"]["october"] == sum(p["day"] < NOVEMBER[0] for p in plays().values())
    assert (kept["before"]["listeners"], kept["before"]["tracks"]) == (pam.USERS, pam.TRACKS)
    assert kept["off_version"] == 0 and kept["oldest_day"] > kept["purged_before"]
    assert told_nothing["after"]["october"] < kept["before"]["october"]


def test_a_file_resent_unchanged_marks_no_day_and_a_correction_marks_both_times() -> None:
    con = pam.fresh()
    pam.load(con, data())
    pam.build_batch(con)
    files = ("accounts", "plan_changes", "track_versions", "credits")
    pam.load(con, {name: data()[name] for name in files}, 2)
    pam.build_batch(con)
    marked = con.execute("select count(*) from touched").fetchall()[0]
    first = next(c for c in data()["plan_changes"] if c["user_id"] == pam.RESENT)
    moved, written = pam.CORRECTED
    pam.load(
        con,
        {
            "plan_changes": [
                {**first, "effective_at": first["effective_at"] + moved, "updated_at": written}
            ]
        },
        3,
    )
    pam.build_batch(con)
    oldest = con.execute("select min(local_date), count(*) from touched").fetchall()[0]
    built = con.execute("select count(*), count(distinct load_id) from built_loads").fetchall()[0]
    con.close()
    assert marked == (0,)
    # The old time's days are rebuilt too, so plays between the two times go back to free.
    la = ZoneInfo("America/Los_Angeles")
    assert first["effective_at"].astimezone(la).date() <= oldest[0]
    assert oldest[0] < (first["effective_at"] + moved).astimezone(la).date()
    assert built == (3, 3)


def test_a_daily_build_reads_only_the_events_of_the_days_it_marks() -> None:
    # Three weeks of daily builds: the last reads the events of its marked days, a day either side.
    run = pam.daily(data(), stop=pam.FIRST_BUILD + timedelta(days=21))
    con = run.pop("con")
    one = con.execute(
        """select (select count(*) from events_clean),
                  (select count(distinct event_id) from events
                   where cast(event_at as date) in (select local_date + d from touched,
                                                    (values (-1), (0), (1)) r(d))),
                  (select count(distinct cast(event_at as date)) from events_clean),
                  (select count(distinct cast(event_at as date)) from events),
                  (select count(*) from touched)"""
    ).fetchone()
    con.close()
    assert one is not None
    read, window, dates_read, dates_all, days = one
    assert read == window
    assert 0 < days <= 9 and dates_read <= days + 2 < dates_all


def test_kept_keys_never_change_and_renumbered_ones_do(cap: Any) -> None:
    keys = cap["keys"]
    assert keys["kept"]["changed"] == keys["kept"]["other_listener"] == 0
    assert keys["renumbered"]["other_listener"] > 0
    assert 0 < keys["rows_other_listener"] < keys["rows"]


def test_a_late_plan_change_marks_its_days_without_events(cap: Any) -> None:
    alone = cap["billing_only"]
    assert alone["by_changes"]["off_version"] == 0 < alone["by_changes"]["days_marked"]
    assert alone["by_events"]["days_marked"] == 0 < alone["by_events"]["off_version"]


def test_the_royalty_month_closes_once_every_late_play_is_in(cap: Any) -> None:
    close = cap["month_close"]
    cut = datetime(2026, 12, 1, 12, tzinfo=UTC)
    seen = [p["seen"] for p in plays().values() if p["ms"] >= 30_000 and november(p)]
    assert close["on_1_december"] == sum(s <= cut for s in seen) < close["streams"]
    assert close["on_8_december"] == close["streams"] == len(seen)


def test_plays_and_streams_match_a_recount(cap: Any) -> None:
    month = [p for p in plays().values() if november(p)]
    assert cap["plays"]["plays"] == len(month)
    assert cap["plays"]["streams"] == sum(p["ms"] >= 30_000 for p in month)
    assert cap["plays"]["streams_without_end"] == sum(
        p["ms"] >= 30_000 and not p["ended"] for p in month
    )
    skips = sum(p.get("reason") == "skip" and p["ms"] < 30_000 for p in month)
    assert cap["plays"]["skips"] == skips


def test_active_listeners_by_local_and_utc_day_match_a_recount(cap: Any) -> None:
    day = date(2026, 11, 19)
    streams = [p for p in plays().values() if p["ms"] >= 30_000]
    local = {p["user"] for p in streams if p["day"] == day}
    utc = {p["user"] for p in streams if p["start"].astimezone(UTC).date() == day}
    assert (cap["day"]["local"], cap["day"]["utc"]) == (len(local), len(utc))
    assert cap["day"]["local"] != cap["day"]["utc"]


def test_mau_is_distinct_and_less_than_the_summed_days(cap: Any) -> None:
    streams = [p for p in plays().values() if p["ms"] >= 30_000 and november(p)]
    listeners = {p["user"] for p in streams}
    user_days = {(p["user"], p["day"]) for p in streams}
    assert cap["month"]["mau"] == len(listeners)
    assert cap["month"]["summed_dau"] == cap["month"]["active_user_days"] == len(user_days)
    assert cap["month"]["mau"] < cap["month"]["summed_dau"]
    assert cap["week"]["weekly"] < cap["week"]["summed_daily"]


def test_the_bridge_overcounts_and_the_weights_do_not(cap: Any) -> None:
    artists = Counter(c["track_id"] for c in data()["credits"])
    tracks = {e["play_id"]: e["track_id"] for e in data()["events"] if e["play_id"]}
    streams = [pid for pid, p in plays().items() if p["ms"] >= 30_000 and november(p)]
    assert cap["bridge"]["summed_over_artists"] == sum(artists[tracks[p]] for p in streams)
    assert cap["bridge"]["weighted"] == cap["bridge"]["streams"] == len(streams)
    assert [r["tracks"] for r in cap["credits"]] == [252, 37, 11]


def test_d7_retention_counts_signups_not_first_november_days(cap: Any) -> None:
    days = {(p["user"], p["day"]) for p in plays().values() if p["ms"] >= 30_000}
    cohort: list[tuple[str, date]] = []
    for a in data()["accounts"]:
        day0 = a["signup_at"].astimezone(ZoneInfo(a["home_tz"])).date()
        if date(2026, 11, 1) <= day0 <= date(2026, 11, 23):
            cohort.append((a["user_id"], day0))
    retained = sum((user, day0 + timedelta(days=7)) in days for user, day0 in cohort)
    assert cap["retention"]["right"] | {"rate": None} == {
        "cohort": len(cohort),
        "retained": retained,
        "rate": None,
    }
    # 23 of 150 is 15.3%; counting returning listeners as new gives a higher 199 of 784, 25.4%.
    assert cap["retention"]["right"]["rate"] == pam.pct(retained, len(cohort))
    assert cap["retention"]["wrong"]["rate"] > cap["retention"]["right"]["rate"]


def test_late_plan_changes_misplace_plays_only_by_arrival(cap: Any) -> None:
    by_model = {(r["model"], r["plan"]): r for r in cap["by_plan"]}
    for model in ("effective", "arrival", "current"):
        assert by_model[model, "free"]["plays"] + by_model[model, "premium"]["plays"] == len(
            [p for p in plays().values() if november(p)]
        )
    assert cap["repointed"] > 0
    assert cap["month_end"]["premium_known"] < cap["month_end"]["premium"]
    change = cap["example_change"]
    assert change["received_at"] > change["effective_at"]


def test_late_offline_plays_need_more_than_a_two_day_rebuild(cap: Any) -> None:
    late = cap["late"]
    assert late["in_first_build"] < late["with_two_day_rebuild"] < late["streams"]
    assert late["longest_wait_days"] <= 7  # the stated limit the rebuild covers
    assert (
        cap["sessions"]["split_by_day"] - cap["sessions"]["sessions"]
        == cap["sessions"]["across_midnight"]
    )


def test_the_example_play_is_offline_in_los_angeles_with_a_repeated_end(cap: Any) -> None:
    events = cap["example_play"]["events"]
    assert [e["event_type"] for e in events] == [
        "play_start",
        "play_progress",
        "play_end",
        "play_end",
    ]
    assert events[2]["event_id"] == events[3]["event_id"]
    assert {e["tz"] for e in events} == {"America/Los_Angeles"}
    start = datetime.fromisoformat(events[0]["local_at"]).replace(
        tzinfo=ZoneInfo("America/Los_Angeles")
    )
    assert start.date() != start.astimezone(UTC).date()  # an evening play: the next UTC day
    assert cap["example_play"]["fact"]["is_stream"] is True


def test_the_session_time_zone_changes_a_cast_to_date() -> None:
    con = duckdb.connect()
    con.execute("set TimeZone = 'UTC'")
    sql = "select cast(timestamptz '2026-11-07 04:29:45+00' as date)::varchar"
    assert con.execute(sql).fetchone() == ("2026-11-07",)
    con.execute("set TimeZone = 'America/Los_Angeles'")
    assert con.execute(sql).fetchone() == ("2026-11-06",)


def test_the_sql_file_names_each_step_the_run_executes() -> None:
    model, metrics = pam.steps("model"), pam.steps("metrics")
    assert list(model) == [
        "schema",
        "batch",
        "dim_user",
        "dim_track",
        "credit",
        "touched",
        "events_clean",
        "play",
        "fact_play",
        "sessions",
        "user_day",
        "done",
        "dim_user_by_arrival",
        "retention",
    ]
    assert "30000" in model["fact_play"]
    assert list(model)[1:12] == list(pam.BUILD)
    # The batch is the loads not yet built, by load_id, never a source's received_at or a highest
    # id; they are recorded as built only by the last step.
    assert "built_loads" in model["batch"] and "max(" not in model["batch"]
    assert "insert" not in model["batch"] and "insert into built_loads" in model["done"]
    assert "received_at" not in model["touched"]
    assert "row_number() over (order by user_id" not in model["dim_user"].split("insert")[0]
    assert {"bridge", "by_plan", "late", "month", "retention_wrong", "funnel"} <= set(metrics)


def test_a_rerun_writes_the_committed_file() -> None:
    assert capture_g19.capture() == json.loads(CAPTURE.read_text(encoding="utf-8"))
