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
