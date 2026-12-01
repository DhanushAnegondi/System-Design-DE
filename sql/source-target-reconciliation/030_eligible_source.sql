-- Proposed: the captured pipeline does not run this. The source side of the corrected day:
-- load the snapshot as source_snapshot, then 010 and 020 read this view unchanged.
create temporary view source as
select *
from source_snapshot
where not (
    placed_at >= timestamp '2026-11-23 00:00:00+00'
    and placed_at < timestamp '2026-11-24 00:00:00+00'
    and status = 'cancelled'
    and updated_at - placed_at <= interval '1 hour'
)
