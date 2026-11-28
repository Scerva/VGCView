# Roadmap

## v0.1 (current)

- [x] Bradley-Terry model with player + species × era effects
- [x] WAR scoring with era-depth adjustment
- [x] Synthetic data generator with known ground truth
- [x] Limitless API client with rate limiting and manifest tracking
- [x] CLI: demo, fetch, build, score, export-web
- [x] Static web dashboard (Leaderboard, Species, Era explorer, Raw vs adjusted, Methodology)
- [x] 17 pytest tests

## v0.2 (planned)

- [ ] Doubles-aware model: account for the fact that VGC is a doubles format and species interactions matter
- [ ] Brought-vs-registered: if Limitless exposes which 4 were brought, use that instead of the registered 6
- [ ] Additional data sources: RK9, Pokémon Players Cup data
- [ ] Bayesian uncertainty intervals on beta estimates
- [ ] Species page: head-to-head matchup matrix

## v0.3 (exploratory)

- [ ] Cross-era species graph: which species fill similar roles across eras?
- [ ] Restricted legend / VGC series handling (some species are only legal in certain series within a format)
- [ ] Backfill pre-API era data from archival sources
