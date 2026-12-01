---
id: postgres--pg19-autovacuum-threshold-formula
tool: postgres
claim: "The vacuum threshold is the base threshold plus scale factor times tuples, capped by a maximum."
url: https://www.postgresql.org/docs/19/routine-vacuuming.html
version: "19"
fetched: 2026-11-29
quote: "vacuum threshold = Minimum(vacuum max threshold, vacuum base threshold + vacuum scale factor * number of tuples)"
answers: []
---
