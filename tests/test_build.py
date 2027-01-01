from datetime import datetime, timezone
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import build  # noqa: E402


def test_data_has_no_warnings():
    out, warnings = build.build()
    assert warnings == []
    assert len(out["companies"]) == 28


def test_tier_thresholds():
    assert build.tier_of(70) == 1
    assert build.tier_of(69) == 2
    assert build.tier_of(50) == 2
    assert build.tier_of(49) == 3


def test_attractiveness_only_for_body_layer():
    out, _ = build.build()
    for c in out["companies"]:
        if c["group"] != "body":
            assert c["calc"]["attract"] is None
        else:
            s = c["scores"]
            assert c["calc"]["attract"] == s["scale"][0] + s["open"][0] + s["geo"][0] + s["capital"][0]


def test_efficiency_needs_units():
    c = {"valuation": {"v": 39000}, "cum_units": {"v": 1000}, "funding_total": {"v": None}}
    assert build.efficiency(c) == {"units": 1000, "val_per_unit": 39_000_000, "raised_per_unit": None}
    assert build.efficiency({"valuation": {"v": 100}})["val_per_unit"] is None


def test_bom_asp_matches_share():
    out, _ = build.build()
    bom = out["bom"]
    reducer = next(i for i in bom["items"] if i["id"] == "reducer")
    assert reducer["asp"] == round(bom["unit_bom_2026"] * reducer["share"] / reducer["qty"])
    assert next(i for i in bom["items"] if i.get("module"))["asp"] is None


def test_months_back():
    assert build.months_back("2026-10-29", "2025-11") == 11
    assert build.months_back("2026-10-29", "2025-10") == 12


def test_owner_basis_raises_only_axes_where_the_subsidiary_scores_higher():
    strategy = {"countries": {"axes": [{"id": "ai", "label": "AI"}, {"id": "cost", "label": "원가"}, {"id": "policy", "label": "정책"}],
                              "items": [{"id": "KR", "scores": {"ai": 4, "cost": 5, "policy": 7}}],
                              "owner_basis": {"KR": {"companies": ["x"], "weight": 0.3, "axis_map": {"ai": "tech", "cost": "scale"}}}}}
    companies = [{"id": "x", "name_ko": "엑스", "scores": {"tech": [27, ""], "scale": [6, ""]}}]
    warnings: list[str] = []
    build.owner_basis(strategy, companies, warnings)
    owner = strategy["countries"]["items"][0]["owner"]
    assert owner["scores"] == {"ai": 6, "cost": 5, "policy": 7}  # 9.0 환산 → 4+(9-4)*0.3=5.5→6, 원가는 내리지 않음, 매핑 없는 축은 그대로
    assert [a["axis"] for a in owner["adjust"]] == ["ai"] and not warnings


def test_when_range_parses_roadmap_periods():
    from datetime import date
    assert build.when_range("2026-Q4") == (date(2026, 10, 1), date(2026, 12, 31))
    assert build.when_range("2027-H1") == (date(2027, 1, 1), date(2027, 6, 30))
    assert build.when_range("2026-02") == (date(2026, 2, 1), date(2026, 2, 28))
    assert build.when_range("2029~30") == (date(2029, 1, 1), date(2030, 12, 31))
    assert build.when_range("언젠가") is None


def test_freshness_flags_old_values_and_treats_bare_year_as_december():
    cs = [{"id": "a", "valuation": {"v": 1, "as_of": "2025-01"}, "capacity": {"v": 1, "as_of": "2026"}, "cum_units": {"v": 1, "as_of": "2026-10"}}]
    fr = build.freshness(cs, "2026-10-29")
    assert [(x["field"], x["months"]) for x in fr["stale"]] == [("valuation", 21)] and fr["total"] == 3


def test_sales_board_prefers_gap_parts_and_penalises_in_house_parts():
    out, _ = build.build()
    board = out["korea_board"]
    assert board and board[0]["score"] == 100 and len({r["company"] for r in board}) >= 4
    assert all(sum(1 for r in board if r["company"] == c) <= 2 for c in {r["company"] for r in board})
    assert all(not r["in_house"] or r["score"] < 100 for r in board)
    track = out["track"]
    assert track["rows"] and all(x["days"] >= 0 for x in track["upcoming"])


def test_score_history_trims_and_skips_single_point():
    companies = [{"id": "a"}, {"id": "b"}]
    history = {"snapshots": [
        {"date": "2026-10-01", "scores": {"a": [50, 40], "b": [60, None]}},
        {"date": "2026-10-08", "scores": {"a": [52, 41], "b": [60, None]}},
    ]}
    h = build.score_history(history, companies, limit=10)
    assert h["a"] == [["2026-10-01", 50, 40], ["2026-10-08", 52, 41]]
    assert h["b"] == [["2026-10-01", 60, None], ["2026-10-08", 60, None]]  # 점수가 그대로여도 스냅숏엔 매번 들어간다(평평한 선)


def test_score_history_single_snapshot_dropped():
    h = build.score_history({"snapshots": [{"date": "2026-10-01", "scores": {"a": [50, 40]}}]}, [{"id": "a"}])
    assert h == {}


def test_sales_board_news_30d_counts_recent_company_news():
    out, _ = build.build()
    news = [{"date": out["as_of"], "companies": [out["korea_board"][0]["company"]]}]
    rows = build.sales_board([c for c in out["companies"] if c["id"] == out["korea_board"][0]["company"]][:1] + out["companies"][1:],
                             out["bom"]["items"], news, out["as_of"], limit=5)
    assert rows and rows[0]["news_30d"] >= 1


def test_track_is_judged_by_today_not_by_curation_date():
    """큐레이션 기준일(2026-10)로 세면 이미 끝난 2026년 계획이 '앞으로 남은 일정'으로 보인다."""
    out, _ = build.build()
    today = datetime.now(timezone.utc).date().isoformat()
    assert out["track"]["as_of"] == today
    assert all(x["end"] >= today for x in out["track"]["upcoming"]) and all(x["end"] < today for x in out["track"]["overdue"])


def test_split_keeps_every_key_and_week_summary_matches_news():
    out, _ = build.build()
    today = out["news"][0]["date"]
    core, rest = build.split_out(out, today)
    assert {k for k in out} == ({k for k in core} | {k for k in rest}) - {"partial", "week", "n_proposals"}
    assert rest["news"] == out["news"] and len(core["news"]) < len(rest["news"]) and core["partial"] is True
    w, ids = core["week"], {x["id"] for x in core["news"]}
    assert w["n"] == sum(x["date"] >= w["since"] for x in out["news"]) and set(w["changes"]) <= ids
    top = [next(x for x in out["news"] if x["id"] == i) for i in w["changes"]]
    assert [x["importance"] for x in top] == sorted((x["importance"] for x in top), reverse=True)
