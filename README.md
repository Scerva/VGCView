# VGCView

**Which Pokémon is the most competitively successful of all time?**

Placement-scored rankings from every official Play! Pokémon VGC tournament on [limitlessvgc.com](https://limitlessvgc.com) — 391 events from VGC 2010 through Regulation M-C (2026), across Worlds, Internationals, Regionals, and Special Events.

## Dashboard

```bash
cd web && npm install && npm run dev
```

`http://localhost:5173/`

**Pages:** Home · Leaderboard · Timeline · Era Explorer · Species · Methodology

**Species page features:** career stats, score-by-era chart, rank distribution, common teammates, head-to-head win rates (real match data from rk9.gg), era rank history, per-era breakdown.

## Data pipeline

```
fetch-official → fetch-rk9 → build-official → export-web
```

```bash
pip install -e ".[dev]"

pokegoat fetch-official          # scrape limitlessvgc.com standings + teams
pokegoat fetch-rk9               # scrape rk9.gg round-by-round pairings (128 official events)
pokegoat build-official          # join pairings + teams → match table
pokegoat score-official          # placement scores → career rankings
pokegoat export-web              # write JSON to web/public/data/
python3 -m pokegoat.build_extras # teammates, H2H, momentum
```

## Scoring

Each tournament appearance earns a placement score:

```
score = tier_weight × size_factor × (1 / √rank)
size_factor = log(1 + players) / log(1 + 64)
score_depth = score × (era_depth / median_depth)^0.5
```

**Tier weights:** Worlds 4×, International 3×, Regional 2×, Special 2×

**Career** = sum of `score_depth` across all eras (≥5 appearances per era).  
**Prestige** = same but Worlds ×3, Internationals ×1.5 — big-stage performance.  
**Peak** = sum of best 3 era scores.

## Head-to-Head

Match-level H2H uses actual round-by-round pairings from rk9.gg, joined to team lists from limitlessvgc.com. Currently covers 118 SV-era official tournaments (~25k matched matches). Name-matching between the two sources is ~8.8% coverage — Worlds and Internationals have better coverage than Regionals.

## Supplementary data

| File | Description |
|------|-------------|
| `web/public/data/career.json` | Per-species career rankings |
| `web/public/data/seasons.json` | Per-(species, era) scores |
| `web/public/data/teammates.json` | Top co-occurring teammates per species |
| `web/public/data/h2h.json` | Real match H2H win rates (SV era) |
| `web/public/data/momentum.json` | Era-over-era rank delta (rising/falling) |
| `web/public/data/species_colors.json` | Dominant color per species (Pillow/HSV) |

## Limitations

- Team sheets are registered 6, not brought 4 — utility Pokémon left on bench are undercounted
- Missing team sheets are a selection effect (better-placing players submit more)
- rk9 name matching ~8.8% — H2H data covers SV era only, not pre-2022
- Tier weights are priors, not measured Championship Point values

See [docs/METHODOLOGY.md](docs/METHODOLOGY.md) for full details.
