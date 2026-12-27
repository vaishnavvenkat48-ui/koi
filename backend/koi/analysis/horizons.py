"""Short, mid and long-term view of the share, from fixed rules. See METHODOLOGY["horizon_rules"]."""

from __future__ import annotations

import statistics
from bisect import bisect_left
from datetime import date, timedelta
from typing import Any

from .data import FinData
from .scoring import METHODOLOGY

WORDS = {"favourable": "Favourable", "mixed": "Mixed", "unfavourable": "Unfavourable",
         "unavailable": "Not enough data"}
MIN_STARTS = 480  # about two years of different starting days

Prices = list[tuple[str, float]]  # ascending (ISO date, close)


def past_returns(prices: Prices, years: int) -> dict[str, Any] | None:
    """Yearly price return over every past holding period of this length. Dividends are not included."""
    days = [d for d, _ in prices]
    out = []
    for d, start in prices:
        i = bisect_left(days, f"{int(d[:4]) + years}{d[4:]}")
        if i == len(days):
            break
        out.append((prices[i][1] / start) ** (1 / years) - 1)
    if len(out) < MIN_STARTS:
        return None
    deciles = statistics.quantiles(out, n=10)
    return {"years": years, "weak": deciles[0], "typical": deciles[4], "strong": deciles[8],
            "share_up": sum(r > 0 for r in out) / len(out), "from": days[0], "to": days[-1]}


def _point(value: float, good: float, bad: float, text: str) -> dict[str, Any]:
    """+1 at or beyond `good`, -1 at or beyond `bad`, otherwise 0. `good` may be the lower number."""
    sign = 1 if good > bad else -1
    return {"sign": 1 if value * sign >= good * sign else -1 if value * sign <= bad * sign else 0, "text": text}


def _moved(x: float) -> str:
    return f"{'risen' if x >= 0 else 'fallen'} {abs(x):.0%}"


def _short(fd: FinData, prices: Prices) -> tuple[str, list[dict[str, Any]]]:
    pts = []
    if len(prices) >= 200:
        last_day, last = prices[-1]
        gap = last / statistics.fmean(p for _, p in prices[-200:]) - 1
        pts.append(_point(gap, 0.03, -0.03, f"The price is {abs(gap):.0%} {'above' if gap >= 0 else 'below'} its "
                                            "average of the last 200 trading days."))
        half_year_ago = (date.fromisoformat(last_day) - timedelta(days=182)).isoformat()
        chg = last / prices[bisect_left(prices, (half_year_ago,))][1] - 1
        pts.append(_point(chg, 0.05, -0.05, f"The price has {_moved(chg)} in six months."))
    profit = fd.quarterly.get("net_income", {})
    if profit:
        q = max(profit)
        year_ago = next((v for p, v in profit.items()
                         if 350 <= (date.fromisoformat(q) - date.fromisoformat(p)).days <= 380), None)
        if year_ago and year_ago > 0:
            g = profit[q] / year_ago - 1
            pts.append(_point(g, 0.05, -0.05, f"Profit in the latest quarter (to {q}) has {_moved(g)} from a year "
                                              "earlier."))
    total = sum(p["sign"] for p in pts)
    code = ("unavailable" if len(pts) < 2 else "favourable" if total >= 2 else "unfavourable" if total <= -2
            else "mixed")
    if len(pts) < 3:
        pts.append({"sign": 0, "text": "Some checks are missing: there is not enough price history or no matching "
                                       "quarter from a year earlier."})
    return code, pts


def _mid(a: dict[str, Any], gate: list[str]) -> tuple[str, list[dict[str, Any]]]:
    o, pts = a["outlook"], []
    growth, risk = a["scores"]["growth"]["value"], a["scores"]["risk"]["value"]
    if growth is not None:
        pts.append(_point(growth, 60, 40, f"Past growth in sales and profit scores {growth:.0f} out of 100."))
    if risk is not None:
        pts.append(_point(risk, 40, 55, f"Warning signs score {risk:.0f} out of 100 (lower is better)."))
    price_sign = {"attractive": 1, "reasonable": 0, "expensive": -1}.get(o["valuation_verdict"])
    pts.append({"sign": price_sign or 0, "text": o["valuation_plain"]})
    judged = len(pts) - (price_sign is None)
    total = sum(p["sign"] for p in pts)
    if judged < 2:
        code = "unavailable"
    elif total <= -2:
        code = "unfavourable"
    elif total >= 2:
        held = list(gate)
        if judged < 3:
            held.append("Held at Mixed because one of the three checks has no data yet.")
        if o["code"] >= 4:
            held.append("Held at Mixed because the company's overall outlook is weak.")
        code = "mixed" if held else "favourable"
        pts += [{"sign": 0, "text": t} for t in held]
    else:
        code = "mixed"
    rev = a["forecast"]["revenue"]
    if rev.get("available"):
        s = rev["scenarios"]
        pts.append({"sign": 0, "text": f"If past patterns continue, sales could change by {s['bear']['growth']:+.0%} "
                                       f"to {s['bull']['growth']:+.0%} a year."})
    return code, pts


def _long(a: dict[str, Any]) -> tuple[str, list[dict[str, Any]]]:
    o, sc, pts = a["outlook"], a["scores"], []
    for key, text in (("quality", "Business quality"), ("health", "Financial health")):
        v = sc[key]["value"]
        if v is not None:
            pts.append(_point(v, 65, 40, f"{text} scores {v:.0f} out of 100."))
    if o["valuation_verdict"] == "expensive":
        pts.append({"sign": -1, "text": "The price is high, which can hold back returns even from a good company."})
    pts += [{"sign": 0, "text": r} for r in o["cap_reasons"]]
    if sc["fundamentals"]["value"] is None:
        return "unavailable", pts
    return {1: "favourable", 2: "favourable", 3: "mixed"}.get(o["code"], "unfavourable"), pts


def build(fd: FinData, prices: Prices, a: dict[str, Any], gate: list[str]) -> list[dict[str, Any]]:
    """`a` needs outlook, scores and forecast from the engine."""
    rows = [("short", "Short term", "up to 1 year", 1, _short(fd, prices)),
            ("mid", "Mid term", "1 to 3 years", 3, _mid(a, gate)),
            ("long", "Long term", "5 years or more", 5, _long(a))]
    return [{"key": k, "label": label, "period": period, "code": code, "word": WORDS[code], "points": pts,
             "past": past_returns(prices, years), "rule": METHODOLOGY["horizon_rules"][k]}
            for k, label, period, years, (code, pts) in rows]
