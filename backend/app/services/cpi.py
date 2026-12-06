"""US consumer prices, for results after inflation.

The index is the US Bureau of Labor Statistics' CPI-U (all urban consumers,
not seasonally adjusted, 1982-84 = 100), as republished by FRED (Federal
Reserve Bank of St. Louis, series CPIAUCNS) in a CSV that needs no API key.
The monthly series is downloaded once and kept for CACHE_TTL_SECONDS;
concurrent requests share one download. If FRED can't be reached, the last
downloaded copy keeps being used; with no copy at all, CpiUnavailable is raised.

Daily values: each month's index is placed on the 15th of that month and the
days in between are interpolated linearly. Days after the latest month's 15th
(the CPI for a month is published around the middle of the next) keep that
value unchanged, as do days before the first month.
"""
import io
import logging
import threading
import time
from datetime import date

import httpx
import numpy as np
import pandas as pd

FRED_CSV_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCNS"
SERIES_ID = "CPIAUCNS"
CACHE_TTL_SECONDS = 12 * 60 * 60
TIMEOUT_SECONDS = 15
# Each month's index is treated as the value on this day of the month
ANCHOR_DAY = 15

# Indirection so tests can control the clock
_now = time.time


class CpiUnavailable(RuntimeError):
    """No CPI data: FRED can't be reached and nothing was downloaded before."""


_cache: tuple[pd.Series, float] | None = None  # (monthly series, downloaded at)
_state_lock = threading.Lock()
# Held while downloading, so concurrent requests wait for one download
_download_lock = threading.Lock()


def clear() -> None:
    global _cache
    with _state_lock:
        _cache = None


def parse_csv(text: str) -> pd.Series:
    """FRED's CSV (date column, then the series; "." for a missing month) to a monthly series.

    The index is the first day of each month; values are floats.
    """
    frame = pd.read_csv(io.StringIO(text))
    if frame.shape[1] < 2:
        raise ValueError("Unexpected CPI file format")
    dates = pd.to_datetime(frame.iloc[:, 0], errors="coerce")
    values = pd.to_numeric(frame.iloc[:, 1], errors="coerce")
    series = pd.Series(values.to_numpy(), index=pd.DatetimeIndex(dates), name=SERIES_ID)
    series = series[series.index.notna() & series.notna() & (series > 0)].sort_index()
    if series.empty:
        raise ValueError("The CPI file has no values")
    return series


def _download() -> pd.Series:
    # Nothing about the visitor is sent: the request is the same for everyone
    response = httpx.get(FRED_CSV_URL, timeout=TIMEOUT_SECONDS, follow_redirects=True)
    response.raise_for_status()
    return parse_csv(response.text)


def monthly_cpi() -> pd.Series:
    """The monthly CPI-U series, from the cache when fresh."""
    global _cache
    with _state_lock:
        cached = _cache
    if cached is not None and _now() - cached[1] < CACHE_TTL_SECONDS:
        return cached[0]
    with _download_lock:
        # Another request may have downloaded it while this one waited
        with _state_lock:
            cached = _cache
        if cached is not None and _now() - cached[1] < CACHE_TTL_SECONDS:
            return cached[0]
        try:
            series = _download()
        except Exception as e:
            if cached is not None:
                logging.warning("CPI download failed, using the copy from before: %s", e)
                return cached[0]
            logging.error("CPI download failed: %s", e)
            raise CpiUnavailable(
                "US inflation data (CPI from FRED) is unavailable right now. "
                "Try again later, or turn off the inflation adjustment."
            ) from e
        with _state_lock:
            _cache = (series, _now())
        return series


def latest_month_used(monthly: pd.Series, last_day: pd.Timestamp) -> date:
    """First day of the latest CPI month that daily values up to `last_day` depend on.

    That is the month whose mid-month point is the first on or after
    `last_day` (days between two mid-months interpolate toward it), or the
    latest month when `last_day` is past its mid-month (those days keep its
    value): e.g. January 2026 for December 31, 2025.
    """
    anchors = monthly.index + pd.Timedelta(days=ANCHOR_DAY - 1)
    later = monthly.index[anchors >= pd.Timestamp(last_day)]
    return (later[0] if len(later) else monthly.index[-1]).date()


def daily_cpi(index: pd.DatetimeIndex, monthly: pd.Series) -> pd.Series:
    """CPI on each day of `index`: linear between mid-months, flat beyond the ends."""
    # Same unit on both sides: parsed dates can be in µs, price dates in ns
    anchors = (monthly.index + pd.Timedelta(days=ANCHOR_DAY - 1)).as_unit("ns").asi8
    days = pd.DatetimeIndex(index).as_unit("ns").asi8
    return pd.Series(np.interp(days, anchors, monthly.to_numpy(dtype=float)), index=index)


def deflate(values: pd.Series, monthly: pd.Series) -> pd.Series:
    """Values in first-day prices: V_t × CPI_first ÷ CPI_t (so they start where they did)."""
    cpi = daily_cpi(values.index, monthly)
    return values * (cpi.iloc[0] / cpi)
