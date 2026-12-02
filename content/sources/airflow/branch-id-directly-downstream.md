---
id: airflow--branch-id-directly-downstream
tool: airflow
claim: "A branch function must return the id of a directly downstream task."
url: https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dags.html#branching
version: "stable"
fetched: 2026-11-27
quote: "The task_id returned by the Python function has to reference a task directly downstream from the @task.branch decorated task."
answers: [P19]
---
