# Planted defects, case orders

Written by hand before the generator. Every expected number below follows from the rows stated here and the load
windows, not from any code. The generator plants these rows exactly; the other 291 orders are random.

## Load windows (extract by `updated_at`, from inclusive, to exclusive)

| Load | Window | Overlap 10 min applied |
|---|---|---|
| load_0001 | 2026-11-23T00:00 to 2026-11-24T00:00 | none |
| load_0002 | 2026-11-24T00:00 to 01:00 | none |
| load_0003 | 2026-11-24T01:00 to 02:00 | from becomes 00:50 |

## Planted rows

All times are UTC. Day 1 is 2026-11-23, day 2 is 2026-11-24.

| Order | Defect | Changes (status at time) | Applied late |
|---|---|---|---|
| ord_4977 | DQ-1 | placed day2 00:40:00, paid day2 00:56:00, shipped day2 04:56:00 | no |
| ord_4821 | DQ-2 | placed day1 20:00:00, paid day1 20:10:00, refunded day2 00:53:00 | the refund, after load_0002 |
| ord_5012 | DQ-5 | placed day2 01:10:00, paid day2 01:20:00, shipped day2 05:00:00 | no |
| ord_4830 | DQ-4 | placed day1 09:00:00, cancelled day1 09:30:00 | no |
| ord_4851 | DQ-4 | placed day1 10:00:00, cancelled day1 10:30:00 | no |
| ord_4872 | DQ-4 | placed day1 11:00:00, cancelled day1 11:30:00 | no |
| ord_4893 | DQ-4 | placed day1 12:00:00, cancelled day1 12:30:00 | no |
| ord_4914 | DQ-4 | placed day1 13:00:00, cancelled day1 13:30:00 | no |
| ord_4935 | DQ-4 | placed day1 14:00:00, cancelled day1 14:30:00 | no |

## Defects and expected effects

"Step" is the load run in which the effect shows; trace step ids are assigned by P1-12. "Naive" appends every
extract; "idempotent" merges by `order_id`. A number is that defect's own contribution.

| Id | Defect | order_id | File | Step | Expected numbers | Test (in `tests/data/test_orders_generator.py` unless named) |
|---|---|---|---|---|---|---|
| DQ-1 | Overlap duplicate: updated at 00:56, inside both extracts | ord_4977 | extract load_0002.csv and load_0003.csv | load_0003 run 1 | in 2 extracts; naive +1 row; idempotent +0 | `test_dq1_overlap_order`; later `tests/capture/test_pg_extracts.py` |
| DQ-2 | Backdated refund: `updated_at` 00:53, applied after load_0002 ran | ord_4821 | extract load_0003.csv | load_0003 run 1 | without overlap target keeps `paid` (0 extracts after load_0001 carry it); with overlap target is `refunded` | `test_dq2_backdated_refund`; later `tests/capture/test_iceberg_capture.py` |
| DQ-3 | Rerun: load_0003 runs twice on the same file | all rows of load_0003 | extract load_0003.csv | load_0003 run 2 | naive grows by exactly the data row count of load_0003.csv (duplicate row included); idempotent grows by 0 rows and 0.00 amount | later `tests/capture/test_iceberg_capture.py` |
| DQ-4 | Backfill: day 1 reloaded without orders cancelled within 1 h | ord_4830, ord_4851, ord_4872, ord_4893, ord_4914, ord_4935 | orders.csv, order_changes.csv | backfill | day 1 partition drops by 6 rows; day 2 unchanged | `test_dq4_day1_cancellations` |
| DQ-5 | Extract retried and appended: one row twice | ord_5012 | extract load_0003.csv | load_0003 run 1 | uniqueness check reports 1 duplicate in the extract, 0 in the target; naive +1 row per run of load_0003 | `test_dq5_target_order`; later `tests/capture/test_pg_extracts.py` |

Why the numbers hold:

- DQ-1: 00:56 is below 01:00 (load_0002) and at or above 00:50 (load_0003), and the next change is 04:56, after both.
- DQ-2: 00:53 is below 01:00 but the change did not exist when load_0002 ran; a window starting 01:00 misses it, one
  starting 00:50 catches it.
- DQ-4: the generator cancels no other day 1 order, so the count is the six rows above.
- DQ-5: 01:20 is in load_0003 only, so the single appended copy is the only duplicate of that order.
- No other change falls in day 2 00:50 up to 01:00, so DQ-1 is the only order in both load_0002 and load_0003 because
  of the overlap, and DQ-2 is the only one the overlap rescues.

Naive row totals also grow when an order changes in two different windows (ordinary updates, not planted). Those
are not defects and are not counted above; capture tests derive them from the extract files.
