import type { EraEntry } from "../utils/ranking";
import { eraLabel } from "../components/EraLabel";

interface Props { meta: { synthetic: boolean; build_date: string; label: string }; eras: EraEntry[]; }

export function Methodology({ meta, eras }: Props) {
  const tiers = [
    ["Worlds",         "4.0×", "World Championships"],
    ["International",  "3.0×", "NAIC, EUIC, LAIC"],
    ["Regional",       "2.0×", "Regional Championships"],
    ["Special Event",  "2.0×", "Special Events"],
  ];

  const stats = [
    ["Career",        "Sum of score_depth across all eras (≥5 appearances)"],
    ["Prestige",      "Career but Worlds ×3, Internationals ×1.5 — big-stage performance"],
    ["Big Events",    "Career score from Worlds + Internationals only"],
    ["Top-32 Rate",   "% of appearances where final placement ≤ 32"],
    ["Era Dominance", "Mean of (species score / era median score) across active eras"],
    ["Consistency",   "Appearances normalised by era count and median rate"],
    ["Peak",          "Sum of best 3 era scores"],
  ];

  return (
    <div className="method-body">
      <div className="page-header">
        <h1 className="page-title">Methodology</h1>
        <p className="page-subtitle">
          Data: {meta.label} · Built {meta.build_date.slice(0, 10)} · {eras.length} regulation eras
        </p>
      </div>

      <p>
        Rankings cover every official Play! Pokémon VGC tournament recorded on <code>limitlessvgc.com</code> —
        391 events from VGC 2010 through Regulation M-C (2026), across Worlds, Internationals,
        Regionals, and Special Events.
      </p>

      <h2>Scoring Formula</h2>
      <p>Each appearance by a Pokémon in a tournament earns a placement score:</p>
      <div className="formula-block">
        score = tier_weight × size_factor × (1 / √rank)
        {"\n\n"}
        size_factor = log(1 + players) / log(1 + 64)
        {"\n"}
        depth_weight = (era_depth / median_depth) ^ 0.5
        {"\n"}
        score_depth = score × depth_weight
      </div>
      <p>
        <code>rank</code> is the player's final placing. The square-root dampening rewards winning
        without completely discounting lower finishes. <code>size_factor</code> scales by tournament
        size so a 1,000-player Regional counts more than a 16-player event.
        <code>depth_weight</code> rewards dominating a diverse meta over a narrow one.
      </p>

      <h2>Tier Weights</h2>
      <table className="data-table" style={{ marginBottom: 16 }}>
        <thead><tr><th>Tier</th><th>Weight</th><th>Events</th></tr></thead>
        <tbody>
          {tiers.map(([t, w, e]) => (
            <tr key={t}><td className="c-white" style={{ fontWeight: 500 }}>{t}</td><td className="c-red" style={{ fontFamily: "monospace" }}>{w}</td><td className="c-muted">{e}</td></tr>
          ))}
        </tbody>
      </table>

      <h2>Advanced Stats</h2>
      <table className="data-table" style={{ marginBottom: 16 }}>
        <thead><tr><th>Stat</th><th>Definition</th></tr></thead>
        <tbody>
          {stats.map(([s, d]) => (
            <tr key={s}><td className="c-white nowrap" style={{ fontWeight: 500 }}>{s}</td><td className="c-muted">{d}</td></tr>
          ))}
        </tbody>
      </table>

      <h2>Era Comparability</h2>
      <p>
        Results identify strength <em>within</em> an era. Cross-era comparison is built by
        standardising beta per era and applying the depth weight. The 2026 shift from
        Scarlet/Violet regulations to <em>Pokémon Champions</em> is a structural break;
        treat cross-game rankings as lower confidence.
      </p>

      <h2>Limitations</h2>
      <ul className="limits-list">
        <li>No match-level pairings — scores are placement-based, not win-probability-based. The full Bradley-Terry model requires match data (available via rk9.gg for recent events).</li>
        <li>Only players who submitted team lists appear in team data. Missing lists are non-random (players with less notable finishes are less likely to submit).</li>
        <li>Registered 6 Pokémon, not the 4 brought per game. Exposure is diluted for utility Pokémon left on the bench.</li>
        <li>Tier weights (Worlds 4×, etc.) are priors, not measured Championship Point values.</li>
        <li>No uncertainty intervals yet — rankings are point estimates.</li>
        <li>Species forms with identical competitive roles are merged; forms with different roles (e.g. Urshifu-Rapid-Strike vs Single-Strike) stay separate.</li>
      </ul>

      <h2>Data Coverage</h2>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead><tr><th>Era</th><th style={{ textAlign: "right" }}>Appearances</th></tr></thead>
          <tbody>
            {eras.map(e => (
              <tr key={e.era}>
                <td className="c-white" style={{ fontWeight: 500 }}>{eraLabel(e.era)}</td>
                <td className="num c-muted">{(e.n_appearances ?? e.n_matches ?? 0).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
