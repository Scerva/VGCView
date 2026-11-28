"""Event weighting."""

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
