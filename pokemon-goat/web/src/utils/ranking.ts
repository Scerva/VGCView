export interface CareerEntry {
  species: string;
  career: number;
  peak: number;
  eras: number;
  appearances: number;
  best_placement: number;
  rank: number;
  prestige_score?: number;
  top_cut_rate?: number;
  big_event_score?: number;
  era_dominance?: number;
  consistency?: number;
  best_tournament_id?: string;
  best_tournament_name?: string;
  best_tournament_date?: string;
  best_tournament_tier?: string;
  [key: string]: unknown;
}

export interface TierBreakdown {
  worlds: number;
  international: number;
  regional: number;
  special: number;
}

export interface RankDistribution {
  top8: number;
  top16: number;
  top32: number;
  top64: number;
  rest: number;
}

export interface EraEntry {
  era: string;
  depth?: number;
  top_species: string[];
  n_matches: number;
  n_appearances?: number;
  n_species?: number;
  n_events: number;
}

export interface SeasonEntry {
  species: string;
  era: string;
  games: number;
  raw_wr: number;
  sos: number;
  war: number;
  usage: number;
  beta: number;
  beta_z: number;
  depth: number;
  war_depth: number;
  mean_placement?: number;
  best_placement?: number;
  tier_breakdown?: TierBreakdown;
  rank_distribution?: RankDistribution;
  [key: string]: unknown;
}

/** Re-rank career entries using a different gamma on the already-computed war and depth values.
 *  seasons: the per-era season scores (needed to recompute war_depth with new gamma)
 *  gamma: 0..1 depth-adjustment exponent
 *  minGames: minimum games threshold
 */
export function rerankByGamma(
  seasons: SeasonEntry[],
  gamma: number,
  minGames = 30
): CareerEntry[] {
  const medianDepth = median(seasons.map((s) => s.depth));

  // Recompute war_depth per season entry
  const adjusted = seasons.map((s) => ({
    ...s,
    war_depth_g: s.war * Math.pow(s.depth / (medianDepth || 1), gamma),
  }));

  // Aggregate to career
  const bySpecies = new Map<string, { career: number; peak: number[]; eras: Set<string>; games: number }>();
  for (const s of adjusted) {
    if (s.games < minGames) continue;
    if (!bySpecies.has(s.species)) {
      bySpecies.set(s.species, { career: 0, peak: [], eras: new Set(), games: 0 });
    }
    const acc = bySpecies.get(s.species)!;
    acc.career += s.war_depth_g;
    acc.peak.push(s.war_depth_g);
    acc.eras.add(s.era);
    acc.games += s.games;
  }

  const entries: CareerEntry[] = [];
  for (const [species, acc] of bySpecies.entries()) {
    const top3 = acc.peak.sort((a, b) => b - a).slice(0, 3);
    entries.push({
      species,
      career: acc.career,
      peak: top3.reduce((a, b) => a + b, 0),
      eras: acc.eras.size,
      appearances: acc.games,
      best_placement: 0,
      games: acc.games,
      rank: 0,
    });
  }

  entries.sort((a, b) => b.career - a.career);
  entries.forEach((e, i) => { e.rank = i + 1; });
  return entries;
}

function median(arr: number[]): number {
  if (arr.length === 0) return 1;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}
