---
id: airflow--success-leaf-can-hide-failure
tool: airflow
claim: "A successful all_done leaf task can mark the Dag run successful although a task in the middle failed."
url: https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dag-run.html#dag-run-status
version: "stable"
fetched: 2026-11-27
quote: "if you have a leaf task with trigger rule “all_done”, it will be executed regardless of the states of the rest of the tasks and if it will succeed, then the whole Dag Run will also be marked as success, even if something failed in the middle."
answers: [P18]
---
