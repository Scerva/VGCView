"""Species-name normalization."""

from __future__ import annotations

import re
import unicodedata

ALIASES: dict[str, str] = {}


def normalize_species(name: str) -> str:
    if name is None:
        raise ValueError("species name is None")
    s = unicodedata.normalize("NFKD", str(name))
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = s.lower().strip()
    s = s.replace("♀", "-f").replace("♂", "-m")
    s = re.sub(r"[.'':]", "", s)
    s = re.sub(r"[\s_]+", "-", s)
    s = re.sub(r"-{2,}", "-", s).strip("-")
    return ALIASES.get(s, s)


def audit_names(raw_names: list[str]) -> dict[str, list[str]]:
    groups: dict[str, set[str]] = {}
    for n in raw_names:
        groups.setdefault(normalize_species(n), set()).add(n)
    return {k: sorted(v) for k, v in groups.items() if len(v) > 1}
