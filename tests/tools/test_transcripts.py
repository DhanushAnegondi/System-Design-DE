from pathlib import Path

from sdde.obs.transcripts import render_sessions

FIXTURES = Path(__file__).resolve().parent / "fixtures"

# Summed by hand. m1 spans two lines (one tool block each) and its usage counts once:
# input 10+1, output 20+2, cache read 300+3, cache write 40+4, total 380.
EXPECTED = """\
## Claude sessions

Cost not computed: no committed price table. Sorted by total tokens.

| run_id | title | session | model | input | output | cache read | cache write | total \
| tool calls |
|---|---|---|---|---|---|---|---|---|---|
| - | - | agent-a | claude-haiku-5-5 | 5 | 6 | 700 | 8 | 719 | - |
| demo-run.1 | Demo title | s1 | claude-sonnet-5-5 | 11 | 22 | 303 | 44 | 380 | Bash 2, Read 1 |

Sessions: 2. Input 16, output 28, cache read 1003, cache write 52.

## Non-Claude runs

| run_id | agent | model | tokens |
|---|---|---|---|
| r2 | checker | gemini-4-hydrogen | tokens not available |
"""


def test_sessions_match_the_hand_sums_and_leak_no_prompt() -> None:
    out = render_sessions(
        FIXTURES / "projects", Path("D:/w/Demo ( x )"), [FIXTURES / "sessions_runs.jsonl"]
    )
    assert out == EXPECTED
    assert "SECRET" not in out
