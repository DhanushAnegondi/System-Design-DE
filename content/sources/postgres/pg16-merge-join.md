---
id: postgres--pg16-merge-join
tool: postgres
claim: "A merge join needs both inputs ordered on the join keys, from an explicit sort step or an index scan."
url: https://www.postgresql.org/docs/16/planner-optimizer.html
version: "16"
fetched: 2026-11-29
quote: "The required sorting might be achieved either by an explicit sort step, or by scanning the relation in the proper order using an index on the join key."
answers: [H4]
---
