select
  (select count(*) from orders)
    as scanned,
  (select sum(record_count)
     from files
     -- data files, not delete files
     where content = 0) as in_files,
  (select summary['total-records']
     from snapshots
     order by committed_at desc
     limit 1) as in_snapshot;
