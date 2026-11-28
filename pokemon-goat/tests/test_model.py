import numpy as np
import pandas as pd
import pytest

from pokegoat.events import event_weight
from pokegoat.model import FitConfig, beta_table, career, fit, score, sensitivity
from pokegoat.normalize import audit_names, normalize_species
from pokegoat.synth import make_synthetic


@pytest.fixture(scope="module")
def world():
    matches, events, truth = make_synthetic(seed=1)
    f = fit(matches, FitConfig())
    ew = dict(zip(events.event_id, events.weight))
    sc = score(matches, ew, f)
    return matches, events, truth, f, sc


def _corr_by_era(sc, truth, col):
    m = sc.merge(truth, on=["species", "era"])
    return m.groupby("era").apply(lambda g: np.corrcoef(g[col], g.beta_true)[0, 1], include_groups=False)


def test_converges(world):
    assert world[3].converged


def test_recovers_true_strength(world):
    _, _, truth, _, sc = world
    c = _corr_by_era(sc, truth, "beta")
    assert (c > 0.8).all(), c.to_dict()


@pytest.mark.parametrize("seed", [0, 1, 2])
def test_adjusted_beats_naive_when_elite_pilots_pick_skill_ceiling_mons(seed):
    matches, events, truth = make_synthetic(seed=seed, confound=1.0, elitism=1.5)
    f = fit(matches)
    sc = score(matches, dict(zip(events.event_id, events.weight)), f)
    adj = _corr_by_era(sc, truth, "beta").mean()
    naive = _corr_by_era(sc, truth, "raw_wr").mean()
    assert adj > 0.85
    assert adj - naive > 0.2, (adj, naive)


def test_known_limitation_naive_is_fine_when_only_strength_is_selected(world):
    _, _, truth, _, sc = world
    assert _corr_by_era(sc, truth, "raw_wr").mean() > 0.9


def test_no_confound_case_also_recovers():
    matches, events, truth = make_synthetic(seed=2, confound=0.0, matches_per_era=6000)
    f = fit(matches)
    sc = score(matches, dict(zip(events.event_id, events.weight)), f)
    assert (_corr_by_era(sc, truth, "beta") > 0.75).all()


def test_war_tracks_strength_and_centering(world):
    matches, _, truth, f, sc = world
    bt = beta_table(matches, f)
    centred = (bt.beta * bt.usage).groupby(bt.era).sum()
    assert np.allclose(centred, 0, atol=1e-9)
    m = sc[sc.games >= 200].merge(truth, on=["species", "era"])
    assert np.corrcoef(m.war, m.beta_true)[0, 1] > 0.3


def test_sensitivity_gamma_zero_matches_raw_war(world):
    _, _, _, _, sc = world
    rho = sensitivity(sc, gammas=(0.0, 0.5, 1.0))
    assert np.allclose(np.diag(rho), 1.0)
    assert (rho.to_numpy() > 0.8).all()
    c0 = career(sc.assign(war_depth=sc.war)).career
    assert c0.index.is_unique


def test_rejects_ragged_teams():
    m = pd.DataFrame([{"match_id": 0, "event_id": "e", "era": "x", "p1": "a", "p2": "b",
                       "p1_win": 1, "team1": ["x"] * 6, "team2": ["y"] * 5}])
    with pytest.raises(ValueError):
        fit(m)


def test_event_weight_monotone():
    assert event_weight(400, "worlds") > event_weight(400, "regional") > event_weight(400, "online")
    assert event_weight(400, "online") > event_weight(16, "online")
    with pytest.raises(ValueError):
        event_weight(10, "bogus")


def test_normalize_species():
    assert normalize_species("  Flutter  Mane ") == "flutter-mane"
    assert normalize_species("Farfetch'd") == "farfetchd"
    assert normalize_species("Flabébé") == "flabebe"
    assert audit_names(["Flutter Mane", "flutter-mane", "Incineroar"]) == {"flutter-mane": ["Flutter Mane", "flutter-mane"]}
