-- finish a run: only its own row, only while it is still running
UPDATE runs
SET status = $status, finished_at = $as_of, rows_out = $rows_out, error = $error
WHERE run_id = $run_id AND status = 'running';
