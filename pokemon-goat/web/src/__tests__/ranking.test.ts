import { describe, it, expect } from "vitest";
import { rerankByGamma } from "../utils/ranking";
import type { SeasonEntry } from "../utils/ranking";

function mkSeason(species: string, era: string, war: number, depth: number, games = 100): SeasonEntry {
  return { species, era, games, raw_wr: 0.5, sos: 0, war, usage: 0.1, beta: 0, beta_z: 0, depth, war_depth: war };
}

describe("rerankByGamma", () => {
  it("gamma=0 ignores depth and ranks by raw war", () => {
    const seasons = [
      mkSeason("mon_a", "era1", 10, 2.0),
      mkSeason("mon_b", "era1", 5, 5.0),
    ];
    const result = rerankByGamma(seasons, 0.0);
    expect(result[0].species).toBe("mon_a");
    expect(result[1].species).toBe("mon_b");
  });

  it("gamma=1 boosts species in high-depth eras", () => {
    const seasons = [
      mkSeason("mon_a", "era1", 10, 1.0),   // low depth
      mkSeason("mon_b", "era1", 8, 10.0),   // high depth
    ];
    const result = rerankByGamma(seasons, 1.0);
    // mon_b has lower raw war but higher depth — with gamma=1 it should overtake
    expect(result[0].species).toBe("mon_b");
  });

  it("filters out species below minGames", () => {
    const seasons = [
      mkSeason("mon_a", "era1", 100, 2.0, 5),  // below min
      mkSeason("mon_b", "era1", 50, 2.0, 100),
    ];
    const result = rerankByGamma(seasons, 0.5, 30);
    expect(result.length).toBe(1);
    expect(result[0].species).toBe("mon_b");
  });

  it("rank=1 is the best species", () => {
    const seasons = [
      mkSeason("mon_a", "era1", 10, 2.0),
      mkSeason("mon_b", "era1", 20, 2.0),
      mkSeason("mon_c", "era1", 15, 2.0),
    ];
    const result = rerankByGamma(seasons, 0.5);
    expect(result[0].rank).toBe(1);
    expect(result[0].species).toBe("mon_b");
  });

  it("aggregates multi-era species correctly", () => {
    const seasons = [
      mkSeason("mon_a", "era1", 10, 2.0),
      mkSeason("mon_a", "era2", 5, 2.0),
      mkSeason("mon_b", "era1", 12, 2.0),
    ];
    const result = rerankByGamma(seasons, 0.0);
    const a = result.find((r) => r.species === "mon_a")!;
    expect(a.eras).toBe(2);
    expect(a.games).toBe(200);
    // career = 10 + 5 = 15 > mon_b's 12
    expect(result[0].species).toBe("mon_a");
  });
});
