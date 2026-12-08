#!/usr/bin/env python3
"""Rebuild data/archive/index.json from the report files in data/archive/.

Run from the repository root:  python3 tools/build_index.py
The calendar on the site reads index.json to know which dates have a report.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARCH = os.path.join(ROOT, "data", "archive")


def summary_of(path):
    try:
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        s = (d.get("summary") or [{}])[0]
        return s if isinstance(s, dict) else {}
    except Exception as e:  # a broken file must not break the index
        print("warning: could not read", path, e, file=sys.stderr)
        return None


def main():
    out = {"daily": [], "weekly": [], "monthly": []}

    ddir = os.path.join(ARCH, "daily")
    for name in sorted(os.listdir(ddir)) if os.path.isdir(ddir) else []:
        m = re.fullmatch(r"(\d{4}-\d{2}-\d{2})\.json", name)
        if not m:
            continue
        s = summary_of(os.path.join(ddir, name))
        if s is None:
            continue
        out["daily"].append({"id": m.group(1), "label": s.get("day") or m.group(1),
                             "headline": s.get("headline") or ""})

    wdir = os.path.join(ARCH, "weekly")
    for name in sorted(os.listdir(wdir)) if os.path.isdir(wdir) else []:
        m = re.fullmatch(r"(\d{4}-\d{2}-\d{2})\.json", name)
        if not m:
            continue
        s = summary_of(os.path.join(wdir, name))
        if s is None:
            continue
        out["weekly"].append({"id": m.group(1), "start": s.get("period_start") or m.group(1),
                              "end": s.get("period_end") or s.get("date") or m.group(1),
                              "label": s.get("day") or ("Week of " + m.group(1)),
                              "headline": s.get("headline") or ""})

    mdir = os.path.join(ARCH, "monthly")
    for name in sorted(os.listdir(mdir)) if os.path.isdir(mdir) else []:
        m = re.fullmatch(r"(\d{4}-\d{2})\.json", name)
        if not m:
            continue
        s = summary_of(os.path.join(mdir, name))
        if s is None:
            continue
        out["monthly"].append({"id": m.group(1), "label": s.get("day") or m.group(1),
                               "headline": s.get("headline") or ""})

    os.makedirs(ARCH, exist_ok=True)
    with open(os.path.join(ARCH, "index.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("index.json:", len(out["daily"]), "daily,", len(out["weekly"]), "weekly,",
          len(out["monthly"]), "monthly")


if __name__ == "__main__":
    main()
