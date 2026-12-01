---
id: airflow--callbacks-worker-only
tool: airflow
claim: "Callbacks run only for state changes made by a worker's execution, not for changes set in the CLI or UI."
url: https://airflow.apache.org/docs/apache-airflow/stable/administration-and-deployment/logging-monitoring/callbacks.html
version: "3.4.0"
fetched: 2026-11-29
quote: "Callback functions are only invoked when the Dag or task state changes due to execution by a worker. As such, Dag and task changes set by the command line interface (CLI) or user interface (UI) do not execute callback functions."
answers: []
---
