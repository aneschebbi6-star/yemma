import pytest

from app.core import rate_limit


@pytest.fixture(autouse=True)
def isolated_rate_limiter(monkeypatch):
    monkeypatch.setattr(rate_limit, "limiter", rate_limit.RateLimiter())
