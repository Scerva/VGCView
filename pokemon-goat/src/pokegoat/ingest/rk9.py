"""Scraper for rk9.gg — official pairings for Play! Pokémon tournaments.

RK9 is the tournament management software used by Play! Pokémon for all
official events (Regionals, Internationals, Worlds). It provides round-by-round
pairings with winner/loser for every match.

Data structure:
  - Tournaments have 1+ pods (P0 = top cut, P1+ = swiss age/region divisions)
  - Each pod has multiple rounds
  - Round pairings load lazily via HTMX: GET /pairings/{rk9_id}?pod={n}&rnd={n}
  - Player names: full name when player opted-in, else "First L. [CC]"

Name matching strategy (joining rk9 pairings to limitlessvgc teams):
  1. Exact full-name match (normalized) — covers opted-in players
  2. First name + last initial + country — covers most others
  3. Unmatched players are dropped and counted in coverage report
"""
from __future__ import annotations

import hashlib
import json
import re
import time
import unicodedata
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

BASE = "https://www.rk9.gg"

_CELL_RE = re.compile(
    r'<div[^>]+id="cell-(\d+)-(\d+)-(\d+)-([12])"[^>]*class="[^"]*player\s+player([12])\s*(winner|loser)?[^"]*"[^>]*>'
    r'.*?<span class="name">(.*?)</span>',
    re.DOTALL,
)
_NAME_CLEAN = re.compile(r'\s+')
_POD_ROUND_RE = re.compile(r'id="(P\d+R\d+)-tab"')
_POD_RE = re.compile(r'<li[^>]*>\s*<a[^>]*href="#(P\d+)"[^>]*>')


def _norm_name(s: str) -> str:
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return _NAME_CLEAN.sub(" ", s).strip().lower()


def _extract_player(raw: str) -> dict:
    """Parse 'First Last [CC]' or 'First L. [CC]' from a cell name span."""
    raw = re.sub(r"<[^>]+>", " ", raw)
    raw = _NAME_CLEAN.sub(" ", raw).strip()
    m = re.match(r"(.+?)\s*\[(\w{2,3})\]\s*$", raw)
    if not m:
        return {"raw": raw, "country": None, "first": None, "last_init": None, "full_name": None}
    name_part = m.group(1).strip()
    country = m.group(2).upper()
    parts = name_part.split()
    if not parts:
        return {"raw": raw, "country": country, "first": None, "last_init": None, "full_name": None}
    first = parts[0]
    # "L." format → last_init only; else full last name present
    if len(parts) == 2 and parts[1].endswith(".") and len(parts[1]) == 2:
        return {"raw": raw, "country": country, "first": first,
                "last_init": parts[1][0].upper(), "full_name": None}
    full = " ".join(parts)
    last_init = parts[-1][0].upper() if len(parts) > 1 else None
    return {"raw": raw, "country": country, "first": first,
            "last_init": last_init, "full_name": full}


class RK9Client:
    def __init__(
        self,
        raw_dir="data/raw/rk9",
        manifest="data/manifests/rk9.jsonl",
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
            return dest.read_text(encoding="utf-8", errors="replace")
        wait = self.min_interval - (time.monotonic() - self._last)
        if wait > 0:
            time.sleep(wait)
        self._last = time.monotonic()
        req = urllib.request.Request(
            url, headers={"User-Agent": self.user_agent, "Accept": "text/html",
                          "HX-Request": "true"}  # signals HTMX fragment endpoint
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                body = r.read()
                status = r.status
        except urllib.error.HTTPError as e:
            body = e.read()
            status = e.code
        entry = {
            "url": url, "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "status": status, "sha256": hashlib.sha256(body).hexdigest(),
            "bytes": len(body), "path": str(dest),
        }
        with self.manifest.open("a") as fh:
            fh.write(json.dumps(entry) + "\n")
        if status != 200:
            return None
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(body)
        return body.decode("utf-8", errors="replace")

    def fetch_tournament(self, rk9_id: str) -> dict[str, dict]:
        """Fetch the index page and all round pairings for a tournament."""
        base = self.raw_dir / rk9_id
        index_html = self._get(f"/pairings/{rk9_id}", base / "index.html", refresh=False)
        if not index_html:
            return {}

        # Discover pods and rounds from the tab structure
        pod_rounds: dict[int, list[int]] = {}
        for pr_id in _POD_ROUND_RE.findall(index_html):
            pod = int(re.search(r"P(\d+)", pr_id).group(1))
            rnd = int(re.search(r"R(\d+)", pr_id).group(1))
            pod_rounds.setdefault(pod, []).append(rnd)

        rounds: dict[tuple[int, int], str] = {}
        for pod, rnds in sorted(pod_rounds.items()):
            for rnd in sorted(rnds):
                dest = base / f"pod{pod}_round{rnd:02d}.html"
                html = self._get(f"/pairings/{rk9_id}?pod={pod}&rnd={rnd}", dest)
                if html:
                    rounds[(pod, rnd)] = html

        return {"index": index_html, "rounds": rounds, "pod_rounds": pod_rounds}


def parse_pairings(rounds: dict[tuple[int, int], str]) -> list[dict]:
    """Parse all round HTML fragments into match records.

    Returns list of:
      {pod, round, table, p1_raw, p1_info, p2_raw, p2_info, winner_side (1 or 2), bye}
    """
    matches = []
    for (pod, rnd), html in sorted(rounds.items()):
        # Each match row: cells with id="cell-{pod}-{rnd}-{table}-{1|2}"
        # Group by (pod, rnd, table)
        cells: dict[tuple, dict] = {}
        for m in _CELL_RE.finditer(html):
            cpod, crnd, table, side, pside, outcome, name_html = m.groups()
            key = (int(cpod), int(crnd), int(table))
            cells.setdefault(key, {})[int(side)] = {
                "name_html": name_html,
                "outcome": outcome or "",
            }

        for (cpod, crnd, table), sides in sorted(cells.items()):
            if 1 not in sides or 2 not in sides:
                continue
            p1 = _extract_player(sides[1]["name_html"])
            p2 = _extract_player(sides[2]["name_html"])
            w1 = "winner" in sides[1]["outcome"]
            w2 = "winner" in sides[2]["outcome"]
            if not w1 and not w2:
                continue  # incomplete / tie — skip
            matches.append({
                "pod": cpod, "round": crnd, "table": table,
                "p1_raw": p1["raw"], "p1_info": p1,
                "p2_raw": p2["raw"], "p2_info": p2,
                "winner_side": 1 if w1 else 2,
            })
    return matches


def build_name_index(lvgc_standings: list[dict]) -> dict:
    """Build lookup structures for matching rk9 names to lvgc players.

    lvgc_standings: list of {rank, player, team_preview}
    Returns dict with keys:
      'full': normalized_full_name -> player_dict
      'first_last_init': (first_lower, last_init_upper) -> [player_dict, ...]
    """
    full_idx: dict[str, dict] = {}
    fi_idx: dict[tuple, list] = {}
    for s in lvgc_standings:
        name = s["player"]
        norm = _norm_name(name)
        full_idx[norm] = s
        parts = name.strip().split()
        if len(parts) >= 2:
            key = (parts[0].lower(), parts[-1][0].upper())
            fi_idx.setdefault(key, []).append(s)
    return {"full": full_idx, "first_last_init": fi_idx}


def match_player(info: dict, name_idx: dict) -> dict | None:
    """Try to match an rk9 player info dict to a limitlessvgc standings entry."""
    if info.get("full_name"):
        norm = _norm_name(info["full_name"])
        if norm in name_idx["full"]:
            return name_idx["full"][norm]
    if info.get("first") and info.get("last_init"):
        key = (info["first"].lower(), info["last_init"].upper())
        candidates = name_idx["first_last_init"].get(key, [])
        if len(candidates) == 1:
            return candidates[0]
    return None
