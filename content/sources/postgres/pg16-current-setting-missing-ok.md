---
id: postgres--pg16-current-setting-missing-ok
tool: postgres
claim: "current_setting raises an error for an unknown setting unless missing_ok is true, then it returns null."
url: "https://www.postgresql.org/docs/16/functions-admin.html"
version: "16"
fetched: 2026-11-28
quote: "If there is no such setting, current_setting throws an error unless missing_ok is supplied and is true (in which case NULL is returned)."
answers: [P23]
---
