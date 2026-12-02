---
id: airflow--backfill-reprocess-behavior
tool: airflow
claim: "An Airflow backfill reprocesses none, failed or completed runs, and creates no run for a date whose latest run is still running or queued."
url: https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/backfill.html#control-over-data-reprocessing
version: "3.4.0"
fetched: 2026-11-26
quote: "Missing Runs (none) - if there's already a run for this logical date, do not create another, no matter the state Missing and Errored Runs (failed) - if a run exists and is failed, create a new run for this date All Runs (completed) - if a run exists and is completed or failed, create a new run for this date If the latest run is still running or is queued, we do not create another run, no matter the chosen reprocessing behavior."
answers: []
---
