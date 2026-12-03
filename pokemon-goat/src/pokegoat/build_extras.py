"""Build supplementary JSON files for the web dashboard.

Outputs (all to web/public/data/):
  teammates.json  — top teammates per species
  h2h.json        — placement-based head-to-head win rates
  momentum.json   — era-over-era score delta for rising/falling section
"""
from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd

ERA_ORDER = [
    "vgc10", "vgc11", "vgc12", "vgc13", "vgc14", "vgc15",
    "vgc16", "vgc17", "vgc18", "vgc22",
    "moon", "sun", "ultra",
    "m-a", "m-b", "m-c",
    "swsh2", "swsh3", "swsh5", "swsh7", "swsh8", "swsh9",
    "sva", "svb", "svc", "svd", "sve", "svf", "svg", "svh", "svi",
]


def _era_rank(e: str) -> int:
    try:
        return ERA_ORDER.index(e)
    except ValueError:
        return len(ERA_ORDER)


def build_teammates(df: pd.DataFrame, top_n: int = 8) -> dict:
    """Co-occurrence counts: for each species, top teammates."""
    # Keep only clean 6-mon teams
    team_sizes = df.groupby(["tournament_id", "rank"]).size()
    valid = team_sizes[team_sizes == 6].reset_index()[["tournament_id", "rank"]]
    df6 = df.merge(valid, on=["tournament_id", "rank"])

    # Build team lists
    teams = df6.groupby(["tournament_id", "rank"])["species"].apply(list).reset_index()
    teams.columns = ["tournament_id", "rank", "team"]

    cocount: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    species_total: dict[str, int] = defaultdict(int)

    for team in teams["team"]:
        for mon in team:
            species_total[mon] += 1
            for mate in team:
                if mate != mon:
                    cocount[mon][mate] += 1

    out = {}
    for mon, counts in cocount.items():
        total = species_total[mon]
        sorted_mates = sorted(counts.items(), key=lambda x: -x[1])[:top_n]
        out[mon] = [
            {"species": mate, "count": cnt, "pct": round(cnt / total * 100, 1)}
            for mate, cnt in sorted_mates
        ]
    return out


def build_h2h_from_matches(
    matches_jsonl: str = "data/processed/official_matches.jsonl",
    min_encounters: int = 10,
    top_n: int = 12,
) -> dict:
    """Real match-level H2H from rk9 pairings.

    For each match we know exactly which 6-mon team beat which 6-mon team.
    win_rate for species A vs B = wins where A was on the winning team /
    total matches where A and B were on opposing teams.
    """
    m = pd.read_json(matches_jsonl, lines=True)

    rows = []
    for _, r in m.iterrows():
        t1 = list(r["team1"])
        t2 = list(r["team2"])
        win1 = int(r["p1_win"])
        for a in t1:
            for b in t2:
                if a == b:
                    continue  # skip mirror matchups
                # canonical order: a < b so we store once
                if a < b:
                    rows.append({"a": a, "b": b, "win_a": win1})
                else:
                    rows.append({"a": b, "b": a, "win_a": 1 - win1})

    pairs = pd.DataFrame(rows)
    agg = pairs.groupby(["a", "b"]).agg(total=("win_a", "count"), wins_a=("win_a", "sum")).reset_index()
    agg = agg[agg["total"] >= min_encounters]
    agg["win_rate_a"] = (agg["wins_a"] / agg["total"]).round(3)

    out: dict[str, list] = defaultdict(list)
    for _, row in agg.iterrows():
        a, b = row["a"], row["b"]
        out[a].append({"opp": b, "wins": int(row["wins_a"]), "total": int(row["total"]), "win_rate": float(row["win_rate_a"])})
        out[b].append({"opp": a, "wins": int(row["total"] - row["wins_a"]), "total": int(row["total"]), "win_rate": round(1.0 - float(row["win_rate_a"]), 3)})

    return {mon: sorted(matchups, key=lambda x: -x["total"])[:top_n] for mon, matchups in out.items()}


def build_momentum(
    df: pd.DataFrame,
    out_top_n: int = 10,
    min_appearances: int = 5,
    min_career_appearances: int = 20,
) -> dict:
    """Era-over-era rank delta. Uses rank within era so cross-era tournament
    count differences don't inflate the signal.

    Strategy:
    - Compute each species' rank within its era (1 = best score that era)
    - Find the two most recent eras where the species had >= min_appearances
    - Delta = prev_rank - last_rank (positive = improved = rising)
    - Only include species with enough career volume to be meaningful
    - Restrict to species whose last active era is one of the two most recent global eras
    """
    seas = (
        df.groupby(["species", "era"])
        .agg(appearances=("score", "count"), total_score=("score", "sum"))
        .reset_index()
    )
    seas = seas[seas["appearances"] >= min_appearances]

    # Assign rank within each era (1 = highest scorer)
    seas["era_rank_num"] = seas["era"].apply(_era_rank)
    seas["within_era_rank"] = (
        seas.groupby("era")["total_score"]
        .rank(ascending=False, method="min")
        .astype(int)
    )
    seas["n_species_in_era"] = seas.groupby("era")["species"].transform("count")

    # Only species with enough total appearances
    career_apps = df.groupby("species").size().rename("career_apps")
    seas = seas.join(career_apps, on="species")
    seas = seas[seas["career_apps"] >= min_career_appearances]

    # Find the two most recent global eras (by ERA_ORDER)
    all_eras_present = seas["era"].unique()
    all_eras_sorted = sorted(all_eras_present, key=_era_rank)
    recent_cutoff_rank = _era_rank(all_eras_sorted[-2]) if len(all_eras_sorted) >= 2 else 0

    deltas = []
    for sp, g in seas.groupby("species"):
        g = g.sort_values("era_rank_num")
        if len(g) < 2:
            continue
        last = g.iloc[-1]
        prev = g.iloc[-2]
        # Only surface species that are active in the recent meta
        if last["era_rank_num"] < recent_cutoff_rank:
            continue
        rank_delta = int(prev["within_era_rank"]) - int(last["within_era_rank"])  # positive = improved
        deltas.append({
            "species": sp,
            "last_era": last["era"],
            "prev_era": prev["era"],
            "last_rank": int(last["within_era_rank"]),
            "prev_rank": int(prev["within_era_rank"]),
            "rank_delta": rank_delta,
            "last_n": int(last["n_species_in_era"]),
        })

    deltas_df = pd.DataFrame(deltas)
    if deltas_df.empty:
        return {"rising": [], "falling": [], "per_species": {}}

    rising = (
        deltas_df.nlargest(out_top_n, "rank_delta")
        [["species", "last_era", "prev_era", "last_rank", "prev_rank", "rank_delta", "last_n"]]
        .to_dict(orient="records")
    )
    falling = (
        deltas_df.nsmallest(out_top_n, "rank_delta")
        [["species", "last_era", "prev_era", "last_rank", "prev_rank", "rank_delta", "last_n"]]
        .to_dict(orient="records")
    )

    # Per-species era history
    per_species: dict[str, list] = {}
    for sp, g in seas.groupby("species"):
        g = g.sort_values("era_rank_num")
        per_species[sp] = [
            {"era": row["era"], "score": round(float(row["total_score"]), 3), "rank": int(row["within_era_rank"])}
            for _, row in g.iterrows()
        ]

    return {
        "rising": rising,
        "falling": falling,
        "per_species": per_species,
    }


def build_all(
    appearances_csv: str = "results/official_appearances.csv",
    out_dir: str = "web/public/data",
) -> None:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)

    print("Loading appearances…")
    df = pd.read_csv(appearances_csv)

    print("Building teammates…")
    teammates = build_teammates(df)
    (out / "teammates.json").write_text(json.dumps(teammates))
    print(f"  {len(teammates)} species written to {out}/teammates.json")

    print("Building H2H matchups (real match data)…")
    h2h = build_h2h_from_matches()
    (out / "h2h.json").write_text(json.dumps(h2h))
    print(f"  {len(h2h)} species written to {out}/h2h.json")

    print("Building momentum…")
    momentum = build_momentum(df)
    (out / "momentum.json").write_text(json.dumps(momentum))
    print(f"  {len(momentum['rising'])} rising, {len(momentum['falling'])} falling")

    print("Done.")


if __name__ == "__main__":
    build_all()
