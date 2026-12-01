---
id: airflow--create-cron-data-intervals
tool: airflow
claim: "create_cron_data_intervals is False by default; switching a Dag from the trigger to the data-interval timetable skips one period."
url: https://airflow.apache.org/docs/apache-airflow/stable/configurations-ref.html#create-cron-data-intervals
version: "3.4.0"
fetched: 2026-11-29
quote: "create_cron_data_intervals [...] Whether to create DAG runs that span an interval or one single point in time for cron schedules [...] the next scheduled run skips one period past the most recent CronTriggerTimetable run to avoid colliding with its logical date. [...] Default: False"
answers: []
---
