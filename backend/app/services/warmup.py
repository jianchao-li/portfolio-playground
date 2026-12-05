"""Fill the price and currency caches right after the process starts.

Render's free tier stops the backend when idle, and its caches live in
memory, so the first requests after a wake-up would each download full price
histories. A background thread loads the symbols the frontend offers as
presets (plus the ^IRX T-bill series) as soon as the app starts. It doesn't
delay startup or /health, and requests arriving meanwhile join its downloads
(the price cache is single-flight) instead of repeating them.

Keep WARM_SYMBOLS in step with frontend/src/lib/presets.ts.
"""
import logging
import os
import threading
from datetime import date, timedelta

from app.services import price_cache
from app.services.analyzer import RISK_FREE_TICKER
from app.services.asset_info import get_currencies

WARM_SYMBOLS = ["VOO", "QQQ", "VEA", "VWO", "GLD", "IBIT", "VIXY"]


def enabled() -> bool:
    """Off with WARM_CACHE=0 (tests, local runs that shouldn't touch Yahoo)."""
    return os.environ.get("WARM_CACHE", "1") != "0"


def warm(symbols: list[str] = WARM_SYMBOLS) -> None:
    """Load `symbols` and ^IRX into the caches. Best-effort: never raises."""
    today = date.today()
    try:
        # Any range works: a cache miss downloads the symbol's whole history
        price_cache.get_closes([*symbols, RISK_FREE_TICKER], today - timedelta(days=30), today)
        get_currencies(symbols)
        logging.info("cache warm-up done: %s", ", ".join(symbols))
    except Exception as e:
        logging.warning("cache warm-up failed: %s", e)


def start_in_background() -> threading.Thread | None:
    if not enabled():
        return None
    thread = threading.Thread(target=warm, name="cache-warmup", daemon=True)
    thread.start()
    return thread
