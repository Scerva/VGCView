"""Synthetic tournament generator with KNOWN ground truth."""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.special import expit

from .events import TIER_WEIGHTS, event_weight


def make_synthetic(n_players=150, n_species=40, n_eras=3, matches_per_era=8000,
                   confound=1.0, elitism=0.0, seed=0, team_size=6):
    rng = np.random.default_rng(seed)
    skill = rng.normal(0, 0.8, n_players)
    b = rng.normal(0, 0.25, n_species)
    d = rng.normal(0, 0.12, (n_eras, n_species))
    legal = rng.random((n_eras, n_species)) < 0.8
    ceiling = rng.normal(0, 1.0, n_species)
    names = [f"mon{i:02d}" for i in range(n_species)]
    tiers = list(TIER_WEIGHTS)

    matches, events, truth = [], [], []
    mid = 0
    for e in range(n_eras):
        era = f"era{e + 1}"
        beta = b + d[e]
        avail = np.flatnonzero(legal[e])
        for k in range(20):
            tier = tiers[rng.integers(len(tiers))]
            players_n = int(rng.integers(16, 400))
            events.append({"event_id": f"{era}-ev{k}", "era": era, "tier": tier, "players": players_n,
                           "weight": event_weight(players_n, tier)})
        ev_ids = [f"{era}-ev{k}" for k in range(20)]

        def pick(pl):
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
