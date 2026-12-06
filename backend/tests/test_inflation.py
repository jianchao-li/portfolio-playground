"""Results after inflation: US CPI from FRED (mocked), deflated values, USD only."""
import threading
import time
from datetime import date

import pandas as pd
import pytest

from app.services import cpi


def monthly(start: str, values: list[float]) -> pd.Series:
    return pd.Series(values, index=pd.date_range(start, periods=len(values), freq="MS"), name="CPIAUCNS")


# 100 through June 2023, 110 from July 2023 to June 2025 (the last month):
# daily CPI is 100 up to Jun 15, 2023, rises linearly to 110 on Jul 15, then stays 110
STEP_CPI = monthly("2022-01-01", [100.0] * 18 + [110.0] * 24)


@pytest.fixture
def fred(monkeypatch):
    """CPI downloads return STEP_CPI; `calls` counts them."""
    calls = []

    def download():
        calls.append(1)
        return STEP_CPI

    monkeypatch.setattr(cpi, "_download", download)
    return calls


def compare(client, inflation, currency="USD", start="2023-01-01", end="2025-12-31"):
    return client.post("/api/portfolio/compare", json={
        "portfolios": [
            {"name": "VOO", "assets": [{"symbol": "VOO", "weight": 1.0}]},
            {"name": "Mix", "assets": [{"symbol": "VOO", "weight": 0.5}, {"symbol": "QQQ", "weight": 0.5}]},
        ],
        "start_date": start, "end_date": end, "currency": currency, "inflation_adjusted": inflation,
    })


def test_parse_fred_csv():
    s = cpi.parse_csv("observation_date,CPIAUCNS\n2025-08-01,323.976\n2025-09-01,.\n2025-10-01,325.1\n")
    assert list(s.index.strftime("%Y-%m-%d")) == ["2025-08-01", "2025-10-01"]  # "." = missing
    assert s.iloc[-1] == pytest.approx(325.1)
    # Older header name
    assert len(cpi.parse_csv("DATE,CPIAUCNS\n2020-01-01,257.971\n")) == 1
    with pytest.raises(ValueError):
        cpi.parse_csv("observation_date,CPIAUCNS\n")


def test_daily_cpi_interpolates_between_mid_months_and_is_flat_beyond():
    days = pd.DatetimeIndex(["2021-06-01", "2023-06-15", "2023-06-30", "2023-07-15", "2023-08-01", "2026-01-31"])
    got = cpi.daily_cpi(days, STEP_CPI)
    # Jun 15 -> Jul 15 is 30 days; Jun 30 is halfway
    assert list(got.round(9)) == [100.0, 100.0, 105.0, 110.0, 110.0, 110.0]


def test_parsed_csv_lines_up_with_price_dates():
    # read_csv gives µs dates, prices have ns dates: interpolation must not mix units
    parsed = cpi.parse_csv("observation_date,CPIAUCNS\n2023-06-01,100\n2023-07-01,110\n")
    days = pd.DatetimeIndex(["2023-06-15", "2023-06-30", "2023-07-15"]).as_unit("ns")
    assert list(cpi.daily_cpi(days, parsed).round(9)) == [100.0, 105.0, 110.0]
    values = pd.Series([100.0, 100.0, 100.0], index=days)
    assert list(cpi.deflate(values, parsed).round(6)) == [100.0, round(100 / 1.05, 6), round(100 / 1.1, 6)]


def test_latest_month_used_is_the_one_the_last_day_interpolates_toward():
    ts = pd.Timestamp
    # Up to Jun 15, 2023 the June value is used; after it, July's (toward Jul 15)
    assert cpi.latest_month_used(STEP_CPI, ts("2023-06-15")) == date(2023, 6, 1)
    assert cpi.latest_month_used(STEP_CPI, ts("2023-06-16")) == date(2023, 7, 1)
    assert cpi.latest_month_used(STEP_CPI, ts("2023-12-31")) == date(2024, 1, 1)
    # Past the latest month's 15th: that month (the days keep its value)
    assert cpi.latest_month_used(STEP_CPI, ts("2026-01-31")) == date(2025, 6, 1)


def test_deflate_keeps_the_start_and_divides_by_price_growth():
    values = pd.Series([100.0, 120.0, 132.0], index=pd.DatetimeIndex(["2023-06-15", "2023-06-30", "2023-07-15"]))
    real = cpi.deflate(values, STEP_CPI)
    assert list(real.round(9)) == [100.0, round(120 / 1.05, 9), 120.0]


def test_compare_after_inflation(client, fred):
    nominal = compare(client, inflation=False)
    real = compare(client, inflation=True)
    assert nominal.status_code == 200 and real.status_code == 200, real.text
    for n, r in zip(nominal.json()["portfolios"], real.json()["portfolios"]):
        assert n["cpi_through"] is None
        assert r["cpi_through"] == "2025-06-01"
        nd, rd = n["performance"], r["performance"]
        assert nd["dates"] == rd["dates"]
        assert rd["values"][0] == nd["values"][0] == 100
        # The range starts at CPI 100 and ends at 110 (flat after June 2025)
        assert rd["values"][-1] == pytest.approx(nd["values"][-1] / 1.1, abs=0.01)
        ns, rs = n["stats"], r["stats"]
        assert rs["total_return"] == pytest.approx((1 + ns["total_return"]) / 1.1 - 1, abs=1e-4)
        assert rs["annualized_return"] < ns["annualized_return"]
        # Ratios against the (nominal) T-bill rate stay nominal
        assert rs["sharpe_ratio"] == ns["sharpe_ratio"]
        assert rs["sortino_ratio"] == ns["sortino_ratio"]
    assert len(fred) == 1, "one CPI download for every portfolio"


def test_analyze_after_inflation(client, fred):
    body = {
        "portfolio": {"name": "VOO", "assets": [{"symbol": "VOO", "weight": 1.0}]},
        "start_date": "2023-01-01", "end_date": "2025-12-31", "inflation_adjusted": True,
    }
    resp = client.post("/api/portfolio/analyze", json=body)
    assert resp.status_code == 200, resp.text
    assert resp.json()["cpi_through"] == "2025-06-01"


def test_inflation_adjustment_is_usd_only(client, fred):
    resp = compare(client, inflation=True, currency="EUR")
    assert resp.status_code == 422
    assert "only available in USD" in resp.text
    assert fred == []


def test_fred_unreachable_without_a_copy_is_503(client):
    # conftest's offline fixture makes every CPI download fail
    resp = compare(client, inflation=True)
    assert resp.status_code == 503
    assert "inflation data" in resp.json()["detail"]
    # Without the adjustment nothing is downloaded from FRED
    assert compare(client, inflation=False).status_code == 200


def test_cache_refreshes_after_ttl_and_falls_back_to_the_old_copy(monkeypatch, fred):
    clock = [1_000_000.0]
    monkeypatch.setattr(cpi, "_now", lambda: clock[0])
    assert cpi.monthly_cpi() is STEP_CPI
    assert cpi.monthly_cpi() is STEP_CPI
    assert len(fred) == 1, "cached"

    clock[0] += cpi.CACHE_TTL_SECONDS + 1
    cpi.monthly_cpi()
    assert len(fred) == 2, "downloaded again once stale"

    def fail():
        raise RuntimeError("FRED is down")

    monkeypatch.setattr(cpi, "_download", fail)
    clock[0] += cpi.CACHE_TTL_SECONDS + 1
    assert cpi.monthly_cpi() is STEP_CPI, "the stale copy is better than nothing"


def test_concurrent_requests_share_one_download(monkeypatch):
    calls = []

    def slow_download():
        calls.append(1)
        time.sleep(0.2)
        return STEP_CPI

    monkeypatch.setattr(cpi, "_download", slow_download)
    results = []
    threads = [threading.Thread(target=lambda: results.append(cpi.monthly_cpi())) for _ in range(5)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len(calls) == 1
    assert len(results) == 5 and all(r is STEP_CPI for r in results)
