# Methodology

## Goal

Estimate which Pokémon species are most competitively successful across all eras of play, controlling for opponent strength and era-specific metagame depth.

## Model

We fit a Bradley-Terry model with three additive components:

```
logit P(player i beats player j) = (alpha_i - alpha_j) + sum(beta_s for s in team_i) - sum(beta_s for s in team_j)
```

Where:
- `alpha_i` is a per-player skill effect (regularized, not reported as a result)
- `beta_s` is a per-species effect within each era (species × era interaction term `d_{s,e}` on top of a global `b_s`)

Regularization (`lambda_player=1.0`, `lambda_species=2.0`, `lambda_era=6.0`) shrinks all effects toward zero.

## WAR (Wins Above Replacement)

For each match, we compute the counterfactual win probability if each species were replaced by an average "replacement" species (the usage-weighted bottom 50% of species in that era).

```
WAR_s = sum over matches containing s of: weight * (P(win | actual team) - P(win | replacement team))
```

This gives each species credit for wins it contributed to beyond what a replacement-level pick would have contributed.

## Era depth adjustment

Eras with higher diversity (measured by effective number of species = exp(entropy of usage)) produce more differentiated WAR values. We scale WAR by `(depth / median_depth)^gamma` where `gamma in [0, 1]`.

- `gamma=0`: no depth adjustment (raw WAR)
- `gamma=0.5`: default (moderate adjustment)
- `gamma=1`: full adjustment

The sensitivity table shows Spearman rank correlations across gamma values to quantify how much the depth adjustment matters.

## Known biases

1. **Team sheets are registered 6, not brought 4**: We observe the full registered team, not which 4 were brought to each game. Species that are "brought often but registered often" are over-credited.
2. **Missing team sheets are a selection effect**: Players who opt out of sharing team sheets may differ systematically. The coverage report quantifies the dropout rate.
3. **Online vs in-person**: Online events may have different meta dynamics. We weight by `event_weight()` which downweights online events relative to regionals/internationals.
4. **Era boundaries**: We use the game's `format` field as the era label. This is a simplification; real meta shifts don't align perfectly with format changes.
5. **Confounding by pilot skill**: Skilled players may preferentially pick certain species. The player effect `alpha_i` partially controls for this, but cannot fully separate species quality from pilot preference.

## Validation

The synthetic data generator (`synth.py`) creates ground-truth beta values. Tests confirm:
- Model recovers true species strength with Spearman r > 0.8 per era
- Adjusted beta beats naive win rate when elite players pick "ceiling" species (elitism > 0)
- Rank stability across gamma values > 0.8
