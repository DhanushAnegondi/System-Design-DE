# Planted defects: batch 2026-11-28, revision 1

Seed in `src/sdde/quality.py`; written out by `scripts/capture_quality_checks.py`. No randomness.

| Defect | Ride ids | Check that finds it |
|---|---|---|
| listed, not stored | R101, R102, R103 | completeness |
| stored twice, identical rows | R001, R002, R003 | uniqueness |
| empty fare | R010, R020, R030, R040 | validity |
| negative fare | R050, R060 | validity |
| station `S99`, not in `stations` | R201, R202, R203, R204, R205 | consistency |

The other cases (empty batch, no manifest, zero-ride manifest, retries, correction, event after the load) are built
in `scripts/capture_quality_checks.py`.
