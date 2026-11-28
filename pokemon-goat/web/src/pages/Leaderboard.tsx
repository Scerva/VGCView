import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { CareerEntry, SeasonEntry } from "../utils/ranking";
import { PokemonSprite } from "../components/PokemonSprite";
import { eraLabel } from "../components/EraLabel";

interface Props { career: CareerEntry[]; seasons: SeasonEntry[]; }

type RankMode = "career" | "prestige" | "big_events" | "consistency";
type SortKey = "rank" | "career" | "peak" | "prestige_score" | "appearances" | "eras" | "top_cut_rate" | "big_event_score" | "era_dominance";

function fmt(n: number | undefined, d = 1) { return n == null || isNaN(n) ? "—" : n.toFixed(d); }
function fmtPct(n: number | undefined) { return n == null || isNaN(n) ? "—" : (n * 100).toFixed(1) + "%"; }

const RANK_MODES: { key: RankMode; label: string }[] = [
  { key: "career",      label: "Career"      },
  { key: "prestige",    label: "Prestige"    },
  { key: "big_events",  label: "Big Events"  },
  { key: "consistency", label: "Consistency" },
];

const MODE_KEY: Record<RankMode, keyof CareerEntry> = {
  career: "career", prestige: "prestige_score", big_events: "big_event_score", consistency: "consistency",
};

export function Leaderboard({ career, seasons }: Props) {
  const [search, setSearch]           = useState("");
  const [eraFilter, setEraFilter]     = useState("all");
  const [minApps, setMinApps]         = useState(0);
  const [rankMode, setRankMode]       = useState<RankMode>("career");
  const [sortKey, setSortKey]         = useState<SortKey>("rank");
  const [sortAsc, setSortAsc]         = useState(false);

  const eras = useMemo(() => Array.from(new Set(seasons.map(s => s.era))).sort(), [seasons]);

  const speciesInEra = useMemo(() => {
    if (eraFilter === "all") return null;
    return new Set(seasons.filter(s => s.era === eraFilter).map(s => s.species));
  }, [eraFilter, seasons]);

  const ranked = useMemo(() => {
    const key = MODE_KEY[rankMode];
    return [...career]
      .sort((a, b) => ((b[key] as number) ?? 0) - ((a[key] as number) ?? 0))
      .map((r, i) => ({ ...r, displayRank: i + 1 }));
  }, [career, rankMode]);

  const filtered = useMemo(() => {
    let r = ranked;
    if (search) r = r.filter(x => x.species.includes(search.toLowerCase()));
    if (speciesInEra) r = r.filter(x => speciesInEra.has(x.species));
    if (minApps > 0) r = r.filter(x => (x.appearances ?? 0) >= minApps);
    return r;
  }, [ranked, search, speciesInEra, minApps]);

  const rows = useMemo(() => {
    const mult = sortAsc ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === "rank") return (a.displayRank - b.displayRank) * (sortAsc ? 1 : 1);
      return (((a[sortKey] as number) ?? 0) - ((b[sortKey] as number) ?? 0)) * mult;
    });
  }, [filtered, sortKey, sortAsc]);

  function onSort(k: SortKey) {
    if (sortKey === k) setSortAsc(v => !v);
    else { setSortKey(k); setSortAsc(false); }
  }

  function Th({ k, label, right }: { k: SortKey; label: string; right?: boolean }) {
    const active = sortKey === k;
    return (
      <th
        className={`sortable${active ? " sort-active" : ""}${right ? " text-right" : ""}`}
        onClick={() => onSort(k)}
      >
        {label}{active ? (sortAsc ? " ↑" : " ↓") : ""}
      </th>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Leaderboard</h1>
      </div>

      <div className="controls-bar">
        <div className="control-group" style={{ flex: 1, minWidth: 160 }}>
          <label className="control-label">Search</label>
          <input className="control-input" placeholder="e.g. incineroar" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="control-group">
          <label className="control-label">Era</label>
          <select className="control-input" value={eraFilter} onChange={e => setEraFilter(e.target.value)}>
            <option value="all">All eras</option>
            {eras.map(e => <option key={e} value={e}>{eraLabel(e)}</option>)}
          </select>
        </div>
        <div className="control-group">
          <label className="control-label">Min appearances</label>
          <input className="control-input" type="number" min={0} value={minApps} onChange={e => setMinApps(Number(e.target.value))} style={{ width: 80 }} />
        </div>
        <div className="control-group">
          <label className="control-label">Rank by</label>
          <div className="btn-group">
            {RANK_MODES.map(({ key, label }) => (
              <button key={key} className={`btn${rankMode === key ? " active" : ""}`} onClick={() => setRankMode(key)}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <Th k="rank" label="#" />
              <th style={{ minWidth: 180 }}>Species</th>
              <Th k="career"          label="Career"    right />
              <Th k="peak"            label="Peak"      right />
              <Th k="prestige_score"  label="Prestige"  right />
              <Th k="appearances"     label="Apps"      right />
              <Th k="eras"            label="Eras"      right />
              <Th k="top_cut_rate"    label="Top32%"    right />
              <th className="col-hide-mobile text-right sortable" onClick={() => onSort("big_event_score")}>Big Events{sortKey === "big_event_score" ? (sortAsc ? " ↑" : " ↓") : ""}</th>
              <th className="col-hide-mobile text-right sortable" onClick={() => onSort("era_dominance")}>Dominance{sortKey === "era_dominance" ? (sortAsc ? " ↑" : " ↓") : ""}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.species}>
                <td className="rank-col">{row.displayRank}</td>
                <td>
                  <Link to={`/species/${row.species}`} className="species-cell" style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none" }}>
                    <PokemonSprite slug={row.species} size={32} />
                    <span className="species-name">{row.species.replace(/-/g, " ")}</span>
                  </Link>
                </td>
                <td className="num c-white">{fmt(row.career as number)}</td>
                <td className="num c-muted">{fmt(row.peak as number)}</td>
                <td className="num c-purple">{fmt(row.prestige_score as number)}</td>
                <td className="num c-muted">{row.appearances ?? "—"}</td>
                <td className="num c-muted">{row.eras ?? "—"}</td>
                <td className="num c-green">{fmtPct(row.top_cut_rate as number)}</td>
                <td className="num c-yellow col-hide-mobile">{fmt(row.big_event_score as number)}</td>
                <td className="num c-blue col-hide-mobile">{fmt(row.era_dominance as number)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
