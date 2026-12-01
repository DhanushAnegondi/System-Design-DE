select * from (
  select
    operation,
    summary['total-records']::bigint
      as total,
    summary['total-records']::bigint
    - lag(
    summary['total-records']::bigint
    ) over (order by committed_at)
      as change
  from snapshots
) where change < 0;
