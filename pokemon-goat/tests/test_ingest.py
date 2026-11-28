import hashlib
import json

from pokegoat.build import build, parse_team
from pokegoat.ingest.limitless import Client

TEAM = ["Incineroar", "Flutter Mane", "Rillaboom", "Urshifu-Rapid-Strike", "Amoonguss", "Raging Bolt"]
TEAM_B = ["Kingambit", "Garchomp", "Sneasler", "Charizard", "Gholdengo", "Raichu"]


class FakeAPI:
    def __init__(self, fail_first=0):
        self.calls, self.fail_first = [], fail_first
        self.routes = {
            "/tournaments/t1/details": {"id": "t1"},
            "/tournaments/t1/standings": [
                {"player": "a", "placing": 1, "decklist": TEAM},
                {"player": "b", "placing": 2, "decklist": [{"name": n} for n in TEAM_B]},
                {"player": "c", "placing": 3, "decklist": None},
            ],
            "/tournaments/t1/pairings": [
                {"round": 1, "phase": 1, "table": 1, "player1": "a", "player2": "b", "winner": "a"},
                {"round": 2, "phase": 1, "table": 1, "player1": "a", "player2": "", "winner": "a"},
                {"round": 3, "phase": 1, "table": 1, "player1": "b", "player2": "a", "winner": 0},
                {"round": 4, "phase": 1, "table": 1, "player1": "c", "player2": "a", "winner": "a"},
            ],
        }

    def __call__(self, url):
        self.calls.append(url)
        if self.fail_first > 0:
            self.fail_first -= 1
            return 429, b"slow down"
        path = url.split("/api", 1)[1].split("?")[0]
        if path == "/tournaments":
            return 200, json.dumps([{"id": "t1", "game": "VGC", "format": "REGX", "name": "Test", "players": 3}]).encode()
        return (200, json.dumps(self.routes[path]).encode()) if path in self.routes else (404, b"nope")


def _client(tmp_path, api):
    return Client(raw_dir=tmp_path / "raw", manifest=tmp_path / "m.jsonl", opener=api, sleep=lambda s: None, min_interval=0)


def test_retries_on_429_and_records_manifest(tmp_path):
    api = FakeAPI(fail_first=2)
    c = _client(tmp_path, api)
    assert c.fetch("/tournaments/t1/details") == {"id": "t1"}
    assert len(api.calls) == 3
    lines = [json.loads(x) for x in (tmp_path / "m.jsonl").read_text().splitlines()]
    assert lines[-1]["status"] == 200
    body = (tmp_path / "raw" / "tournaments__t1__details.json").read_bytes()
    assert lines[-1]["sha256"] == hashlib.sha256(body).hexdigest()


def test_resumable_does_not_refetch(tmp_path):
    api = FakeAPI()
    c = _client(tmp_path, api)
    c.fetch_tournament("t1")
    n = len(api.calls)
    c.fetch_tournament("t1")
    assert len(api.calls) == n


def test_404_is_logged_not_cached(tmp_path):
    api = FakeAPI()
    c = _client(tmp_path, api)
    assert c.fetch("/tournaments/zzz/details") is None
    assert not (tmp_path / "raw" / "tournaments__zzz__details.json").exists()
    assert json.loads((tmp_path / "m.jsonl").read_text().splitlines()[-1])["status"] == 404


def test_build_filters_and_reports_coverage(tmp_path):
    api = FakeAPI()
    c = _client(tmp_path, api)
    c.list_tournaments(game="VGC")
    c.fetch_tournament("t1")
    m, e, cov = build(raw_dir=tmp_path / "raw")
    assert len(m) == 1 and m.iloc[0].p1_win == 1 and m.iloc[0].era == "REGX"
    assert m.iloc[0].team1[0] == "incineroar" and m.iloc[0].team2[0] == "kingambit"
    assert cov["dropped_bye"] == 1 and cov["dropped_tie_or_double_loss"] == 1
    assert cov["dropped_missing_team"] == 1 and cov["player_no_team"] == 1 and cov["kept"] == 1
    assert e.iloc[0].matches_kept == 1


def test_parse_team_rejects_unparseable():
    assert parse_team(None) is None
    assert parse_team([{"unexpected": "x"}]) is None
    assert parse_team(["Flutter Mane"]) == ["flutter-mane"]
