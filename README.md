# pokegoat

**Which Pokémon is the most competitively successful of all time?**

Opponent- and era-adjusted ratings from public VGC tournament data, using a Bradley-Terry model with player skill effects and era-depth weighting.

> **SYNTHETIC DATA ONLY** — No real tournament data is included. Run `pokegoat demo` to see the pipeline on generated data.

## Quickstart

```bash
pip install -e ".[dev]"
pokegoat demo          # run on synthetic data, see career table + Spearman stability
pytest -q              # run 17 tests
```

## Pipeline

```
fetch → build → score → export-web
```

1. **fetch**: Snapshot Limitless VGC tournaments to `data/raw/`
2. **build**: Parse raw snapshots into `data/processed/matches.jsonl` + coverage report
3. **score**: Fit model, compute WAR, write `results/`
4. **export-web**: Write JSON for the dashboard to `web/public/data/`

## Commands

```bash
pokegoat fetch --game VGC --max-pages 5
pokegoat build
pokegoat score
pokegoat export-web
```

## Model

Bradley-Terry with:
- Per-player skill effects (regularized, not reported)
- Per-species × era effects
- WAR (Wins Above Replacement) scoring
- Era depth adjustment (gamma parameter, 0–1)

See [docs/METHODOLOGY.md](docs/METHODOLOGY.md) for details.

## Data

See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md). Raw data is not committed (see `.gitignore`).
Manifests (`data/manifests/`) ARE tracked for auditability.

## Web dashboard

```bash
cd web && npm install && npm run dev
```

Dashboard at `http://localhost:5173/`. Views: Leaderboard, Species, Era explorer, Raw vs adjusted, Methodology.

## Limitations

- Team sheets are registered 6, not brought 4
- Missing team sheets are a selection effect
- Online events may differ from in-person
- Confounding by pilot skill is partially but not fully controlled

See [docs/METHODOLOGY.md](docs/METHODOLOGY.md#known-biases).
