import os

import pytest

from dd_workers import synthetic

SECRET = "test-worker-secret"


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("WORKER_SHARED_SECRET", SECRET)
    monkeypatch.delenv("WATERMARK_SECRET", raising=False)
    monkeypatch.delenv("WORKER_ALLOWED_HOSTS", raising=False)
    yield


@pytest.fixture(scope="session")
def crown():
    return synthetic.crown()


@pytest.fixture(scope="session")
def dense_crown():
    return synthetic.crown(160, 160)


def pytest_configure(config):
    os.environ.setdefault("PYTHONHASHSEED", "0")
