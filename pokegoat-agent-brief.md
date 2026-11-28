# pokegoat: build brief for a coding agent

You are a coding agent. This single file contains everything needed to (1) recreate the `pokegoat` repository exactly, (2) verify it, (3) run it on real data, and (4) build a browsable dashboard. Work in order. Do not skip verification.

## 0. Goal

Answer "which Pokémon is the most competitively successful of all time?" with an **opponent-adjusted, era-adjusted** rating from public VGC tournament data, and publish it on GitHub with a web dashboard.

Non-negotiable rules:
1. **Never present synthetic output as a result.** Anything derived from `pokegoat demo` or `make_synthetic` must be visibly labelled SYNTHETIC everywhere it appears (UI banner, file names, README).
2. **Do not fabricate data or rankings.** If a source is unreachable, say so and stop that branch; do not invent numbers or scrape shapes you have not inspected.
3. **Keep tests honest.** If a test fails, fix the code or record the limitation in `docs/METHODOLOGY.md`; do not loosen thresholds just to pass.
4. **Respect each source's terms.** Identify the client with a contact in the User-Agent, rate-limit, do not commit raw dumps, and do not publish player-level tables without checking terms.

## 1. Recreate the repo (Phase 1)

1. Create directory `pokemon-goat/` and `git init -b main`.
2. Create every file in **Section 6 (File contents)** at the stated path with the exact contents. Also create empty `data/raw/.gitkeep`, `data/processed/.gitkeep`, and directory `data/manifests/`.
3. `pip install -e ".[dev]"` (needs `numpy`, `scipy`, `pandas`, `pytest`; Python ≥ 3.10).
4. Run `pytest -q`. **Expected: 17 passed (about 20 s).** Run `pokegoat demo` (or `PYTHONPATH=src python -m pokegoat.cli demo`); it should print a SYNTHETIC career table and a Spearman stability table with all entries > 0.99.
5. Commit.

### Acceptance numbers (synthetic, known truth) the tests encode
- True strength recovered at r > 0.8 per era; mean r ≈ 0.93–0.98 across standard synthetic worlds.
- With `elitism=1.5` (elite pilots favor high-skill-ceiling Pokémon that are not stronger): adjusted r ≈ 0.95 vs naive win-rate r ≈ 0.45–0.50.
- With no elitism, naive win rate is slightly *better* (≈0.96 vs ≈0.94). That is expected and documented.
- Known limitation (documented, do not "fix" by tuning): when strong players bring near-identical teams, strengths are poorly identified (adjusted r ≈ 0.82 vs naive ≈ 0.92). Remedy is uncertainty intervals (Phase 2).

## 2. Model in one screen

```
logit P(side 1 wins) = (α_p1 − α_p2) + Σ β[i,e] (team 1) − Σ β[j,e] (team 2)
β[i,e] = b[i] + d[i,e]                       persistent + era-specific
penalized MLE (ridge; defaults λ_player=1, λ_species=2, λ_era=6), L-BFGS
WAR[i,e] = Σ_matches W(event) · [P(win) − P(win | i replaced by replacement)]
replacement(e) = usage-weighted mean β of species in the lower half by usage
war_depth = war · (depth_e / median depth)^γ ;  depth_e = exp(entropy of usage) ; γ = 0.5
strength of schedule: handled inside the joint model; `sos` is a diagnostic
cross-era: era-relative scoring + depth weight + anchor linking via shared b[i]
```
Input contract for `fit/score`: columns `match_id, event_id, era, p1, p2, p1_win (0/1), team1, team2` (equal-size lists of normalized species slugs). Event weights: `W = tier_weight × log(1+players)/log(1+64)`.

## 3. Phase 2: real data

Prerequisite: outbound network access to `play.limitlesstcg.com` (a sandbox allowlist blocked it in the original session; if you hit HTTP 403 on CONNECT, stop and tell the user to allow the host).

1. `pokegoat fetch --user-agent "pokegoat (CONTACT_EMAIL)" --max-tournaments 50` first (small), inspect payloads, then scale up.
2. **Verify the assumptions in `build.py`** against real payloads: shape of `standings[].decklist` for VGC, `pairings[].winner` semantics (id / 0 tie / −1 double loss), byes (empty `player2`). Fix `parse_team`/`build` to match reality and add a test using a trimmed real fixture.
3. `pokegoat build` → inspect `data/processed/coverage.json` (share of matches dropped and why). Missing teams are selection bias; report it.
4. Map Limitless `format` IDs (see `/games` endpoint) to **era** (regulation) and to **game**. Treat Scarlet/Violet → Pokémon Champions (2026) as a structural break: report within-game rankings first, cross-game as lower confidence.
5. Build an alias table in `normalize.py` from `audit_names` output.
6. Add official-circuit data (Play! Pokémon / pokedata.ovh) and Victory Road Worlds pages **only after confirming access terms**; use them for event tiers / Championship Points weights and cross-checks.
7. **Add uncertainty before publishing anything:** bootstrap by resampling *events* (≥ 200 reps) or Laplace standard errors; output 90% intervals for β, war, war_depth, and career. Add tests (coverage of true values on synthetic data ≈ nominal).
8. `pokegoat score` → `results/limitless_*.csv`. Publish rankings only together with the γ-sensitivity table and intervals.

## 4. Phase 3: dashboard

Add `pokegoat export-web` that writes JSON into `web/public/data/` from `results/*.csv` and `data/processed/coverage.json`; then build a static site in `web/` (Vite + React + TypeScript; charts with Recharts or Observable Plot; no backend; deployable to GitHub Pages via a workflow).

Data files to export (documented schema in `web/README.md`):
- `career.json`: species, career, peak, eras, games, rank, rank under γ ∈ {0, 0.5, 1}, optional intervals.
- `seasons.json`: species, era, game, games, usage, raw_wr, beta, beta_z, sos, war, war_depth, optional intervals.
- `eras.json`: era, game, depth, top species, n_matches, n_events.
- `coverage.json`, `sensitivity.json`, `meta.json` (data version, build date, **`synthetic: true|false`**, source manifest hashes).

Views:
1. **Leaderboard:** sortable table (career / peak / per-era), γ slider (0–1) that re-ranks live, filter by game/era range and min games, rank-change badges vs. γ=0.
2. **Species page:** timeline of β (with intervals) and war_depth by era; usage share overlay; raw win rate vs adjusted β scatter to show what adjustment changed; strength of schedule per era; plain-language caption.
3. **Era explorer:** depth and usage concentration over time; top 10 per era; markers for rule/game breaks.
4. **Raw vs adjusted:** scatter of naive win rate vs β, highlighting species the adjustment moved most (the "skill-ceiling" picks).
5. **Methodology & data quality:** model summary, limitations (copy from `docs/METHODOLOGY.md`), coverage report, sources and manifest hashes.

Design requirements: SYNTHETIC banner on every page when `meta.synthetic` is true; show uncertainty wherever a point estimate is ranked; ties/overlapping intervals must not be presented as strict ranks; accessible color scale (colorblind-safe, light and dark), keyboard navigable tables, no color-only encoding; responsive down to phone width; URL-addressable state (`/species/incineroar?era=...`). Ship with demo data in `web/public/data/` marked synthetic so the site works before real data exists. Add component tests for the γ re-ranking logic and a CI workflow (pytest + web build + tests).

## 5. Definition of done
- `pytest` green; `pokegoat demo` works; dashboard builds and renders demo data with the SYNTHETIC banner.
- With real data: coverage report reviewed, format→era map written, uncertainty intervals present, rankings published with sensitivity table, README states data sources and dates, license chosen (ask the user), CI green.

## 6. File contents (verbatim)

Each block below is `path` then its exact contents. Fences use four backticks because some files contain triple-backtick blocks.


### `pyproject.toml`

````toml
[project]
name = "pokegoat"
version = "0.1.0"
description = "Which Pokémon is the most competitively successful of all time? Opponent- and era-adjusted ratings from public tournament data."
requires-python = ">=3.10"
dependencies = ["numpy", "scipy", "pandas"]

[project.optional-dependencies]
dev = ["pytest"]

[project.scripts]
pokegoat = "pokegoat.cli:main"

[build-system]
requires = ["setuptools>=61"]
build-backend = "setuptools.build_meta"

[tool.setuptools.packages.find]
where = ["src"]

[tool.pytest.ini_options]
pythonpath = ["src"]
testpaths = ["tests"]
````

### `.gitignore`

````gitignore
__pycache__/
*.pyc
.pytest_cache/
*.egg-info/
.venv/

# Raw API snapshots can be large and fall under each source's terms of use.
# The manifests (url, timestamp, sha256) ARE tracked so the dataset is auditable.
data/raw/*
!data/raw/.gitkeep
data/processed/*
!data/processed/.gitkeep

# Synthetic demo output is not a result; real results are published deliberately.
results/demo_*
````

### `README.md`

````markdown
# pokegoat

**Which Pokémon is the most competitively successful of all time?**

An opponent-adjusted, era-adjusted rating of every Pokémon in competitive VGC, built from public tournament data.

> **Status: methodology and pipeline are built and tested; no real-data results have been produced yet.**
> Everything under `results/demo_*` is *synthetic* and must never be cited. See [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Why not just count wins?

Raw win rate and top-cut counts are confounded by who piloted the team and who they faced. If elite players favor a high-skill-ceiling Pokémon, its win rate rises without the Pokémon being stronger. `pokegoat` fits one match-level model with a skill term for every player and a strength term for every Pokémon in every era, so opponent quality (player *and* opposing team) is netted out jointly.

On synthetic tournaments with known truth (`tests/`), when elite pilots favor high-ceiling Pokémon, the adjusted estimate recovers true strength at r ≈ 0.95 while naive win rate falls to r ≈ 0.45–0.50. The same tests also record the opposite case: when strong players merely prefer *truly strong* Pokémon, raw win rate is already rank-correct and adjustment buys little.

## How it works

```
logit P(side 1 wins) = (α_p1 − α_p2) + Σ β[i,e] (team 1) − Σ β[j,e] (team 2)
β[i,e] = b[i] + d[i,e]            persistent strength + era-specific deviation
WAR[i,e] = Σ_matches W(event) · [P(win) − P(win | i swapped for replacement)]
```

Full details, decisions and limitations: [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md).
Data sources and what is verified vs. not: [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md).

## Quickstart

```bash
pip install -e ".[dev]"
pytest                     # 17 tests, ~20s
pokegoat demo              # full pipeline on SYNTHETIC data

# real data (needs network access to play.limitlesstcg.com)
pokegoat fetch --user-agent "pokegoat (you@example.com)" --max-tournaments 50
pokegoat build             # -> data/processed/{matches.jsonl,events.csv,coverage.json}
pokegoat score             # -> results/limitless_*.csv
```

## Layout

| Path | Purpose |
|---|---|
| `src/pokegoat/ingest/limitless.py` | polite, resumable API client; every response hashed into a tracked manifest |
| `src/pokegoat/build.py` | raw → match table, with a coverage report of everything dropped and why |
| `src/pokegoat/model.py` | the rating model, WAR, strength of schedule, era depth, sensitivity |
| `src/pokegoat/synth.py` | synthetic tournaments with known ground truth |
| `data/manifests/` | tracked provenance (url, timestamp, sha256) |
| `data/raw/` | raw snapshots, **not** committed (size and each source's terms) |

## Licensing

No license file yet: choose one before publishing. Data from third parties stays under their terms; this repo commits manifests and derived tables, not raw dumps.
````

### `src/pokegoat/__init__.py`

````python
"""pokegoat: opponent- and era-adjusted competitive Pokémon ratings."""

__version__ = "0.1.0"
````

### `src/pokegoat/build.py`

````python
"""Turn raw Limitless snapshots into the model's match table.

ASSUMPTIONS TO VERIFY AGAINST THE FIRST REAL PAYLOAD (the public docs do not
specify the VGC `decklist` shape, so `parse_team` is deliberately tolerant and
every unparseable team is counted, never silently dropped):
  * standings[].decklist is a list of species strings or dicts with a name-like key
  * pairings[].winner is the winner's player id, 0 for a tie, -1 for a double loss
  * pairings[].player2 is empty for a bye / automatic loss

Known biases (see docs/METHODOLOGY.md): teams are the registered 6, not the 4
brought per game, and missing team sheets are a selection effect. The coverage
report quantifies the share of matches dropped and why.
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

import pandas as pd

from .events import event_weight
from .normalize import normalize_species

NAME_KEYS = ("name", "species", "pokemon", "id")


def parse_team(decklist):
    if not decklist:
        return None
    names = []
    for m in decklist:
        if isinstance(m, str):
            names.append(m)
        elif isinstance(m, dict):
            name = next((m[k] for k in NAME_KEYS if m.get(k)), None)
            if name is None:
                return None
            names.append(name)
        else:
            return None
    return [normalize_species(n) for n in names]


def build(raw_dir="data/raw/limitless", team_size=6, tier="online"):
    raw = Path(raw_dir)
    listing = {}
    for f in sorted((raw / "listings").glob("*.json")):
        for t in json.loads(f.read_text()):
            listing[t["id"]] = t  # later snapshots win

    matches, events = [], []
    cov = Counter()
    for tid, t in listing.items():
        d = raw / "tournaments" / tid
        if not all((d / f"{k}.json").exists() for k in ("standings", "pairings")):
            cov["tournament_missing_files"] += 1
            continue
        standings = json.loads((d / "standings.json").read_text())
        pairings = json.loads((d / "pairings.json").read_text())
        team_of = {}
        for s in standings:
            team = parse_team(s.get("decklist"))
            if team is None or len(team) != team_size:
                cov["player_no_team"] += 1
            else:
                team_of[s["player"]] = team
        era = t.get("format") or "unknown"
        kept = 0
        for p in pairings:
            cov["pairings_total"] += 1
            p1, p2, w = p.get("player1"), p.get("player2"), p.get("winner")
            if not p2:
                cov["dropped_bye"] += 1
            elif w in (0, "0", -1, "-1"):
                cov["dropped_tie_or_double_loss"] += 1
            elif p1 not in team_of or p2 not in team_of:
                cov["dropped_missing_team"] += 1
            else:
                matches.append({
                    "match_id": f"{tid}:{p.get('phase', 0)}:{p.get('round', 0)}:{p.get('table', p.get('match', ''))}",
                    "event_id": tid, "era": era, "p1": p1, "p2": p2,
                    "p1_win": int(str(w) == str(p1)), "team1": team_of[p1], "team2": team_of[p2],
                })
                kept += 1
                cov["kept"] += 1
        n = t.get("players") or len(standings)
        events.append({"event_id": tid, "name": t.get("name"), "date": t.get("date"), "era": era,
                       "tier": tier, "players": n, "weight": event_weight(n, tier), "matches_kept": kept})
    return pd.DataFrame(matches), pd.DataFrame(events), dict(cov)
````

### `src/pokegoat/cli.py`

````python
"""Command line: demo | fetch | build | score."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import pandas as pd

from . import build as build_mod
from .ingest.limitless import Client
from .model import FitConfig, career, fit, score, sensitivity
from .synth import make_synthetic


def _report(matches, events, out_prefix, label):
    f = fit(matches, FitConfig())
    if not f.converged:
        print("WARNING: optimizer did not converge; do not trust these numbers")
    sc = score(matches, dict(zip(events.event_id, events.weight)), f)
    car = career(sc)
    Path(out_prefix).parent.mkdir(parents=True, exist_ok=True)
    sc.to_csv(f"{out_prefix}_season_scores.csv", index=False)
    car.to_csv(f"{out_prefix}_career.csv")
    print(f"[{label}] {len(matches)} matches, {sc.species.nunique()} species")
    print(car.head(10).round(2).to_string())
    print("\nrank stability across era-depth exponents (Spearman):")
    print(sensitivity(sc).round(3).to_string())


def main(argv=None):
    ap = argparse.ArgumentParser(prog="pokegoat")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("demo", help="run the full pipeline on SYNTHETIC data (not a result)")

    f = sub.add_parser("fetch", help="snapshot Limitless VGC tournaments to data/raw")
    f.add_argument("--game", default="VGC")
    f.add_argument("--max-pages", type=int, default=None)
    f.add_argument("--max-tournaments", type=int, default=None)
    f.add_argument("--min-interval", type=float, default=1.0)
    f.add_argument("--user-agent", default="pokegoat/0.1 (research; add contact)")

    b = sub.add_parser("build", help="raw snapshots -> data/processed/matches.jsonl + coverage report")
    b.add_argument("--tier", default="online")

    sub.add_parser("score", help="processed matches -> results/")

    a = ap.parse_args(argv)

    if a.cmd == "demo":
        m, e, t = make_synthetic(seed=0, confound=1.0, elitism=1.5)
        _report(m, e, "results/demo", "SYNTHETIC")
    elif a.cmd == "fetch":
        c = Client(min_interval=a.min_interval, user_agent=a.user_agent)
        ts = c.list_tournaments(game=a.game, max_pages=a.max_pages)
        print(f"listed {len(ts)} tournaments")
        for i, t in enumerate(ts[: a.max_tournaments]):
            c.fetch_tournament(t["id"])
            if i % 25 == 0:
                print(f"  {i + 1}/{len(ts[: a.max_tournaments])}")
    elif a.cmd == "build":
        m, e, cov = build_mod.build(tier=a.tier)
        out = Path("data/processed")
        out.mkdir(parents=True, exist_ok=True)
        m.to_json(out / "matches.jsonl", orient="records", lines=True)
        e.to_csv(out / "events.csv", index=False)
        (out / "coverage.json").write_text(json.dumps(cov, indent=2))
        print(json.dumps(cov, indent=2))
    elif a.cmd == "score":
        m = pd.read_json("data/processed/matches.jsonl", lines=True)
        e = pd.read_csv("data/processed/events.csv")
        _report(m, e, "results/limitless", "LIMITLESS")


if __name__ == "__main__":
    main()
````

### `src/pokegoat/events.py`

````python
"""Event weighting.

W(event) = tier_weight x log(1 + players) / log(1 + REF_PLAYERS)

The tier weights below are a starting prior, not a finding. Once official
Championship Points per event are ingested, replace them with CP-derived
weights (see docs/METHODOLOGY.md, "Event weights"). Sensitivity to these
weights should be reported with any published ranking.
"""

from __future__ import annotations

import math

TIER_WEIGHTS: dict[str, float] = {
    "worlds": 4.0,
    "international": 3.0,
    "regional": 2.0,
    "special": 2.0,
    "online": 1.0,
    "local": 0.5,
}

REF_PLAYERS = 64


def event_weight(players: int, tier: str = "online") -> float:
    if tier not in TIER_WEIGHTS:
        raise ValueError(f"unknown tier {tier!r}; expected one of {sorted(TIER_WEIGHTS)}")
    players = max(int(players), 1)
    return TIER_WEIGHTS[tier] * math.log1p(players) / math.log1p(REF_PLAYERS)
````

### `src/pokegoat/ingest/__init__.py`

````python

````

### `src/pokegoat/ingest/limitless.py`

````python
"""Limitless play API client (https://docs.limitlesstcg.com/developer).

Documented endpoints (all relative to https://play.limitlesstcg.com/api):
  GET /tournaments?game=VGC&format=&organizerId=&limit=&page=
  GET /tournaments/{id}/details
  GET /tournaments/{id}/standings   (placing, record, decklist if available)
  GET /tournaments/{id}/pairings    (round, player1, player2, winner, ...)

Design goals
  * Polite: configurable minimum interval between requests, backoff on 429/5xx,
    identifying User-Agent. The docs state no rate limit, so be conservative.
  * Auditable: every response is stored verbatim under data/raw/ and appended to
    a TRACKED manifest (url, fetched_at, status, sha256, bytes) so a published
    ranking can be traced to exact inputs.
  * Resumable: tournament sub-resources already on disk are not re-fetched.
"""

from __future__ import annotations

import hashlib
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

BASE = "https://play.limitlesstcg.com/api"


class Client:
    def __init__(self, raw_dir="data/raw/limitless", manifest="data/manifests/limitless.jsonl",
                 user_agent="pokegoat/0.1 (research; set contact in --user-agent)",
                 min_interval=1.0, max_retries=5, opener=None, sleep=time.sleep):
        self.raw_dir = Path(raw_dir)
        self.manifest = Path(manifest)
        self.user_agent = user_agent
        self.min_interval = min_interval
        self.max_retries = max_retries
        self._opener = opener or self._urllib_open
        self._sleep = sleep
        self._last = 0.0
        self.raw_dir.mkdir(parents=True, exist_ok=True)
        self.manifest.parent.mkdir(parents=True, exist_ok=True)

    # -- transport -----------------------------------------------------------------
    def _urllib_open(self, url):
        req = urllib.request.Request(url, headers={"User-Agent": self.user_agent, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def _get_bytes(self, url):
        for attempt in range(self.max_retries):
            wait = self.min_interval - (time.monotonic() - self._last)
            if wait > 0:
                self._sleep(wait)
            self._last = time.monotonic()
            status, body = self._opener(url)
            if status == 200:
                return status, body
            if status == 429 or status >= 500:
                self._sleep(min(2 ** attempt * 2, 60))
                continue
            return status, body  # 4xx other than 429: do not retry
        return status, body

    def _record(self, url, status, body, path):
        entry = {"url": url, "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                 "status": status, "sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body),
                 "path": str(path)}
        with self.manifest.open("a") as fh:
            fh.write(json.dumps(entry) + "\n")

    # -- endpoints -----------------------------------------------------------------
    def fetch(self, path, params=None, dest=None, refresh=False):
        """GET and snapshot. Returns parsed JSON, or None on a non-200 (logged in manifest)."""
        qs = ("?" + urllib.parse.urlencode(params)) if params else ""
        url = f"{BASE}{path}{qs}"
        dest = Path(dest) if dest else self.raw_dir / (path.strip("/").replace("/", "__") + ".json")
        if dest.exists() and not refresh:
            return json.loads(dest.read_text())
        status, body = self._get_bytes(url)
        dest.parent.mkdir(parents=True, exist_ok=True)
        self._record(url, status, body, dest)
        if status != 200:
            return None
        dest.write_bytes(body)
        return json.loads(body)

    def list_tournaments(self, game="VGC", page_size=200, max_pages=None, **filters):
        """Walk all pages of /tournaments. Each page is snapshotted with a timestamped name."""
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        out, page = [], 1
        while max_pages is None or page <= max_pages:
            params = {"game": game, "limit": page_size, "page": page, **filters}
            dest = self.raw_dir / "listings" / f"{stamp}_page{page:04d}.json"
            batch = self.fetch("/tournaments", params, dest=dest, refresh=True)
            if not batch:
                break
            out.extend(batch)
            if len(batch) < page_size:
                break
            page += 1
        return out

    def fetch_tournament(self, tid):
        base = self.raw_dir / "tournaments" / tid
        return {k: self.fetch(f"/tournaments/{tid}/{k}", dest=base / f"{k}.json")
                for k in ("details", "standings", "pairings")}
````

### `src/pokegoat/model.py`

````python
"""Rating model: Bradley-Terry with player and Pokémon effects, plus WAR scoring.

Match-level model (see docs/METHODOLOGY.md):

    logit P(side 1 wins) = (a_p1 - a_p2) + sum_{i in team1} beta[i, e] - sum_{j in team2} beta[j, e]

    beta[i, e] = b[i] + d[i, e]        persistent strength + era-specific deviation

Opponent quality (player skill AND opposing team composition) is netted out
because the model is estimated jointly. Ridge penalties give partial pooling:
rarely used Pokémon shrink toward 0 and era deviations shrink toward the
Pokémon's persistent strength.

`matches` columns: match_id, event_id, era, p1, p2, p1_win (0/1), team1, team2
(teams are lists of normalized species slugs; both sides must be same size).
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from scipy import optimize, sparse
from scipy.special import expit
from scipy.stats import spearmanr

REQUIRED = ["match_id", "event_id", "era", "p1", "p2", "p1_win", "team1", "team2"]


@dataclass
class FitConfig:
    lambda_player: float = 1.0
    lambda_species: float = 2.0
    lambda_era: float = 6.0
    maxiter: int = 1000


@dataclass
class Fit:
    cfg: FitConfig
    alpha: dict
    b: dict
    d: dict
    eta: np.ndarray  # linear predictor for the training matches, in input order
    converged: bool
    n_matches: int


def _check(matches: pd.DataFrame) -> None:
    missing = [c for c in REQUIRED if c not in matches.columns]
    if missing:
        raise ValueError(f"matches missing columns: {missing}")
    if not (matches.team1.map(len) == matches.team2.map(len)).all():
        raise ValueError("team1/team2 sizes differ in some rows; drop or fix those matches first")
    if not matches.p1_win.isin([0, 1]).all():
        raise ValueError("p1_win must be 0/1 (drop ties and double losses upstream)")


def _long(matches: pd.DataFrame) -> pd.DataFrame:
    """One row per (match, side, species)."""
    n = len(matches)
    rows = np.arange(n)
    era = matches["era"].to_numpy()
    side1 = pd.DataFrame({"row": rows, "sign": 1, "era": era, "team": matches["team1"].to_numpy()})
    side2 = pd.DataFrame({"row": rows, "sign": -1, "era": era, "team": matches["team2"].to_numpy()})
    long = pd.concat([side1, side2], ignore_index=True).explode("team")
    return long.rename(columns={"team": "species"}).reset_index(drop=True)


def fit(matches: pd.DataFrame, cfg: FitConfig | None = None) -> Fit:
    cfg = cfg or FitConfig()
    matches = matches.reset_index(drop=True)
    _check(matches)
    n = len(matches)

    players = pd.Index(pd.unique(np.r_[matches.p1.to_numpy(), matches.p2.to_numpy()]))
    long = _long(matches)
    species = pd.Index(pd.unique(long.species))
    es_pairs = pd.MultiIndex.from_frame(long[["species", "era"]].drop_duplicates())

    P, S, SE = len(players), len(species), len(es_pairs)
    p1 = players.get_indexer(matches.p1)
    p2 = players.get_indexer(matches.p2)
    sp = species.get_indexer(long.species)
    es = es_pairs.get_indexer(pd.MultiIndex.from_frame(long[["species", "era"]]))
    sign = long.sign.to_numpy(dtype=float)
    lrow = long.row.to_numpy()

    rows = np.r_[np.arange(n), np.arange(n), lrow, lrow]
    cols = np.r_[p1, p2, P + sp, P + S + es]
    vals = np.r_[np.ones(n), -np.ones(n), sign, sign]
    X = sparse.coo_matrix((vals, (rows, cols)), shape=(n, P + S + SE)).tocsr()

    y = matches.p1_win.to_numpy(dtype=float)
    lam = np.r_[np.full(P, cfg.lambda_player), np.full(S, cfg.lambda_species), np.full(SE, cfg.lambda_era)]

    def fun(w):
        eta = X @ w
        nll = np.sum(np.logaddexp(0.0, eta) - y * eta) + 0.5 * np.sum(lam * w * w)
        grad = X.T @ (expit(eta) - y) + lam * w
        return nll, grad

    res = optimize.minimize(fun, np.zeros(X.shape[1]), jac=True, method="L-BFGS-B",
                            options={"maxiter": cfg.maxiter})
    w = res.x
    return Fit(
        cfg=cfg,
        alpha=dict(zip(players, w[:P])),
        b=dict(zip(species, w[P:P + S])),
        d=dict(zip(map(tuple, es_pairs.to_list()), w[P + S:])),
        eta=X @ w,
        converged=bool(res.success),
        n_matches=n,
    )


def beta_table(matches: pd.DataFrame, fit_: Fit) -> pd.DataFrame:
    """Per (species, era): usage share, raw and usage-centered beta."""
    long = _long(matches.reset_index(drop=True))
    use = long.groupby(["species", "era"]).size().rename("games").reset_index()
    use["usage"] = use.games / use.groupby("era").games.transform("sum")
    use["beta_raw"] = [fit_.b[s] + fit_.d.get((s, e), 0.0) for s, e in zip(use.species, use.era)]
    centre = (use.beta_raw * use.usage).groupby(use.era).transform("sum")
    use["beta"] = use.beta_raw - centre
    return use


def score(matches: pd.DataFrame, event_weights: dict, fit_: Fit,
          gamma: float = 0.5, replacement_quantile: float = 0.5) -> pd.DataFrame:
    """Per (species, era) scorecard.

    war        = sum over appearances of W(event) * [P(win) - P(win | species swapped for replacement)]
    depth      = effective number of viable species in the era (exp of usage entropy)
    war_depth  = war * (depth_e / median depth) ** gamma
    sos        = mean strength of the opposition faced (opponent player + opposing team), on the logit scale
    raw_wr     = naive win rate for contrast (confounded by player skill and schedule)
    """
    matches = matches.reset_index(drop=True)
    bt = beta_table(matches, fit_)

    # replacement level per era: usage-weighted mean beta of species in the lower half by usage
    repl = {}
    for e, g in bt.groupby("era"):
        g = g.sort_values("games", ascending=False)
        cut = int(np.ceil(len(g) * (1 - replacement_quantile)))
        tail = g.iloc[cut:] if cut < len(g) else g.iloc[-1:]
        repl[e] = float(np.average(tail.beta, weights=tail.games))

    long = _long(matches).merge(bt[["species", "era", "beta"]], on=["species", "era"], how="left")
    long["eta"] = fit_.eta[long.row.to_numpy()]
    long["r"] = long.era.map(repl)
    sgn = long.sign.to_numpy()
    p_side = expit(sgn * long.eta.to_numpy())
    eta_cf = long.eta.to_numpy() - sgn * (long.beta.to_numpy() - long.r.to_numpy())
    p_cf = expit(sgn * eta_cf)
    long["w"] = long.row.map(matches.event_id.map(event_weights))
    long["war"] = long.w * (p_side - p_cf)
    long["win"] = np.where(sgn == 1, matches.p1_win.to_numpy()[long.row], 1 - matches.p1_win.to_numpy()[long.row])

    # opposition strength: opponent player alpha + opposing team sum(beta)
    team_sum = long.groupby(["row", "sign"]).beta.sum().unstack()
    a1 = matches.p1.map(fit_.alpha).to_numpy()
    a2 = matches.p2.map(fit_.alpha).to_numpy()
    s1 = a1 + team_sum[1].reindex(range(len(matches))).to_numpy()
    s2 = a2 + team_sum[-1].reindex(range(len(matches))).to_numpy()
    long["opp"] = np.where(sgn == 1, s2[long.row], s1[long.row])

    out = long.groupby(["species", "era"]).agg(
        games=("row", "size"), raw_wr=("win", "mean"), sos=("opp", "mean"), war=("war", "sum")
    ).reset_index().merge(bt[["species", "era", "usage", "beta"]], on=["species", "era"])

    sd = {e: np.sqrt(np.average(g.beta ** 2, weights=g.games)) for e, g in out.groupby("era")}
    out["beta_z"] = out.beta / out.era.map(sd).replace(0, np.nan)
    depth = {e: float(np.exp(-(g.usage * np.log(g.usage)).sum())) for e, g in out.groupby("era")}
    out["depth"] = out.era.map(depth)
    out["war_depth"] = out.war * (out.depth / np.median(list(depth.values()))) ** gamma
    return out.sort_values("war_depth", ascending=False).reset_index(drop=True)


def career(scores: pd.DataFrame, col: str = "war_depth", peak_n: int = 3, min_games: int = 30) -> pd.DataFrame:
    s = scores[scores.games >= min_games]
    g = s.groupby("species")
    out = pd.DataFrame({
        "career": g[col].sum(),
        "peak": g[col].apply(lambda x: x.nlargest(peak_n).sum()),
        "eras": g.era.nunique(),
        "games": g.games.sum(),
    })
    return out.sort_values("career", ascending=False)


def sensitivity(scores: pd.DataFrame, gammas=(0.0, 0.5, 1.0), min_games: int = 30) -> pd.DataFrame:
    """Spearman rank correlation of career rankings across era-depth exponents."""
    ranks = {}
    for g in gammas:
        s = scores.copy()
        s["war_depth"] = s.war * (s.depth / s.depth.median()) ** g
        ranks[f"gamma={g}"] = career(s, min_games=min_games).career
    df = pd.DataFrame(ranks).dropna()
    rho = pd.DataFrame(
        [[spearmanr(df[a], df[b])[0] for b in df] for a in df], index=df.columns, columns=df.columns
    )
    return rho
````

### `src/pokegoat/normalize.py`

````python
"""Species-name normalization (entity resolution).

Policy: battle-relevant forms stay distinct (e.g. Urshifu-Rapid-Strike vs
Urshifu-Single-Strike, regional forms, Mega forms) because they have different
stats and roles. Cosmetic differences (case, accents, spacing, punctuation) are
collapsed. ALIASES must be extended after inspecting real data; every name that
is not already in KNOWN_SEEN gets reported by `audit_names` for manual review.
"""

from __future__ import annotations

import re
import unicodedata

ALIASES: dict[str, str] = {
    # populated after inspecting real payloads, e.g.:
    # "urshifu-rapid": "urshifu-rapid-strike",
}


def normalize_species(name: str) -> str:
    if name is None:
        raise ValueError("species name is None")
    s = unicodedata.normalize("NFKD", str(name))
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = s.lower().strip()
    s = s.replace("♀", "-f").replace("♂", "-m")
    s = re.sub(r"[.'’:]", "", s)
    s = re.sub(r"[\s_]+", "-", s)
    s = re.sub(r"-{2,}", "-", s).strip("-")
    return ALIASES.get(s, s)


def audit_names(raw_names: list[str]) -> dict[str, list[str]]:
    """Group raw spellings by normalized slug; slugs with >1 spelling need review."""
    groups: dict[str, set[str]] = {}
    for n in raw_names:
        groups.setdefault(normalize_species(n), set()).add(n)
    return {k: sorted(v) for k, v in groups.items() if len(v) > 1}
````

### `src/pokegoat/synth.py`

````python
"""Synthetic tournament generator with KNOWN ground truth.

Used to prove the estimator recovers true Pokémon strength even when strong
players preferentially pick strong Pokémon (the confound that makes raw win
rate misleading). Nothing generated here is real data; never publish it as a
result.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.special import expit

from .events import TIER_WEIGHTS, event_weight


def make_synthetic(n_players=150, n_species=40, n_eras=3, matches_per_era=8000,
                   confound=1.0, elitism=0.0, seed=0, team_size=6):
    """confound: strong players lean toward truly strong Pokémon (selection on strength).
    elitism:  strong players lean toward "high-skill-ceiling" Pokémon that are NOT
              actually stronger (selection on pilot skill). This is the confound that
              inflates naive win rate for niche picks used mainly by elite players."""
    rng = np.random.default_rng(seed)
    skill = rng.normal(0, 0.8, n_players)
    b = rng.normal(0, 0.25, n_species)
    d = rng.normal(0, 0.12, (n_eras, n_species))
    legal = rng.random((n_eras, n_species)) < 0.8
    ceiling = rng.normal(0, 1.0, n_species)  # skill-tax; unrelated to true strength
    names = [f"mon{i:02d}" for i in range(n_species)]
    tiers = list(TIER_WEIGHTS)

    matches, events, truth = [], [], []
    mid = 0
    for e in range(n_eras):
        era = f"era{e + 1}"
        beta = b + d[e]
        avail = np.flatnonzero(legal[e])
        # events for this era
        for k in range(20):
            tier = tiers[rng.integers(len(tiers))]
            players_n = int(rng.integers(16, 400))
            events.append({"event_id": f"{era}-ev{k}", "era": era, "tier": tier, "players": players_n,
                           "weight": event_weight(players_n, tier)})
        ev_ids = [f"{era}-ev{k}" for k in range(20)]

        def pick(pl):
            # strong players lean harder on strong Pokémon: selection confound
            tilt = 5.0 * (0.5 + confound * expit(skill[pl]))
            w = np.exp(tilt * beta[avail] + elitism * ceiling[avail] * skill[pl])
            return rng.choice(avail, team_size, replace=False, p=w / w.sum())

        for _ in range(matches_per_era):
            i, j = rng.choice(n_players, 2, replace=False)
            t1, t2 = pick(i), pick(j)
            eta = skill[i] - skill[j] + beta[t1].sum() - beta[t2].sum()
            matches.append({
                "match_id": mid, "event_id": ev_ids[rng.integers(20)], "era": era,
                "p1": f"p{i}", "p2": f"p{j}", "p1_win": int(rng.random() < expit(eta)),
                "team1": [names[x] for x in t1], "team2": [names[x] for x in t2],
            })
            mid += 1
        truth += [{"species": names[s], "era": era, "beta_true": beta[s]} for s in avail]

    return pd.DataFrame(matches), pd.DataFrame(events), pd.DataFrame(truth)
````

### `tests/test_ingest.py`

````python
import hashlib
import json

from pokegoat.build import build, parse_team
from pokegoat.ingest.limitless import Client

TEAM = ["Incineroar", "Flutter Mane", "Rillaboom", "Urshifu-Rapid-Strike", "Amoonguss", "Raging Bolt"]
TEAM_B = ["Kingambit", "Garchomp", "Sneasler", "Charizard", "Gholdengo", "Raichu"]


class FakeAPI:
    def __init__(self, fail_first=0):
        self.calls, self.fail_first = [], fail_first
        self.routes = {
            "/tournaments/t1/details": {"id": "t1"},
            "/tournaments/t1/standings": [
                {"player": "a", "placing": 1, "decklist": TEAM},
                {"player": "b", "placing": 2, "decklist": [{"name": n} for n in TEAM_B]},
                {"player": "c", "placing": 3, "decklist": None},
            ],
            "/tournaments/t1/pairings": [
                {"round": 1, "phase": 1, "table": 1, "player1": "a", "player2": "b", "winner": "a"},
                {"round": 2, "phase": 1, "table": 1, "player1": "a", "player2": "", "winner": "a"},   # bye
                {"round": 3, "phase": 1, "table": 1, "player1": "b", "player2": "a", "winner": 0},    # tie
                {"round": 4, "phase": 1, "table": 1, "player1": "c", "player2": "a", "winner": "a"},  # c has no team
            ],
        }

    def __call__(self, url):
        self.calls.append(url)
        if self.fail_first > 0:
            self.fail_first -= 1
            return 429, b"slow down"
        path = url.split("/api", 1)[1].split("?")[0]
        if path == "/tournaments":
            return 200, json.dumps([{"id": "t1", "game": "VGC", "format": "REGX", "name": "Test", "players": 3}]).encode()
        return (200, json.dumps(self.routes[path]).encode()) if path in self.routes else (404, b"nope")


def _client(tmp_path, api):
    return Client(raw_dir=tmp_path / "raw", manifest=tmp_path / "m.jsonl", opener=api, sleep=lambda s: None, min_interval=0)


def test_retries_on_429_and_records_manifest(tmp_path):
    api = FakeAPI(fail_first=2)
    c = _client(tmp_path, api)
    assert c.fetch("/tournaments/t1/details") == {"id": "t1"}
    assert len(api.calls) == 3
    lines = [json.loads(x) for x in (tmp_path / "m.jsonl").read_text().splitlines()]
    assert lines[-1]["status"] == 200
    body = (tmp_path / "raw" / "tournaments__t1__details.json").read_bytes()
    assert lines[-1]["sha256"] == hashlib.sha256(body).hexdigest()


def test_resumable_does_not_refetch(tmp_path):
    api = FakeAPI()
    c = _client(tmp_path, api)
    c.fetch_tournament("t1")
    n = len(api.calls)
    c.fetch_tournament("t1")
    assert len(api.calls) == n


def test_404_is_logged_not_cached(tmp_path):
    api = FakeAPI()
    c = _client(tmp_path, api)
    assert c.fetch("/tournaments/zzz/details") is None
    assert not (tmp_path / "raw" / "tournaments__zzz__details.json").exists()
    assert json.loads((tmp_path / "m.jsonl").read_text().splitlines()[-1])["status"] == 404


def test_build_filters_and_reports_coverage(tmp_path):
    api = FakeAPI()
    c = _client(tmp_path, api)
    c.list_tournaments(game="VGC")
    c.fetch_tournament("t1")
    m, e, cov = build(raw_dir=tmp_path / "raw")
    assert len(m) == 1 and m.iloc[0].p1_win == 1 and m.iloc[0].era == "REGX"
    assert m.iloc[0].team1[0] == "incineroar" and m.iloc[0].team2[0] == "kingambit"
    assert cov["dropped_bye"] == 1 and cov["dropped_tie_or_double_loss"] == 1
    assert cov["dropped_missing_team"] == 1 and cov["player_no_team"] == 1 and cov["kept"] == 1
    assert e.iloc[0].matches_kept == 1


def test_parse_team_rejects_unparseable():
    assert parse_team(None) is None
    assert parse_team([{"unexpected": "x"}]) is None
    assert parse_team(["Flutter Mane"]) == ["flutter-mane"]
````

### `tests/test_model.py`

````python
import numpy as np
import pandas as pd
import pytest

from pokegoat.events import event_weight
from pokegoat.model import FitConfig, beta_table, career, fit, score, sensitivity
from pokegoat.normalize import audit_names, normalize_species
from pokegoat.synth import make_synthetic


@pytest.fixture(scope="module")
def world():
    matches, events, truth = make_synthetic(seed=1)
    f = fit(matches, FitConfig())
    ew = dict(zip(events.event_id, events.weight))
    sc = score(matches, ew, f)
    return matches, events, truth, f, sc


def _corr_by_era(sc, truth, col):
    m = sc.merge(truth, on=["species", "era"])
    return m.groupby("era").apply(lambda g: np.corrcoef(g[col], g.beta_true)[0, 1], include_groups=False)


def test_converges(world):
    assert world[3].converged


def test_recovers_true_strength(world):
    _, _, truth, _, sc = world
    c = _corr_by_era(sc, truth, "beta")
    assert (c > 0.8).all(), c.to_dict()


@pytest.mark.parametrize("seed", [0, 1, 2])
def test_adjusted_beats_naive_when_elite_pilots_pick_skill_ceiling_mons(seed):
    """The confound that matters: elite players favour high-ceiling Pokémon that are
    not actually stronger, inflating their raw win rate. Adjustment must undo it."""
    matches, events, truth = make_synthetic(seed=seed, confound=1.0, elitism=1.5)
    f = fit(matches)
    sc = score(matches, dict(zip(events.event_id, events.weight)), f)
    adj = _corr_by_era(sc, truth, "beta").mean()
    naive = _corr_by_era(sc, truth, "raw_wr").mean()
    assert adj > 0.85
    assert adj - naive > 0.2, (adj, naive)


def test_known_limitation_naive_is_fine_when_only_strength_is_selected(world):
    """Documented, not hidden: if strong players merely prefer truly strong Pokémon,
    raw win rate is already rank-correct and adjustment buys little (and costs variance)."""
    _, _, truth, _, sc = world
    assert _corr_by_era(sc, truth, "raw_wr").mean() > 0.9


def test_no_confound_case_also_recovers():
    matches, events, truth = make_synthetic(seed=2, confound=0.0, matches_per_era=6000)
    f = fit(matches)
    sc = score(matches, dict(zip(events.event_id, events.weight)), f)
    assert (_corr_by_era(sc, truth, "beta") > 0.75).all()


def test_war_tracks_strength_and_centering(world):
    matches, _, truth, f, sc = world
    bt = beta_table(matches, f)
    # usage-weighted mean beta is zero in every era
    centred = (bt.beta * bt.usage).groupby(bt.era).sum()
    assert np.allclose(centred, 0, atol=1e-9)
    # strong Pokémon should accumulate more WAR than weak ones (among regulars)
    m = sc[sc.games >= 200].merge(truth, on=["species", "era"])
    assert np.corrcoef(m.war, m.beta_true)[0, 1] > 0.3


def test_sensitivity_gamma_zero_matches_raw_war(world):
    _, _, _, _, sc = world
    rho = sensitivity(sc, gammas=(0.0, 0.5, 1.0))
    assert np.allclose(np.diag(rho), 1.0)
    assert (rho.to_numpy() > 0.8).all()  # depth weighting should not scramble rankings here
    c0 = career(sc.assign(war_depth=sc.war)).career
    assert c0.index.is_unique


def test_rejects_ragged_teams():
    m = pd.DataFrame([{"match_id": 0, "event_id": "e", "era": "x", "p1": "a", "p2": "b",
                       "p1_win": 1, "team1": ["x"] * 6, "team2": ["y"] * 5}])
    with pytest.raises(ValueError):
        fit(m)


def test_event_weight_monotone():
    assert event_weight(400, "worlds") > event_weight(400, "regional") > event_weight(400, "online")
    assert event_weight(400, "online") > event_weight(16, "online")
    with pytest.raises(ValueError):
        event_weight(10, "bogus")


def test_normalize_species():
    assert normalize_species("  Flutter  Mane ") == "flutter-mane"
    assert normalize_species("Farfetch’d") == "farfetchd"
    assert normalize_species("Flabébé") == "flabebe"
    assert audit_names(["Flutter Mane", "flutter-mane", "Incineroar"]) == {"flutter-mane": ["Flutter Mane", "flutter-mane"]}
````

### `docs/DATA_SOURCES.md`

````markdown
# Data sources

Status key: **Verified** = read in the source's own documentation; **Seen** = appeared in a search result only; **Unverified** = claimed by a third party.
Network note: from the build session, `play.limitlesstcg.com`, `victoryroad.pro`, `pokedata.ovh` and `smogon.com` were blocked by the session's egress allowlist, so **no payload from any source has been inspected yet**.

| Source | What it offers | Status | Role |
|---|---|---|---|
| Limitless play API (`play.limitlesstcg.com/api`) | tournaments, details, standings (placing, record, decklist if available), pairings (round, players, winner) | **Verified** (docs.limitlesstcg.com/developer). VGC `decklist` shape is *not* documented; docs state no rate limit, auth or terms | Primary: match-level data, the only source here that gives matches + teams in one API |
| Official circuit (Play! Pokémon events; pokedata.ovh) | regionals, internationals, Worlds with Championship Points | **Unverified.** A third-party site says its tournament list combines Limitless with the "official pokedata.ovh circuit" | Needed for event tiers/CP weights and in-person coverage; confirm access terms first |
| Victory Road (`victoryroad.pro`) | Worlds pages per year: swiss/top cut, teams, open team lists, EVs | **Seen** (2024, 2025 Worlds pages in search) | Cross-check and Worlds history; HTML scrape, check ToS |
| Bulbagarden/Bulbapedia, Serebii | historical Worlds results and teams back to 2009 | **Seen** | Historical eras with sparse team coverage |
| Pikalytics | usage stats; tournament index mirroring Limitless | **Seen** | Cross-check usage only |
| Smogon usage stats (`smogon.com/stats`) | monthly singles usage and ratings | **Unverified** from this session | Separate singles leaderboard (future) |

## Principles
- **Every fetch is logged** (`data/manifests/*.jsonl`: url, timestamp, status, sha256, bytes). Raw bodies stay local (`data/raw/`, gitignored).
- **Coverage is measured, not assumed.** `build` emits `coverage.json`; the denominator should become the official event calendar once available.
- **Be a good citizen**: identify the client (set a contact in `--user-agent`), rate-limit, back off, and ask maintainers about bulk use before publishing derived data at scale.
- **Player identifiers are pseudonymous handles from the source.** Publish species-level results; do not publish player-level tables without checking source terms.

## Verify on first real run
1. Shape of `standings[].decklist` for VGC (`parse_team` is tolerant; check `player_no_team` in coverage).
2. `pairings[].winner` semantics, byes, and double losses.
3. Whether Limitless in-person/official events are included or only online/community events.
4. Format IDs (`/games`) → map to regulation eras and to the game (SV vs. Champions).
````

### `docs/METHODOLOGY.md`

````markdown
# Methodology

## Question and scope

"Most competitively successful" needs a format. **Headline: VGC** (official doubles), because it has the most consistent public results and, since open team sheets, public team lists. Smogon singles is a separate leaderboard, never pooled with VGC.

## Unit of analysis

A **match** between two registered players, each with a registered team of 6, within an **era** (a VGC regulation/ruleset). Species with distinct battle roles stay distinct (see `normalize.py`).

## Model

```
logit P(side 1 wins) = (α_p1 − α_p2) + Σ_{i∈team1} β[i,e] − Σ_{j∈team2} β[j,e]
β[i,e] = b[i] + d[i,e]
```

Penalized maximum likelihood (L-BFGS, ridge). `b` is persistent species strength, `d` the era-specific deviation. Penalties give partial pooling: rare species shrink toward 0, and era deviations shrink toward the species' persistent strength. Defaults: λ_player=1, λ_species=2, λ_era=6. These are untuned starting values. The only sensitivity check so far was an ad hoc one in the extreme-convergence stress case below (adjusted r moved between 0.78 and 0.83 across λ settings spanning ~100×); proper cross-validated tuning on real data is on the roadmap.

### Strength of schedule
Not a post-hoc adjustment: it is handled **inside** the model. A win over a strong player with a strong team moves β less than a win over a weak player, because opponent skill α and opposing β enter the same likelihood. `score()` also reports `sos`, the mean opposition strength actually faced, as a diagnostic.

### Event weights
`W = tier_weight × log(1+players)/log(1+64)`. Tier weights (worlds 4, international 3, regional/special 2, online 1, local 0.5) are a **prior, not a finding**. Replace with official Championship Points once ingested, and report sensitivity.

### WAR
For each appearance, `W · [P(win) − P(win with the species swapped for replacement)]`, summed. **Replacement level** per era = usage-weighted mean β of species in the lower half by usage. (Departure from the first sketch, "average mon at the same usage rank": rank-matched replacement is noisy with few species per era. Revisit with real data.)

### Power creep and era comparability
Results identify strength only **within an era**. Cross-era comparison is therefore built, not observed:
1. Everything is measured against the contemporaneous field (`beta` is usage-centered per era; `beta_z` standardizes).
2. **Depth weight**: `war_depth = war × (depth_e / median depth)^γ`, `depth_e = exp(entropy of usage)`, i.e. the effective number of viable species. Dominating a deep field counts more. γ=0.5 by default; `sensitivity()` reports rank stability across γ ∈ {0, 0.5, 1}. **Publish rankings only with that table.**
3. **Anchor linking**: species persisting across eras share `b`, which ties eras together (like common-item test equating).

Caveat: the 2026 season moved from Scarlet/Violet regulations to *Pokémon Champions* (a different game with a different roster and mechanics). Treat that as a **structural break**: report within-game rankings, and any cross-game ranking as lower-confidence.

### Career metrics
`career` = Σ war_depth over eras with ≥ 30 games; `peak` = best 3 eras. These answer different questions (longevity vs. dominance); show both.

## Validation (synthetic, known truth)
- Recovers true β at r > 0.8 in every era; mean r ≈ 0.93–0.98 across the standard synthetic worlds (5 seeds each).
- With no elitism, naive win rate is *slightly better* than the adjusted estimate (≈0.96 vs ≈0.94): adjustment costs variance and only pays when the confound exists.
- When elite pilots favor high-ceiling (not stronger) Pokémon, adjusted r ≈ 0.95 vs. naive win rate r ≈ 0.45–0.50.
- **Limitation found:** when strong players overwhelmingly bring near-identical teams (extreme selection on strength), compositions barely vary, β is poorly identified, and adjusted r fell to ≈ 0.82 vs. naive ≈ 0.92 (no penalty setting fixed it). Real metas converge too, so **uncertainty intervals are required before publication** (roadmap).

## Known biases and limits
1. **Registered 6, not the 4 brought.** Exposure is diluted. Game-level lineups, where available (Open Team Sheets, replays), would sharpen this.
2. **Missing team lists are selection, not noise.** Tracked in `coverage.json`; do not silently drop.
3. **Event weights are priors.**
4. **No uncertainty yet.** Rankings are point estimates.
5. **Team-level effects.** Species strength is additive; synergies (e.g., Incineroar + Rillaboom) are credited to the members. Interaction terms are future work.
6. **Items/Mega/Tera/forms** are not modeled beyond species-form identity.
````

### `docs/ROADMAP.md`

````markdown
# Roadmap and decision log

## Done
- [x] Rating model (Bradley-Terry, player + species + era effects), WAR, SoS, era depth, sensitivity
- [x] Synthetic world with known truth; 17 tests (recovery, confound, ingest, retry/resume, coverage)
- [x] Limitless client with manifest provenance; raw → match table builder with coverage report
- [x] Methodology, source registry

## Blocked on network access
- [ ] Allow `play.limitlesstcg.com` (and ideally `victoryroad.pro`, `pokedata.ovh`) in the environment, then `pokegoat fetch`
- [ ] Inspect first real payloads; fix `parse_team` / winner semantics if they differ from the documented assumptions
- [ ] Build the coverage denominator from the official event calendar

## Before any public ranking
- [ ] **Uncertainty**: bootstrap (resample events) or Laplace standard errors for β and WAR; publish intervals, not points
- [ ] Event tiers + Championship Points weights; sensitivity table for weights
- [ ] Format-ID → era/game map; treat Scarlet/Violet → Champions as a structural break
- [ ] Species alias table from the real name-audit
- [ ] Cross-check top results against Victory Road Worlds data

## Later
- [ ] Synergy/interaction terms; items/Mega/Tera
- [ ] Smogon singles leaderboard (separate)
- [ ] Web app to browse species, eras, and methodology (static site over `results/*.csv`)
- [ ] License, CI (pytest on push), publish

## Decision log
| Date | Decision | Why |
|---|---|---|
| 2026-11-26 | VGC as headline format | most consistent public results; team lists public |
| 2026-11-26 | Replacement = usage-weighted mean of lower-half species | rank-matched replacement too noisy with few species per era |
| 2026-11-26 | Replaced "adjusted beats naive under confound" test | single-seed pass was luck; real confound is skill-ceiling picks (`elitism`), tested over 3 seeds |
| 2026-11-26 | Recorded extreme-convergence limitation instead of tuning it away | no penalty setting fixed it; needs uncertainty intervals |
````
