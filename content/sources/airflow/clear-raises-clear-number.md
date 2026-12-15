---
id: airflow--clear-raises-clear-number
tool: airflow
claim: "In Airflow 3.4, clearing a Dag run's tasks raises the run's clear_number by one; a task retry does not."
url: https://github.com/apache/airflow/blob/3.4.0/airflow-core/src/airflow/models/taskinstance.py
version: "3.4.0"
fetched: 2026-12-14
quote: "Always update clear_number and queued_at when clearing tasks, regardless of state"
answers: []
---
