---
id: airflow--max-active-runs-per-dag
tool: airflow
claim: "max_active_runs_per_dag caps active runs of one Dag, default 16; max_active_runs sets it on one Dag."
url: https://airflow.apache.org/docs/apache-airflow/stable/configurations-ref.html
version: "stable"
fetched: 2026-11-27
quote: "The maximum number of active DAG runs per DAG. The scheduler will not create more DAG runs if it reaches the limit. This is configurable at the DAG level with max_active_runs, which is defaulted as [core] max_active_runs_per_dag. [...] Default: 16"
answers: [P20]
---
