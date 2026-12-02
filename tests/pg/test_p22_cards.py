"""The P22 page's SQL cards, executed as printed by psql on PostgreSQL 16 (PG=1).

The text is read out of the page's own source, so a card that cannot run fails here. The container
is this module's own and is removed afterwards. `P22_MUTATE=begin` drops the isolation level from
every BEGIN.
"""

import hashlib
import hmac
import os
import re
import subprocess
import time
from collections.abc import Iterator

import pytest

from sdde import pgcapture as pg

pytestmark = pytest.mark.pg

SOURCE = (
    pg.ROOT / "site" / "src" / "components" / "stages" / "anonymize-or-pseudonymize" / "data.tsx"
)
NAME = "sdde-p22-cards"
LOCK = 220022
CARD = re.compile(r'<CodeCard lang="sql" caption="([^"]+)">\{`([^`]*)`\}</CodeCard>')
ISOLATION = "BEGIN ISOLATION LEVEL READ COMMITTED;"

TABLES = "Tables the SQL here uses"
TOKEN = "Keyed token: key1 is the secret key"
MAPPING = "Random token: add it if new, then read it"
BLOCKED = "Rows of erased riders: expect 0"
ERASE = "Erasure: one transaction"
LOAD = "Loader: same lock, shared"
EXPAND = "Step 2: add the new form of every blocked token"
CONVERT = "Step 4: convert the rows, safe to run again"
PUBLISH = "Publish: count, check the key version, write"


def cards() -> dict[str, str]:
    text = SOURCE.read_text(encoding="utf-8")
    found = {caption: body for caption, body in CARD.findall(text)}
    for body in found.values():
        # Nothing the page would change before showing it, so the file text is the shown text.
        assert not any(mark in body for mark in ("${", "\\", "--", "/*"))
    if os.environ.get("P22_MUTATE") == "begin":
        found = {c: b.replace(ISOLATION, "BEGIN;") for c, b in found.items()}
    return found


def docker(*args: str, stdin: str | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["docker", *args],
        input=stdin,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=600,
    )


def command(db: str, variables: dict[str, object]) -> list[str]:
    args = ["exec", "-i", NAME, "psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"]
    args += ["-h", "127.0.0.1", "-U", "postgres", "-d", db]
    for key, value in variables.items():
        args += ["-v", f"{key}={value}"]
    return args


def psql(db: str, statements: str, **variables: object) -> list[str]:
    done = docker(*command(db, variables), stdin=statements)
    assert done.returncode == 0, done.stderr
    return done.stdout.split()


@pytest.fixture(scope="module")
def server() -> Iterator[None]:
    made = docker(
        "run", "--detach", "--name", NAME, "-e", "POSTGRES_HOST_AUTH_METHOD=trust", "postgres:16.10"
    )
    assert made.returncode == 0, made.stderr
    try:
        deadline = time.monotonic() + 120
        # Over TCP: the first-start server of initdb listens on the socket only.
        while docker("exec", NAME, "pg_isready", "-h", "127.0.0.1").returncode:
            assert time.monotonic() < deadline, "PostgreSQL never became ready"
            time.sleep(0.5)
        yield
    finally:
        docker("rm", "--force", "--volumes", NAME)


@pytest.fixture
def db(server: None, request: pytest.FixtureRequest) -> str:
    name = re.sub(r"\W", "_", request.node.name).lower()[:60]
    psql("postgres", f"CREATE DATABASE {name};")
    psql(name, cards()[TABLES])
    return name


def mac(key: str, data: bytes) -> bytes:
    return hmac.new(key.encode(), data, hashlib.sha256).digest()


def bytea(value: bytes) -> str:
    return "\\x" + value.hex()


ASHA = mac("k1", b"asha@example.com")


def load(db: str, token: bytes, version: int = 1, trip: str = "late") -> None:
    psql(
        db,
        cards()[LOAD],
        lock=LOCK,
        token=bytea(token),
        version=version,
        trip_id=trip,
        zone="z1",
        birth_year=2000,
        ride_day="2026-11-01",
    )


def erase(db: str, token: bytes, version: int = 1) -> None:
    psql(db, cards()[ERASE], lock=LOCK, token=bytea(token), version=version)


def rows_of(db: str, token: bytes) -> list[str]:
    return psql(db, f"SELECT count(*) FROM trips WHERE token = '{bytea(token)}';")


def z1(db: str, version: int = 1) -> None:
    """23 riders: 12 born 2000, 9 born 1990, 2 born 1981."""
    psql(
        db,
        f"""INSERT INTO trips (trip_id, token, key_version, zone, birth_year, ride_day)
SELECT 't' || n, sha256(convert_to('rider' || n, 'UTF8')), {version}, 'z1',
  CASE WHEN n <= 12 THEN 2000 WHEN n <= 21 THEN 1990 ELSE 1981 END, DATE '2026-11-02'
FROM generate_series(1, 23) AS n;""",
    )


PERIOD = {"period": "2026-11", "first": "2026-11-01", "last": "2026-11-30"}
WRITTEN = """SELECT 'period:' || period FROM release_periods
UNION ALL
SELECT period || '/' || zone || '/' || age_band || '/' || riders FROM release_cells
ORDER BY 1;"""
RELEASED = ["2026-11/z1/20-29/12", "2026-11/z1/30-49/11", "period:2026-11"]


def publish(db: str) -> list[str]:
    psql(db, cards()[PUBLISH], **PERIOD)
    return psql(db, WRITTEN)


def test_every_sql_card_is_covered() -> None:
    assert sorted(cards()) == sorted(
        [TABLES, TOKEN, MAPPING, BLOCKED, ERASE, LOAD, EXPAND, CONVERT, PUBLISH]
    )


def test_engine(server: None) -> None:
    assert psql("postgres", "SHOW server_version_num;")[0].startswith("16")


def test_token_mapping_and_blocked_check(db: str) -> None:
    psql(db, "INSERT INTO riders (email) VALUES ('Asha@Example.com ');")
    assert psql(db, cards()[TOKEN], key1="k1") == [bytea(ASHA)]
    first = psql(db, cards()[MAPPING], email="Asha@Example.com ")
    assert psql(db, cards()[MAPPING], email="asha@example.com") == first
    assert len(first) == 1
    load(db, ASHA)
    assert psql(db, cards()[BLOCKED]) == ["0"]
    psql(db, f"INSERT INTO block_list VALUES ('{bytea(ASHA)}', 1);")
    assert psql(db, cards()[BLOCKED]) == ["1"]


def test_erase_then_load_and_replay(db: str) -> None:
    load(db, ASHA)
    erase(db, ASHA)
    erase(db, ASHA)  # a retry changes nothing
    load(db, ASHA)
    assert rows_of(db, ASHA) == ["0"]


def test_expand_and_convert_run_again_safely(db: str) -> None:
    other = mac("k1", b"rider02@example.com")
    load(db, other, trip="a")
    erase(db, ASHA)
    psql(db, cards()[EXPAND], lock=LOCK, key2="k2")
    psql(db, cards()[EXPAND], lock=LOCK, key2="k2")
    assert psql(db, "SELECT key_version || ':' || token FROM block_list ORDER BY 1;") == [
        f"1:{bytea(ASHA)}",
        f"2:{bytea(mac('k2', ASHA))}",
    ]
    for _ in range(2):
        psql(db, cards()[CONVERT], lock=LOCK, key2="k2")
        assert psql(db, "SELECT key_version || ':' || token FROM trips;") == [
            f"2:{bytea(mac('k2', other))}"
        ]
    load(db, mac("k2", ASHA), version=2)
    assert rows_of(db, mac("k2", ASHA)) == ["0"]


def test_publish_one_key_version_once(db: str) -> None:
    z1(db)
    assert publish(db) == RELEASED
    psql(db, "DELETE FROM trips WHERE trip_id = 't1';")  # an erasure, then a rerun
    assert publish(db) == RELEASED


def test_publish_holds_a_mixed_period(db: str) -> None:
    z1(db)
    for n in range(1, 4):  # three riders with one more trip each under the new token
        load(db, mac("k2", f"rider{n}".encode()), version=2, trip=f"new{n}")
    assert publish(db) == []


def test_publish_writes_nothing_for_an_empty_period(db: str) -> None:
    assert publish(db) == []
    z1(db)
    psql(db, "UPDATE trips SET ride_day = DATE '2026-10-31';")
    assert publish(db) == []


def test_publish_writes_nothing_when_every_group_is_small(db: str) -> None:
    for n in range(4):
        load(db, mac("k1", f"rider{n}".encode()), trip=f"t{n}")
    assert publish(db) == []


class Held:
    """A psql session that has run a card up to its COMMIT and still holds its locks."""

    def __init__(self, db: str, statements: str, **variables: object) -> None:
        self.process = subprocess.Popen(
            ["docker", *command(db, variables)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
        )
        assert self.process.stdin
        self.process.stdin.write(statements + "\n")
        self.process.stdin.flush()

    def finish(self, tail: str = "") -> None:
        _, errors = self.process.communicate(tail, timeout=60)
        assert self.process.returncode == 0, errors


def until(db: str, condition: str, *sessions: Held) -> None:
    deadline = time.monotonic() + 30
    query = f"SELECT count(*) FROM pg_stat_activity WHERE datname = '{db}' AND {condition};"
    while psql("postgres", query) == ["0"]:
        assert all(s.process.poll() is None for s in sessions), "a session ended early"
        assert time.monotonic() < deadline, f"never seen: {condition}"
        time.sleep(0.2)


def held(card: str) -> str:
    body, commit, rest = card.rpartition("COMMIT;")
    assert commit and not rest.strip()
    return body


def loader_variables() -> dict[str, object]:
    return {
        "lock": LOCK,
        "token": bytea(ASHA),
        "version": 1,
        "trip_id": "late",
        "zone": "z1",
        "birth_year": 2000,
        "ride_day": "2026-11-01",
    }


ERASE_VARIABLES: dict[str, object] = {"lock": LOCK, "token": bytea(ASHA), "version": 1}


def strict_sessions(db: str) -> None:
    """Every new session starts at Repeatable Read unless its BEGIN says otherwise."""
    psql(db, f"ALTER DATABASE {db} SET default_transaction_isolation = 'repeatable read';")


def test_erasure_waits_for_a_loader_then_deletes_its_row(db: str) -> None:
    strict_sessions(db)
    loader = Held(db, held(cards()[LOAD]), **loader_variables())
    until(db, "state = 'idle in transaction' AND query LIKE '%INSERT INTO trips%'", loader)
    eraser = Held(db, cards()[ERASE], **ERASE_VARIABLES)
    until(db, "wait_event = 'advisory'", loader, eraser)
    loader.finish("COMMIT;\n")
    eraser.finish()
    assert rows_of(db, ASHA) == ["0"]


def test_loader_waits_for_an_erasure_then_skips_the_rider(db: str) -> None:
    strict_sessions(db)
    eraser = Held(db, held(cards()[ERASE]), **ERASE_VARIABLES)
    until(db, "state = 'idle in transaction' AND query LIKE '%DELETE FROM trips%'", eraser)
    loader = Held(db, cards()[LOAD], **loader_variables())
    until(db, "wait_event = 'advisory'", eraser, loader)
    eraser.finish("COMMIT;\n")
    loader.finish()
    assert rows_of(db, ASHA) == ["0"]


def test_second_publisher_waits_then_writes_nothing(db: str) -> None:
    z1(db)
    first = Held(db, "BEGIN;\n" + cards()[PUBLISH] + "\n", **PERIOD)
    until(db, "state = 'idle in transaction' AND query LIKE '%release_cells%'", first)
    second = Held(db, cards()[PUBLISH], **PERIOD)
    until(db, "wait_event_type = 'Lock'", first, second)
    first.finish("COMMIT;\n")
    second.finish()
    assert psql(db, WRITTEN) == RELEASED


def test_rebuild_blocks_the_cleaned_form_from_the_erasure_record(db: str) -> None:
    """Old tokens hashed the email as typed; an old block entry misses the cleaned form."""
    typed, clean = b"Asha@Example.com ", b"asha@example.com"
    old = hashlib.sha256(typed).digest()
    new = mac("k2", hashlib.sha256(clean).digest())
    psql(db, f"INSERT INTO block_list VALUES ('{bytea(old)}', 1);")

    erase(db, mac("k2", old), version=2)  # only the old entry carried over: the rider returns
    load(db, new, version=2)
    assert rows_of(db, new) == ["1"]

    erase(db, new, version=2)  # the cleaned form of the recorded email
    load(db, new, version=2, trip="replay")
    assert rows_of(db, new) == ["0"]
