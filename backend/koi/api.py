"""FastAPI application. Run: uv run uvicorn koi.api:app --reload --port 8000"""

from __future__ import annotations

import csv
import io
import logging
import math
import os
from contextlib import asynccontextmanager
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import accounts, companies, db, ingest, reference, report, workers
from .agent import llm
from .analysis import engine
from .analysis import metrics as M
from .analysis.scoring import METHODOLOGY
from .analysis.sector_rules import PROFILES
from .config import settings
from .connectors import DATA_SOURCES

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("koi.api")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("RENDER") and not settings.database_url:
        raise RuntimeError("KOI_DATABASE_URL must be set on a public host")
    db.init_db()
    companies.seed_reference()
    _seed_sources()
    workers.queue.start()
    workers.master_refresh_async()
    yield
    workers.queue.stop()


app = FastAPI(title="KOI API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=list(settings.cors_origins), allow_methods=["*"],
                   allow_headers=["*"])


SESSION_COOKIE = "koi_session"
OPEN_PATHS = ("/api/health", "/api/login", "/api/signup", "/api/logout")


@app.middleware("http")
async def require_sign_in(request: Request, call_next):
    request.state.owner = "default"
    if settings.accounts and request.url.path not in OPEN_PATHS:
        owner = await run_in_threadpool(accounts.owner_of, request.cookies.get(SESSION_COOKIE, ""))
        if not owner:
            return JSONResponse({"detail": "Sign in required"}, 401)
        request.state.owner = owner
    return await call_next(request)


def _owner(request: Request) -> str:
    return request.state.owner


Owner = Annotated[str, Depends(_owner)]


def _limit_use(owner: str, action: str, most: int) -> None:
    """Hourly limits per account, so one visitor cannot use up the server or the data source."""
    if settings.accounts:
        accounts.limit(f"{action}:{owner}", most, 3600, "You have reached this hour's limit. Try again later.")


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


def _signed_in(token: str) -> JSONResponse:
    res = ok({"signed_in": True})
    res.set_cookie(SESSION_COOKIE, token, max_age=accounts.SESSION_DAYS * 86400, httponly=True, samesite="lax",
                   secure=bool(os.getenv("RENDER")))
    return res


@app.post("/api/signup")
def signup(body: Credentials, request: Request) -> JSONResponse:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return _signed_in(accounts.sign_up(body.email, body.password, forwarded or (request.client and request.client.host) or ""))


@app.post("/api/login")
def login(body: Credentials) -> JSONResponse:
    return _signed_in(accounts.sign_in(body.email, body.password))


@app.post("/api/logout")
def logout(request: Request) -> JSONResponse:
    accounts.sign_out(request.cookies.get(SESSION_COOKIE, ""))
    res = ok({"signed_in": False})
    res.delete_cookie(SESSION_COOKIE)
    return res


@app.get("/api/me")
def me(owner: Owner) -> JSONResponse:
    return ok({"admin": accounts.is_admin(owner)})


def _admin(owner: Owner) -> str:
    if not accounts.is_admin(owner):
        raise HTTPException(403, "Admins only")
    return owner


Admin = Annotated[str, Depends(_admin)]


class AdminPassword(BaseModel):
    password: str = Field(max_length=200)


@app.post("/api/admin/unlock")
def admin_unlock(body: AdminPassword, owner: Owner) -> JSONResponse:
    if not settings.accounts:
        raise HTTPException(404, "Accounts are off")
    accounts.become_admin(owner, body.password)
    return ok({"admin": True})


@app.get("/api/admin/accounts")
def admin_accounts(admin: Admin) -> JSONResponse:
    return ok({"accounts": accounts.everyone(), "you": int(admin)})


def _someone_else(user_id: int, admin: str) -> int:
    if user_id == int(admin):
        raise HTTPException(409, "You cannot do this to your own account.")
    return user_id


@app.post("/api/admin/accounts/{user_id}/password")
def admin_reset_password(user_id: int, admin: Admin) -> JSONResponse:
    return ok({"password": accounts.reset_password(_someone_else(user_id, admin))})


@app.delete("/api/admin/accounts/{user_id}")
def admin_delete(user_id: int, admin: Admin) -> JSONResponse:
    accounts.delete(_someone_else(user_id, admin))
    return ok({"deleted": user_id})


def _seed_sources() -> None:
    with db.tx() as conn:
        for s in DATA_SOURCES:
            conn.execute(
                "INSERT INTO data_sources (key, name, url, coverage, terms_note) VALUES (?,?,?,?,?) "
                "ON CONFLICT(key) DO UPDATE SET name=excluded.name, url=excluded.url, coverage=excluded.coverage, "
                "terms_note=excluded.terms_note", (s["key"], s["name"], s["url"], s["coverage"], s["terms_note"]))


def _clean(x: Any) -> Any:
    """JSON-safe: NaN/inf become null."""
    if isinstance(x, float):
        return None if math.isnan(x) or math.isinf(x) else x
    if isinstance(x, dict):
        return {k: _clean(v) for k, v in x.items()}
    if isinstance(x, (list, tuple, set)):
        return [_clean(v) for v in x]
    return x


def ok(payload: Any) -> JSONResponse:
    return JSONResponse(_clean(payload))


def _symbol(symbol: str) -> str:
    try:
        return companies.normalise_symbol(symbol)
    except ValueError:
        raise HTTPException(422, "Invalid NSE symbol") from None


def _mode(mode: str) -> str:
    if mode not in report.MODES:
        raise HTTPException(422, f"mode must be one of {report.MODES}")
    return mode


# ------------------------------------------------------------------ system


@app.get("/api/health")
def health() -> JSONResponse:
    n = db.query_one("SELECT COUNT(*) AS n FROM companies")["n"]
    return ok({"status": "ok", "companies": n, "llm": llm.status(), "worker": workers.queue.snapshot(),
               "master_stale": companies.master_is_stale()})


@app.get("/api/methodology")
def methodology() -> JSONResponse:
    return ok({"scoring": METHODOLOGY, "profiles": {k: v for k, v in PROFILES.items()},
               "metrics": {k: d.__dict__ for k, d in M.DEFS.items()}, "data_sources": DATA_SOURCES})


@app.get("/api/sources")
def sources() -> JSONResponse:
    logs = db.query("SELECT * FROM data_ingestion_logs ORDER BY id DESC LIMIT 50")
    return ok({"sources": DATA_SOURCES, "recent_ingestion": logs})


# ------------------------------------------------------------------ discovery


@app.get("/api/search")
def search(q: str = Query(..., min_length=1, max_length=60)) -> JSONResponse:
    return ok({"results": companies.search(q)})


def _cards(symbols: list[str]) -> list[dict[str, Any]]:
    out = []
    for s in symbols:
        c = companies.get(s)
        if not c:
            continue
        snap = db.query_one("SELECT price, market_cap, as_of FROM market_snapshot WHERE symbol=?", (s,)) or {}
        cached = db.query_one("SELECT payload FROM cached_analysis WHERE symbol=? AND kind='summary'", (s,))
        import json
        out.append({"symbol": s, "name": c["name"], "sector": c.get("sector"), "sector_key": c.get("sector_key"),
                    "industry": c.get("industry"), **snap, "summary": json.loads(cached["payload"]) if cached else None})
    return out


@app.get("/api/home")
def home(owner: Owner) -> JSONResponse:
    recent = [r["symbol"] for r in db.user_rows("SELECT symbol FROM recently_viewed WHERE owner=? "
                                                "ORDER BY viewed_at DESC LIMIT 8", (owner,))]
    return ok({
        "popular": _cards(reference.POPULAR),
        "recent": _cards(recent),
        "watchlist": _cards(_watched(owner)),
        "reports": report.list_saved(owner)[:8],
        "sectors": sectors_list(),
    })


def sectors_list() -> list[dict[str, Any]]:
    rows = db.query("SELECT s.key, s.name, s.profile, s.description, COUNT(p.symbol) AS companies FROM sectors s "
                    "LEFT JOIN sector_peers p ON p.sector_key = s.key GROUP BY s.key ORDER BY s.name")
    return rows


@app.get("/api/sectors")
def sectors() -> JSONResponse:
    return ok({"sectors": sectors_list()})


@app.get("/api/sectors/{key}")
def sector(key: str) -> JSONResponse:
    s = db.query_one("SELECT * FROM sectors WHERE key=?", (key,))
    if not s:
        raise HTTPException(404, "Unknown sector")
    syms = [r["symbol"] for r in db.query("SELECT symbol FROM sector_peers WHERE sector_key=? ORDER BY rank", (key,))]
    from .analysis.peers import snapshot_row
    return ok({"sector": s, "companies": [snapshot_row(x) for x in syms]})


@app.post("/api/sectors/{key}/load")
def sector_load(key: str, owner: Owner) -> JSONResponse:
    _limit_use(owner, "sector", 10)
    syms = [r["symbol"] for r in db.query("SELECT symbol FROM sector_peers WHERE sector_key=? ORDER BY rank", (key,))]
    if not syms:
        raise HTTPException(404, "Unknown sector")
    return ok({"queued": [workers.queue.submit(s, workers.P2)["status"] for s in syms]})


INDEX_TTL_H = 0.25


@app.get("/api/market/overview")
def market_overview() -> JSONResponse:
    out = []
    for idx in reference.MARKET_INDICES:
        key = f"index:{idx['key']}"
        cached = db.kv_get(key)
        data = None
        if cached and (db.age_hours(cached[1]) or 99) < INDEX_TTL_H:
            data = cached[0]
        else:
            try:
                data = ingest.connector().fetch_index(idx["yf_symbol"])
            except Exception as e:  # network
                log.warning("index fetch failed: %s", e)
            if data:
                db.kv_set(key, data)
            elif cached:
                data = cached[0]   # serve stale rather than nothing; flagged below
        if not data or not data["series"]:
            out.append({**idx, "available": False})
            continue
        s = data["series"]
        last, prev = s[-1][1], s[-2][1] if len(s) > 1 else None
        out.append({**idx, "available": True, "last": last, "as_of": s[-1][0],
                    "change_1d": (last / prev - 1) if prev else None,
                    "change_1y": (last / s[0][1] - 1) if s[0][1] else None,
                    "spark": [v for _, v in s[-120:]], "source": "yfinance"})
    return ok({"indices": out})


# ------------------------------------------------------------------ company


@app.post("/api/companies/{symbol}/analyze")
def analyze(symbol: str, owner: Owner, force: bool = False) -> JSONResponse:
    s = _symbol(symbol)
    _limit_use(owner, "refresh" if force else "analyze", 10 if force else 120)
    if not companies.get(s):
        # Unknown to the master list: still try the source; ingestion validates the symbol.
        log.info("symbol %s not in company master; attempting source lookup", s)
    companies.record_view(owner, s)
    return ok(workers.request_company(s, force=force))


@app.get("/api/companies/{symbol}/status")
def status(symbol: str) -> JSONResponse:
    s = _symbol(symbol)
    peers = companies.peers_for(s)
    st = workers.queue.status(s)
    fresh = ingest.freshness(s)
    return ok({"symbol": s, "job": st, "freshness": fresh,
               "peers": [{"symbol": p, "tier": "P1" if p in peers["p1"] else "P2",
                          "job": workers.queue.status(p), "has_data": ingest.freshness(p)["has_data"]}
                         for p in peers["p1"] + peers["p2"]],
               "worker": workers.queue.snapshot()})


@app.get("/api/companies/{symbol}")
def company(symbol: str) -> JSONResponse:
    s = _symbol(symbol)
    c = companies.get(s)
    if not c:
        raise HTTPException(404, "Company not found")
    return ok({"company": c, "freshness": ingest.freshness(s), "peers": companies.peers_for(s)})


@app.get("/api/companies/{symbol}/analysis")
def analysis(symbol: str) -> JSONResponse:
    s = _symbol(symbol)
    a = engine.run_cached(s)
    if a.get("ready"):
        _cache_summary(s, a)
    return ok(a)


def _cache_summary(s: str, a: dict[str, Any]) -> None:
    import json
    summary = {"outlook": a["outlook"]["label"], "code": a["outlook"]["code"],
               "fundamentals": a["scores"]["fundamentals"]["value"], "valuation": a["outlook"]["valuation_verdict"]}
    db.execute("INSERT INTO cached_analysis (symbol, kind, data_version, computed_at, payload) VALUES (?,?,?,?,?) "
               "ON CONFLICT(symbol, kind) DO UPDATE SET data_version=excluded.data_version, "
               "computed_at=excluded.computed_at, payload=excluded.payload",
               (s, "summary", ingest.data_version(s), db.now_iso(), json.dumps(summary)))


class DCFParams(BaseModel):
    risk_free: float | None = Field(None, ge=0, le=0.2)
    erp: float | None = Field(None, ge=0, le=0.2)
    terminal_growth: float | None = Field(None, ge=-0.02, le=0.1)
    beta: float | None = Field(None, ge=0.1, le=3)


@app.post("/api/companies/{symbol}/dcf")
def dcf(symbol: str, params: DCFParams) -> JSONResponse:
    s = _symbol(symbol)
    from .analysis import forecast as F
    from .analysis import valuation as V
    from .analysis.data import load
    fd = load(s)
    if not fd.has_annual():
        raise HTTPException(409, "No financial data stored yet")
    fc = F.forecast(fd, M.compute_series(fd))
    g = fc["revenue"]["scenarios"]["base"]["growth"] if fc["revenue"].get("available") else None
    return ok(V.dcf(fd, g, **params.model_dump(exclude_none=True)))


@app.get("/api/companies/{symbol}/financials")
def financials(symbol: str, period: str = Query("annual", pattern="^(annual|quarterly)$")) -> JSONResponse:
    s = _symbol(symbol)
    rows = db.query(
        "SELECT statement, metric, source_label, period_end, consolidation, value, unit, currency, source, "
        "publication_date, retrieved_at, revision FROM financial_facts WHERE symbol=? AND period_type=? "
        "ORDER BY statement, metric, period_end", (s, period))
    periods = sorted({r["period_end"] for r in rows})
    statements: dict[str, dict[str, Any]] = {}
    for r in rows:
        st = statements.setdefault(r["statement"], {})
        m = st.setdefault(r["metric"], {"metric": r["metric"], "label": r["source_label"], "unit": r["unit"],
                                       "source": r["source"], "consolidation": r["consolidation"], "values": {},
                                       "revisions": {}})
        m["values"][r["period_end"]] = r["value"]
        if r["revision"]:
            m["revisions"][r["period_end"]] = r["revision"]
    from .connectors.yfinance_conn import METRIC_MAP

    def ordered(st: str, rows: dict[str, Any]) -> list[dict[str, Any]]:
        # Accounting order (revenue first, net income near the end), not alphabetical.
        order = list(METRIC_MAP.get(st, {}).keys())
        return sorted(rows.values(), key=lambda m: order.index(m["metric"]) if m["metric"] in order else len(order))

    return ok({"symbol": s, "period_type": period, "periods": periods,
               "statements": {k: ordered(k, v) for k, v in statements.items()}})


@app.get("/api/companies/{symbol}/prices")
def prices(symbol: str, days: int = Query(1825, ge=30, le=4000)) -> JSONResponse:
    s = _symbol(symbol)
    rows = db.query("SELECT date, open, high, low, close, volume FROM market_prices WHERE symbol=? "
                    "ORDER BY date DESC LIMIT ?", (s, days))
    return ok({"symbol": s, "prices": list(reversed(rows)), "source": "yfinance"})


@app.get("/api/companies/{symbol}/export.csv")
def export_csv(symbol: str, period: str = Query("annual", pattern="^(annual|quarterly)$")) -> StreamingResponse:
    s = _symbol(symbol)
    rows = db.query(
        "SELECT symbol, statement, metric, source_label, period_end, period_type, consolidation, value, currency, "
        "unit, source, publication_date, retrieved_at, revision FROM financial_facts WHERE symbol=? AND period_type=? "
        "ORDER BY statement, metric, period_end", (s, period))
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=list(rows[0].keys()) if rows else ["symbol"])
    w.writeheader()
    w.writerows(rows)
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="{s}_{period}_financials.csv"'})


# ------------------------------------------------------------------ reports & agent


@app.get("/api/companies/{symbol}/report")
def company_report(symbol: str, mode: str = "beginner", llm_narrative: bool = False) -> JSONResponse:
    s = _symbol(symbol)
    r = report.build(s, use_llm=llm_narrative, mode=_mode(mode))
    return ok(report.for_mode(r, mode))


MAX_REPORTS = 30  # per account; a report is large and the free database is small


class SaveReq(BaseModel):
    llm_narrative: bool = False


@app.post("/api/companies/{symbol}/reports")
def save_report(symbol: str, owner: Owner, body: SaveReq | None = None) -> JSONResponse:
    s = _symbol(symbol)
    if settings.accounts and len(report.list_saved(owner)) >= MAX_REPORTS:
        raise HTTPException(409, f"You have {MAX_REPORTS} saved reports, the most KOI keeps. Delete one first.")
    r = report.build(s, use_llm=bool(body and body.llm_narrative), mode="advanced")
    if not r.get("ready"):
        raise HTTPException(409, r.get("reason") or "No data")
    return ok({"id": report.save(owner, r)})


@app.get("/api/reports")
def reports(owner: Owner, symbol: str | None = None) -> JSONResponse:
    return ok({"reports": report.list_saved(owner, _symbol(symbol) if symbol else None)})


@app.get("/api/reports/compare")
def reports_compare(a: int, b: int, owner: Owner) -> JSONResponse:
    res = report.compare(owner, a, b)
    if not res:
        raise HTTPException(404, "Report not found")
    return ok(res)


@app.get("/api/reports/{report_id}")
def report_get(report_id: int, owner: Owner, mode: str = "advanced") -> JSONResponse:
    r = report.get_saved(owner, report_id)
    if not r:
        raise HTTPException(404, "Report not found")
    return ok(report.for_mode(r, _mode(mode)))


@app.delete("/api/reports/{report_id}")
def report_delete(report_id: int, owner: Owner) -> JSONResponse:
    db.user_rows("DELETE FROM analysis_reports WHERE id=? AND owner=?", (report_id, owner))
    return ok({"deleted": report_id})


# ------------------------------------------------------------------ watchlist & compare


def _watched(owner: str) -> list[str]:
    return [r["symbol"] for r in db.user_rows("SELECT symbol FROM watchlists WHERE name=? ORDER BY added_at DESC", (owner,))]


@app.get("/api/watchlist")
def watchlist(owner: Owner) -> JSONResponse:
    return ok({"items": _cards(_watched(owner))})


@app.post("/api/watchlist/{symbol}")
def watch_add(symbol: str, owner: Owner) -> JSONResponse:
    s = _symbol(symbol)
    _limit_use(owner, "watch", 120)
    db.user_rows("INSERT INTO watchlists (name, symbol, added_at) VALUES (?,?,?) ON CONFLICT (name, symbol) DO NOTHING",
                 (owner, s, db.now_iso()))
    return ok({"added": s})


@app.delete("/api/watchlist/{symbol}")
def watch_remove(symbol: str, owner: Owner) -> JSONResponse:
    s = _symbol(symbol)
    db.user_rows("DELETE FROM watchlists WHERE name=? AND symbol=?", (owner, s))
    return ok({"removed": s})


@app.get("/api/compare")
def compare(owner: Owner, symbols: str = Query(..., max_length=200)) -> JSONResponse:
    _limit_use(owner, "compare", 120)
    from .analysis.peers import COLUMNS, snapshot_row
    syms = [_symbol(x) for x in symbols.split(",") if x.strip()][:6]
    for s in syms:
        workers.queue.submit(s, workers.P1)
    return ok({"columns": [{"key": k, "label": lbl, "unit": u} for k, lbl, u in COLUMNS],
               "rows": [snapshot_row(s) for s in syms]})
