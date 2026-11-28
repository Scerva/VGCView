"""Rating model: Bradley-Terry with player and Pokémon effects, plus WAR scoring."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from scipy import optimize, sparse
from scipy.special import expit
from scipy.stats import spearmanr

REQUIRED = ["match_id", "event_id", "era", "p1", "p2", "p1_win", "team1", "team2"]


@dataclass
class FitConfig:
    lambda_player: float = 1.0
    lambda_species: float = 2.0
    lambda_era: float = 6.0
    maxiter: int = 1000


@dataclass
class Fit:
    cfg: FitConfig
    alpha: dict
    b: dict
    d: dict
    eta: np.ndarray
    converged: bool
    n_matches: int


def _check(matches: pd.DataFrame) -> None:
    missing = [c for c in REQUIRED if c not in matches.columns]
    if missing:
        raise ValueError(f"matches missing columns: {missing}")
    if not (matches.team1.map(len) == matches.team2.map(len)).all():
        raise ValueError("team1/team2 sizes differ in some rows; drop or fix those matches first")
    if not matches.p1_win.isin([0, 1]).all():
        raise ValueError("p1_win must be 0/1 (drop ties and double losses upstream)")


def _long(matches: pd.DataFrame) -> pd.DataFrame:
    n = len(matches)
    rows = np.arange(n)
    era = matches["era"].to_numpy()
    side1 = pd.DataFrame({"row": rows, "sign": 1, "era": era, "team": matches["team1"].to_numpy()})
    side2 = pd.DataFrame({"row": rows, "sign": -1, "era": era, "team": matches["team2"].to_numpy()})
    long = pd.concat([side1, side2], ignore_index=True).explode("team")
    return long.rename(columns={"team": "species"}).reset_index(drop=True)


def fit(matches: pd.DataFrame, cfg: FitConfig | None = None) -> Fit:
    cfg = cfg or FitConfig()
    matches = matches.reset_index(drop=True)
    _check(matches)
    n = len(matches)

    players = pd.Index(pd.unique(np.r_[matches.p1.to_numpy(), matches.p2.to_numpy()]))
    long = _long(matches)
    species = pd.Index(pd.unique(long.species))
    es_pairs = pd.MultiIndex.from_frame(long[["species", "era"]].drop_duplicates())

    P, S, SE = len(players), len(species), len(es_pairs)
    p1 = players.get_indexer(matches.p1)
    p2 = players.get_indexer(matches.p2)
    sp = species.get_indexer(long.species)
    es = es_pairs.get_indexer(pd.MultiIndex.from_frame(long[["species", "era"]]))
    sign = long.sign.to_numpy(dtype=float)
    lrow = long.row.to_numpy()

    rows = np.r_[np.arange(n), np.arange(n), lrow, lrow]
    cols = np.r_[p1, p2, P + sp, P + S + es]
    vals = np.r_[np.ones(n), -np.ones(n), sign, sign]
    X = sparse.coo_matrix((vals, (rows, cols)), shape=(n, P + S + SE)).tocsr()

    y = matches.p1_win.to_numpy(dtype=float)
    lam = np.r_[np.full(P, cfg.lambda_player), np.full(S, cfg.lambda_species), np.full(SE, cfg.lambda_era)]

    def fun(w):
        eta = X @ w
        nll = np.sum(np.logaddexp(0.0, eta) - y * eta) + 0.5 * np.sum(lam * w * w)
        grad = X.T @ (expit(eta) - y) + lam * w
        return nll, grad

    res = optimize.minimize(fun, np.zeros(X.shape[1]), jac=True, method="L-BFGS-B",
                            options={"maxiter": cfg.maxiter})
    w = res.x
    return Fit(
        cfg=cfg,
        alpha=dict(zip(players, w[:P])),
        b=dict(zip(species, w[P:P + S])),
        d=dict(zip(map(tuple, es_pairs.to_list()), w[P + S:])),
        eta=X @ w,
        converged=bool(res.success),
        n_matches=n,
    )


def beta_table(matches: pd.DataFrame, fit_: Fit) -> pd.DataFrame:
    long = _long(matches.reset_index(drop=True))
    use = long.groupby(["species", "era"]).size().rename("games").reset_index()
    use["usage"] = use.games / use.groupby("era").games.transform("sum")
    use["beta_raw"] = [fit_.b[s] + fit_.d.get((s, e), 0.0) for s, e in zip(use.species, use.era)]
    centre = (use.beta_raw * use.usage).groupby(use.era).transform("sum")
    use["beta"] = use.beta_raw - centre
    return use


def score(matches: pd.DataFrame, event_weights: dict, fit_: Fit,
          gamma: float = 0.5, replacement_quantile: float = 0.5) -> pd.DataFrame:
    matches = matches.reset_index(drop=True)
    bt = beta_table(matches, fit_)

    repl = {}
    for e, g in bt.groupby("era"):
        g = g.sort_values("games", ascending=False)
        cut = int(np.ceil(len(g) * (1 - replacement_quantile)))
        tail = g.iloc[cut:] if cut < len(g) else g.iloc[-1:]
        repl[e] = float(np.average(tail.beta, weights=tail.games))

    long = _long(matches).merge(bt[["species", "era", "beta"]], on=["species", "era"], how="left")
    long["eta"] = fit_.eta[long.row.to_numpy()]
    long["r"] = long.era.map(repl)
    sgn = long.sign.to_numpy()
    p_side = expit(sgn * long.eta.to_numpy())
    eta_cf = long.eta.to_numpy() - sgn * (long.beta.to_numpy() - long.r.to_numpy())
    p_cf = expit(sgn * eta_cf)
    long["w"] = long.row.map(matches.event_id.map(event_weights))
    long["war"] = long.w * (p_side - p_cf)
    long["win"] = np.where(sgn == 1, matches.p1_win.to_numpy()[long.row], 1 - matches.p1_win.to_numpy()[long.row])

    team_sum = long.groupby(["row", "sign"]).beta.sum().unstack()
    a1 = matches.p1.map(fit_.alpha).to_numpy()
    a2 = matches.p2.map(fit_.alpha).to_numpy()
    s1 = a1 + team_sum[1].reindex(range(len(matches))).to_numpy()
    s2 = a2 + team_sum[-1].reindex(range(len(matches))).to_numpy()
    long["opp"] = np.where(sgn == 1, s2[long.row], s1[long.row])

    out = long.groupby(["species", "era"]).agg(
        games=("row", "size"), raw_wr=("win", "mean"), sos=("opp", "mean"), war=("war", "sum")
    ).reset_index().merge(bt[["species", "era", "usage", "beta"]], on=["species", "era"])

    sd = {e: np.sqrt(np.average(g.beta ** 2, weights=g.games)) for e, g in out.groupby("era")}
    out["beta_z"] = out.beta / out.era.map(sd).replace(0, np.nan)
    depth = {e: float(np.exp(-(g.usage * np.log(g.usage)).sum())) for e, g in out.groupby("era")}
    out["depth"] = out.era.map(depth)
    out["war_depth"] = out.war * (out.depth / np.median(list(depth.values()))) ** gamma
    return out.sort_values("war_depth", ascending=False).reset_index(drop=True)


def career(scores: pd.DataFrame, col: str = "war_depth", peak_n: int = 3, min_games: int = 30) -> pd.DataFrame:
    s = scores[scores.games >= min_games]
    g = s.groupby("species")
    out = pd.DataFrame({
        "career": g[col].sum(),
        "peak": g[col].apply(lambda x: x.nlargest(peak_n).sum()),
        "eras": g.era.nunique(),
        "games": g.games.sum(),
    })
    return out.sort_values("career", ascending=False)


def sensitivity(scores: pd.DataFrame, gammas=(0.0, 0.5, 1.0), min_games: int = 30) -> pd.DataFrame:
    ranks = {}
    for g in gammas:
        s = scores.copy()
        s["war_depth"] = s.war * (s.depth / s.depth.median()) ** g
        ranks[f"gamma={g}"] = career(s, min_games=min_games).career
    df = pd.DataFrame(ranks).dropna()
    rho = pd.DataFrame(
        [[spearmanr(df[a], df[b])[0] for b in df] for a in df], index=df.columns, columns=df.columns
    )
    return rho
