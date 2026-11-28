import {
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from "recharts";
import { useMemo } from "react";
import type { SeasonEntry } from "../utils/ranking";

interface Props {
  seasons: SeasonEntry[];
}

export function RawVsAdjusted({ seasons }: Props) {
  const data = useMemo(() => {
    return seasons.map((s) => ({
      species: s.species,
      era: s.era,
      raw_wr: +(s.raw_wr * 100).toFixed(2),
      beta: +s.beta.toFixed(3),
      delta: Math.abs(s.beta - (s.raw_wr - 0.5) * 2),
    }));
  }, [seasons]);

  const maxDelta = Math.max(...data.map((d) => d.delta));

  return (
    <div style={{ padding: "1rem" }}>
      <h1>Raw Win Rate vs Adjusted β</h1>
      <p>
        Each point is one species × era. Species far from the diagonal were moved most by the
        player-skill adjustment. <span style={{ color: "#b91c1c" }}>Red</span> = large adjustment,{" "}
        <span style={{ color: "#1d4ed8" }}>blue</span> = small.
      </p>

      <ResponsiveContainer width="100%" height={400}>
        <ScatterChart>
          <CartesianGrid />
          <XAxis dataKey="raw_wr" name="Naive win rate" unit="%" label={{ value: "Win rate %", position: "insideBottom", offset: -5 }} />
          <YAxis dataKey="beta" name="Adjusted β" label={{ value: "β", angle: -90, position: "insideLeft" }} />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={({ payload }) => {
              if (!payload?.length) return null;
              const d = payload[0].payload;
              return (
                <div style={{ background: "#fff", border: "1px solid #ccc", padding: "0.5rem", fontSize: 12 }}>
                  <strong>{d.species}</strong> ({d.era})<br />
                  Win rate: {d.raw_wr}%<br />
                  β: {d.beta}<br />
                  Δ: {d.delta.toFixed(3)}
                </div>
              );
            }}
          />
          <Scatter data={data} fill="#6d28d9">
            {data.map((entry, i) => (
              <Cell
                key={i}
                fill={`hsl(${220 - Math.round((entry.delta / maxDelta) * 220)}, 70%, 50%)`}
              />
            ))}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>

      <h2>Most-adjusted species</h2>
      <table aria-label="Most adjusted species" style={{ borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={th}>Species</th>
            <th style={th}>Era</th>
            <th style={th}>Win rate %</th>
            <th style={th}>β</th>
            <th style={th}>|Δ|</th>
          </tr>
        </thead>
        <tbody>
          {[...data].sort((a, b) => b.delta - a.delta).slice(0, 20).map((row) => (
            <tr key={`${row.species}-${row.era}`} style={{ borderBottom: "1px solid #ddd" }}>
              <td style={td}>{row.species}</td>
              <td style={td}>{row.era}</td>
              <td style={td}>{row.raw_wr}%</td>
              <td style={td}>{row.beta}</td>
              <td style={td}>{row.delta.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const th: React.CSSProperties = { padding: "0.5rem", textAlign: "left", borderBottom: "2px solid #333" };
const td: React.CSSProperties = { padding: "0.4rem 0.5rem" };
