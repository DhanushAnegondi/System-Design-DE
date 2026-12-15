---
id: airflow--backfill-clears-existing-run
tool: airflow
claim: "In Airflow 3.4, a backfill that reprocesses a date that already has a run clears that existing Dag run, keeping its run id, instead of creating a new one."
url: https://github.com/apache/airflow/blob/3.4.0/airflow-core/src/airflow/models/backfill.py
version: "3.4.0"
fetched: 2026-12-14
quote: "Clear the existing Dag run and update backfill metadata."
answers: []
---
