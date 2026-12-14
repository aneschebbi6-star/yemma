"""Bounded rate limits for the current single-process deployment."""

import hashlib
import time
from threading import Lock

from fastapi import HTTPException, Request


class RateLimiter:
    def __init__(self):
        self.buckets: dict[tuple[str, str], tuple[float, int]] = {}
        self.lock = Lock()
        self.next_cleanup = 0.0

    def consume(self, scope: str, identity: str, limit: int, seconds: int) -> int:
        key = (scope, hashlib.sha256(identity.encode()).hexdigest())
        now = time.monotonic()
        with self.lock:
            if now >= self.next_cleanup:
                self.buckets = {k: entry for k, entry in self.buckets.items() if entry[0] > now}
                self.next_cleanup = now + 30
            expiry, count = self.buckets.get(key, (now + seconds, 0))
            if expiry <= now:
                expiry, count = now + seconds, 0
            if count >= limit:
                return int(expiry - now) + 1
            if key not in self.buckets and len(self.buckets) >= 20000:
                return 30
            self.buckets[key] = expiry, count + 1
            return 0

    def retry_after(self, scope: str, identity: str, limit: int) -> int:
        key = (scope, hashlib.sha256(identity.encode()).hexdigest())
        with self.lock:
            expiry, count = self.buckets.get(key, (0, 0))
            remaining = expiry - time.monotonic()
            return int(remaining) + 1 if remaining > 0 and count >= limit else 0



limiter = RateLimiter()

PUBLIC_LIMITS = {
    "/api/v1/delivery/quote": (60, 60),
    "/api/v1/orders": (15, 60),
    "/api/v1/orders/preview": (90, 60),
    "/api/v1/contact": (5, 600),
    "/api/v1/quote-requests": (5, 600),
    "/api/v1/admin/auth/login": (90, 900),
}


def limit_request(request: Request) -> None:
    path = request.url.path.rstrip("/")
    if request.method == "POST" and path in PUBLIC_LIMITS:
        limit, seconds = PUBLIC_LIMITS[path]
    elif request.method == "GET" and path.startswith("/api/v1/orders/"):
        path, limit, seconds = "order-tracking", 20, 60
    else:
        return
    if path == "/api/v1/admin/auth/login":
        enforce_limit("admin-login-global", "all", 240, 900)
    identity = request.client.host if request.client else "unknown"
    enforce_limit(path, identity, limit, seconds)


def enforce_limit(scope: str, identity: str, limit: int, seconds: int) -> None:
    retry = limiter.consume(scope, identity, limit, seconds)
    reject_limited(retry)


def reject_limited(retry: int) -> None:
    if retry:
        raise HTTPException(429, "Trop de tentatives. Réessayez dans quelques instants.", headers={"Retry-After": str(retry)})
