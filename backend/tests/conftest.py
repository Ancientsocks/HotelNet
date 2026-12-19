"""Shared pytest fixtures."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app, engine  # noqa: E402
from app.simulator import HotelNetwork  # noqa: E402


@pytest.fixture(autouse=True)
def clean_engine():
    """Every test starts from a healthy baseline network."""
    engine.reset(clear_history=True)
    yield
    engine.reset(clear_history=True)


@pytest.fixture
def net() -> HotelNetwork:
    return HotelNetwork()


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)
