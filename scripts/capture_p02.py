"""P02 replication with transformation on PostgreSQL 16.

`uv run python scripts/capture_patterns.py p02` (add `--mutate` to drop the trim and lower-case
from the token and write results/batch9/mutant-p02.json). Needs Docker. Writes
data/patterns/p02/captured/capture.json. Steps s1 to s8 follow content/claims/p02.md.
"""

from functools import partial
from typing import Any

from sdde import masking
from sdde import pgcapture as pg

SQL = masking.SQL
S, T, KEYS = masking.S, masking.T, masking.KEYS
OUT = pg.ROOT / "data" / "patterns" / "p02" / "captured" / "capture.json"
NORMALISE = "lower(btrim(email))"


def joined(conn: pg.Conn) -> list[Any]:
    return pg.query(conn, T["join_tokens"])


def zones(conn: pg.Conn) -> dict[str, str]:
    return {row[0]: row[-1] for row in pg.query(conn, T["read_riders"])}


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    pg.script(conn, SQL / "001_schema.sql")
    select = dict(S)
    if mutate:
        for name in ("riders_masked", "tickets_masked"):
            assert NORMALISE in select[name]
            select[name] = select[name].replace(NORMALISE, "email")
    out: dict[str, Any] = {}
    with pg.session() as tgt, pg.session() as src:
        run = partial(masking.copy_masked, tgt, src, select)
        masking.copy_asis(tgt)
        run()
        out["s1"] = {
            "asis": masking.table(tgt, T["read_asis"]),
            "masked": {
                "riders": masking.table(tgt, T["read_riders"]),
                "tickets": masking.table(tgt, T["read_tickets"]),
            },
        }
        out["s2"] = {
            "matches": joined(tgt),
            "without_lower_trim": pg.query(src, S["join_raw"], {"key": KEYS[0]}),
        }
        guess = pg.run(src, S["guess_phones"], {"key": KEYS[0]})
        out["s3"] = dict(zip(guess["columns"], guess["rows"][0], strict=True))
        run(rider_key=KEYS[1])
        riders_only = joined(tgt)
        run(rider_key=KEYS[1], ticket_key=KEYS[1])
        out["s4"] = {"riders_new_key": riders_only, "tickets_too": joined(tgt)}
        run()

        ticket = {"ticket_id": "t5", "email": "chen@example.com", "topic": "lost item"}
        ids = partial(pg.query, tgt, T["read_tickets"])
        run(between=lambda: conn.execute(S["add_ticket"], ticket))  # type: ignore[arg-type]
        this_run = [row[0] for row in ids()]
        run()
        out["s5"] = {
            "added": ticket["ticket_id"],
            "this_run": this_run,
            "next_run": [row[0] for row in ids()],
        }

        move = {"rider_id": "u01", "home_zone": "south"}
        conn.execute(S["move_rider"], move)  # type: ignore[arg-type]
        before = zones(conn)
        cut = pg.session()
        cut.execute("BEGIN")
        masking.copy_masked(cut, src, select)  # a savepoint inside the open transaction
        inside = zones(cut)
        cut.close()  # no commit
        after = zones(conn)
        run()
        out["s6"] = {"before": before, "inside": inside, "after_crash": after, "rerun": zones(conn)}

        conn.execute(S["add_column"])  # type: ignore[arg-type]
        asis = pg.run(tgt, T["copy_asis"])
        run()
        masked = masking.table(tgt, T["read_riders"])
        out["s7"] = {"asis": asis, "masked_columns": masked["columns"],
                     "masked_rows": masked["rows"]}  # fmt: skip

        tgt.execute(T["as_analyst"])  # type: ignore[arg-type]
        out["s8"] = {
            "view": masking.table(tgt, T["read_view"]),
            "table": pg.run(tgt, T["read_table"]),
        }
        tgt.execute(T["reset_role"])  # type: ignore[arg-type]
    return (
        {
            "sql": {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.glob("*.sql"))},
            "demo_keys": list(KEYS),
        }
        | out
        | {"estimate": masking.estimate()}
    )


def main(mutate: bool = False) -> int:
    out = pg.ROOT / "results" / "batch9" / "mutant-p02.json" if mutate else OUT
    return pg.server(partial(capture, mutate=mutate), out)
