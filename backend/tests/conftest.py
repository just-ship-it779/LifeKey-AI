"""Shared test helpers: a fake Supabase client, so tests need no credentials."""
from __future__ import annotations

import sys
import types
from pathlib import Path
from types import SimpleNamespace

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent))


class FakeQuery:
    """Minimal stand-in for the supabase-py query builder over in-memory tables."""

    def __init__(self, tables: dict[str, list[dict]], name: str, log: list):
        self.rows = tables.setdefault(name, [])
        self.name, self.filters, self.patch, self.one = name, {}, None, False
        log.append(self)

    def select(self, *_):
        return self

    def update(self, patch):
        self.patch = patch
        return self

    def eq(self, col, val):
        self.filters[col] = val
        return self

    def order(self, *_, **__):
        return self

    def limit(self, _):
        return self

    def single(self):
        self.one = True
        return self

    def execute(self):
        hits = [r for r in self.rows if all(r.get(k) == v for k, v in self.filters.items())]
        for r in hits:
            r.update(self.patch or {})
        return SimpleNamespace(data=(hits[0] if hits else None) if self.one else hits)


@pytest.fixture
def fake_supabase(monkeypatch):
    """Installs a fake `supabase` module. Returns (tables, queries) to seed data and inspect filters."""
    tables: dict[str, list[dict]] = {}
    queries: list[FakeQuery] = []
    module = types.ModuleType("supabase")
    module.create_client = lambda *_: SimpleNamespace(table=lambda name: FakeQuery(tables, name, queries))
    monkeypatch.setitem(sys.modules, "supabase", module)
    return tables, queries
