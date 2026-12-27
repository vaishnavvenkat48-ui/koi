"""Evidence gating, confidence caps and API smoke tests. SYNTHETIC fixtures only; no network, no LLM."""

import os
import sqlite3
import tempfile
from dataclasses import replace
from uuid import uuid4
from datetime import date, timedelta

os.environ.setdefault("KOI_DB_PATH", os.path.join(tempfile.mkdtemp(), "test.db"))
os.environ["KOI_OLLAMA_URL"] = "http://127.0.0.1:9"  # nothing listens here: forces the no-LLM path

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from koi import db  # noqa: E402
from koi.agent import llm  # noqa: E402
from koi.analysis import horizons as H  # noqa: E402
from koi.analysis import metrics as M  # noqa: E402
from koi.analysis import scoring as S  # noqa: E402
from koi.api import app  # noqa: E402
from koi.config import settings  # noqa: E402

from .test_core import P, fixture  # noqa: E402


def _scores(**vals):
    return {k: {"value": vals.get(k)} for k in ("quality", "health", "growth", "valuation", "risk", "fundamentals")}


def test_missing_score_never_counts_as_a_pass():
    # Excellent quality and growth, but no health and no risk score: must not reach a positive outlook.
    out = S.classify(_scores(quality=95, growth=90, fundamentals=92), "stable")
    assert out["code"] == 3 and "health" in out["rule"]


def test_full_scores_can_reach_strong():
    out = S.classify(_scores(quality=80, health=80, growth=60, risk=20, valuation=50, fundamentals=75), "stable")
    assert out["code"] == 1 and not out["capped"]


def test_evidence_gate_caps_lenders_and_short_history():
    good = _scores(quality=80, health=80, growth=60, risk=20, valuation=50, fundamentals=75)
    assert S.classify(good, "stable", S.evidence_gate("bank", 5))["capped"] is True
    assert S.classify(good, "stable", S.evidence_gate("it_services", 3))["code"] == 3
    assert S.evidence_gate("it_services", 4) == []


def test_confidence_cannot_be_high_next_to_a_warning():
    full = {k: {"coverage": 1.0} for k in ("quality", "health", "growth", "valuation", "risk")}
    assert S.confidence(full, 5, 4, 4, {"consolidated"})["level"] == "High"
    assert S.confidence(full, 4, 4, 4, {"consolidated"})["level"] == "Medium"
    assert S.confidence(full, 5, 4, 4, {"unspecified"})["level"] == "Medium"
    assert S.confidence(full, 3, 4, 4, {"consolidated"})["level"] == "Low"


def test_cagr_requires_two_years():
    fd = fixture()
    fd.annual_periods = P[-2:]
    assert M.cagr(fd, "revenue")["value"] is None
    assert M.cagr(fixture(), "revenue")["label"].endswith("year CAGR")


def test_llm_unavailable_degrades_cleanly():
    st = llm.status()
    assert st["available"] is False
    assert llm.narrate({"x": 1}, "beginner")["ok"] is False


# ------------------------------------------------------------------ short / mid / long term


def _prices(daily: float, n: int = 3000) -> list[tuple[str, float]]:
    return [((date(2016, 1, 1) + timedelta(days=i)).isoformat(), 100 * (1 + daily) ** i) for i in range(n)]


def _horizons(prices, scores, gate=()):
    fd = fixture()
    out = S.classify(scores, "stable", list(gate)) | {"valuation_plain": ""}
    built = H.build(fd, prices, {"outlook": out, "scores": scores, "forecast": {"revenue": {}}}, list(gate))
    return {h["key"]: h["code"] for h in built}


def test_horizons_follow_price_scores_and_evidence():
    good = _scores(quality=80, health=80, growth=70, risk=20, valuation=70, fundamentals=77)
    bad = _scores(quality=30, health=20, growth=20, risk=80, valuation=20, fundamentals=23)
    assert _horizons(_prices(0.001), good) == {"short": "favourable", "mid": "favourable", "long": "favourable"}
    assert _horizons(_prices(-0.001), bad) == {"short": "unfavourable", "mid": "unfavourable", "long": "unfavourable"}
    # Thin evidence holds back the mid and long-term views; missing data is never a verdict.
    assert _horizons([], good, ["thin"]) == {"short": "unavailable", "mid": "mixed", "long": "mixed"}
    assert set(_horizons([], _scores()).values()) == {"unavailable"}


def test_past_returns_are_yearly_and_need_history():
    r = H.past_returns(_prices(0.0005), 3)
    assert r["share_up"] == 1 and abs(r["typical"] - (1.0005 ** 365.25 - 1)) < 0.002
    assert H.past_returns(_prices(0.0005, 1200), 3) is None


# ------------------------------------------------------------------ API


def _seed(symbol: str = "SYNTH") -> None:
    fd = fixture()
    ts = db.now_iso()
    db.init_db()
    with db.tx() as conn:
        conn.execute("INSERT OR REPLACE INTO companies (symbol, name, profile, master_source, master_updated_at, "
                     "info_updated_at) VALUES (?,?,?,?,?,?)",
                     (symbol, "Synthetic Test Co", "manufacturing", "test_fixture", ts, ts))
        statements = {"revenue": "income", "net_income": "income", "ebit": "income", "ebitda": "income",
                      "interest_expense": "income", "operating_cf": "cashflow", "capex": "cashflow"}
        for metric, vals in fd.annual.items():
            for period, value in vals.items():
                db.upsert_fact(conn, {"symbol": symbol, "statement": statements.get(metric, "balance"),
                                      "metric": metric, "period_end": period, "period_type": "annual",
                                      "consolidation": "unspecified", "value": value, "unit": "INR",
                                      "source": "test_fixture", "retrieved_at": ts})
        conn.execute("INSERT OR REPLACE INTO market_snapshot (symbol, price, market_cap, shares_outstanding, beta, "
                     "currency, as_of, source) VALUES (?,?,?,?,?,?,?,?)",
                     (symbol, 100.0, 2e11, 2e9, 1.0, "INR", ts, "test_fixture"))


client = TestClient(app)  # lifespan not entered: no worker thread, no network


def test_analysis_report_dcf_financials_endpoints():
    _seed()
    a = client.get("/api/companies/SYNTH/analysis").json()
    assert a["ready"] is True
    assert a["outlook"]["plain_label"] and a["summary"]["headline"]
    assert [h["key"] for h in a["horizons"]] == ["short", "mid", "long"]
    assert a["confidence"]["level"] != "High"  # 4 years + unspecified consolidation
    # Second call is served from cache and is identical.
    assert client.get("/api/companies/SYNTH/analysis").json()["outlook"] == a["outlook"]

    for mode in ("beginner", "intermediate", "advanced"):
        r = client.get(f"/api/companies/SYNTH/report?mode={mode}&llm_narrative=true").json()
        assert r["ready"] and len(r["sections"]) == 15
        assert r["narrative"]["ok"] is False  # no Ollama: deterministic report still complete
        assert ("trace" in r) == (mode == "advanced")

    d = client.post("/api/companies/SYNTH/dcf", json={"terminal_growth": 0.04}).json()
    assert d["available"] and d["assumptions"]["terminal_growth"] == 0.04

    f = client.get("/api/companies/SYNTH/financials?period=annual").json()
    assert f["periods"] == P and "income" in f["statements"]


def test_input_validation():
    assert client.get("/api/companies/bad%20sym!/analysis").status_code == 422
    assert client.get("/api/companies/SYNTH/report?mode=expert").status_code == 422
    assert client.post("/api/companies/SYNTH/dcf", json={"beta": 50}).status_code == 422


@pytest.fixture
def hosted(monkeypatch):
    """A site with accounts on. Returns a function that opens a new visitor."""
    db.init_db()
    monkeypatch.setattr("koi.api.settings", replace(settings, accounts=True))
    monkeypatch.setattr("koi.accounts._hits", {})
    monkeypatch.setattr("koi.workers.queue.submit", lambda s, *a, **k: {"symbol": s, "status": "queued"})
    return lambda: TestClient(app)


def _join(visitor, email=None, password="a long password"):
    return visitor.post("/api/signup", json={"email": email or f"{uuid4().hex}@example.com", "password": password})


def test_accounts_protect_everything_but_health(hosted):
    c = hosted()
    assert c.get("/api/health").status_code == 200
    assert c.get("/api/sectors").status_code == 401 and c.get("/docs").status_code == 401
    assert c.get("/api/sectors", headers={"Cookie": "koi_session=forged"}).status_code == 401
    joined = _join(c)
    assert joined.status_code == 200 and "HttpOnly" in joined.headers["set-cookie"]
    assert c.get("/api/sectors").status_code == 200


def test_sign_up_sign_in_and_sign_out(hosted):
    a, b = hosted(), hosted()
    email = f"{uuid4().hex}@example.com"
    assert _join(a, email, "short").status_code == 422 and _join(a, "not-an-email").status_code == 422
    assert _join(a, "nul\0@example.com").status_code == 422
    assert _join(a, f"  {email.upper()} ").status_code == 200
    assert _join(b, email).status_code == 409 and b.get("/api/sectors").status_code == 401
    assert b.post("/api/login", json={"email": email, "password": "wrong password"}).status_code == 401
    assert b.post("/api/login", json={"email": "nobody@example.com", "password": "wrong password"}).status_code == 401
    assert b.post("/api/login", json={"email": email, "password": "a long password"}).status_code == 200
    old = b.cookies["koi_session"]
    assert b.post("/api/logout").status_code == 200
    assert hosted().get("/api/sectors", headers={"Cookie": f"koi_session={old}"}).status_code == 401
    assert a.get("/api/sectors").status_code == 200  # signing out elsewhere leaves this session alone
    stored = db.user_rows("SELECT password_hash FROM users WHERE email=?", (email,))[0]["password_hash"]
    assert "a long password" not in stored
    db.user_rows("UPDATE sessions SET expires_at=? WHERE expires_at > ?", ("2020-01-01T00:00:00+00:00", db.now_iso()))
    assert a.get("/api/sectors").status_code == 401


def test_each_account_sees_only_its_own_things(hosted):
    _seed()
    a, b = hosted(), hosted()
    _join(a), _join(b)
    a.post("/api/watchlist/SYNTH"), a.post("/api/watchlist/SYNTH"), a.post("/api/companies/SYNTH/analyze")
    report_id = a.post("/api/companies/SYNTH/reports").json()["id"]
    mine, theirs = a.get("/api/home").json(), b.get("/api/home").json()
    assert [len(mine[k]) for k in ("watchlist", "recent", "reports")] == [1, 1, 1]
    assert [len(theirs[k]) for k in ("watchlist", "recent", "reports")] == [0, 0, 0]
    assert b.get(f"/api/reports/{report_id}").status_code == 404
    assert b.get(f"/api/reports/compare?a={report_id}&b={report_id}").status_code == 404
    b.delete(f"/api/reports/{report_id}"), b.delete("/api/watchlist/SYNTH")
    assert a.get(f"/api/reports/{report_id}").status_code == 200 and len(a.get("/api/watchlist").json()["items"]) == 1
    assert a.get(f"/api/reports/compare?a={report_id}&b={report_id}").status_code == 200
    a.delete(f"/api/reports/{report_id}"), a.delete("/api/watchlist/SYNTH")
    assert a.get("/api/reports").json()["reports"] == [] and a.get("/api/watchlist").json()["items"] == []


def test_admin_panel(hosted, monkeypatch):
    _seed()
    boss, user = hosted(), hosted()
    email = f"{uuid4().hex}@example.com"
    _join(boss), _join(user, email)
    user.post("/api/watchlist/SYNTH"), user.post("/api/companies/SYNTH/reports")
    # Nobody gets in without the password, and an unset password never matches.
    assert boss.post("/api/admin/unlock", json={"password": ""}).status_code == 403
    monkeypatch.setattr("koi.accounts.settings", replace(settings, admin_password="s3cret"))
    assert user.post("/api/admin/unlock", json={"password": "guess"}).status_code == 403
    assert hosted().get("/api/admin/accounts").status_code == 401
    assert boss.post("/api/admin/unlock", json={"password": "s3cret"}).status_code == 200
    assert boss.get("/api/me").json()["admin"] is True and user.get("/api/me").json()["admin"] is False

    listed = boss.get("/api/admin/accounts").json()
    row = next(a for a in listed["accounts"] if a["email"] == email)
    assert (row["reports"], row["watching"], row["admin"]) == (1, 1, 0) and "password_hash" not in row
    url = f"/api/admin/accounts/{row['id']}"
    assert [user.get("/api/admin/accounts").status_code, user.post(f"{url}/password").status_code,
            user.delete(url).status_code] == [403] * 3
    own = f"/api/admin/accounts/{listed['you']}"
    assert boss.delete(own).status_code == 409 and boss.post(f"{own}/password").status_code == 409

    new = boss.post(f"{url}/password").json()["password"]
    assert user.get("/api/sectors").status_code == 401  # signed out by the reset
    assert user.post("/api/login", json={"email": email, "password": new}).status_code == 200
    assert boss.delete(url).status_code == 200
    assert user.get("/api/sectors").status_code == 401
    assert db.user_rows("SELECT id FROM analysis_reports WHERE owner=?", (str(row["id"]),)) == []
    assert boss.post(f"{url}/password").status_code == 404


def test_limits(hosted):
    c = hosted()
    email = f"{uuid4().hex}@example.com"
    tries = [c.post("/api/login", json={"email": email, "password": "wrong password"}).status_code for _ in range(11)]
    assert tries == [401] * 10 + [429]
    assert [_join(c).status_code for _ in range(11)] == [200] * 10 + [429]
    refresh = [c.post("/api/companies/SYNTH/analyze?force=true").status_code for _ in range(11)]
    assert refresh == [200] * 10 + [429]


def test_database_from_before_accounts_keeps_its_reports():
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.executescript("CREATE TABLE analysis_reports (id INTEGER PRIMARY KEY, symbol TEXT, created_at TEXT, outlook TEXT, "
                       "title TEXT, payload TEXT); INSERT INTO analysis_reports (symbol) VALUES ('TCS'); "
                       "CREATE TABLE recent_views (symbol TEXT, viewed_at TEXT); INSERT INTO recent_views VALUES ('TCS', 'x');")
    conn.executescript(db.USER_SCHEMA.replace("{id}", "INTEGER PRIMARY KEY AUTOINCREMENT"))
    for _ in range(2):
        db._upgrade_sqlite(conn)
    assert conn.execute("SELECT owner FROM analysis_reports").fetchall()[0]["owner"] == "default"
    assert len(conn.execute("SELECT * FROM recently_viewed WHERE owner='default'").fetchall()) == 1
