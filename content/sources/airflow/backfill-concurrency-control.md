---
id: airflow--backfill-concurrency-control
tool: airflow
claim: "Setting max_active_runs on an Airflow backfill caps concurrent backfill Dag runs independently of the Dag's own max_active_runs limit."
url: https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/backfill.html#concurrency-control
version: "3.4.0"
fetched: 2026-11-26
quote: "You can set max_active_runs on a backfill and it will control how many Dag runs in the backfill can run concurrently. Backfill max_active_runs is applied independently of the Dag max_active_runs setting."
answers: []
---
