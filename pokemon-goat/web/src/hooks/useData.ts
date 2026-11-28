import { useEffect, useState } from "react";
import type { CareerEntry, SeasonEntry } from "../utils/ranking";

export interface EraEntry {
  era: string;
  depth: number;
  top_species: string[];
  n_matches: number;
  n_appearances: number;
  n_species: number;
  n_events: number;
}

export interface Meta {
  synthetic: boolean;
  build_date: string;
  data_version: string;
  label: string;
}

export interface AppData {
  career: CareerEntry[];
  seasons: SeasonEntry[];
  eras: EraEntry[];
  meta: Meta;
  loading: boolean;
  error: string | null;
}

// Module-level cache so data is loaded only once
let _cache: Omit<AppData, "loading" | "error"> | null = null;
let _promise: Promise<Omit<AppData, "loading" | "error">> | null = null;

const BASE = import.meta.env.BASE_URL || "/";

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}data/${path}`);
  if (!res.ok) throw new Error(`Failed to fetch ${path}: ${res.status}`);
  return res.json();
}

function loadAll(): Promise<Omit<AppData, "loading" | "error">> {
  if (_cache) return Promise.resolve(_cache);
  if (_promise) return _promise;
  _promise = Promise.all([
    fetchJson<CareerEntry[]>("career.json"),
    fetchJson<SeasonEntry[]>("seasons.json"),
    fetchJson<EraEntry[]>("eras.json"),
    fetchJson<Meta>("meta.json"),
  ]).then(([career, seasons, eras, meta]) => {
    _cache = { career, seasons, eras, meta };
    return _cache;
  });
  return _promise;
}

export function useData(): AppData {
  const [data, setData] = useState<Omit<AppData, "loading" | "error"> | null>(_cache);
  const [loading, setLoading] = useState(!_cache);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (_cache) {
      setData(_cache);
      setLoading(false);
      return;
    }
    loadAll()
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  }, []);

  if (data) {
    return { ...data, loading, error };
  }

  return {
    career: [],
    seasons: [],
    eras: [],
    meta: { synthetic: false, build_date: "", data_version: "", label: "" },
    loading,
    error,
  };
}
