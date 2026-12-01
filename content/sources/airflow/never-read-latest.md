---
id: airflow--never-read-latest
tool: airflow
claim: "A task should read a named partition, not the latest data."
url: https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html#creating-a-task
version: "stable"
fetched: 2026-11-27
quote: "Never read the latest available data in a task. Someone may update the input data between re-runs"
answers: [P17]
---
