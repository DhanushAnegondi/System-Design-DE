# Planted defects: feed `rides`, week of 2026-11-23, judged at 2026-11-29 04:00

Seed in `src/sdde/freshness.py`; written out by `scripts/capture_freshness_volume.py`. No randomness.

| Defect | Data day | What finds it |
|---|---|---|
| attempt 1 failed, attempt 2 succeeded | 2026-11-23 | nothing to flag: `on_time`, `ok` |
| short load, 610 rows | 2026-11-24 | volume |
| load never ran, no run row | 2026-11-25 | arrival (`missing`) |
| finished 05:40, due 03:00 | 2026-11-26 | arrival (`late`) |
| success with 0 rows | 2026-11-27 | volume |
| normal Saturday that a trailing average flags | 2026-11-28 | `trailing_mean.sql` (a false alarm) |
