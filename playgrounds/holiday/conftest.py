import pytest
from fastapi.testclient import TestClient

from decision_playgrounds.core.config import Settings
from decision_playgrounds.main import create_app


@pytest.fixture
def client():
    with TestClient(
        create_app(Settings(_env_file=None)), base_url="http://127.0.0.1:8000"
    ) as client:
        yield client
