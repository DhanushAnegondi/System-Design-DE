import os
import shutil
import subprocess

import pytest


def docker_engine_up() -> bool:
    """True when the Docker engine answers. The docker client alone is not enough."""
    exe = shutil.which("docker")
    if exe is None:
        return False
    try:
        # Asks the server for its version: exit 1 when no engine answers.
        command = [exe, "version", "--format", "{{.Server.Version}}"]
        result = subprocess.run(command, capture_output=True, timeout=30)
    except (OSError, subprocess.TimeoutExpired):
        return False
    return result.returncode == 0


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    pg = os.environ.get("PG") == "1"
    if not pg:
        for item in items:
            if "pg" in item.keywords:
                item.add_marker(pytest.mark.skip(reason="needs Docker Postgres; set PG=1"))
    docker_items = [i for i in items if "docker" in i.keywords or (pg and "pg" in i.keywords)]
    # One probe per session, and none when no collected test needs Docker.
    if docker_items and not docker_engine_up():
        skip = pytest.mark.skip(reason="needs the Docker engine, which cannot be reached")
        for item in docker_items:
            item.add_marker(skip)
