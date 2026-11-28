#!/usr/bin/env python3
"""Build the public site from the private AI-Cycle Risk Terminal.

Usage: python3 scripts/make_public.py PRIVATE_DIR REPO_DIR
PRIVATE_DIR holds latest.json, history.json, reports.json (and optionally app.js, index.html).
Strips personal portfolio content (holdings, ETF look-through, ratings, portfolio notes)
and writes REPO_DIR/data/*.json (+ app.js / index.html when given).
"""
import json, os, re, sys

src, repo = sys.argv[1], sys.argv[2]
os.makedirs(f"{repo}/data", exist_ok=True)
PERSONAL = re.compile(r"\b(your|you|rating|ratings|holding|holdings|portfolio|look-through)\b", re.I)

def scrub_text(s):
    """Drop sentences that refer to the owner's portfolio."""
    if not isinstance(s, str): return s
    parts = re.split(r"(?<=[.!?])\s+", s)
    return " ".join(p for p in parts if not PERSONAL.search(p)).strip()

d = json.load(open(f"{src}/latest.json"))
for k in ["holdings", "etf", "ai_groups"]: d.pop(k, None)
d.get("report", {}).pop("portfolio", None)
for a in d.get("audit", []): a["reason"] = scrub_text(a.get("reason"))
d["meta"]["public"] = True
d["meta"].pop("data_note", None)
reps = json.load(open(f"{src}/reports.json"))
for r in reps:
    r.get("report", {}).pop("portfolio", None)
    if isinstance(r.get("report", {}).get("verdict"), str): r["report"]["verdict"] = scrub_text(r["report"]["verdict"])
hist = json.load(open(f"{src}/history.json"))

blob = json.dumps(d) + json.dumps(reps)
leak = [w for w in ['"holdings"', '"etf"', '"portfolio"'] if w in blob]
assert not leak, f"portfolio content still present: {leak}"

for name, obj in [("latest", d), ("history", hist), ("reports", reps)]:
    json.dump(obj, open(f"{repo}/data/{name}.json", "w"), ensure_ascii=False, separators=(",", ":"))

if os.path.exists(f"{src}/app.js"):
    js = open(f"{src}/app.js").read()
    js = js.replace('["portfolio","Portfolio"],', "").replace("portfolio:vPortfolio, ", "")
    js = js.replace('h("h3",null,"9. Portfolio implications"), h("p",null,r.portfolio),', "")
    js = js.replace('L.push("","## 9. Portfolio",r.portfolio,"","## 10. Catalysts"', 'L.push("","## 10. Catalysts"')
    js = js.replace("Views weigh your stated criteria (12%+ long-run return, durable moat, capital efficiency) against the current cycle stage. ", "")
    open(f"{repo}/app.js", "w").write(js)
if os.path.exists(f"{src}/index.html"):
    html = open(f"{src}/index.html").read()
    html = html.replace("Research tool for a private investor. Ratings are analytical views, not personal financial advice.",
                        "Independent research tool, updated daily around 06:00 Melbourne time. Not financial advice.")
    open(f"{repo}/index.html", "w").write(html)
print("public build ok:", {k: os.path.getsize(f"{repo}/data/{k}.json") for k in ["latest", "history", "reports"]})
