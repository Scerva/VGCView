# Data Sources

## Limitless TCG

Limitless (https://play.limitlesstcg.com) is the primary tournament platform for official VGC events.
The public API (`/api/tournaments`) provides tournament metadata, standings, and pairings.

**Usage terms**: Data is used for non-commercial research. The raw snapshots are not redistributed.
Manifests (URL, timestamp, sha256) are tracked to make the dataset auditable without storing the full payload.

**Coverage**: The API covers online and in-person events submitted to the platform. It does not cover all grassroots events or events run on other platforms.

## Known gaps

- Worlds and International Championships pre-2019 are not fully represented
- Some regional events have incomplete team sheet coverage (teams are only visible when players opt in)
- Local events are under-represented relative to their actual volume

## How to fetch

```bash
pokegoat fetch --game VGC --max-pages 10
```

See `src/pokegoat/ingest/limitless.py` for the client implementation and rate-limiting logic.
