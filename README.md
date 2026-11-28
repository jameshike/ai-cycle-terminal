# AI-Cycle Risk Terminal (public edition)

A daily-updated dashboard tracking the AI investment cycle: frontier models, token demand, infrastructure build-out, adoption, capital markets (credit spreads, CDS, yields), and AI return on invested capital. It classifies the cycle (Expansion → Tipping-point watch → Tipping point → Breaking point → Bust), rates ecosystem health, and tracks bubble signs plus tipping and breaking points.

- Refreshed every morning around 06:00 Melbourne time by an automated research run.
- Every number links to its source and is tagged V (filing/official), R (reputable media), E (estimate) or U (unavailable).
- Static site: `index.html` + `app.js` read `data/latest.json`, `data/history.json`, `data/reports.json`.
- `scripts/make_public.py` builds this edition from the private terminal and strips personal portfolio content.

Independent research. Not financial advice. Scenario probabilities are subjective.
