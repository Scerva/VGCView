import { useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import type { EraEntry, SeasonEntry } from "../utils/ranking";
import { PokemonSprite } from "../components/PokemonSprite";
import { eraLabel, ERA_ORDER } from "../components/EraLabel";

interface Props { eras: EraEntry[]; seasons: SeasonEntry[]; }

const CS = { contentStyle: { background: "#1c2128", border: "1px solid #30363d", borderRadius: 2, fontSize: 12 }, labelStyle: { color: "#e6edf3" } };
const COLORS = ["#cc0000","#d29922","#3fb950","#58a6ff","#bc8cff","#f78166","#79b8ff","#56d364","#e3b341","#db6d28"];

export function EraExplorer({ eras, seasons }: Props) {
  const { era: eraParam } = useParams<{ era?: string }>();
  const navigate = useNavigate();

  const orderedEras = useMemo(() => {
    const eraSet = new Set(eras.map(e => e.era));
    const ordered = ERA_ORDER.filter(e => eraSet.has(e));
    const extra = eras.map(e => e.era).filter(e => !ERA_ORDER.includes(e)).sort();
    return [...ordered, ...extra];
  }, [eras]);

  const selectedEra = eraParam ?? orderedEras[orderedEras.length - 1] ?? "";
  const eraSeasons = useMemo(() => seasons.filter(s => s.era === selectedEra).sort((a, b) => b.war - a.war), [seasons, selectedEra]);
  const eraEntry = eras.find(e => e.era === selectedEra);
  const totalApps = eraSeasons.reduce((a, s) => a + s.games, 0);

  const barData = eraSeasons.slice(0, 20).map(s => ({ name: s.species.replace(/-/g, " "), score: +s.war.toFixed(1) }));
  const usageData = [
    ...eraSeasons.slice(0, 10).map((s, i) => ({ name: s.species.replace(/-/g, " "), value: s.games, color: COLORS[i] })),
    ...(eraSeasons.slice(10).reduce((a, s) => a + s.games, 0) > 0 ? [{ name: "Others", value: eraSeasons.slice(10).reduce((a, s) => a + s.games, 0), color: "#30363d" }] : []),
  ];

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Era Explorer</h1>
      </div>

      <div className="era-pill-list">
        {orderedEras.map(era => (
          <button key={era} className={`era-pill${era === selectedEra ? " active" : ""}`} onClick={() => navigate(`/era/${era}`)}>
            {eraLabel(era)}
          </button>
        ))}
      </div>

      {eraEntry && (
        <div className="stat-grid mb-4">
          <div className="stat-card"><div className="stat-label">Species</div><div className="stat-value">{eraSeasons.length}</div></div>
          <div className="stat-card"><div className="stat-label">Appearances</div><div className="stat-value">{totalApps.toLocaleString()}</div></div>
          <div className="stat-card"><div className="stat-label">Depth</div><div className="stat-value">{eraEntry.depth?.toFixed(0) ?? "—"}</div></div>
        </div>
      )}

      <div className="grid-2 mb-4">
        <div className="chart-wrap">
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={barData} layout="vertical" margin={{ left: 90, right: 8, top: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="2 4" stroke="#21262d" horizontal={false} />
              <XAxis type="number" tick={{ fill: "#484f58", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={{ fill: "#8b949e", fontSize: 11 }} width={90} />
              <Tooltip {...CS} itemStyle={{ color: "#cc0000" }} />
              <Bar dataKey="score" fill="#cc0000" radius={[0, 2, 2, 0]} maxBarSize={16} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="chart-wrap">
          <ResponsiveContainer width="100%" height={320}>
            <PieChart>
              <Pie data={usageData} cx="50%" cy="45%" innerRadius={55} outerRadius={90} dataKey="value" paddingAngle={1}>
                {usageData.map((d, i) => <Cell key={i} fill={d.color} />)}
              </Pie>
              <Tooltip {...CS} />
              <Legend wrapperStyle={{ color: "#8b949e", fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="panel">
        <div className="data-table-wrap" style={{ border: "none" }}>
          <table className="data-table">
            <thead><tr>
              <th style={{ width: 44 }}>#</th>
              <th>Species</th>
              <th style={{ textAlign: "right" }}>Score</th>
              <th style={{ textAlign: "right" }}>Appearances</th>
              <th style={{ textAlign: "right" }}>Mean Rank</th>
              <th style={{ textAlign: "right" }}>Best Rank</th>
            </tr></thead>
            <tbody>
              {eraSeasons.map((s, i) => (
                <tr key={s.species}>
                  <td className="rank-col">{i + 1}</td>
                  <td>
                    <Link to={`/species/${s.species}`} style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none" }}>
                      <PokemonSprite slug={s.species} size={28} />
                      <span className="species-name">{s.species.replace(/-/g, " ")}</span>
                    </Link>
                  </td>
                  <td className="num c-white">{s.war.toFixed(2)}</td>
                  <td className="num c-muted">{s.games}</td>
                  <td className="num c-muted">{s.mean_placement != null ? s.mean_placement.toFixed(1) : "—"}</td>
                  <td className="num c-muted">{s.best_placement != null ? `#${s.best_placement}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
