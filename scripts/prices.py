"""관련 상장사 주가: Yahoo Finance 차트 API(키 불필요). 날짜별 종가(hist)를 쌓아 두고, 이미 충분히 쌓였으면 최근 10일만 받아 합친다.

- 처음(또는 이력이 60일 미만)에는 3개월을 한 번 받고, 그다음부터는 10일 구간만 받아 날짜별로 덮어쓴다 — 매일 3개월을 다시 받지 않는다.
- 1주·1개월 변화와 추이선은 쌓인 hist 로 계산한다. 실패하면 지난 값을 유지한다.
- 부품 공급사(supplier_tickers)도 같은 방식으로 받아 `suppliers` 에 둔다(추이선 없이 최근 값·변화만).
- 다음 실적 발표일은 Yahoo quoteSummary(calendarEvents)에서 받는다. 쿠키·crumb 인증이 필요해 막히면 조용히 건너뛰고
  화면은 'IR 확인'으로 둔다 — 날짜를 지어내지 않는다.
"""
from __future__ import annotations

from datetime import datetime, timezone

import httpx

from common import log

CHART = "https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range={rng}&interval=1d"
CRUMB = "https://query1.finance.yahoo.com/v1/test/getcrumb"
CAL = "https://query2.finance.yahoo.com/v10/finance/quoteSummary/{sym}?modules=calendarEvents&crumb={crumb}"
FULL = 60   # 이만큼(거래일) 쌓였으면 최근 구간만 받는다
KEEP = 130  # 약 6개월치 거래일만 보관


def change(closes: list[float], back: int) -> float | None:
    if len(closes) <= back or not closes[-1 - back]:
        return None
    return round((closes[-1] / closes[-1 - back] - 1) * 100, 1)


def series(js: dict) -> tuple[list[tuple[str, float]], str | None]:
    """응답 → ([(날짜, 종가)…], 통화). 종가가 없는 날은 뺀다."""
    res = (js.get("chart") or {}).get("result") or []
    if not res:
        return [], None
    r = res[0]
    ts = r.get("timestamp") or []
    closes = ((r.get("indicators") or {}).get("quote") or [{}])[0].get("close") or []
    pairs = [(datetime.fromtimestamp(t, timezone.utc).date().isoformat(), round(c, 2)) for t, c in zip(ts, closes) if c is not None]
    return pairs, (r.get("meta") or {}).get("currency")


def quote_of(pairs: list[tuple[str, float]], currency: str | None) -> dict | None:
    if not pairs:
        return None
    closes = [c for _, c in pairs]
    return {"currency": currency, "last": closes[-1], "date": pairs[-1][0],
            "chg_1w": change(closes, 5), "chg_1m": change(closes, 21), "spark": closes[-60:]}


def parse(js: dict) -> dict | None:
    pairs, cur = series(js)
    return quote_of(pairs, cur)


def earnings_date(js: dict, today: str) -> str | None:
    """calendarEvents 응답 → 오늘 이후 가장 가까운 실적 발표일(YYYY-MM-DD). 없으면 None."""
    try:
        res = js["quoteSummary"]["result"][0]["calendarEvents"]["earnings"]["earningsDate"]
    except (KeyError, IndexError, TypeError):
        return None
    days = sorted(datetime.fromtimestamp(d["raw"], timezone.utc).date().isoformat() for d in res if isinstance(d, dict) and d.get("raw"))
    return next((d for d in days if d >= today), None)


def fetch_earnings(client: httpx.Client, syms: list[str], today: str) -> dict[str, str]:
    """심볼 → 다음 실적 발표일. crumb 을 못 받으면 빈 dict(전체 건너뜀)."""
    try:
        client.get("https://fc.yahoo.com")  # 쿠키만 받으면 됨 — 상태 코드는 보통 404
        r = client.get(CRUMB)
        crumb = r.text.strip() if r.status_code == 200 else ""
    except Exception as e:  # noqa: BLE001
        log.info("earnings crumb unavailable: %s", e)
        return {}
    if not crumb or len(crumb) > 40 or "<" in crumb:
        log.info("earnings crumb unavailable (status %s)", getattr(r, "status_code", "?"))
        return {}
    out = {}
    for sym in syms:
        try:
            r = client.get(CAL.format(sym=sym, crumb=crumb))
            if r.status_code == 200 and (d := earnings_date(r.json(), today)):
                out[sym] = d
        except Exception as e:  # noqa: BLE001
            log.info("earnings %s failed: %s", sym, e)
    return out


def _fetch(client: httpx.Client, sym: str, have: dict) -> tuple[dict, str | None]:
    rng = "10d" if len(have) >= FULL else "3mo"  # 이미 쌓인 종목은 최근 구간만
    r = client.get(CHART.format(sym=sym, rng=rng))
    r.raise_for_status()
    pairs, cur = series(r.json())
    if not pairs:
        return have, cur
    have = {**have, **dict(pairs)}  # 같은 날짜는 최신 값으로 덮어씀(장중 값 보정)
    return dict(sorted(have.items())[-KEEP:]), cur


def update_prices(cfg: dict, old: dict, client: httpx.Client | None = None, today: str | None = None) -> dict:
    own = client is None
    client = client or httpx.Client(timeout=20, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0 (compatible; RoboticsRadar/1.0)"})
    today = today or datetime.now(timezone.utc).date().isoformat()
    out = dict(old.get("quotes", {}))
    sups = dict(old.get("suppliers", {}))
    hist = {cid: dict(v) for cid, v in old.get("hist", {}).items()}
    shist = {k: dict(v) for k, v in old.get("supplier_hist", {}).items()}
    warnings = []
    try:
        for cid, sym in cfg.get("tickers", {}).items():
            try:
                have, cur = _fetch(client, sym, hist.get(cid, {}))
                if not have:
                    continue
                hist[cid] = have
                q = quote_of(sorted(have.items()), cur or out.get(cid, {}).get("currency"))
                out[cid] = {**out.get(cid, {}), "symbol": sym, "note": cfg.get("ticker_notes", {}).get(cid, ""), **q}
            except Exception as e:  # noqa: BLE001  — 실패하면 지난 값을 유지
                log.warning("price %s failed: %s", sym, e)
                warnings.append(f"{sym} 주가를 받지 못해 지난 값을 표시합니다.")
        for name, sym in cfg.get("supplier_tickers", {}).items():
            try:
                have, cur = _fetch(client, sym, shist.get(name, {}))
                if not have:
                    continue
                shist[name] = have
                q = quote_of(sorted(have.items()), cur or sups.get(name, {}).get("currency"))
                q.pop("spark", None)
                sups[name] = {**sups.get(name, {}), "symbol": sym, "note": cfg.get("supplier_notes", {}).get(name, ""), **q}
            except Exception as e:  # noqa: BLE001
                log.warning("supplier price %s failed: %s", sym, e)  # 공급사는 경고 배너에 올리지 않음(부가 정보)
        # 실적 발표일: 받으면 갱신, 못 받으면 지난 값 중 아직 안 지난 것만 유지
        earn = fetch_earnings(client, [v["symbol"] for v in [*out.values(), *sups.values()] if v.get("symbol")], today)
        for v in [*out.values(), *sups.values()]:
            d = earn.get(v.get("symbol")) or v.get("earnings")
            if d and d >= today:
                v["earnings"] = d
            else:
                v.pop("earnings", None)
    finally:
        if own:
            client.close()
    return {"generated_at": datetime.now(timezone.utc).isoformat(timespec="minutes"), "quotes": out, "hist": hist,
            "suppliers": sups, "supplier_hist": shist, "warnings": warnings}
