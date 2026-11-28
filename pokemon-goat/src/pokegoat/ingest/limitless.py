"""Limitless play API client."""

from __future__ import annotations

import hashlib
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

BASE = "https://play.limitlesstcg.com/api"


class Client:
    def __init__(self, raw_dir="data/raw/limitless", manifest="data/manifests/limitless.jsonl",
                 user_agent="pokegoat/0.1 (research; set contact in --user-agent)",
                 min_interval=1.0, max_retries=5, opener=None, sleep=time.sleep):
        self.raw_dir = Path(raw_dir)
        self.manifest = Path(manifest)
        self.user_agent = user_agent
        self.min_interval = min_interval
        self.max_retries = max_retries
        self._opener = opener or self._urllib_open
        self._sleep = sleep
        self._last = 0.0
        self.raw_dir.mkdir(parents=True, exist_ok=True)
        self.manifest.parent.mkdir(parents=True, exist_ok=True)

    def _urllib_open(self, url):
        req = urllib.request.Request(url, headers={"User-Agent": self.user_agent, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def _get_bytes(self, url):
        for attempt in range(self.max_retries):
            wait = self.min_interval - (time.monotonic() - self._last)
            if wait > 0:
                self._sleep(wait)
            self._last = time.monotonic()
            status, body = self._opener(url)
            if status == 200:
                return status, body
            if status == 429 or status >= 500:
                self._sleep(min(2 ** attempt * 2, 60))
                continue
            return status, body
        return status, body

    def _record(self, url, status, body, path):
        entry = {"url": url, "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                 "status": status, "sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body),
                 "path": str(path)}
        with self.manifest.open("a") as fh:
            fh.write(json.dumps(entry) + "\n")

    def fetch(self, path, params=None, dest=None, refresh=False):
        qs = ("?" + urllib.parse.urlencode(params)) if params else ""
        url = f"{BASE}{path}{qs}"
        dest = Path(dest) if dest else self.raw_dir / (path.strip("/").replace("/", "__") + ".json")
        if dest.exists() and not refresh:
            return json.loads(dest.read_text())
        status, body = self._get_bytes(url)
        dest.parent.mkdir(parents=True, exist_ok=True)
        self._record(url, status, body, dest)
        if status != 200:
            return None
        dest.write_bytes(body)
        return json.loads(body)

    def list_tournaments(self, game="VGC", page_size=200, max_pages=None, **filters):
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        out, page = [], 1
        while max_pages is None or page <= max_pages:
            params = {"game": game, "limit": page_size, "page": page, **filters}
            dest = self.raw_dir / "listings" / f"{stamp}_page{page:04d}.json"
            batch = self.fetch("/tournaments", params, dest=dest, refresh=True)
            if not batch:
                break
            out.extend(batch)
            if len(batch) < page_size:
                break
            page += 1
        return out

    def fetch_tournament(self, tid):
        base = self.raw_dir / "tournaments" / tid
        return {k: self.fetch(f"/tournaments/{tid}/{k}", dest=base / f"{k}.json")
                for k in ("details", "standings", "pairings")}
