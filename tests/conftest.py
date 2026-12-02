import os

import pytest


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    if os.environ.get("PG") == "1":
        return
    for item in items:
        if "pg" in item.keywords:
            item.add_marker(pytest.mark.skip(reason="needs Docker Postgres; set PG=1"))
