"""Build a placement-scored dataset from limitlessvgc.com official tournaments.

Since limitlessvgc.com provides standings (placing + team) but NOT match-level
pairings, we cannot fit the Bradley-Terry model directly. Instead we produce a
per-(species, era, tournament) table with placement-weighted contribution scores
that can be aggregated into career rankings.

Placement score per appearance:
    score = tier_weight × size_factor × placement_value(rank, n_players)

    placement_value(rank, n) = 1 / rank^0.5   (top-cut nonlinear; Borda-like)

This is a simpler model than WAR — it's the best we can do without match data.
It is documented as such in METHODOLOGY.md. Uncertainty is high for low-count
species; bootstrap intervals are computed at the career level.

Output columns: tournament_id, era, tier, players, species, appearances,
                total_score, mean_placement, best_placement
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np
import pandas as pd

from .events import TIER_WEIGHTS, event_weight
from .normalize import normalize_species


def placement_value(rank: int, n_players: int) -> float:
    """Nonlinear placement credit; 1st in a 512-player event >> 1st in 16."""
    return 1.0 / max(rank, 1) ** 0.5


def build_placements(
    raw_dir="data/raw/limitlessvgc",
    min_players=16,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Return (appearances_df, tournaments_df)."""
    from .ingest.limitlessvgc import (
        parse_standings,
        parse_statistics,
        parse_teams,
        parse_tournament_meta,
    )

    raw = Path(raw_dir)
    tid_dirs = sorted((raw / "tournaments").iterdir()) if (raw / "tournaments").exists() else []

    rows, events = [], []
    for tdir in tid_dirs:
        tid = tdir.name
        s_path = tdir / "standings.html"
        st_path = tdir / "statistics.html"
        tm_path = tdir / "teams.html"
        if not s_path.exists():
            continue

        standings_html = s_path.read_text(encoding="utf-8", errors="replace")
        meta = parse_tournament_meta(standings_html)
        if meta["players"] < min_players:
            continue

        standings = parse_standings(standings_html)
        teams = parse_teams(tm_path.read_text(encoding="utf-8", errors="replace")) if tm_path.exists() else {}

        era = meta["format"].lower().replace(" ", "-").replace("scarlet-&-violet---", "sv").replace("regulation-set-", "")
        tier = meta["tier"]
        n = meta["players"] or max((s["rank"] for s in standings), default=1)
        w = event_weight(n, tier)

        for s in standings:
            rank = s["rank"]
            # Use full team from /teams page if available, else preview
            team = teams.get(rank, s["team_preview"])
            team_norm = [normalize_species(m) for m in team if m]
            if not team_norm:
                continue
            pv = placement_value(rank, n)
            score = w * pv
            for mon in team_norm:
                rows.append({
                    "tournament_id": tid,
                    "era": era,
                    "tier": tier,
                    "players": n,
                    "event_weight": w,
                    "species": mon,
                    "rank": rank,
                    "placement_value": pv,
                    "score": score,
                })

        events.append({
            "tournament_id": tid,
            "name": meta["name"],
            "format": meta["format"],
            "era": era,
            "tier": tier,
            "players": n,
            "weight": w,
            "n_standings": len(standings),
            "n_full_teams": len(teams),
        })

    return pd.DataFrame(rows), pd.DataFrame(events)


def career_from_placements(df: pd.DataFrame, min_appearances: int = 5) -> pd.DataFrame:
    """Aggregate per-(species, era) rows into a career table with advanced stats."""
    if df.empty:
        return pd.DataFrame()

    era_depth = {}
    for era, g in df.groupby("era"):
        usage = g.groupby("species")["score"].sum()
        total = usage.sum()
        if total > 0:
            p = usage / total
            era_depth[era] = float(np.exp(-(p * np.log(p.clip(lower=1e-9))).sum()))
        else:
            era_depth[era] = 1.0

    seas = (
        df.groupby(["species", "era"])
        .agg(
            appearances=("score", "count"),
            total_score=("score", "sum"),
            mean_placement=("rank", "mean"),
            best_placement=("rank", "min"),
            tournaments=("tournament_id", "nunique"),
        )
        .reset_index()
    )
    seas["depth"] = seas["era"].map(era_depth)
    median_depth = np.median(list(era_depth.values())) if era_depth else 1.0
    seas["score_depth"] = seas["total_score"] * (seas["depth"] / median_depth) ** 0.5

    # --- prestige score: worlds × 3x, internationals × 1.5x ---
    prestige_weights = {"worlds": 3.0, "international": 1.5, "regional": 1.0, "special": 1.0}
    df2 = df.copy()
    df2["prestige_score"] = df2.apply(
        lambda r: r["score"] * prestige_weights.get(r["tier"], 1.0), axis=1
    )
    prestige_seas = (
        df2.groupby(["species", "era"])["prestige_score"].sum().reset_index()
    )
    seas = seas.merge(prestige_seas, on=["species", "era"], how="left")

    # --- top cut rate: % appearances where rank <= 32 ---
    df2["top32"] = (df2["rank"] <= 32).astype(int)
    top_cut_seas = (
        df2.groupby(["species", "era"])
        .agg(top32_count=("top32", "sum"), total_app=("top32", "count"))
        .reset_index()
    )
    seas = seas.merge(top_cut_seas, on=["species", "era"], how="left")

    # --- big event score: sum of scores from worlds + internationals only ---
    df2["big_event_score"] = df2.apply(
        lambda r: r["score"] if r["tier"] in ("worlds", "international") else 0.0, axis=1
    )
    big_seas = df2.groupby(["species", "era"])["big_event_score"].sum().reset_index()
    seas = seas.merge(big_seas, on=["species", "era"], how="left")

    # --- tier_breakdown per (species, era) ---
    for t in ("worlds", "international", "regional", "special"):
        df2[f"tb_{t}"] = (df2["tier"] == t).astype(int)
    tier_breakdown_seas = (
        df2.groupby(["species", "era"])
        .agg(
            tb_worlds=("tb_worlds", "sum"),
            tb_international=("tb_international", "sum"),
            tb_regional=("tb_regional", "sum"),
            tb_special=("tb_special", "sum"),
        )
        .reset_index()
    )
    seas = seas.merge(tier_breakdown_seas, on=["species", "era"], how="left")

    # --- rank_distribution per (species, era) ---
    for label, thresh in [("top8", 8), ("top16", 16), ("top32", 32), ("top64", 64)]:
        df2[f"rd_{label}"] = (df2["rank"] <= thresh).astype(int)
    df2["rd_rest"] = (df2["rank"] > 64).astype(int)
    rank_dist_seas = (
        df2.groupby(["species", "era"])
        .agg(
            rd_top8=("rd_top8", "sum"),
            rd_top16=("rd_top16", "sum"),
            rd_top32=("rd_top32", "sum"),
            rd_top64=("rd_top64", "sum"),
            rd_rest=("rd_rest", "sum"),
        )
        .reset_index()
    )
    seas = seas.merge(rank_dist_seas, on=["species", "era"], how="left")

    # Compute era-level median score for era_dominance
    era_median = seas.groupby("era")["total_score"].median().rename("era_median_score")
    seas = seas.merge(era_median, on="era", how="left")
    seas["era_ratio"] = seas["total_score"] / seas["era_median_score"].replace(0, np.nan)

    # Compute era appearances per era (for consistency)
    n_eras = df["era"].nunique()
    median_apps_per_era = seas.groupby("species")["appearances"].median()

    filtered_seas = seas[seas.appearances >= min_appearances]

    car = (
        filtered_seas
        .groupby("species")
        .agg(
            career=("score_depth", "sum"),
            peak=("score_depth", lambda x: x.nlargest(3).sum()),
            eras=("era", "nunique"),
            appearances=("appearances", "sum"),
            best_placement=("best_placement", "min"),
            prestige_score=("prestige_score", "sum"),
            top32_count=("top32_count", "sum"),
            total_app_all=("total_app", "sum"),
            big_event_score=("big_event_score", "sum"),
            era_dominance=("era_ratio", "mean"),
        )
        .sort_values("career", ascending=False)
    )

    car["top_cut_rate"] = (car["top32_count"] / car["total_app_all"].replace(0, np.nan)).fillna(0.0)

    # consistency: appearances / (eras * median_appearances_per_era)
    med_apps = median_apps_per_era.reindex(car.index).fillna(1.0)
    car["consistency"] = car["appearances"] / (car["eras"] * med_apps).replace(0, np.nan)
    car["consistency"] = car["consistency"].fillna(0.0)

    # Prestige score depth-adjusted
    prestige_depth = (
        filtered_seas.groupby("species")
        .apply(lambda g: (g["prestige_score"] * (g["depth"] / median_depth) ** 0.5).sum(), include_groups=False)
        .rename("prestige_score_depth")
    )
    car = car.join(prestige_depth)
    car["prestige_score"] = car["prestige_score_depth"].fillna(car["prestige_score"])
    car.drop(columns=["prestige_score_depth"], inplace=True, errors="ignore")

    return car


def seasons_with_enrichment(df: pd.DataFrame, min_appearances: int = 1) -> pd.DataFrame:
    """Return per-(species, era) DataFrame with tier_breakdown and rank_distribution columns."""
    if df.empty:
        return pd.DataFrame()

    era_depth = {}
    for era, g in df.groupby("era"):
        usage = g.groupby("species")["score"].sum()
        total = usage.sum()
        if total > 0:
            p = usage / total
            era_depth[era] = float(np.exp(-(p * np.log(p.clip(lower=1e-9))).sum()))
        else:
            era_depth[era] = 1.0

    seas = (
        df.groupby(["species", "era"])
        .agg(
            games=("score", "count"),
            war=("score", "sum"),
            depth=("players", "mean"),
            sos=("rank", "mean"),
            mean_placement=("rank", "mean"),
            best_placement=("rank", "min"),
        )
        .reset_index()
    )
    seas["depth"] = seas["era"].map(era_depth)

    # tier_breakdown
    for t in ("worlds", "international", "regional", "special"):
        df2 = df.copy()
        df2[f"tb_{t}"] = (df2["tier"] == t).astype(int)
        agg = df2.groupby(["species", "era"])[f"tb_{t}"].sum().reset_index()
        seas = seas.merge(agg, on=["species", "era"], how="left")

    # rank_distribution
    for label, thresh in [("top8", 8), ("top16", 16), ("top32", 32), ("top64", 64)]:
        df2 = df.copy()
        df2[f"rd_{label}"] = (df2["rank"] <= thresh).astype(int)
        agg = df2.groupby(["species", "era"])[f"rd_{label}"].sum().reset_index()
        seas = seas.merge(agg, on=["species", "era"], how="left")
    df2 = df.copy()
    df2["rd_rest"] = (df2["rank"] > 64).astype(int)
    agg = df2.groupby(["species", "era"])["rd_rest"].sum().reset_index()
    seas = seas.merge(agg, on=["species", "era"], how="left")

    # Pack into nested dicts
    tb_cols = ["tb_worlds", "tb_international", "tb_regional", "tb_special"]
    rd_cols = ["rd_top8", "rd_top16", "rd_top32", "rd_top64", "rd_rest"]
    for col in tb_cols + rd_cols:
        seas[col] = seas[col].fillna(0).astype(int)

    seas["tier_breakdown"] = seas.apply(
        lambda r: {
            "worlds": int(r["tb_worlds"]),
            "international": int(r["tb_international"]),
            "regional": int(r["tb_regional"]),
            "special": int(r["tb_special"]),
        },
        axis=1,
    )
    seas["rank_distribution"] = seas.apply(
        lambda r: {
            "top8": int(r["rd_top8"]),
            "top16": int(r["rd_top16"]),
            "top32": int(r["rd_top32"]),
            "top64": int(r["rd_top64"]),
            "rest": int(r["rd_rest"]),
        },
        axis=1,
    )

    seas.drop(columns=tb_cols + rd_cols, inplace=True)
    return seas
