import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { homeSprite } from "../utils/sprites";
import type { CareerEntry } from "../utils/ranking";

interface Props {
  career: CareerEntry[];
  currentSlug: string;
  colors: Record<string, string>;
}

export function SpectrumBar({ career, currentSlug, colors }: Props) {
  const navigate = useNavigate();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [tooltipX, setTooltipX] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);  // the bar row (for width/padding calc)
  const outerRef = useRef<HTMLDivElement>(null);

  // sorted best→worst (rank 1 on right)
  const ranked = [...career].sort((a, b) => b.rank - a.rank); // worst left, best right
  const currentIdx = ranked.findIndex(c => c.species === currentSlug);
  const n = ranked.length;

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const bar = barRef.current ?? outerRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const x = e.clientX - rect.left;
    // account for 2.5% padding on each side
    const padPx = rect.width * 0.025;
    const inner = rect.width - padPx * 2;
    const frac = Math.max(0, Math.min(1, (x - padPx) / inner));
    setHoveredIdx(Math.min(n - 1, Math.floor(frac * n)));
    setTooltipX(Math.max(22, Math.min(rect.width - 22, x)));
  }, [n]);

  const hovered = hoveredIdx !== null ? ranked[hoveredIdx] : null;
  // TOOLTIP_H: sprite(36) + gap(2) + rank-text(12) + clearance(4)
  const TOOLTIP_H = 54;
  const POKE_H = 12; // how far active slab pokes below

  return (
    <div style={{ marginBottom: 32 }}>
      <div
        ref={outerRef}
        style={{ position: "relative", cursor: "pointer" }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {/* Tooltip area — sits above the bar row */}
        <div style={{ height: TOOLTIP_H, position: "relative", pointerEvents: "none" }}>
          {hovered && (
            <div
              style={{
                position: "absolute",
                bottom: 6,
                left: tooltipX,
                transform: "translateX(-50%)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 2,
              }}
            >
              <img
                src={homeSprite(hovered.species)}
                alt={hovered.species}
                style={{ width: 36, height: 36, objectFit: "contain" }}
                onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }}
              />
              <span style={{ fontSize: 10, fontWeight: 500, color: colors[hovered.species] ?? "var(--text3)", letterSpacing: "0.06em" }}>
                #{hovered.rank}
              </span>
            </div>
          )}
        </div>

        {/* Bar row — slabs sit here, active/hovered poke below */}
        <div
          ref={barRef}
          style={{
            display: "flex",
            width: "100%",
            height: 8,
            cursor: "pointer",
            paddingLeft: "2.5%",
            paddingRight: "2.5%",
            boxSizing: "border-box",
            position: "relative",
            overflow: "visible",
          }}
        >
          {ranked.map((entry, idx) => {
            const color = colors[entry.species] ?? "#a3a3a3";
            const isActive = idx === currentIdx;
            const isHovered = idx === hoveredIdx;
            const highlight = isActive || isHovered;
            return (
              <div
                key={entry.species}
                onClick={() => navigate(`/species/${entry.species}`)}
                style={{
                  flex: 1,
                  height: highlight ? 8 + POKE_H : 8,
                  marginTop: highlight ? 0 : 0,
                  background: highlight ? color : color + "88",
                  transition: "height 0.15s ease, background 0.15s ease",
                  cursor: "pointer",
                  alignSelf: "flex-start",  // grows downward
                }}
              />
            );
          })}
        </div>

        {/* Spacer for the poke-below area */}
        <div style={{ height: POKE_H }} />
      </div>
    </div>
  );
}
