"""P12 enrichment joins: a simulation of the documented behaviour. No engine, no watermarks.

Times are "YYYY-MM-DD HH:MM" strings, so they compare as text.
"""

from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any

Row = dict[str, Any]


def price_at(prices: list[Row], zone: str, when: str) -> int | None:
    """The version in force at `when`; a version counts from its time, inclusive (our rule)."""
    versions = [p for p in prices if p["zone"] == zone and p["valid_from"] <= when]
    if not versions:
        return None
    return max(versions, key=lambda p: p["valid_from"])["cents_per_minute"]


def _priced(rides: list[Row], prices: list[Row], time_column: str) -> list[Row]:
    """Left join: a ride with no price keeps an empty one."""
    out: list[Row] = []
    for ride in rides:
        price = price_at(prices, ride["zone"], ride[time_column])
        cents = None if price is None else price * ride["minutes"]
        out.append(
            {"ride": ride["ride"], "zone": ride["zone"], "cents_per_minute": price, "cents": cents}
        )
    return out


def lookup(rides: list[Row], prices: list[Row]) -> list[Row]:
    """Static: the price when the ride is handled."""
    return _priced(rides, prices, "handled")


def temporal(rides: list[Row], prices: list[Row]) -> list[Row]:
    """Temporal: the price when the ride ended."""
    return _priced(rides, prices, "ended")


def interval(rides: list[Row], payments: list[Row], minutes: int = 10) -> list[list[str]]:
    """Inner join: same ride, paid from its end to `minutes` after it, both ends included."""
    out: list[list[str]] = []
    for ride in rides:
        ended = datetime.fromisoformat(ride["ended"])
        for paid in payments:
            at = datetime.fromisoformat(paid["at"])
            if paid["ride"] == ride["ride"] and ended <= at <= ended + timedelta(minutes=minutes):
                out.append([ride["ride"], at.strftime("%H:%M")])
    return out


def joined(join: Callable[[], list[Row]]) -> Row:
    """Left and inner results of one price join, and the total of the priced rides."""
    left = join()
    inner = [row for row in left if row["cents"] is not None]
    return {"left": left, "inner": inner, "total": sum(row["cents"] for row in inner)}


def estimate() -> dict[str, int]:
    """Assumed: 100 rides a second, 200 bytes each, ride side only, engine overhead not counted."""
    rows_day, rows_10 = 100 * 86_400, 100 * 600
    return {
        "rows_day": rows_day,
        "bytes_day": rows_day * 200,
        "rows_10_minutes": rows_10,
        "bytes_10_minutes": rows_10 * 200,
    }
