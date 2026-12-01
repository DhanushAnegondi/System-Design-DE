# Planted defects: data day 2026-11-28

Seed in `src/sdde/observability.py`; written out by `scripts/capture_observability.py`. No randomness.

| Defect | Run id | What finds it |
|---|---|---|
| `build_rides_clean` attempt 1 fails | run-101 (incident) | `open_alert.sql` |
| heartbeat 25 minutes old, still `running` | run-101 (crash) | `silent.sql` |
| older attempt reports success late | run-101 (old_attempt_reports_late) | the alert stays open |
| a dataset read back into the job that feeds it | run-001 (cycle) | `downstream.sql` still ends |
