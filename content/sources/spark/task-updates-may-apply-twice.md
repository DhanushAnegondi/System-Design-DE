---
id: spark--task-updates-may-apply-twice
tool: spark
claim: "Inside transformations a task's accumulator update may be applied more than once on re-execution; inside actions it is applied once."
url: https://spark.apache.org/docs/latest/rdd-programming-guide.html
version: "4.3.0"
fetched: 2026-11-29
quote: "For accumulator updates performed inside actions only, Spark guarantees that each task’s update to the accumulator will only be applied once, i.e. restarted tasks will not update the value. In transformations, users should be aware of that each task’s update may be applied more than once if tasks or job stages are re-executed."
answers: []
---
