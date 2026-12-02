"""`make capture-pg`: replay the orders history into Postgres in Docker and write the captures."""

import argparse
import subprocess
import sys
from pathlib import Path

import psycopg

from sdde.capture import pg

ROOT = Path(__file__).resolve().parents[1]
COMPOSE = ("docker", "compose", "--file", str(ROOT / "docker-compose.yml"))


def compose(*args: str) -> bool:
    try:
        return subprocess.run([*COMPOSE, *args]).returncode == 0
    except OSError as exc:
        print(f"error: cannot run docker: {exc}", file=sys.stderr)
        return False


def fail(code: int, message: str) -> int:
    print(f"error: {message}", file=sys.stderr)
    return code


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    data = ROOT / "data" / "orders"
    parser.add_argument("--assumptions", type=Path, default=data / "assumptions.yaml")
    parser.add_argument("--generated", type=Path, default=data / "generated")
    parser.add_argument("--out", type=Path, default=data / "captured")
    parser.add_argument("--port", type=int, default=55432)
    parser.add_argument(
        "--no-compose", action="store_true", help="use a server already listening on --port"
    )
    args = parser.parse_args()  # exits 2 on a bad argument
    try:
        overlap = pg.load_overlap(args.assumptions)
        history = pg.read_history(args.generated)
    except pg.InputError as exc:
        return fail(2, str(exc))

    managed = not args.no_compose
    try:
        if managed and not compose("up", "--detach", "--wait", "--wait-timeout", "120"):
            return fail(1, "docker compose could not start Postgres")
        with pg.connect(args.port) as conn:
            files = pg.capture(conn, history, overlap)
    except psycopg.OperationalError as exc:
        return fail(1, f"cannot reach Postgres at 127.0.0.1:{args.port}: {exc}")
    except (psycopg.Error, pg.CaptureError) as exc:
        return fail(1, f"capture failed: {exc}")
    finally:
        if managed and not compose("down"):
            print("warning: docker compose down failed", file=sys.stderr)

    try:
        for name, content in files.items():
            path = args.out / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
    except OSError as exc:
        return fail(1, f"cannot write {args.out}: {exc}")
    shown = args.out.relative_to(ROOT).as_posix() if args.out.is_relative_to(ROOT) else args.out
    print(f"wrote {len(files)} files to {shown}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
