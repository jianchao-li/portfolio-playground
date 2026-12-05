"""Single-flight price downloads and the startup cache warm-up.

After a cold start the warm-up, the frontend's background prefetch and the
visitor's click ask for the same symbols at once: each symbol must be
downloaded once, and everyone must get the same data a lone request gets.
"""
import re
import threading
import time
from datetime import date
from pathlib import Path

import pandas as pd
import pytest

from app.services import price_cache, warmup
from tests.conftest import fake_download

START, END = date(2023, 1, 1), date(2025, 6, 30)


@pytest.fixture
def slow_downloads(monkeypatch):
    """Downloads that take a while (like Yahoo on a cold instance), recorded per ticker."""
    calls = []
    lock = threading.Lock()

    def slow(tickers, start_date, end_date):
        tickers = [tickers] if isinstance(tickers, str) else list(tickers)
        with lock:
            calls.extend(tickers)
        time.sleep(0.2)
        return fake_download(tickers, start_date, end_date)

    monkeypatch.setattr(price_cache, "download", slow)
    return calls


def _run_concurrently(fns):
    results, errors = [None] * len(fns), []
    barrier = threading.Barrier(len(fns))

    def run(i, fn):
        barrier.wait()
        try:
            results[i] = fn()
        except Exception as e:  # pragma: no cover - surfaced below
            errors.append(e)

    threads = [threading.Thread(target=run, args=(i, fn)) for i, fn in enumerate(fns)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(10)
    assert not errors, errors
    return results


def test_concurrent_requests_download_each_symbol_once(slow_downloads):
    requests = [["QQQ", "^IRX"], ["QQQ", "VOO", "^IRX"], ["QQQ", "^IRX"], ["VOO"]]
    results = _run_concurrently([lambda r=r: price_cache.get_closes(r, START, END) for r in requests])

    assert sorted(slow_downloads) == ["QQQ", "VOO", "^IRX"]
    # Same data as a request served alone from the filled cache
    for tickers, frame in zip(requests, results):
        pd.testing.assert_frame_equal(frame, price_cache.get_closes(tickers, START, END))
        assert list(frame.columns) == tickers


def test_waiter_retries_itself_when_the_other_download_found_nothing(slow_downloads):
    # Unknown ticker: both requests end up without data, neither loops forever
    results = _run_concurrently([lambda: price_cache.get_closes(["NOPE"], START, END)] * 2)
    assert all(r.empty for r in results)
    assert 1 <= slow_downloads.count("NOPE") <= 2


def test_failed_download_releases_its_claim(monkeypatch):
    def boom(tickers, start_date, end_date):
        raise RuntimeError("yahoo down")

    monkeypatch.setattr(price_cache, "download", boom)
    with pytest.raises(RuntimeError):
        price_cache.get_closes(["QQQ"], START, END)
    assert price_cache._inflight == {}

    monkeypatch.setattr(price_cache, "download", fake_download)
    assert "QQQ" in price_cache.get_closes(["QQQ"], START, END).columns


def test_api_requests_during_warmup_reuse_its_downloads(client, slow_downloads):
    thread = threading.Thread(target=warmup.warm, args=(["QQQ", "VOO"],))
    thread.start()
    time.sleep(0.05)  # warm-up has claimed its symbols
    resp = client.post("/api/portfolio/analyze", json={
        "portfolio": {"name": "NASDAQ 100", "assets": [{"symbol": "QQQ", "weight": 1.0}]},
        "start_date": START.isoformat(), "end_date": END.isoformat(),
    })
    thread.join(10)
    assert resp.status_code == 200
    assert sorted(slow_downloads) == ["QQQ", "VOO", "^IRX"]


def test_warmup_never_raises(monkeypatch):
    def boom(*args):
        raise RuntimeError("yahoo down")

    monkeypatch.setattr(price_cache, "download", boom)
    warmup.warm(["QQQ"])  # logged, not raised


def test_warmup_off_in_tests():
    assert warmup.start_in_background() is None


def test_warm_symbols_match_frontend_presets():
    presets = Path(__file__).parents[2] / "frontend" / "src" / "lib" / "presets.ts"
    symbols = re.findall(r"symbol:\s*'([^']+)'", presets.read_text())
    assert sorted(set(symbols)) == sorted(warmup.WARM_SYMBOLS)
