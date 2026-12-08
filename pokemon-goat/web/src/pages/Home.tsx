import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Area, AreaChart,
} from "recharts";
import { homeSprite } from "../utils/sprites";
import type { CareerEntry } from "../utils/ranking";

interface TimelinePoint { year: number; tournaments: number; topSpecies: string[]; }

const MILESTONES = [
  { year: 2013, label: "XY",            color: "#f59e0b" },
  { year: 2016, label: "Sun/Moon",      color: "#f97316" },
  { year: 2019, label: "Sword/Shield",  color: "#8b5cf6" },
  { year: 2022, label: "Scarlet/Violet",color: "#ef4444" },
];

// ── Showcase section ────────────────────────────────────────────────────────

const showdownSprite = (slug: string) =>
  `https://play.pokemonshowdown.com/sprites/ani/${slug}.gif`;

function ShowcaseSection({ entry, reverse }: { entry: CareerEntry; reverse: boolean }) {
  const navigate = useNavigate();
  const name = entry.species.replace(/-/g, " ");

  const stats = [
    { label: "Career score",  value: (entry.career as number).toFixed(1) },
    { label: "Appearances",   value: entry.appearances },
    { label: "Eras active",   value: entry.eras },
    { label: "Top-32 rate",   value: ((entry.top_cut_rate as number ?? 0) * 100).toFixed(1) + "%" },
    { label: "Best finish",   value: `#${entry.best_placement}` },
    { label: "All-time rank", value: `#${entry.rank}` },
  ];

  const image = (
    <div
      className="showcase-image"
      style={{
        flex: "0 0 420px",
        display: "flex", alignItems: "center", justifyContent: "center",
        cursor: "pointer",
        padding: "40px 0",
        background: "var(--surface)",
      }}
      onClick={() => navigate(`/species/${entry.species}`)}
    >
      <img
        src={showdownSprite(entry.species)}
        alt={name}
        style={{ width: 180, height: 180, objectFit: "contain", display: "block", imageRendering: "pixelated" }}
        onError={e => { (e.target as HTMLImageElement).src = homeSprite(entry.species); (e.target as HTMLImageElement).style.imageRendering = "auto"; }}
      />
    </div>
  );

  const content = (
    <div className="showcase-content" style={{ flex: 1, padding: "56px 48px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <div style={{ fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--text3)", marginBottom: 8 }}>
        #{entry.rank} All-time
      </div>
      <h2
        style={{ fontSize: 36, fontWeight: 200, letterSpacing: "-1px", color: "var(--text)", marginBottom: 24, textTransform: "capitalize", cursor: "pointer" }}
        onClick={() => navigate(`/species/${entry.species}`)}
      >
        {name}
      </h2>
      <div className="showcase-stats" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0", background: "var(--line)" }}>
        {stats.map(({ label, value }) => (
          <div key={label} style={{ background: "var(--bg)", padding: "14px 16px" }}>
            <div style={{ fontSize: 10, fontWeight: 500, letterSpacing: "0.07em", textTransform: "uppercase", color: "var(--text3)", marginBottom: 4 }}>{label}</div>
            <div style={{ fontSize: 20, fontWeight: 200, letterSpacing: "-0.5px", color: "var(--text)" }}>{value}</div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="showcase-wrap" style={{ display: "flex", borderTop: "1px solid var(--line)", flexDirection: reverse ? "row-reverse" : "row" }}>
      {image}
      <div className="showcase-divider" style={{ width: 1, background: "var(--line)", flexShrink: 0 }} />
      {content}
    </div>
  );
}

// ── CDF chart ────────────────────────────────────────────────────────────────

// True CDF: x = career score, y = cumulative percentile (0–100)
interface CdfPoint { score: number; percentile: number; species: string; rank: number; }

function CdfChart({ career }: { career: CareerEntry[] }) {
  const navigate = useNavigate();
  const spriteRef   = useRef<HTMLDivElement>(null);
  const hoveredRef  = useRef<CdfPoint | null>(null);
  const frozenRef   = useRef<CdfPoint | null>(null);
  const [hoveredSpecies, setHoveredSpecies] = useState("");
  const frozenState = useRef(false);

  const n = career.length;
  const data: CdfPoint[] = career
    .slice()
    .sort((a, b) => (a.career as number) - (b.career as number))
    .map((c, i) => ({
      score:      +(c.career as number).toFixed(1),
      percentile: +((i / (n - 1)) * 100).toFixed(1),
      species:    c.species,
      rank:       c.rank,
    }));

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (spriteRef.current) {
      spriteRef.current.style.left = `${e.clientX}px`;
      spriteRef.current.style.top  = `${e.clientY}px`;
    }
  }, []);

  const freeze   = useCallback(() => { frozenState.current = true;  }, []);
  const unfreeze = useCallback(() => { frozenState.current = false; }, []);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleHover = useCallback((state: any) => {
    if (frozenState.current) return;
    const pt = state?.activePayload?.[0]?.payload as CdfPoint | undefined;
    if (pt) {
      hoveredRef.current = pt;
      frozenRef.current  = pt;
      setHoveredSpecies(pt.species);
      spriteRef.current?.classList.add("visible");
    } else {
      hoveredRef.current = null;
      setHoveredSpecies("");
      spriteRef.current?.classList.remove("visible");
    }
  }, []);

  const handleLeave = useCallback(() => {
    if (frozenState.current) return;
    hoveredRef.current = null;
    setHoveredSpecies("");
    spriteRef.current?.classList.remove("visible");
  }, []);


  return (
    <div style={{ marginBottom: 0 }}>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 10, fontWeight: 500, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text3)" }}>
          Career score distribution
        </div>
      </div>

      <div
        onMouseMove={onMouseMove}
        onMouseLeave={handleLeave}
        onClick={() => { const pt = hoveredRef.current ?? frozenRef.current; if (pt) navigate(`/species/${pt.species}`); }}
        style={{ cursor: hoveredSpecies ? "pointer" : "default" }}
      >
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart
            data={data}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            onMouseMove={handleHover}
            onMouseLeave={handleLeave}
          >
            <defs>
              <linearGradient id="cdfGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor="#2563eb" stopOpacity={0.08} />
                <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="2 4" stroke="#f2f2f2" vertical={false} />
            <XAxis
              dataKey="score"
              type="number"
              domain={["dataMin", "dataMax"]}
              tick={{ fill: "#a3a3a3", fontSize: 10, fontFamily: "Inter, sans-serif" }}
              axisLine={{ stroke: "#e5e5e5" }}
              tickLine={false}
            />
            <YAxis
              dataKey="percentile"
              domain={[0, 100]}
              tickFormatter={v => `${v}%`}
              tick={{ fill: "#a3a3a3", fontSize: 10, fontFamily: "Inter, sans-serif" }}
              axisLine={false}
              tickLine={false}
              width={36}
            />
            <Tooltip
              position={{ y: 0 }}
              wrapperStyle={{ pointerEvents: "auto" }}
              content={({ active, payload }) => {
                if (!frozenState.current && payload?.length) frozenRef.current = payload[0].payload as CdfPoint;
                const pt = frozenState.current ? frozenRef.current : (payload?.[0]?.payload as CdfPoint | undefined);
                if ((!active && !frozenState.current) || !pt) return null;
                return (
                  <div
                    onMouseEnter={freeze}
                    onMouseLeave={unfreeze}
                    style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, pointerEvents: "auto" }}
                  >
                    <img
                      src={homeSprite(pt.species)}
                      alt={pt.species}
                      style={{ width: 48, height: 48, objectFit: "contain" }}
                      onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                    />
                    <div style={{ fontSize: 10, fontWeight: 500, color: "var(--blue)", fontFamily: "Inter", whiteSpace: "nowrap" }}>
                      {pt.percentile.toFixed(1)}%
                    </div>
                  </div>
                );
              }}
              cursor={{ stroke: "#e5e5e5", strokeWidth: 1 }}
            />
            <Area
              type="monotone"
              dataKey="percentile"
              stroke="#2563eb"
              strokeWidth={1.5}
              fill="url(#cdfGrad)"
              dot={false}
              activeDot={{ fill: "#2563eb", r: 4, strokeWidth: 0 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Floating sprite */}
      <div ref={spriteRef} className="cursor-sprite" aria-hidden="true">
        {hoveredSpecies && (
          <>
            <img
              key={hoveredSpecies}
              src={homeSprite(hoveredSpecies)}
              alt={hoveredSpecies}
              onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }}
            />
            <span className="cursor-sprite-name">{hoveredSpecies.replace(/-/g, " ")}</span>
          </>
        )}
      </div>
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────

interface MomentumEntry { species: string; last_era: string; prev_era: string; last_rank: number; prev_rank: number; rank_delta: number; }
interface Momentum { rising: MomentumEntry[]; falling: MomentumEntry[]; }

export function Home() {
  const navigate = useNavigate();
  const [timelineData, setTimelineData] = useState<TimelinePoint[]>([]);
  const [career, setCareer] = useState<CareerEntry[]>([]);
  const [momentum, setMomentum] = useState<Momentum | null>(null);
  const spriteRef       = useRef<HTMLDivElement>(null);
  const intervalRef     = useRef<ReturnType<typeof setInterval> | null>(null);
  const spriteIndexRef  = useRef(0);
  const hoveredPointRef = useRef<TimelinePoint | null>(null);
  const tlFrozenRef     = useRef<TimelinePoint | null>(null);
  const tlFrozenState   = useRef(false);
  const [hoveredPoint, setHoveredPoint]   = useState<TimelinePoint | null>(null);
  const [spriteSpecies, setSpriteSpecies] = useState("");

  const BASE = import.meta.env.BASE_URL || "/";
  useEffect(() => {
    fetch(`${BASE}data/timeline.json`).then(r => r.json()).then(setTimelineData).catch(console.error);
    fetch(`${BASE}data/career.json`).then(r => r.json()).then(setCareer).catch(console.error);
    fetch(`${BASE}data/momentum.json`).then(r => r.json()).then(setMomentum).catch(console.error);
  }, []);

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (spriteRef.current) {
      spriteRef.current.style.left = `${e.clientX}px`;
      spriteRef.current.style.top  = `${e.clientY}px`;
    }
  }, []);

  useEffect(() => {
    hoveredPointRef.current = hoveredPoint;
    if (intervalRef.current) clearInterval(intervalRef.current);

    if (hoveredPoint) {
      spriteIndexRef.current = 0;
      setSpriteSpecies(hoveredPoint.topSpecies[0] ?? "");
      spriteRef.current?.classList.add("visible");

      intervalRef.current = setInterval(() => {
        const pt = hoveredPointRef.current;
        if (!pt) return;
        spriteIndexRef.current = (spriteIndexRef.current + 1) % pt.topSpecies.length;
        setSpriteSpecies(pt.topSpecies[spriteIndexRef.current]);
      }, 1400);
    } else {
      setSpriteSpecies("");
      spriteRef.current?.classList.remove("visible");
    }

    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [hoveredPoint?.year]);

  const tlFreeze   = useCallback(() => { tlFrozenState.current = true;  }, []);
  const tlUnfreeze = useCallback(() => { tlFrozenState.current = false; }, []);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleChartHover = useCallback((state: any) => {
    if (tlFrozenState.current) return;
    const pt = state?.activePayload?.[0]?.payload as TimelinePoint | undefined ?? null;
    if (pt) tlFrozenRef.current = pt;
    setHoveredPoint(pt);
  }, []);

  const top3 = career.slice().sort((a, b) => (b.career as number) - (a.career as number)).slice(0, 3);
  const totalTournaments = timelineData.reduce((a, d) => a + d.tournaments, 0);

  return (
    <div>
      {/* Hero */}
      <div className="home-hero">
        <h1 className="home-hero-title">
          <span style={{ fontWeight: 900, fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif" }}>VGC</span><span style={{ fontWeight: 100, fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif" }}>view</span>
        </h1>
        <p style={{ fontSize: 13, color: "var(--text2)", fontWeight: 300, marginTop: 10, maxWidth: 560, lineHeight: 1.75 }}>
          A statistical record of every Pokémon ever used in official VGC competition — ranked by career impact across{" "}
          {totalTournaments > 0 ? totalTournaments : "hundreds of"} tournaments from 2010 to 2026.
        </p>
        <div className="hero-scoring-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, auto)", gap: 0, background: "var(--line)", marginTop: 28, width: "fit-content" }}>
          {[
            { label: "Placement score", body: "Every tournament finish earns points via 1/√rank, scaled by tier weight — Worlds counts 3×, Internationals 1.5×, Regionals 1×." },
            { label: "Career score",    body: "The sum of placement scores across a Pokémon's entire competitive history, normalized for field size and era depth." },
            { label: "Prestige",        body: "Placement scores from World and International tournaments only." },
          ].map(({ label, body }) => (
            <div key={label} style={{ background: "var(--bg)", padding: "18px 22px", maxWidth: 220 }}>
              <div style={{ fontSize: 10, fontWeight: 500, letterSpacing: "0.07em", textTransform: "uppercase", color: "var(--blue)", marginBottom: 6 }}>{label}</div>
              <p style={{ fontSize: 12, color: "var(--text2)", lineHeight: 1.7, fontWeight: 300 }}>{body}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Rising / Falling */}
      {momentum && (momentum.rising.length > 0 || momentum.falling.length > 0) && (
        <div style={{ borderTop: "1px solid var(--line)", padding: "40px 0 0" }}>
          <div style={{ fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--text3)", marginBottom: 20 }}>
            Meta momentum
          </div>
          <div className="momentum-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, background: "var(--line)", marginBottom: 48 }}>
            {/* Rising */}
            <div style={{ background: "var(--bg)", padding: "0 0 4px" }}>
              <div style={{ padding: "12px 20px 10px", borderBottom: "1px solid var(--line)", fontSize: 10, fontWeight: 500, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--green)" }}>
                Rising
              </div>
              {momentum.rising.slice(0, 5).map(m => (
                <a
                  key={m.species}
                  href={`/species/${m.species}`}
                  onClick={e => { e.preventDefault(); navigate(`/species/${m.species}`); }}
                  style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 20px", textDecoration: "none", transition: "background 0.1s" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "var(--surface)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "")}
                >
                  <img src={homeSprite(m.species)} alt={m.species} style={{ width: 36, height: 36, objectFit: "contain", flexShrink: 0 }}
                    onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 400, textTransform: "capitalize", color: "var(--text)", marginBottom: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {m.species.replace(/-/g, " ")}
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text3)", fontVariantNumeric: "tabular-nums" }}>#{m.prev_rank} → #{m.last_rank} this era</div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--green)", flexShrink: 0 }}>
                    +{m.rank_delta}
                  </span>
                </a>
              ))}
            </div>

            {/* Falling */}
            <div style={{ background: "var(--bg)", padding: "0 0 4px" }}>
              <div style={{ padding: "12px 20px 10px", borderBottom: "1px solid var(--line)", fontSize: 10, fontWeight: 500, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--red)" }}>
                Falling
              </div>
              {momentum.falling.slice(0, 5).map(m => (
                <a
                  key={m.species}
                  href={`/species/${m.species}`}
                  onClick={e => { e.preventDefault(); navigate(`/species/${m.species}`); }}
                  style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 20px", textDecoration: "none", transition: "background 0.1s" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "var(--surface)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "")}
                >
                  <img src={homeSprite(m.species)} alt={m.species} style={{ width: 36, height: 36, objectFit: "contain", flexShrink: 0 }}
                    onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 400, textTransform: "capitalize", color: "var(--text)", marginBottom: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {m.species.replace(/-/g, " ")}
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text3)", fontVariantNumeric: "tabular-nums" }}>#{m.prev_rank} → #{m.last_rank} this era</div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--red)", flexShrink: 0 }}>
                    {m.rank_delta}
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Top 3 showcases */}
      {top3.length > 0 && (
        <div style={{ borderTop: "1px solid var(--line)", marginTop: 48, marginBottom: 48 }}>
          <div style={{ padding: "24px 0 20px" }}>
            <div style={{ fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--text3)" }}>
              All-time greats
            </div>
          </div>
          {top3.map((entry, i) => (
            <ShowcaseSection key={entry.species} entry={entry} reverse={i % 2 === 1} />
          ))}
        </div>
      )}

      {/* CDF chart */}
      {career.length > 0 && (
        <div style={{ borderTop: "1px solid var(--line)", padding: "40px 0" }}>
          <CdfChart career={career} />
        </div>
      )}

      {/* Timeline chart */}
      <div style={{ borderTop: "1px solid var(--line)", padding: "40px 0" }}>
        <div style={{ fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--text3)", marginBottom: 20 }}>
          Tournaments over time
        </div>
        <div className="home-chart-wrap" onMouseMove={onMouseMove}>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 20, marginBottom: 16 }}>
            {MILESTONES.map(m => (
              <div key={m.year} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, color: "var(--text3)" }}>
                <span style={{ width: 10, borderTop: `1px dashed ${m.color}`, display: "inline-block" }} />
                <span style={{ color: m.color }}>{m.label}</span>
              </div>
            ))}
          </div>

          <ResponsiveContainer width="100%" height={260}>
            <AreaChart
              data={timelineData}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              onMouseMove={handleChartHover}
              onMouseLeave={() => { if (!tlFrozenState.current) setHoveredPoint(null); }}
            >
              <defs>
                <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%"   stopColor="#2563eb" stopOpacity={0.1} />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="2 4" stroke="#f2f2f2" vertical={false} />
              {MILESTONES.map(m => (
                <ReferenceLine key={m.year} x={m.year} stroke={m.color} strokeDasharray="4 3" strokeWidth={1} strokeOpacity={0.6} />
              ))}
              <XAxis
                dataKey="year"
                tick={{ fill: "#a3a3a3", fontSize: 10, fontFamily: "Inter, sans-serif" }}
                axisLine={{ stroke: "#e5e5e5" }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "#a3a3a3", fontSize: 10, fontFamily: "Inter, sans-serif" }}
                axisLine={false} tickLine={false} width={28}
              />
              <Tooltip
                position={{ y: 10 }}
                wrapperStyle={{ pointerEvents: "auto" }}
                content={({ active, payload, label }) => {
                  if (!tlFrozenState.current && payload?.length) tlFrozenRef.current = payload[0].payload as TimelinePoint;
                  const pt   = tlFrozenState.current ? tlFrozenRef.current : (payload?.[0]?.payload as TimelinePoint | undefined);
                  const lbl  = tlFrozenState.current ? tlFrozenRef.current?.year : label;
                  if ((!active && !tlFrozenState.current) || !pt) return null;
                  return (
                    <div
                      onMouseEnter={tlFreeze}
                      onMouseLeave={tlUnfreeze}
                      style={{ background: "#fff", borderTop: "2px solid #2563eb", padding: "10px 14px", fontSize: 12, fontFamily: "Inter", boxShadow: "0 4px 24px rgba(0,0,0,0.08)" }}
                    >
                      <div style={{ fontWeight: 500, marginBottom: 6 }}>{lbl}</div>
                      <div style={{ color: "#2563eb", marginBottom: 10 }}>{pt.tournaments} tournaments</div>
                      <div style={{ display: "flex", gap: 4 }}>
                        {pt.topSpecies.slice(0, 3).map(sp => (
                          <img key={sp} src={homeSprite(sp)} alt={sp} style={{ width: 28, height: 28, objectFit: "contain" }}
                            onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                        ))}
                      </div>
                    </div>
                  );
                }}
                cursor={{ stroke: "#e5e5e5", strokeWidth: 1 }}
              />
              <Area type="monotone" dataKey="tournaments" stroke="#2563eb" strokeWidth={1.5}
                fill="url(#grad)" dot={false} activeDot={{ fill: "#2563eb", r: 4, strokeWidth: 0 }} />
            </AreaChart>
          </ResponsiveContainer>

          {/* Floating sprite for timeline */}
          <div ref={spriteRef} className="cursor-sprite" aria-hidden="true">
            {spriteSpecies && (
              <>
                <img key={spriteSpecies} src={homeSprite(spriteSpecies)} alt={spriteSpecies}
                  onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} />
                <span className="cursor-sprite-name">{spriteSpecies.replace(/-/g, " ")}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
