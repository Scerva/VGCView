import { useParams, Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { homeSprite } from "../utils/sprites";

interface TournamentMeta {
  id: string;
  name: string;
  location: string;
  date: string | null;
  tier: string;
  era: string;
  players: number;
}

interface StandingRow {
  rank: number;
  player: string;
  country: string;
  team: string[];
}

const TIER_COLORS: Record<string, string> = {
  worlds: "var(--red)",
  international: "var(--yellow)",
  regional: "var(--blue)",
  special: "var(--purple)",
  online: "var(--text3)",
};

const TIER_LABEL: Record<string, string> = {
  worlds: "Worlds",
  international: "International",
  regional: "Regional",
  special: "Special Event",
  online: "Online",
};

function CountryFlag({ code }: { code: string }) {
  if (!code || code.length !== 2) return null;
  const flag = code.toUpperCase().replace(/./g, c =>
    String.fromCodePoint(0x1F1E0 - 65 + c.charCodeAt(0))
  );
  return <span style={{ fontSize: 14 }}>{flag}</span>;
}

export function TournamentPage() {
  const { id } = useParams<{ id: string }>();
  const [meta, setMeta] = useState<TournamentMeta | null>(null);
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);

    const BASE = import.meta.env.BASE_URL || "/";
    Promise.all([
      fetch(`${BASE}data/tournaments.json`).then(r => r.json()),
      fetch(`${BASE}data/tournaments/${id}.json`).then(r => r.json()).catch(() => []),
    ]).then(([allMeta, rows]) => {
      const found = (allMeta as TournamentMeta[]).find(t => t.id === id) ?? null;
      setMeta(found);
      setStandings(rows as StandingRow[]);
      setLoading(false);
    });
  }, [id]);

  if (loading) {
    return (
      <div style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ color: "var(--text3)" }}>Loading…</span>
      </div>
    );
  }

  if (!meta) {
    return (
      <div style={{ padding: "48px 0", textAlign: "center" }}>
        <div style={{ fontSize: 22, fontWeight: 200 }}>Tournament not found</div>
      </div>
    );
  }

  const tierColor = TIER_COLORS[meta.tier] ?? "var(--text3)";
  const year = meta.date ? new Date(meta.date).getFullYear() : null;
  const dateFormatted = meta.date
    ? new Date(meta.date + "T00:00:00").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : null;

  return (
    <div>
      {/* Hero */}
      <div style={{ marginBottom: 32, paddingBottom: 24, borderBottom: "1px solid var(--line)" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.08em", color: tierColor }}>
            {TIER_LABEL[meta.tier] ?? meta.tier}
          </span>
          {year && <span style={{ fontSize: 11, color: "var(--text3)" }}>{year}</span>}
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 200, letterSpacing: "-0.5px", marginBottom: 8 }}>{meta.name}</h1>
        <div style={{ fontSize: 12, color: "var(--text3)", display: "flex", gap: 20 }}>
          {dateFormatted && <span>{dateFormatted}</span>}
          <span>{meta.players.toLocaleString()} players</span>
          <span style={{ textTransform: "uppercase", letterSpacing: "0.04em" }}>{meta.era}</span>
        </div>
      </div>

      {/* Top 3 hero row */}
      {standings.length > 0 && (
        <div className="tournament-top3" style={{ display: "flex", gap: 1, background: "var(--line)", marginBottom: 32 }}>
          {standings.slice(0, 3).map((s, i) => (
            <div key={s.rank} style={{ flex: 1, background: "var(--bg)", padding: "20px 24px" }}>
              <div style={{ fontSize: 10, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.08em", color: ["var(--yellow)", "var(--text3)", "var(--text3)"][i], marginBottom: 10 }}>
                {["Champion", "Runner-Up", "3rd Place"][i]}
              </div>
              <div style={{ fontSize: 18, fontWeight: 200, marginBottom: 4 }}>{s.player}</div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 10 }}>
                {s.team.map(mon => (
                  <Link key={mon} to={`/species/${mon}`}>
                    <img
                      src={homeSprite(mon)}
                      alt={mon}
                      title={mon}
                      style={{ width: 36, height: 36, objectFit: "contain" }}
                      onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }}
                    />
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="panel">
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 44 }}>#</th>
                <th>Player</th>
                <th>Team</th>
              </tr>
            </thead>
            <tbody>
              {standings.map(s => (
                <tr key={s.rank}>
                  <td className="rank-col">{s.rank}</td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <CountryFlag code={s.country} />
                      <span style={{ fontWeight: 400, fontSize: 12 }}>{s.player}</span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 2, alignItems: "center" }}>
                      {s.team.map(mon => (
                        <Link key={mon} to={`/species/${mon}`} title={mon}>
                          <img
                            src={homeSprite(mon)}
                            alt={mon}
                            style={{ width: 28, height: 28, objectFit: "contain" }}
                            onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }}
                          />
                        </Link>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
