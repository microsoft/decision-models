import pytest


@pytest.fixture(autouse=True)
def isolate_local_configuration(monkeypatch, tmp_path):
    monkeypatch.setenv("LOCAL_DATA_DIR", str(tmp_path))
    monkeypatch.setenv("FOUNDRY_ENDPOINT", "")
    monkeypatch.setenv("FOUNDRY_DEPLOYMENT", "")
