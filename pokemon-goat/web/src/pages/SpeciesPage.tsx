import { useParams, Link, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, Sector,
} from "recharts";
import type { SeasonEntry, CareerEntry } from "../utils/ranking";
import { homeSprite } from "../utils/sprites";
import { eraLabel, ERA_ORDER } from "../components/EraLabel";
import { SpectrumBar } from "../components/SpectrumBar";

interface Props { seasons: SeasonEntry[]; career: CareerEntry[]; }

let _colorsCache: Record<string, string> | null = null;

function useSpeciesColors(): Record<string, string> {
  const [colors, setColors] = useState<Record<string, string>>(_colorsCache ?? {});
  useEffect(() => {
    if (_colorsCache) return;
    fetch("/data/species_colors.json").then(r => r.json()).then((d: Record<string, string>) => {
      _colorsCache = d;
      setColors(d);
    }).catch(() => {});
  }, []);
  return colors;
}

function RankNav({ entry, direction, side, colors }: { entry: CareerEntry; direction: "prev" | "next"; side: "left" | "right"; colors: Record<string, string> }) {
  const [hovered, setHovered] = useState(false);
  const navigate = useNavigate();
  const accentColor = colors[entry.species] ?? "var(--text3)";

  // arrows point outward (left side → ←, right side → →)
  const chevron = side === "left"
    ? "M10 3L5 8l5 5"   // ←
    : "M6 3l5 5-5 5";   // →

  return (
    <button
      className="rank-nav-btn"
      onClick={() => navigate(`/species/${entry.species}`)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: "fixed",
        top: "50%",
        [side]: 0,
        transform: "translateY(-50%)",
        background: "none",
        border: "none",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 8,
        padding: "16px 12px",
        zIndex: 40,
        opacity: hovered ? 1 : 0.35,
        transition: "opacity 0.22s ease",
      }}
      title={`#${entry.rank} ${entry.species}`}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none"
        style={{ color: hovered ? accentColor : "var(--text3)", transition: "color 0.22s ease" }}>
        <path d={chevron} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
        <img
          src={homeSprite(entry.species)}
          alt={entry.species}
          style={{
            width: 48, height: 48, objectFit: "contain",
            filter: hovered ? "none" : "grayscale(1)",
            transition: "filter 0.22s ease",
          }}
          onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }}
        />
        <span style={{
          fontSize: 10, fontWeight: 500, letterSpacing: "0.06em",
          color: hovered ? accentColor : "var(--text3)",
          transition: "color 0.22s ease",
        }}>
          #{entry.rank}
        </span>
      </div>
    </button>
  );
}

function InfoTip({ text }: { text: string }) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  return (
    <span
      ref={ref}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      style={{ position: "relative", display: "inline-flex", alignItems: "center", marginLeft: 4, cursor: "default", verticalAlign: "middle" }}
    >
      <svg width="10" height="10" viewBox="0 0 12 12" fill="none" style={{ color: "var(--text3)", opacity: 0.6, display: "block" }}>
        <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2"/>
        <text x="6" y="9" textAnchor="middle" fontSize="7" fill="currentColor" fontFamily="Inter,sans-serif" fontWeight="500">?</text>
      </svg>
      {visible && (
        <span style={{
          position: "absolute", bottom: "calc(100% + 8px)", left: "50%",
          transform: "translateX(-50%)",
          background: "var(--bg)",
          border: "1px solid var(--line2)",
          color: "var(--text2)",
          fontSize: 11, fontWeight: 300, lineHeight: 1.7,
          padding: "10px 14px",
          width: 240,
          textTransform: "none", letterSpacing: "normal",
          pointerEvents: "none", zIndex: 100,
          boxShadow: "0 4px 20px rgba(0,0,0,0.07)",
        }}>
          {text}
        </span>
      )}
    </span>
  );
}

// ── Data hooks ──────────────────────────────────────────────────────────────

interface TeammateEntry { species: string; count: number; pct: number; }
interface H2HEntry { opp: string; wins: number; total: number; win_rate: number; }

let _teammatesCache: Record<string, TeammateEntry[]> | null = null;
let _h2hCache: Record<string, H2HEntry[]> | null = null;

function useTeammates(slug: string): TeammateEntry[] {
  const [data, setData] = useState<TeammateEntry[]>([]);
  useEffect(() => {
    if (_teammatesCache) { setData(_teammatesCache[slug] ?? []); return; }
    fetch("/data/teammates.json").then(r => r.json()).then((d: Record<string, TeammateEntry[]>) => {
      _teammatesCache = d;
      setData(d[slug] ?? []);
    }).catch(() => {});
  }, [slug]);
  return data;
}

function useH2H(slug: string): H2HEntry[] {
  const [data, setData] = useState<H2HEntry[]>([]);
  useEffect(() => {
    if (_h2hCache) { setData(_h2hCache[slug] ?? []); return; }
    fetch("/data/h2h.json").then(r => r.json()).then((d: Record<string, H2HEntry[]>) => {
      _h2hCache = d;
      setData(d[slug] ?? []);
    }).catch(() => {});
  }, [slug]);
  return data;
}


let _speciesGenCache: Record<string, number> | null = null;

function useIntroYear(slug: string): number | null {
  const [year, setYear] = useState<number | null>(null);
  useEffect(() => {
    if (_speciesGenCache) {
      setYear(_speciesGenCache[slug] ?? null);
      return;
    }
    fetch("/data/species_gen.json").then(r => r.json()).then((d: Record<string, number>) => {
      _speciesGenCache = d;
      setYear(d[slug] ?? null);
    }).catch(() => {});
  }, [slug]);
  return year;
}

const CHART_STYLE = {
  contentStyle: { background: "#1c2128", border: "1px solid #30363d", borderRadius: 2, fontSize: 12 },
  labelStyle: { color: "#e6edf3" },
};

export function SpeciesPage({ seasons, career }: Props) {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const name = slug ?? "";
  const colors = useSpeciesColors();

  const data = seasons.filter(s => s.species === name);
  const car = career.find(c => c.species === name);
  const introYear = useIntroYear(name);
  const teammates = useTeammates(name);
  const h2h = useH2H(name);

  // Swipe to navigate
  const touchStartX = useRef<number | null>(null);
  const ranked = [...career].sort((a, b) => a.rank - b.rank);
  const idx = ranked.findIndex(c => c.species === name);
  const prevEntry = idx > 0 ? ranked[idx - 1] : null;      // better rank
  const nextEntry = idx < ranked.length - 1 ? ranked[idx + 1] : null; // worse rank

  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => { touchStartX.current = e.touches[0].clientX; };
    const onTouchEnd = (e: TouchEvent) => {
      if (touchStartX.current === null) return;
      const dx = e.changedTouches[0].clientX - touchStartX.current;
      touchStartX.current = null;
      if (Math.abs(dx) < 40) return;
      // swipe right → better rank (prevEntry), swipe left → worse rank (nextEntry)
      if (dx > 0 && prevEntry) navigate(`/species/${prevEntry.species}`);
      if (dx < 0 && nextEntry) navigate(`/species/${nextEntry.species}`);
    };
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchend", onTouchEnd);
    };
  }, [prevEntry, nextEntry, navigate]);

  if (!data.length) return (
    <div style={{ padding: "48px 0", textAlign: "center" }}>
      <img
        src={`https://play.pokemonshowdown.com/sprites/ani/${name}.gif`}
        alt={name}
        style={{ width: 100, height: 100, objectFit: "contain", imageRendering: "pixelated", marginBottom: 16 }}
        onError={e => { (e.target as HTMLImageElement).src = `https://r2.limitlesstcg.net/sprites/home-sv/${name}.png`; }}
      />
      <div style={{ fontSize: 22, fontWeight: 200, letterSpacing: "-0.5px", textTransform: "capitalize", marginBottom: 8 }}>{name.replace(/-/g, " ")}</div>
      <div style={{ fontSize: 12, color: "var(--text3)", fontWeight: 300 }}>No tournament data found for this species.</div>
    </div>
  );

  const sorted = [...data].sort((a, b) => {
    const ai = ERA_ORDER.indexOf(a.era), bi = ERA_ORDER.indexOf(b.era);
    if (ai === -1 && bi === -1) return a.era.localeCompare(b.era);
    return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
  });

  const barData = sorted.map(s => ({ era: eraLabel(s.era), score: +s.war.toFixed(1) }));

  // Rank distribution (cumulative → exclusive)
  const rd = data.reduce((a, s) => {
    if (s.rank_distribution) {
      a.top8 += s.rank_distribution.top8;
      a.top16 += s.rank_distribution.top16;
      a.top32 += s.rank_distribution.top32;
      a.top64 += s.rank_distribution.top64;
      a.rest += s.rank_distribution.rest;
    }
    return a;
  }, { top8: 0, top16: 0, top32: 0, top64: 0, rest: 0 });

  const rdData = [
    { name: "Top 8",  value: rd.top8,              color: "#cc0000" },
    { name: "Top 16", value: rd.top16 - rd.top8,    color: "#d29922" },
    { name: "Top 32", value: rd.top32 - rd.top16,   color: "#3fb950" },
    { name: "Top 64", value: rd.top64 - rd.top32,   color: "#58a6ff" },
    { name: "Rest",   value: rd.rest,               color: "#30363d" },
  ].filter(d => d.value > 0);

  const tb = data.reduce((a, s) => {
    if (s.tier_breakdown) {
      a.worlds       += s.tier_breakdown.worlds;
      a.international += s.tier_breakdown.international;
      a.regional     += s.tier_breakdown.regional;
      a.special      += s.tier_breakdown.special;
    }
    return a;
  }, { worlds: 0, international: 0, regional: 0, special: 0 });

  const tbData = [
    { name: "Worlds",        value: tb.worlds,        color: "#cc0000" },
    { name: "International", value: tb.international, color: "#d29922" },
    { name: "Regional",      value: tb.regional,      color: "#58a6ff" },
    { name: "Special",       value: tb.special,       color: "#bc8cff" },
  ].filter(d => d.value > 0);

  return (
    <div>
      {/* left = worse rank (higher number), right = better rank (lower number) */}
      {nextEntry && <RankNav entry={nextEntry} direction="next" side="left" colors={colors} />}
      {prevEntry && <RankNav entry={prevEntry} direction="prev" side="right" colors={colors} />}

      {/* Spectrum — bleeds to full viewport width */}
      <div style={{ margin: "0 -32px 8px", overflow: "visible" }}>
        <SpectrumBar career={career} currentSlug={name} colors={colors} />
      </div>

      {/* Hero */}
      <div className="species-hero">
        <img
          src={`https://play.pokemonshowdown.com/sprites/ani/${name}.gif`}
          alt={name}
          style={{ width: 120, height: 120, objectFit: "contain", imageRendering: "pixelated" }}
          onError={e => {
            const img = e.target as HTMLImageElement;
            img.style.imageRendering = "auto";
            img.src = homeSprite(name);
          }}
        />
        <div>
          <h1 className="species-hero-name">{name.replace(/-/g, " ")}</h1>
          {car && <div className="species-hero-meta"><span className="c-yellow">#{car.rank} all-time</span></div>}
        </div>
      </div>

      {/* Stat cards */}
      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">Career Rank</div>
          <div className="stat-value">{car ? `#${car.rank}` : "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            Career Score
            <InfoTip text="Each tournament appearance earns a placement score based on finishing rank and field size. Those scores are then weighted by the competitive depth of that era — how evenly spread usage was across the meta — so dominating a diverse field counts more than winning an era where everyone ran the same team. Career Score is the sum of these depth-adjusted scores across every era the Pokémon competed in." />
          </div>
          <div className="stat-value">{car ? car.career.toFixed(1) : "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            Prestige
            <InfoTip text="A variant of Career Score that amplifies performance at the most prestigious stages. Worlds appearances count 3× and International Championships count 1.5×, while Regionals and Special Events stay at 1×. A high Prestige score relative to Career Score signals a Pokémon that rises to the moment on the biggest stages rather than padding stats at smaller events." />
          </div>
          <div className="stat-value c-purple">{car ? (car.prestige_score as number ?? 0).toFixed(1) : "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Peak Score<InfoTip text="The sum of this Pokémon's three highest single-era scores. While Career Score rewards longevity, Peak Score captures ceiling — how dominant a Pokémon was during its best three competitive seasons. A wide gap between Peak and Career Score usually means the Pokémon had a brief but intense window of dominance before falling out of the meta." /></div>
          <div className="stat-value">{car ? car.peak.toFixed(1) : "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Introduced</div>
          <div className="stat-value" style={{ fontSize: 18 }}>
            {introYear ?? "—"}
            <span style={{ fontSize: 11, fontWeight: 400, color: "var(--text3)", marginLeft: 8 }}>
              ({car?.eras ?? data.length} era{(car?.eras ?? data.length) !== 1 ? "s" : ""})
            </span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Appearances</div>
          <div className="stat-value">{car?.appearances ?? "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Top-32 Rate</div>
          <div className="stat-value c-green">{car ? ((car.top_cut_rate as number ?? 0) * 100).toFixed(1) + "%" : "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Best Appearance</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <div className="stat-value c-red">
              #{(car?.best_tournament_rank as number) ?? car?.best_placement ?? "—"}
            </div>
            {car?.best_tournament_id && (
              <Link
                to={`/tournament/${car.best_tournament_id}`}
                style={{ fontSize: 10, fontWeight: 400, color: "var(--text3)", borderBottom: "1px solid var(--line2)", paddingBottom: 1, transition: "color 0.12s" }}
                onMouseEnter={e => (e.currentTarget.style.color = "var(--blue)")}
                onMouseLeave={e => (e.currentTarget.style.color = "var(--text3)")}
              >
                {car.best_tournament_name as string}
                {car.best_tournament_date && (() => {
                  const yr = new Date((car.best_tournament_date as string) + "T00:00:00").getFullYear();
                  return !(car.best_tournament_name as string).includes(String(yr))
                    ? <span style={{ marginLeft: 4 }}>{yr}</span>
                    : null;
                })()}
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Era bar chart */}
      <div className="chart-wrap mb-4" style={{ cursor: "pointer" }}>
        <p className="chart-title">Score by Era</p>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={barData} margin={{ top: 4, right: 8, bottom: 56, left: 0 }}>
            <CartesianGrid strokeDasharray="2 4" stroke="#21262d" vertical={false} />
            <XAxis dataKey="era" tick={{ fill: "#484f58", fontSize: 11 }} angle={-45} textAnchor="end" interval={0} />
            <YAxis tick={{ fill: "#484f58", fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip {...CHART_STYLE} itemStyle={{ color: "#cc0000" }} cursor={false} />
            <Bar dataKey="score" fill="#cc0000" radius={[2, 2, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Donut charts */}
      <div className="grid-2 mb-4">
        {rdData.length > 0 && (
          <div className="chart-wrap" style={{ cursor: "pointer" }}>
            <p className="chart-title">Rank Distribution</p>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={rdData} cx="50%" cy="50%" innerRadius={48} outerRadius={72} dataKey="value" paddingAngle={2} activeShape={(props: object) => <Sector {...(props as Parameters<typeof Sector>[0])} />}>
                  {rdData.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Pie>
                <Tooltip {...CHART_STYLE} />
                <Legend wrapperStyle={{ color: "#8b949e", fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
        {tbData.length > 0 && (
          <div className="chart-wrap" style={{ cursor: "pointer" }}>
            <p className="chart-title">Tournament Tier Breakdown</p>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={tbData} cx="50%" cy="50%" innerRadius={48} outerRadius={72} dataKey="value" paddingAngle={2} activeShape={(props: object) => <Sector {...(props as Parameters<typeof Sector>[0])} />}>
                  {tbData.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Pie>
                <Tooltip {...CHART_STYLE} />
                <Legend wrapperStyle={{ color: "#8b949e", fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Teammates */}
      {teammates.length > 0 && (
        <div className="panel">
          <div className="panel-header"><h2 className="panel-title">Common Teammates</h2></div>
          <div style={{ display: "flex", gap: 0, background: "var(--line)", flexWrap: "wrap" }}>
            {teammates.slice(0, 8).map(tm => (
              <a
                key={tm.species}
                href={`/species/${tm.species}`}
                onClick={e => { e.preventDefault(); navigate(`/species/${tm.species}`); }}
                style={{
                  display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
                  padding: "14px 16px", background: "var(--bg)", textDecoration: "none",
                  flex: "1 0 80px", transition: "background 0.1s",
                }}
                onMouseEnter={e => (e.currentTarget.style.background = "var(--surface)")}
                onMouseLeave={e => (e.currentTarget.style.background = "var(--bg)")}
              >
                <img
                  src={`https://r2.limitlesstcg.net/sprites/home-sv/${tm.species}.png`}
                  alt={tm.species}
                  style={{ width: 44, height: 44, objectFit: "contain" }}
                  onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }}
                />
                <span style={{ fontSize: 10, fontWeight: 400, textTransform: "capitalize", color: "var(--text2)", textAlign: "center" }}>
                  {tm.species.replace(/-/g, " ")}
                </span>
                <span style={{ fontSize: 10, fontWeight: 500, color: "var(--text3)" }}>{tm.pct}%</span>
              </a>
            ))}
          </div>
        </div>
      )}


      {/* Head-to-Head */}
      {h2h.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Head-to-Head</h2>
            <span style={{ fontSize: 10, color: "var(--text3)", fontWeight: 300, marginLeft: "auto" }}>
              actual match win rate · SV era · {h2h.reduce((s, e) => s + e.total, 0).toLocaleString()} matches
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 0, background: "var(--line)" }}>
            {h2h.slice(0, 10).map(entry => {
              const pct = Math.round(entry.win_rate * 100);
              const favor = pct > 50;
              const barColor = colors[name] ?? "var(--blue)";
              return (
                <div
                  key={entry.opp}
                  style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", background: "var(--bg)", cursor: "pointer" }}
                  onClick={() => navigate(`/species/${entry.opp}`)}
                  onMouseEnter={e => (e.currentTarget.style.background = "var(--surface)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "var(--bg)")}
                >
                  <img src={`https://r2.limitlesstcg.net/sprites/home-sv/${entry.opp}.png`} alt={entry.opp}
                    style={{ width: 32, height: 32, objectFit: "contain", flexShrink: 0 }}
                    onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} />
                  <span style={{ fontSize: 12, fontWeight: 400, textTransform: "capitalize", color: "var(--text)", width: 150, flexShrink: 0 }}>
                    {entry.opp.replace(/-/g, " ")}
                  </span>
                  <div style={{ flex: 1, height: 4, background: "var(--line2)", position: "relative" }}>
                    <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: `${pct}%`, background: favor ? barColor : "var(--text3)" }} />
                    <div style={{ position: "absolute", left: "50%", top: "50%", width: 1, height: 8, background: "var(--line2)", transform: "translate(-50%,-50%)" }} />
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 500, color: favor ? barColor : "var(--text3)", width: 36, textAlign: "right", flexShrink: 0 }}>
                    {pct}%
                  </span>
                  <span style={{ fontSize: 10, color: "var(--text3)", width: 56, textAlign: "right", flexShrink: 0 }}>
                    {entry.total.toLocaleString()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Per-era table */}
      <div className="panel">
        <div className="panel-header"><h2 className="panel-title">Per-Era Breakdown</h2></div>
        <div className="data-table-wrap" style={{ border: "none" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Era</th>
                <th style={{ textAlign: "right" }}>Appearances</th>
                <th style={{ textAlign: "right" }}>Score</th>
                <th style={{ textAlign: "right" }}>Mean Rank</th>
                <th style={{ textAlign: "right" }}>Best Rank</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map(s => (
                <tr key={s.era}>
                  <td className="c-red" style={{ fontWeight: 500 }}>{eraLabel(s.era)}</td>
                  <td className="num c-muted">{s.games}</td>
                  <td className="num c-white">{s.war.toFixed(2)}</td>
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
