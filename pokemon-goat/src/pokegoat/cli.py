"""Command line: demo | fetch | build | score | fetch-official | score-official | export-web."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import pandas as pd

from . import build as build_mod
from .ingest.limitless import Client
from .ingest.limitlessvgc import LimitlessVGCClient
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
    return sc, car


def _export_web(sc, car, out_dir="web/public/data", synthetic=False, label=""):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    import datetime

    # career.json
    # Build best-tournament lookup from results CSVs if available
    best_tourney: dict = {}
    app_path = Path("results/official_appearances.csv")
    ev_path  = Path("results/official_events.csv")
    if app_path.exists() and ev_path.exists():
        import pandas as _pd
        app = _pd.read_csv(app_path)
        ev  = _pd.read_csv(ev_path)
        # best finish per species
        idx = app.groupby("species")["rank"].idxmin()
        best = app.loc[idx, ["species", "tournament_id", "rank"]].copy()
        best = best.merge(ev[["tournament_id", "name", "era"]], on="tournament_id", how="left")
        for _, row in best.iterrows():
            best_tourney[row["species"]] = {
                "best_tournament_rank": int(row["rank"]),
                "best_tournament_id":   str(row["tournament_id"]),
                "best_tournament_name": str(row["name"]),
                "best_tournament_date": None,
            }

    car_reset = car.reset_index()
    car_reset.columns = [c.lower() for c in car_reset.columns]
    car_list = []
    for i, (_, row) in enumerate(car_reset.iterrows()):
        d = {}
        for k, v in row.items():
            if hasattr(v, 'item'):
                d[k] = v.item()
            else:
                d[k] = v
        d["rank"] = i + 1
        d.update(best_tourney.get(d.get("species", ""), {}))
        car_list.append(d)
    (out / "career.json").write_text(json.dumps(car_list, indent=2))

    # seasons.json
    sc_dict = sc.to_dict(orient="records")
    (out / "seasons.json").write_text(json.dumps(sc_dict, indent=2))

    # eras.json
    eras_list = []
    for era, g in sc.groupby("era"):
        top = g.nlargest(10, "war_depth")["species"].tolist()
        eras_list.append({
            "era": era,
            "depth": float(g["depth"].iloc[0]) if len(g) > 0 else 0,
            "top_species": top,
            "n_matches": int(g["games"].sum()),
            "n_appearances": int(g["games"].sum()),
            "n_species": int(g["species"].nunique()),
            "n_events": 0,
        })
    (out / "eras.json").write_text(json.dumps(eras_list, indent=2))

    # meta.json
    meta = {
        "synthetic": synthetic,
        "build_date": datetime.datetime.utcnow().isoformat(timespec="seconds") + "Z",
        "data_version": "0.1.0",
        "label": label,
    }
    (out / "meta.json").write_text(json.dumps(meta, indent=2))

    # coverage.json placeholder
    if not (out / "coverage.json").exists():
        (out / "coverage.json").write_text(json.dumps({"note": "no real data yet"}))

    # sensitivity.json
    from .model import sensitivity as sens_fn
    rho = sens_fn(sc)
    (out / "sensitivity.json").write_text(rho.to_json())

    print(f"Web data exported to {out}/")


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

    fr = sub.add_parser("fetch-rk9", help="fetch pairings from rk9.gg for all tournaments with rk9 links")
    fr.add_argument("--user-agent", default="pokegoat/0.1 (scerva@berkeley.edu)")
    fr.add_argument("--max-tournaments", type=int, default=None)

    sub.add_parser("build-official", help="join rk9 pairings + limitlessvgc teams -> match table")

    fo = sub.add_parser("fetch-official", help="scrape limitlessvgc.com official tournaments")
    fo.add_argument("--max-pages", type=int, default=20)
    fo.add_argument("--max-tournaments", type=int, default=None)
    fo.add_argument("--user-agent", default="pokegoat/0.1 (scerva@berkeley.edu)")

    sub.add_parser("score-official", help="score official tournaments -> results/official_*.csv")

    ew = sub.add_parser("export-web", help="export JSON for the web dashboard")
    ew.add_argument("--out-dir", default="web/public/data")
    ew.add_argument("--synthetic", action="store_true", default=False)
    ew.add_argument("--source", choices=["auto", "official", "limitless", "synthetic"], default="auto")

    a = ap.parse_args(argv)

    if a.cmd == "demo":
        m, e, t = make_synthetic(seed=0, confound=1.0, elitism=1.5)
        sc, car = _report(m, e, "results/demo", "SYNTHETIC")
        _export_web(sc, car, synthetic=True, label="SYNTHETIC")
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
        sc, car = _report(m, e, "results/limitless", "LIMITLESS")
    elif a.cmd == "fetch-rk9":
        from .ingest.rk9 import RK9Client
        from .ingest.limitlessvgc import parse_tournament_meta
        import re as _re
        rk9_client = RK9Client(user_agent=a.user_agent)
        lvgc_raw = Path("data/raw/limitlessvgc/tournaments")
        if not lvgc_raw.exists():
            print("Run 'pokegoat fetch-official' first to get tournament list.")
            return
        dirs = sorted(lvgc_raw.iterdir())
        to_fetch = dirs[:a.max_tournaments] if a.max_tournaments else dirs
        fetched, skipped = 0, 0
        for tdir in to_fetch:
            s_path = tdir / "standings.html"
            if not s_path.exists():
                skipped += 1
                continue
            html = s_path.read_text(errors="replace")
            m = _re.search(r'href="https?://(?:www\.)?rk9\.gg/pairings/([^"]+)"', html)
            if not m:
                skipped += 1
                continue
            rk9_id = m.group(1)
            rk9_client.fetch_tournament(rk9_id)
            fetched += 1
            if fetched % 10 == 0:
                meta = parse_tournament_meta(html)
                print(f"  {fetched}: {meta['name']} ({rk9_id})")
        print(f"Done. Fetched rk9 pairings for {fetched} tournaments ({skipped} skipped/no link)")

    elif a.cmd == "build-official":
        from .build_official import build_official
        print("Building official match table from rk9 pairings + limitlessvgc teams...")
        m, e, cov = build_official()
        out = Path("data/processed")
        out.mkdir(parents=True, exist_ok=True)
        m.to_json(out / "official_matches.jsonl", orient="records", lines=True)
        e.to_csv(out / "official_events.csv", index=False)
        (out / "official_coverage.json").write_text(json.dumps(cov, indent=2))
        total = cov.get("pairings_total", 0)
        kept = cov.get("kept", 0)
        pct = kept / total * 100 if total else 0
        print(json.dumps(cov, indent=2))
        print(f"\nKept {kept}/{total} matches ({pct:.1f}%) across {len(e)} tournaments")

    elif a.cmd == "fetch-official":
        client = LimitlessVGCClient(user_agent=a.user_agent)
        print("Listing official tournaments from limitlessvgc.com...")
        tournaments = client.list_tournament_ids(max_pages=a.max_pages)
        print(f"Found {len(tournaments)} tournaments")
        to_fetch = tournaments[:a.max_tournaments] if a.max_tournaments else tournaments
        for i, t in enumerate(to_fetch):
            client.fetch_tournament(t["id"])
            if i % 10 == 0:
                print(f"  {i+1}/{len(to_fetch)}: {t['name']}")
        print(f"Done. Fetched {len(to_fetch)} tournaments to data/raw/limitlessvgc/")

    elif a.cmd == "score-official":
        from .build_placements import build_placements, career_from_placements
        print("Building placement scores from official tournament data...")
        df, events_df = build_placements()
        if df.empty:
            print("No data found. Run 'pokegoat fetch-official' first.")
            return
        car = career_from_placements(df)
        out = Path("results")
        out.mkdir(exist_ok=True)
        df.to_csv(out / "official_appearances.csv", index=False)
        events_df.to_csv(out / "official_events.csv", index=False)
        car.to_csv(out / "official_career.csv")
        print(f"\n[OFFICIAL] {len(df)} appearances across {events_df.shape[0]} tournaments, {df.species.nunique()} species")
        print(car.head(20).round(3).to_string())

    elif a.cmd == "export-web":
        source = a.source
        # auto-detect best available source
        if source == "auto":
            if Path("results/official_career.csv").exists():
                source = "official"
            elif Path("data/processed/matches.jsonl").exists():
                source = "limitless"
            else:
                source = "synthetic"

        if source == "official":
            from .build_placements import build_placements, career_from_placements, seasons_with_enrichment
            df, events_df = build_placements()
            car = career_from_placements(df)
            # Build enriched seasons DataFrame
            seas = seasons_with_enrichment(df)
            seas["raw_wr"] = 1.0 / seas["sos"].replace(0, 1)
            seas["usage"] = seas["war"] / seas.groupby("era")["war"].transform("sum").replace(0, 1)
            seas["beta"] = seas["war"]
            seas["war_depth"] = seas["war"]
            seas["beta_z"] = seas["beta"] / seas.groupby("era")["beta"].transform("std").replace(0, 1)
            _export_web(seas, car, out_dir=a.out_dir, synthetic=False, label="OFFICIAL")
        elif source == "limitless":
            m = pd.read_json("data/processed/matches.jsonl", lines=True)
            e = pd.read_csv("data/processed/events.csv")
            from .model import FitConfig, fit as fit_fn, score as score_fn, career as career_fn
            f = fit_fn(m, FitConfig())
            sc = score_fn(m, dict(zip(e.event_id, e.weight)), f)
            car = career_fn(sc)
            _export_web(sc, car, out_dir=a.out_dir, synthetic=False, label="LIMITLESS")
        else:
            m, e, _ = make_synthetic(seed=0, confound=1.0, elitism=1.5)
            from .model import FitConfig, fit as fit_fn, score as score_fn, career as career_fn
            f = fit_fn(m, FitConfig())
            sc = score_fn(m, dict(zip(e.event_id, e.weight)), f)
            car = career_fn(sc)
            _export_web(sc, car, out_dir=a.out_dir, synthetic=True, label="SYNTHETIC")


if __name__ == "__main__":
    main()
