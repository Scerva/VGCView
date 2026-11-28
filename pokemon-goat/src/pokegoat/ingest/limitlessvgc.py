"""Scraper for limitlessvgc.com — official Play! Pokémon tournament database.

This site tracks every official VGC tournament (Worlds, Internationals,
Regionals, Special Events) going back to 2010. Data available per tournament:
  - Standings: final placing, player name, top-6 Pokémon
  - Teams page: full team details for players who submitted lists
  - Statistics: per-Pokémon usage count and placement-weighted points

No match-level pairings are available from this source, so the Bradley-Terry
model cannot be fit directly. Instead we use placement-weighted scores as the
target signal (see build_placements.py).

Rate limiting: 1 req/sec default; identifies with User-Agent.
"""
from __future__ import annotations

import hashlib
import json
import re
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

BASE = "https://limitlessvgc.com"
_LISTING_RE = re.compile(r'href="/tournaments/(\d+)"')
_TITLE_RE = re.compile(r'<title>\s*(.*?)\s*(?:–|-).*?</title>')
_FORMAT_RE = re.compile(r'(?:data-format|class="format")[^>]*>([^<]+)')
_STANDING_RE = re.compile(
    r'<tr data-rank="(\d+)" data-name="([^"]+)"[^>]*>(.*?)</tr>', re.DOTALL
)
_MON_RE = re.compile(r'alt="([a-z][a-z0-9-]+)"')
_TEAM_SECTION_RE = re.compile(
    r'data-toggle[^>]*data-target="team-(\d+)"[^>]*>\s*(\d+)(?:st|nd|rd|th)\s+([^<]+?)\s*</div>\s*'
    r'<div[^>]*data-name="team-\1"[^>]*>(.*?)(?=<div class="tournament-decklist"|$)',
    re.DOTALL,
)
_PKMN_ID_RE = re.compile(r'data-id="([^"]+)"')
_STAT_ROW_RE = re.compile(r'<tr data-count="(\d+)" data-points="(\d+)">(.*?)</tr>', re.DOTALL)
_ALT_RE = re.compile(r'alt="([^"]+)"')
_META_RE = re.compile(
    r'(\d+)\s+players?.*?(\w[\w\s/&-]+?)\s+format', re.IGNORECASE
)


class LimitlessVGCClient:
    def __init__(
        self,
        raw_dir="data/raw/limitlessvgc",
        manifest="data/manifests/limitlessvgc.jsonl",
        user_agent="pokegoat/0.1 (scerva@berkeley.edu)",
        min_interval=1.0,
    ):
        self.raw_dir = Path(raw_dir)
        self.manifest = Path(manifest)
        self.user_agent = user_agent
        self.min_interval = min_interval
        self._last = 0.0
        self.raw_dir.mkdir(parents=True, exist_ok=True)
        self.manifest.parent.mkdir(parents=True, exist_ok=True)

    def _get(self, path: str, dest: Path, refresh=False) -> str | None:
        url = BASE + path
        if dest.exists() and not refresh:
            return dest.read_text(encoding="utf-8")
        wait = self.min_interval - (time.monotonic() - self._last)
        if wait > 0:
            time.sleep(wait)
        self._last = time.monotonic()
        req = urllib.request.Request(
            url, headers={"User-Agent": self.user_agent, "Accept": "text/html"}
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                body = r.read()
                status = r.status
        except urllib.error.HTTPError as e:
            body = e.read()
            status = e.code
        entry = {
            "url": url,
            "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "status": status,
            "sha256": hashlib.sha256(body).hexdigest(),
            "bytes": len(body),
            "path": str(dest),
        }
        with self.manifest.open("a") as fh:
            fh.write(json.dumps(entry) + "\n")
        if status != 200:
            return None
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(body)
        return body.decode("utf-8", errors="replace")

    def list_tournament_ids(self, max_pages=20) -> list[dict]:
        """Scrape all pages of /tournaments and return list of {id, name}."""
        results = []
        seen = set()
        for page in range(1, max_pages + 1):
            dest = self.raw_dir / "listings" / f"page{page:03d}.html"
            html = self._get(f"/tournaments?page={page}", dest, refresh=True)
            if not html:
                break
            ids = _LISTING_RE.findall(html)
            if not ids:
                break
            new = 0
            for tid in ids:
                if tid not in seen and tid != "upcoming":
                    seen.add(tid)
                    # Extract name from surrounding context
                    m = re.search(
                        rf'href="/tournaments/{tid}"[^>]*>\s*([^<]+)', html
                    )
                    name = m.group(1).strip() if m else tid
                    results.append({"id": tid, "name": name})
                    new += 1
            if new == 0:
                break
        return results

    def fetch_tournament(self, tid: str) -> dict:
        """Fetch standings, teams, and statistics for one tournament."""
        base = self.raw_dir / "tournaments" / tid
        standings_html = self._get(f"/tournaments/{tid}", base / "standings.html")
        teams_html = self._get(f"/tournaments/{tid}/teams", base / "teams.html")
        stats_html = self._get(f"/tournaments/{tid}/statistics", base / "statistics.html")
        return {
            "standings": standings_html,
            "teams": teams_html,
            "statistics": stats_html,
        }


def parse_standings(html: str) -> list[dict]:
    """Parse final standings: [{rank, player, team_6}]."""
    rows = _STANDING_RE.findall(html)
    out = []
    for rank, name, content in rows:
        # pokemon come from alt tags on flag img first, then mon imgs
        alts = _ALT_RE.findall(content)
        # skip country codes (2-3 uppercase chars) and known non-mon strings
        mons = [a for a in alts if re.match(r'^[a-z][a-z0-9-]+$', a) and len(a) > 2]
        out.append({"rank": int(rank), "player": name.strip(), "team_preview": mons[:6]})
    return out


def parse_teams(html: str) -> dict[int, list[str]]:
    """Parse full team lists: {placing -> [mon1..mon6]}."""
    sections = _TEAM_SECTION_RE.findall(html)
    out = {}
    for _idx, placing, _player, content in sections:
        mons = _PKMN_ID_RE.findall(content)
        if mons:
            out[int(placing)] = mons[:6]
    return out


def parse_statistics(html: str) -> list[dict]:
    """Parse per-species usage and placement-points."""
    rows = _STAT_ROW_RE.findall(html)
    out = []
    for count, pts, content in rows:
        m = _ALT_RE.search(content)
        if m:
            out.append({"species": m.group(1), "count": int(count), "points": int(pts)})
    return out


def parse_tournament_meta(html: str) -> dict:
    """Extract tournament name, format, player count from standings page."""
    title = _TITLE_RE.search(html)
    name = title.group(1).strip() if title else "unknown"
    # Format appears as a link near the player count: href="/pokemon/?time=all&format=m-c">Regulation Set M-C</a>
    fmt_m = re.search(r'href="/pokemon/\?[^"]*format=([^"&]+)"[^>]*>([^<]+)<', html)
    if fmt_m:
        fmt_id = fmt_m.group(1).strip()   # e.g. "m-c"
        fmt_name = fmt_m.group(2).strip() # e.g. "Regulation Set M-C"
    else:
        fmt_id = "unknown"
        fmt_name = "unknown"
    players_m = re.search(r'(\d{2,5})\s*\n?\s*Players', html)
    players = int(players_m.group(1)) if players_m else 0
    # Infer tier from name
    name_lower = name.lower()
    if "world" in name_lower:
        tier = "worlds"
    elif any(x in name_lower for x in ["naic", "euic", "laic", "international"]):
        tier = "international"
    elif "special" in name_lower:
        tier = "special"
    elif "regional" in name_lower:
        tier = "regional"
    else:
        tier = "online"
    return {"name": name, "format": fmt_id, "format_name": fmt_name, "players": players, "tier": tier}
