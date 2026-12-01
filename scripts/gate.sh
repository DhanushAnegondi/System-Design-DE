#!/usr/bin/env bash
# Batch gate. Usage: bash scripts/gate.sh results/<batch>/gate
# Build, unit tests, lint, types, built-page checks, then the four layout specs against the built site.
set -u
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/$1"
port="${GATE_PORT:-4311}" # set GATE_PORT when someone is already serving on 4311
mkdir -p "$out"
step() { name=$1; shift; "$@" >"$out/$name.txt" 2>&1; echo "$name exit $?"; }

cd "$root/site" || exit 1
rm -rf .next out # only the gate's own dirs: parallel lanes keep their .next-w<N> (ledger/lanes.md)
step build npm run build
step vitest npx vitest run
step lint npm run lint
step typecheck npm run typecheck
cd "$root" || exit 1
step check-site uv run python scripts/check_site.py
step check-tests uv run pytest -q tests/tools/test_catalog.py tests/tools/test_loops.py tests/tools/test_check_site.py tests/test_model_usage.py

cd "$root/site" || exit 1
SPECS="e2e/ux-laws e2e/board-text e2e/board-threads e2e/stage-threads"
serve_up() { python -m http.server $port -d out >"$out/serve.log" 2>&1 & sleep 5; }
serve_down() {
  pid=$(netstat -ano | grep -E "[:.]$port .*LISTENING" | awk '{print $NF}' | head -1)
  [ -n "$pid" ] && taskkill //F //PID "$pid" >/dev/null
}
serve_up
if ! PORT=$port npx playwright test $SPECS --workers=3 --fully-parallel >"$out/e2e.txt" 2>&1; then
  # A crashed server or a slow machine: restart it and rerun only what failed, one at a time.
  serve_down; serve_up
  PORT=$port step e2e-rerun npx playwright test $SPECS --last-failed --workers=1
else
  echo "e2e exit 0"
fi
serve_down
echo "gate done"
