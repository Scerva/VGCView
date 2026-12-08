import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { homeSprite } from "../utils/sprites";

interface Props { species: string[]; }

export function SearchBar({ species }: Props) {
  const [query, setQuery]           = useState("");
  const [open, setOpen]             = useState(false);
  const [cursor, setCursor]         = useState(-1);
  const [allSpecies, setAllSpecies] = useState<string[]>([]);
  const [expanded, setExpanded]     = useState(false);
  const expandTimer                 = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigate                    = useNavigate();
  const inputRef                    = useRef<HTMLInputElement>(null);
  const wrapRef                     = useRef<HTMLDivElement>(null);

  const BASE = import.meta.env.BASE_URL || "/";
  useEffect(() => {
    fetch(`${BASE}data/all_species.json`).then(r => r.json()).then(setAllSpecies).catch(() => {});
  }, []);

  const hasData = new Set(species);

  const q = query.toLowerCase().replace(/\s+/g, "-");
  const allMatches = q.length > 0
    ? allSpecies
        .filter(s => s.includes(q))
        .sort((a, b) => {
          const aExact = a === q, bExact = b === q;
          if (aExact !== bExact) return aExact ? -1 : 1;
          const aStart = a.startsWith(q), bStart = b.startsWith(q);
          if (aStart !== bStart) return aStart ? -1 : 1;
          const aData = hasData.has(a), bData = hasData.has(b);
          if (aData !== bData) return aData ? -1 : 1;
          return a.localeCompare(b);
        })
    : [];
  const matches = expanded ? allMatches : allMatches.slice(0, 10);

  const go = useCallback((slug: string) => {
    navigate(`/species/${slug}`);
    setQuery("");
    setOpen(false);
    setCursor(-1);
    inputRef.current?.blur();
  }, [navigate]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setCursor(c => Math.min(c + 1, matches.length - 1)); }
    if (e.key === "ArrowUp")   { e.preventDefault(); setCursor(c => Math.max(c - 1, -1)); }
    if (e.key === "Enter")     { if (cursor >= 0 && matches[cursor]) go(matches[cursor]); else if (matches[0]) go(matches[0]); }
    if (e.key === "Escape")    { setOpen(false); inputRef.current?.blur(); }
  };

  // Global keydown: start typing anywhere to activate
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isEditable = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
      if (isEditable) return;
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
      inputRef.current?.focus();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => { setCursor(-1); }, [query]);

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <div style={{
        display: "flex", alignItems: "center", gap: 8,
        borderBottom: `1px solid ${open || query ? "var(--text3)" : "var(--line2)"}`,
        padding: "4px 0", transition: "border-color 0.12s", width: 200,
      }}>
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, color: "var(--text3)" }}>
          <circle cx="6.5" cy="6.5" r="5.5" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        <input
          ref={inputRef}
          value={query}
          onChange={e => {
            setQuery(e.target.value);
            setOpen(true);
            setExpanded(false);
            if (expandTimer.current) clearTimeout(expandTimer.current);
            expandTimer.current = setTimeout(() => setExpanded(true), 750);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search Pokémon…"
          style={{ background: "none", border: "none", outline: "none", fontSize: 12, fontFamily: "Inter, sans-serif", fontWeight: 300, color: "var(--text)", width: "100%" }}
          spellCheck={false}
          autoComplete="off"
        />
        {query && (
          <button onClick={() => { setQuery(""); setOpen(false); setExpanded(false); if (expandTimer.current) clearTimeout(expandTimer.current); inputRef.current?.focus(); }}
            style={{ background: "none", border: "none", padding: 0, color: "var(--text3)", lineHeight: 1, fontSize: 14, cursor: "pointer" }}>×</button>
        )}
      </div>

      {open && matches.length > 0 && (
        <div style={{
          position: "absolute", top: "calc(100% + 8px)", right: 0,
          width: 268, background: "#fff",
          boxShadow: "0 8px 32px rgba(0,0,0,0.1), 0 1px 4px rgba(0,0,0,0.06)",
          zIndex: 200, overflowY: "auto", maxHeight: 420,
        }}>
          {matches.map((slug, i) => {
            const hasStats = hasData.has(slug);
            return (
              <div
                key={slug}
                onMouseEnter={() => setCursor(i)}
                onMouseDown={e => { e.preventDefault(); go(slug); }}
                style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "7px 12px",
                  background: cursor === i ? "var(--surface)" : "#fff",
                  cursor: "pointer",
                  borderBottom: i < matches.length - 1 ? "1px solid var(--line)" : "none",
                  transition: "background 0.08s",
                }}
              >
                <img
                  src={homeSprite(slug)}
                  alt={slug}
                  style={{ width: 28, height: 28, objectFit: "contain", flexShrink: 0, opacity: hasStats ? 1 : 0.35 }}
                  onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }}
                />
                <span style={{ fontSize: 12, fontWeight: 400, textTransform: "capitalize", color: hasStats ? "var(--text)" : "var(--text3)", flex: 1 }}>
                  {slug.replace(/-/g, " ")}
                </span>
                {!hasStats && (
                  <span style={{ fontSize: 9, fontWeight: 500, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text3)", background: "var(--surface2)", padding: "2px 5px" }}>
                    no data
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
