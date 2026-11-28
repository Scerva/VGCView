"""Build the full match table from rk9 pairings + limitlessvgc teams.

Joins:
  - rk9.gg: round-by-round match results (winner/loser per match)
  - limitlessvgc.com: final standings with full 6-mon teams

Match is kept when both players can be identified AND both have a team on file.
Coverage report tracks every drop reason.
"""
from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

import pandas as pd

from .events import event_weight
from .ingest.limitlessvgc import (
    LimitlessVGCClient,
    parse_standings,
    parse_teams,
    parse_tournament_meta,
)
from .ingest.rk9 import RK9Client, build_name_index, match_player, parse_pairings
from .normalize import normalize_species


def _get_rk9_id(standings_html: str) -> str | None:
    m = re.search(r'href="https?://(?:www\.)?rk9\.gg/pairings/([^"]+)"', standings_html)
    return m.group(1) if m else None


def build_official(
    lvgc_raw_dir="data/raw/limitlessvgc",
    rk9_raw_dir="data/raw/rk9",
    min_players=32,
) -> tuple[pd.DataFrame, pd.DataFrame, dict]:
    """Return (matches_df, events_df, coverage_dict)."""
    lvgc_raw = Path(lvgc_raw_dir)
    rk9_client = RK9Client(raw_dir=rk9_raw_dir)

    tid_dirs = sorted((lvgc_raw / "tournaments").iterdir()) if (lvgc_raw / "tournaments").exists() else []
    all_matches, all_events = [], []
    cov = Counter()

    for tdir in tid_dirs:
        tid = tdir.name
        s_path = tdir / "standings.html"
        if not s_path.exists():
            continue

        standings_html = s_path.read_text(encoding="utf-8", errors="replace")
        meta = parse_tournament_meta(standings_html)
        if meta["players"] < min_players:
            cov["tournament_too_small"] += 1
            continue

        rk9_id = _get_rk9_id(standings_html)
        if not rk9_id:
            cov["tournament_no_rk9_link"] += 1
            continue

        # Parse teams from limitlessvgc
        teams_html = (tdir / "teams.html").read_text(encoding="utf-8", errors="replace") if (tdir / "teams.html").exists() else ""
        standings = parse_standings(standings_html)
        full_teams = parse_teams(teams_html)

        # Build team lookup: rank -> team
        team_by_rank: dict[int, list[str]] = {}
        for s in standings:
            rank = s["rank"]
            raw_team = full_teams.get(rank, s["team_preview"])
            team_norm = [normalize_species(m) for m in raw_team if m]
            if len(team_norm) == 6:
                team_by_rank[rank] = team_norm
                cov["players_with_team"] += 1
            else:
                cov["players_no_full_team"] += 1

        # Build name index for matching rk9 → limitlessvgc
        name_idx = build_name_index(standings)

        # Fetch rk9 pairings (cached if already on disk)
        rk9_data = rk9_client.fetch_tournament(rk9_id)
        if not rk9_data or not rk9_data.get("rounds"):
            cov["tournament_no_rk9_data"] += 1
            continue

        pairings = parse_pairings(rk9_data["rounds"])
        cov["pairings_total"] += len(pairings)

        era = meta["format"]
        tier = meta["tier"]
        n_players = meta["players"]
        w = event_weight(n_players, tier)

        kept = 0
        for p in pairings:
            # Match both players to lvgc standings
            p1_lvgc = match_player(p["p1_info"], name_idx)
            p2_lvgc = match_player(p["p2_info"], name_idx)

            if p1_lvgc is None or p2_lvgc is None:
                cov["dropped_player_unmatched"] += 1
                continue

            r1, r2 = p1_lvgc["rank"], p2_lvgc["rank"]
            t1 = team_by_rank.get(r1)
            t2 = team_by_rank.get(r2)

            if t1 is None or t2 is None:
                cov["dropped_missing_team"] += 1
                continue

            winner_rank = r1 if p["winner_side"] == 1 else r2
            p1_win = int(winner_rank == r1)

            match_id = f"{tid}:pod{p['pod']}:r{p['round']}:t{p['table']}"
            all_matches.append({
                "match_id": match_id,
                "event_id": tid,
                "era": era,
                "p1": f"{tid}:{r1}",
                "p2": f"{tid}:{r2}",
                "p1_win": p1_win,
                "team1": t1,
                "team2": t2,
            })
            kept += 1
            cov["kept"] += 1

        all_events.append({
            "event_id": tid,
            "name": meta["name"],
            "era": era,
            "tier": tier,
            "players": n_players,
            "weight": w,
            "matches_kept": kept,
            "rk9_id": rk9_id,
        })

    return pd.DataFrame(all_matches), pd.DataFrame(all_events), dict(cov)
