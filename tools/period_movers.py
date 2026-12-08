#!/usr/bin/env python3
"""Numbers for a weekly or monthly report, computed from files already in the repo.

Usage (from the repository root):
    python3 tools/period_movers.py START END [OUT.json]
START and END are YYYY-MM-DD (inclusive). Output goes to OUT.json (default /tmp/period.json).

Reads:
  data/raw/sec_bhavdata_full_DDMMYYYY.csv  (NSE end-of-day files saved by the GitHub Action)
  data/raw/bse_bhavcopy_DDMMYYYY.csv       (BSE fallback, used only for days with no NSE file)
  data/archive/daily/YYYY-MM-DD.json       (the site's daily reports)
  data/nifty500.txt                        (Nifty 500 symbols)

Produces: sessions covered and missing weekdays, Nifty 500 breadth over the period, the top 20
gainers and losers over the period (average daily NSE turnover of at least Rs 15 Cr), each with
total volume, total turnover and turnover-weighted delivery %, plus index and sector changes and
FII/DII flows taken from the daily reports, and every daily-report mention of each mover.
"""
import csv
import datetime as dt
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def fnum(x):
    try:
        return float(str(x).strip().replace(",", ""))
    except Exception:
        return None


def read_nse(path):
    rows = {}
    with open(path, newline="", encoding="utf-8", errors="replace") as f:
        r = csv.reader(f)
        head = [h.strip() for h in next(r)]
        for rec in r:
            d = {h: (v.strip() if isinstance(v, str) else v) for h, v in zip(head, rec)}
            if d.get("SERIES") not in ("EQ", "BE"):
                continue
            prev, close = fnum(d.get("PREV_CLOSE")), fnum(d.get("CLOSE_PRICE"))
            if not prev or close is None:
                continue
            vol = fnum(d.get("TTL_TRD_QNTY")) or 0
            dq = fnum(d.get("DELIV_QTY"))
            rows[d["SYMBOL"]] = dict(prev=prev, close=close, vol=vol,
                                     to_cr=(fnum(d.get("TURNOVER_LACS")) or 0) / 100.0,
                                     deliv_qty=dq, src="NSE")
    return rows


def read_bse(path):
    rows = {}
    with open(path, newline="", encoding="utf-8", errors="replace") as f:
        r = csv.DictReader(f)
        for d in r:
            d = {k.strip(): (v or "").strip() for k, v in d.items() if k}
            sym = d.get("TckrSymb")
            prev, close = fnum(d.get("PrvsClsgPric")), fnum(d.get("ClsPric"))
            if not sym or not prev or close is None:
                continue
            rows[sym] = dict(prev=prev, close=close, vol=fnum(d.get("TtlTradgVol")) or 0,
                             to_cr=(fnum(d.get("TtlTrfVal")) or 0) / 1e7, deliv_qty=None, src="BSE")
    return rows


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    start = dt.date.fromisoformat(sys.argv[1])
    end = dt.date.fromisoformat(sys.argv[2])
    out_path = sys.argv[3] if len(sys.argv) > 3 else "/tmp/period.json"

    n500 = set(l.strip() for l in open(os.path.join(ROOT, "data", "nifty500.txt")) if l.strip())

    days = []  # (date, rows, source)
    missing = []
    d = start
    while d <= end:
        if d.weekday() < 5:
            tag = d.strftime("%d%m%Y")
            nse = os.path.join(ROOT, "data", "raw", "sec_bhavdata_full_%s.csv" % tag)
            bse = os.path.join(ROOT, "data", "raw", "bse_bhavcopy_%s.csv" % tag)
            if os.path.exists(nse):
                days.append((d, read_nse(nse), "NSE"))
            elif os.path.exists(bse):
                days.append((d, read_bse(bse), "BSE"))
            else:
                missing.append(d.isoformat())
        d += dt.timedelta(days=1)

    stats = {}
    for day, rows, _ in days:
        for sym, r in rows.items():
            if sym not in n500:
                continue
            s = stats.setdefault(sym, dict(first_prev=r["prev"], first_day=day.isoformat(), close=r["close"],
                                           last_day=day.isoformat(), vol=0.0, to_cr=0.0, dq=0.0, dq_vol=0.0, sessions=0))
            s["close"], s["last_day"] = r["close"], day.isoformat()
            s["vol"] += r["vol"]
            s["to_cr"] += r["to_cr"]
            s["sessions"] += 1
            if r["deliv_qty"] is not None:
                s["dq"] += r["deliv_qty"]
                s["dq_vol"] += r["vol"]

    n_sessions = len(days)
    movers = []
    for sym, s in stats.items():
        pct = round((s["close"] / s["first_prev"] - 1) * 100, 2)
        movers.append(dict(symbol=sym, prev_close=round(s["first_prev"], 2), close=round(s["close"], 2), pct=pct,
                           volume=int(s["vol"]), turnover_cr=round(s["to_cr"], 2),
                           avg_daily_turnover_cr=round(s["to_cr"] / max(1, n_sessions), 2),
                           delivery_pct=(round(s["dq"] / s["dq_vol"] * 100, 2) if s["dq_vol"] else None),
                           sessions=s["sessions"], first_day=s["first_day"], last_day=s["last_day"]))
    up = sum(1 for m in movers if m["pct"] > 0)
    down = sum(1 for m in movers if m["pct"] < 0)
    liquid = [m for m in movers if m["avg_daily_turnover_cr"] >= 15]
    gainers = sorted(liquid, key=lambda m: -m["pct"])[:20]
    losers = sorted(liquid, key=lambda m: m["pct"])[:20]

    # Daily reports inside the period
    reports = []
    for p in sorted(glob.glob(os.path.join(ROOT, "data", "archive", "daily", "*.json"))):
        day = os.path.basename(p)[:-5]
        if start.isoformat() <= day <= end.isoformat():
            with open(p, encoding="utf-8") as f:
                reports.append((day, json.load(f)))

    mentions = {}
    for day, rep in reports:
        for side in ("buying", "selling"):
            for r in rep.get(side, []):
                mentions.setdefault(r.get("symbol"), []).append(
                    dict(date=day, side=side, pct=r.get("pct"), basis=r.get("basis"), why=r.get("why"), source=r.get("source")))
    for m in gainers + losers:
        m["daily_mentions"] = mentions.get(m["symbol"], [])

    # Index changes: needs the daily report for the first session to know the starting level.
    indices = []
    if reports:
        first, last = reports[0][1], reports[-1][1]
        first_by = {r.get("index"): r for r in first.get("indices", [])}
        for r in last.get("indices", []):
            f0 = first_by.get(r.get("index"))
            if not f0 or fnum(f0.get("close")) is None or fnum(f0.get("chg")) is None or fnum(r.get("close")) is None:
                continue
            base = fnum(f0["close"]) - fnum(f0["chg"])
            close = fnum(r["close"])
            indices.append(dict(index=r["index"], close=close, chg=round(close - base, 2),
                                pct=round((close / base - 1) * 100, 2), from_report=reports[0][0], to_report=reports[-1][0]))
    # Sector changes compounded across the daily reports available.
    sec = {}
    for day, rep in reports:
        for r in rep.get("sectors", []):
            p = fnum(r.get("pct"))
            if p is None:
                continue
            s = sec.setdefault(r.get("sector"), dict(growth=1.0, days=0))
            s["growth"] *= 1 + p / 100
            s["days"] += 1
    sectors = [dict(sector=k, pct=round((v["growth"] - 1) * 100, 2), days=v["days"]) for k, v in sec.items()]
    sectors.sort(key=lambda r: -r["pct"])

    # FII/DII flows for the period: collect from every daily report's history, latest value wins.
    flows = {}
    for day, rep in reports:
        for r in rep.get("flows", []):
            if start.isoformat() <= str(r.get("date")) <= end.isoformat():
                flows[r["date"]] = r
    flow_rows = [flows[k] for k in sorted(flows)]

    out = dict(start=start.isoformat(), end=end.isoformat(),
               sessions=[day.isoformat() for day, _, _ in days],
               sources={day.isoformat(): src for day, _, src in days},
               missing_weekdays=missing, daily_reports=[d for d, _ in reports],
               breadth_up=up, breadth_down=down, gainers=gainers, losers=losers,
               indices=indices, sectors=sectors, flows=flow_rows,
               flow_totals=dict(fii=round(sum(fnum(r.get("fii_net")) or 0 for r in flow_rows), 2),
                                dii=round(sum(fnum(r.get("dii_net")) or 0 for r in flow_rows), 2)),
               last_daily_report=reports[-1][0] if reports else None)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("sessions:", out["sessions"], "| missing weekdays:", missing, "| daily reports:", out["daily_reports"])
    print("breadth:", up, "up /", down, "down | gainers:", len(gainers), "| losers:", len(losers), "| written to", out_path)


if __name__ == "__main__":
    main()
