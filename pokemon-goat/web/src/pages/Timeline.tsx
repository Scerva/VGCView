import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { SeasonEntry, CareerEntry } from "../utils/ranking";
import { PokemonSprite } from "../components/PokemonSprite";
import { eraLabel, ERA_ORDER } from "../components/EraLabel";

interface Props { seasons: SeasonEntry[]; career: CareerEntry[]; }

export function Timeline({ seasons, career }: Props) {
  const eraCount = useMemo(() => {
    const m = new Map<string, number>();
    career.forEach(c => m.set(c.species, c.eras ?? 0));
    return m;
  }, [career]);

  const persistentSpecies = useMemo(() =>
    career.filter(c => (c.eras ?? 0) >= 10).sort((a, b) => (b.eras ?? 0) - (a.eras ?? 0)),
  [career]);

  const eraData = useMemo(() => {
    const byEra = new Map<string, SeasonEntry[]>();
    for (const s of seasons) {
      if (!byEra.has(s.era)) byEra.set(s.era, []);
      byEra.get(s.era)!.push(s);
    }
    const ordered = ERA_ORDER.filter(e => byEra.has(e));
    const extra = Array.from(byEra.keys()).filter(e => !ERA_ORDER.includes(e)).sort();
    return [...ordered, ...extra].map(era => ({
      era,
      top5: [...(byEra.get(era) ?? [])].sort((a, b) => b.war - a.war).slice(0, 5),
    }));
  }, [seasons]);

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Timeline</h1>
      </div>

      {/* Horizontal era track */}
      <div className="timeline-scroll">
        <div className="timeline-track">
          {eraData.map(({ era, top5 }) => (
            <div key={era} className="era-column">
              <div className="era-col-header">
                <span className="era-col-label">{eraLabel(era)}</span>
              </div>
              <div className="era-col-body">
                {top5.map((s, i) => {
                  const persistent = (eraCount.get(s.species) ?? 0) >= 10;
                  return (
                    <Link key={s.species} to={`/species/${s.species}`} className="era-mon-row">
                      <span className="era-mon-rank">{i + 1}</span>
                      <PokemonSprite slug={s.species} size={22} />
                      <span className="era-mon-name">{s.species.replace(/-/g, " ")}</span>
                      {persistent && <span className="persistent-dot" title="10+ eras" />}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 24, fontSize: 12, color: "#484f58" }}>
        <span className="persistent-dot" />
        <span>Appears in 10+ eras</span>
      </div>

      {/* Persistent legends */}
      <div className="panel mb-6">
        <div className="panel-header">
          <h2 className="panel-title">Persistent Legends</h2>
        </div>
        <div className="panel-body">
          <div className="legends-grid">
            {persistentSpecies.map(c => (
              <Link key={c.species} to={`/species/${c.species}`} className="legend-card">
                <PokemonSprite slug={c.species} size={48} />
                <span className="legend-name">{c.species.replace(/-/g, " ")}</span>
                <span className="legend-eras">{c.eras} eras</span>
                <span className="legend-rank">#{c.rank}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="data-table-wrap" style={{ border: "none" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Era</th>
                <th>Top 5</th>
                <th style={{ textAlign: "right" }}>Species</th>
                <th style={{ textAlign: "right" }}>Appearances</th>
              </tr>
            </thead>
            <tbody>
              {eraData.map(({ era, top5 }) => (
                <tr key={era}>
                  <td><Link to={`/era/${era}`} className="c-red" style={{ fontWeight: 500 }}>{eraLabel(era)}</Link></td>
                  <td>
                    <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                      {top5.map(s => <PokemonSprite key={s.species} slug={s.species} size={24} />)}
                    </div>
                  </td>
                  <td className="num c-muted">{seasons.filter(s => s.era === era).length}</td>
                  <td className="num c-muted">{seasons.filter(s => s.era === era).reduce((a, s) => a + s.games, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
