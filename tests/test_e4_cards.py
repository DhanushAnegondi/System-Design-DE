"""E4 page: Snowflake cannot run here, so each SQL card is parsed as printed.

See W16 in content/claims/e4.md.
"""

import re
from pathlib import Path

import pytest

sqlfluff = pytest.importorskip("sqlfluff")

PAGE = Path(__file__).parents[1] / "site/src/content/concepts/warehouse-storage-pruning.mdx"


def cards() -> list[str]:
    return re.findall(
        r'<CodeCard lang="sql"[^>]*>\{`(.*?)`\}</CodeCard>', PAGE.read_text("utf-8"), re.S
    )


def test_the_page_prints_the_four_statements_of_the_sheet():
    assert cards() == [
        "ALTER TABLE rides CLUSTER BY\n(TO_DATE(started_at), rider_id);",
        "ALTER TABLE rides SUSPEND RECLUSTER;",
        "ALTER SESSION SET\nUSE_CACHED_RESULT = FALSE;",
        "SELECT\nSYSTEM$CLUSTERING_INFORMATION(\n'rides', '(rider_id)');",
    ]


def test_each_card_parses_as_snowflake_sql():
    found = cards()
    assert found
    for sql in found:
        parsed = sqlfluff.parse(sql + "\n", dialect="snowflake")
        assert "unparsable" not in str(parsed), sql
