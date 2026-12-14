"""usage-scan.py: token usage and estimated cost from local agent logs, as one ledger JSON on stdout.

Standard library only (it runs with `python3 -I`). Read-only on the logs; the only file it writes is the cache
(--cache), through a temporary file in the same folder and a rename.

Reader logic adapted from herdr-powertools packages/agent-usage (Apache-2.0, Copyright 2026 Stefano Ginella).

Providers (--providers claude,codex,opencode,antigravity, default all). Each reader (READERS, plus
opencode_rows) adds its rows and reports its own entry under "providers".

Claude: ~/.claude/projects/**/*.jsonl (subagent logs included), one JSON object per line.
- Tokens: assistant lines carry message.usage and message.model. One API response is written as several lines
  (one per content block) with the same message.id and usage, so each message.id counts once, through a seen-set
  kept across files and runs (resumed sessions copy ids into new files).
- Skill loads: an assistant tool_use block named "Skill" (input.skill) counts one load. Its size is the separate
  user line with isMeta and sourceToolUseID == that tool_use id (the tool_result only says "launching").
  A slash command (a user line holding <command-name>) counts only when an isMeta user line whose parentUuid is
  the command line's uuid follows it (the skill body); built-in commands such as /clear have no such line.
  Estimated tokens = characters of that line's text / 4, priced at the session model's input price.
- Each run reads only the bytes added to each file since the last run (per-file size, mtime and offset in the
  cache; a full 30-day scan takes about 7 s). Only complete lines are read; bad lines are skipped.
- Reasoning: message.usage.output_tokens_details.thinking_tokens, already inside output_tokens.

Codex: ~/.codex/sessions/**/*.jsonl and ~/.codex/archived_sessions/*.jsonl, read incrementally like Claude.
- session_meta gives the session (session_id, else id: a sub-agent thread belongs to its parent's session) and
  cwd; turn_context the model in use; event_msg token_count events carry info.last_token_usage (counted once:
  an event repeating the previous total is skipped, and a seen key stops copies in other files) and rate_limits
  (the newest account reading becomes ledger.limits.codex). input_tokens includes the cached input, which is
  split out as cacheRead; output_tokens includes reasoning_output_tokens. Costs are estimates from PRICES.

OpenCode: <home>/.local/share/opencode/opencode.db (SQLite, opened read-only, queried on every scan and merged into
the ledger; nothing of it is kept in the cache). Two schemas: legacy `session` + `message` and v2 `session_v2` +
`session_message`; a session in both is read from v2. Assistant rows carry tokens (input, output, reasoning,
cache.read, cache.write) and OpenCode's own cost, used when above 0 (costFrom native, else estimated from PRICES,
mixed when a session has both). out = output + reasoning.

Antigravity: <home>/.gemini/antigravity-cli/brain/*/.system_generated/logs/transcript.jsonl, read incrementally.
PLANNER_RESPONSE lines carry input, output, cache read and (optionally) thinking and cache creation tokens, and
the model (a reply without one takes the transcript's last seen model). Title and workspace come from
conversation_summaries.db, else history.jsonl. The IDE's own conversations are binary: noted, never counted.

Ledger: {version, generatedAt,
         days: {date: {key: {provider, model, in, out, reasoning, cacheRead, cacheWrite, cost}}}
               (key = the model for Claude, "<provider>:<model>" for the others),
         sessions: {id: {provider, cwd, title, first, last, model, in, out, reasoning, cacheRead, cacheWrite, cost,
                         unpriced?, costFrom, byDay, byHour}}  (id = sessionId for Claude, "codex:<id>" ...),
         skills: {name: {provider, loads, tokensEst, costEst, last, byDay, tokensByDay, costByDay}},
         providers: {name: {status: "ok" | "n/a", reason?, source, files, reports: {reasoning, cacheWrite},
                            cost, unpriced, notes}},
         limits: {codex?: {at, plan, windows: [{window, minutes, pct, resetsAt}]}},
         source: {projects, files, scanner}}
`out` is billed output and includes reasoning; `reasoning` is the part of it the format names (never added
again). Dates are local (YYYY-MM-DD); byHour keys local hours (YYYY-MM-DDTHH), kept HOUR_DAYS days. Costs are
estimates in USD; null when the model is not in PRICES.
"""

from __future__ import annotations

import argparse
import contextlib
import hashlib
import json
import math
import logging
import os
import re
import sqlite3
import sys
import tempfile
import time
from collections.abc import Callable, Iterator
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote, urlparse

UTC = timezone.utc
logger = logging.getLogger("usage-scan")


def parse_iso(value: str) -> datetime:
    """Parse an ISO timestamp, accepting the trailing Z Python 3.9 rejects."""
    return datetime.fromisoformat(value[:-1] + "+00:00" if value.endswith("Z") else value)

# USD per million tokens: (input, output, cache read, cache write 5 min, cache write 1 h).
# Copied 2026-12-11 from the claude-api skill (pricing table cached 2026-11-03, plus its per-model cache notes:
# cache writes 1.25x input for 5 minutes and 2x for 1 hour; cache reads as listed per model).
# A model with no cache-write price of its own uses its input price in both write columns.
PRICES = {
    "claude-fable-5-2": (8.0, 40.0, 0.20, 10.0, 16.0),
    "claude-mythos-5-2": (8.0, 40.0, 0.20, 10.0, 16.0),
    "claude-fable-5-1": (10.0, 50.0, 0.25, 12.5, 20.0),
    "claude-mythos-5-1": (10.0, 50.0, 0.25, 12.5, 20.0),
    "claude-fable-5": (10.0, 50.0, 1.0, 12.5, 20.0),
    "claude-mythos-5": (10.0, 50.0, 1.0, 12.5, 20.0),
    "claude-opus-5-5": (4.0, 20.0, 0.20, 5.0, 8.0),
    "claude-opus-5": (5.0, 25.0, 0.50, 6.25, 10.0),
    "claude-opus-4-8": (5.0, 25.0, 0.50, 6.25, 10.0),
    "claude-opus-4-7": (5.0, 25.0, 0.50, 6.25, 10.0),
    "claude-opus-4-6": (5.0, 25.0, 0.50, 6.25, 10.0),
    "claude-sonnet-5-5": (2.0, 10.0, 0.10, 2.5, 4.0),
    "claude-sonnet-5": (2.0, 10.0, 0.20, 2.5, 4.0),
    "claude-sonnet-4-6": (3.0, 15.0, 0.30, 3.75, 6.0),
    "claude-haiku-5-5": (0.10, 0.50, 0.01, 0.125, 0.20),
    "claude-haiku-4-5": (1.0, 5.0, 0.10, 1.25, 2.0),
    # OpenAI, developers.openai.com/api/docs/pricing, standard tier, short context, fetched 2026-12-13
    # (input, output, cached input; no cache-write price).
    "gpt-5.6-sol": (5.0, 30.0, 0.50, 5.0, 5.0),
    "gpt-5.6-terra": (2.0, 12.0, 0.20, 2.0, 2.0),
    "gpt-5.6-luna": (0.20, 1.20, 0.02, 0.20, 0.20),
    "gpt-5.5": (5.0, 30.0, 0.50, 5.0, 5.0),
    "gpt-5.4": (2.50, 15.0, 0.25, 2.50, 2.50),
    "gpt-5.4-mini": (0.75, 4.50, 0.075, 0.75, 0.75),
    "gpt-5.4-nano": (0.20, 1.25, 0.02, 0.20, 0.20),
    "gpt-5.2": (1.75, 14.0, 0.175, 1.75, 1.75),
    "gpt-5.1": (1.25, 10.0, 0.125, 1.25, 1.25),
    "gpt-5.3-codex": (1.75, 14.0, 0.175, 1.75, 1.75),
    # OpenAI models not on that page, from herdr-powertools agent-usage collect.mjs CODEX_PRICES (fetched there
    # 2026-11-25 and 2026-12-12; its cache-write column is the 30-minute price).
    "gpt-6.2-sol": (2.0, 10.0, 0.10, 2.50, 2.50),
    "gpt-6.1-sol": (2.0, 10.0, 0.10, 2.50, 2.50),
    "gpt-6.3-astra": (8.0, 40.0, 0.40, 10.0, 10.0),
    "gpt-6.2-astra": (8.0, 40.0, 0.40, 10.0, 10.0),
    "gpt-6-astra": (10.0, 50.0, 1.0, 12.50, 12.50),
    "gpt-6-luna": (0.10, 0.50, 0.01, 0.125, 0.125),
    "gpt-5.2-codex": (1.75, 14.0, 0.175, 1.75, 1.75),
    "gpt-5.1-codex-mini": (0.25, 2.0, 0.025, 0.25, 0.25),
    # Google, aistudio.google.com/docs/pricing, paid standard tier, fetched 2026-12-13 (output includes thinking;
    # implicit cache read; no cache-write price). Gemini 2.5 Pro and 2.5 Flash were not read: unpriced.
    "gemini-4-carbon": (4.0, 20.0, 0.20, 4.0, 4.0),
    "gemini-4-neon": (3.0, 15.0, 0.15, 3.0, 3.0),
    "gemini-4-hydrogen": (1.50, 7.50, 0.075, 1.50, 1.50),
    "gemini-4-argon": (4.0, 20.0, 0.20, 4.0, 4.0),
    "gemini-3.8-flash": (0.75, 3.75, 0.075, 0.75, 0.75),
    "gemini-3.6-flash": (0.75, 3.75, 0.075, 0.75, 0.75),
    "gemini-3.5-flash-lite": (0.30, 2.50, 0.03, 0.30, 0.30),
    "gemini-3.1-pro-preview": (2.0, 12.0, 0.20, 2.0, 2.0),
    "gemini-3.1-flash-lite": (0.25, 1.50, 0.025, 0.25, 0.25),
    "gemini-3-flash-preview": (0.50, 3.0, 0.05, 0.50, 0.50),
    "gemini-2.5-flash-lite": (0.10, 0.40, 0.01, 0.10, 0.10),
    # DeepSeek, api-docs.deepseek.com/quick_start/pricing, peak prices, fetched 2026-12-13 (input cache miss,
    # output, input cache hit). Off-peak is half (OFF_PEAK). deepseek-chat and deepseek-reasoner: not listed.
    "deepseek-flash": (0.30, 1.20, 0.006, 0.30, 0.30),
    "deepseek-v4-flash": (0.30, 1.20, 0.006, 0.30, 0.30),  # alias of deepseek-flash
    "deepseek-v4-pro": (1.32, 3.96, 0.044, 1.32, 1.32),
}
# A second rate card for prompts over a size (input + cache read + cache write): Claude Haiku 5.5 over 100K tokens,
# Gemini 3.1 Pro Preview over 200K (aistudio.google.com/docs/pricing, 2026-12-13).
LONG_PROMPT = {
    "claude-haiku-5-5": (100_000, (0.50, 2.50, 0.05, 0.625, 1.0)),
    "gemini-3.1-pro-preview": (200_000, (4.0, 18.0, 0.40, 4.0, 4.0)),
}
# Dated price changes: from that local day on, the model costs this (aistudio.google.com/docs/pricing, 2026-12-13).
PRICE_FROM = {
    "gemini-3.8-flash": ("2027-01-01", (1.50, 7.50, 0.15, 1.50, 1.50)),
    "gemini-3.6-flash": ("2027-01-01", (1.50, 7.50, 0.15, 1.50, 1.50)),
}
# Internal Antigravity models have no public price: each is priced as its nearest public model (the person's call).
ALIASES = {
    "gemini-pro-orchestrator-neon": "gemini-4-neon",  # priced as gemini-4-neon
    "gemini-flash-worker-agy": "gemini-3.8-flash",  # priced as gemini-3.8-flash
    "gemini-4-hydrogen-tiered-high": "gemini-4-hydrogen",  # priced as gemini-4-hydrogen
}
# Effort and tier suffixes (gemini-4-hydrogen-high) are dropped when the full name has no price.
EFFORT_SUFFIX = re.compile(r"-(tiered-high|low|medium|high|xhigh)$")
# DeepSeek models at half price off-peak: Saturday and Sunday (UTC) all day, Monday to Friday (UTC) outside
# 01:00-04:00 and 06:00-10:00 (Chinese holidays ignored).
OFF_PEAK = {"deepseek-flash", "deepseek-v4-flash", "deepseek-v4-pro"}
PEAK_HOURS = ((1, 4), (6, 10))

PROVIDERS = ("claude", "codex", "opencode", "antigravity")
# Where each provider keeps its data, as shown in its providers entry (relative to --home).
SOURCES = {
    "codex": "~/.codex/sessions",
    "opencode": "~/.local/share/opencode/opencode.db",
    "antigravity": "~/.gemini/antigravity-cli/brain",
}
NO_DATA = "no data on this machine"
CACHE_VERSION = 2
# A changed scanner (new fields, new rules) rereads the logs from the start: its hash is part of the cache key.
SCANNER_ID = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()[:12]
PENDING_DAYS = 2  # a skill load whose body line never came is dropped after this
HOUR_DAYS = 8  # byHour keeps this many days: the longest limit window is 7 days, plus one day of slack
CMD_RE = re.compile(r"<command-name>/?([^<]+)</command-name>")
DATE_SUFFIX = re.compile(r"-\d{8}$")
WANTED = (b'"usage"', b'"Skill"', b"isMeta", b"<command-name>")
CODEX_WANTED = (b'"session_meta"', b'"turn_context"', b'"token_count"')
# Codex rate_limits readings of one file this close in time are a copy of another thread's history (a sub-agent's
# thread starts with its parent's, stamped at its own start): that thread's old readings, left out (upstream
# CODEX_BURST_MS).
CODEX_BURST_S = 0.05
CODEX_WINDOWS = {300: "5h", 10080: "weekly"}
AGY_WANTED = (b'"PLANNER_RESPONSE"',)
AGY_IDE_NOTE = "Antigravity IDE conversations (~/.gemini/antigravity/conversations) are binary with no named token fields; not counted."

Price = tuple[float, float, float, float, float]


def main(argv: list[str] | None = None) -> int:
    """Print the ledger: the cached one when younger than --max-age, else after an incremental scan."""
    args = parse_args(argv)
    clock = Clock(args.now)
    providers = [
        p for p in (x.strip() for x in args.providers.split(",")) if p in PROVIDERS
    ]
    key = {
        "projects": str(args.projects),
        "providers": sorted(providers),
        "days": args.days,
        "scanner": SCANNER_ID,
    }
    cache = load_cache(args.cache, key)
    cached = fresh_ledger(cache, clock, args.max_age)
    if cached is not None:
        emit(cached)
        return 0
    state = cache["state"] if cache else fresh_state()
    for k, v in fresh_state().items():
        state.setdefault(k, v)
    entries: dict = {}
    limits: dict = {}
    for p in PROVIDERS:
        if p not in providers:
            continue
        reader = READERS.get(p)
        if reader is None:  # OpenCode: re-queried each scan and merged below, never stored in the state
            continue
        got = reader(args, state, clock)
        entries[p] = got["entry"]
        if got["limits"] is not None:
            limits[p] = got["limits"]
    extra = None
    if "opencode" in providers:
        extra = opencode_rows(args, clock)
        entries["opencode"] = extra[2]
    cutoff = clock.cutoff(args.days)
    prune(
        state, cutoff, clock.cutoff(PENDING_DAYS), max(cutoff, clock.cutoff(HOUR_DAYS))
    )
    ledger = ledger_of(state, entries, limits, clock, extra)
    ledger["source"] = {
        "projects": str(args.projects),
        "files": len(state["files"]),
        "scanner": SCANNER_ID,
    }
    try:
        write_cache(
            args.cache,
            {"version": CACHE_VERSION, "key": key, "ledger": ledger, "state": state},
        )
    except OSError as e:
        logger.warning("cache not written: %s", e)
    emit(ledger)
    return 0


def parse_args(argv: list[str] | None) -> argparse.Namespace:
    """Command line; paths come back as absolute Paths."""
    home = Path.home()
    ap = argparse.ArgumentParser(
        description="Token usage ledger from local agent logs."
    )
    ap.add_argument("--providers", default=",".join(PROVIDERS))
    ap.add_argument("--projects", type=Path, default=home / ".claude" / "projects")
    ap.add_argument(
        "--home",
        type=Path,
        default=home,
        help="where the other providers' data would be",
    )
    ap.add_argument(
        "--cache", type=Path, default=home / ".cache" / "herdr-usage" / "ledger.json"
    )
    ap.add_argument("--days", type=int, default=30)
    ap.add_argument(
        "--max-age",
        type=float,
        default=600,
        help="seconds; a younger cached ledger is printed as is",
    )
    ap.add_argument("--now", default=None, help="ISO time to use as now (tests)")
    args = ap.parse_args(argv)
    args.projects = args.projects.expanduser().resolve()
    args.home = args.home.expanduser()
    args.cache = args.cache.expanduser()
    return args


class Clock:
    """Now (or --now), in local time."""

    def __init__(self, iso: str | None) -> None:
        self.now = (
            parse_iso(iso).astimezone()
            if iso
            else datetime.now().astimezone()
        )

    def timestamp(self) -> float:
        return self.now.timestamp()

    def cutoff(self, days: int) -> str:
        """The oldest local date kept when keeping `days` days, today included."""
        return (self.now.date() - timedelta(days=max(1, days) - 1)).isoformat()


def read_claude(args: argparse.Namespace, state: dict, clock: Clock) -> dict:
    """Claude reader: scans ~/.claude/projects (--projects) and returns its providers entry; Claude has no limits here."""
    found = args.projects.is_dir()
    if found:
        scan_claude(
            state,
            args.projects,
            clock.cutoff(args.days),
            clock.timestamp() - args.days * 86400,
        )
    entry = provider_entry(
        state,
        "claude",
        tilde(args.projects),
        len(state["files"]),
        found,
        args.days,
        clock,
    )
    return {"entry": entry, "limits": None}


def read_codex(args: argparse.Namespace, state: dict, clock: Clock) -> dict:
    """Codex reader: scans the session and archived session files; its limits are the newest rate_limits reading."""
    roots = [
        args.home / ".codex" / "sessions",
        args.home / ".codex" / "archived_sessions",
    ]
    found = any(r.is_dir() for r in roots)
    if found:
        scan_codex(
            state, roots, clock.cutoff(args.days), clock.timestamp() - args.days * 86400
        )
    else:
        state["codexFiles"] = {}
    lim = state.get("codexLimits")
    if lim and (lim.get("day") or "") < clock.cutoff(args.days):
        state["codexLimits"] = None  # older than the kept days
    entry = provider_entry(
        state,
        "codex",
        SOURCES["codex"],
        len(state["codexFiles"]),
        found,
        args.days,
        clock,
    )
    return {"entry": entry, "limits": codex_limits(state.get("codexLimits"))}


def read_agy(args: argparse.Namespace, state: dict, clock: Clock) -> dict:
    """Antigravity reader: scans the CLI brain transcripts, then names each conversation from its metadata."""
    agy = args.home / ".gemini" / "antigravity-cli"
    brain = agy / "brain"
    found = brain.is_dir()
    if found:
        scan_agy(
            state, brain, clock.cutoff(args.days), clock.timestamp() - args.days * 86400
        )
        name_agy_sessions(state, agy_meta(agy))
    else:
        state["agyFiles"] = {}
    notes = (
        [AGY_IDE_NOTE]
        if (args.home / ".gemini" / "antigravity" / "conversations").is_dir()
        else []
    )
    entry = provider_entry(
        state,
        "antigravity",
        SOURCES["antigravity"],
        len(state["agyFiles"]),
        found,
        args.days,
        clock,
        notes=notes,
    )
    return {"entry": entry, "limits": None}


def opencode_rows(args: argparse.Namespace, clock: Clock) -> tuple[dict, dict, dict]:
    """OpenCode reader: (days, sessions, providers entry) from the SQLite database, queried afresh on every scan.

    The rows go through a throwaway scan state, so they are priced and shaped like every other provider's; the
    caller merges them into the ledger.
    """
    db = args.home / ".local" / "share" / "opencode" / "opencode.db"
    cutoff = clock.cutoff(args.days)
    tmp = fresh_state()
    reason = opencode_fill(tmp, db, cutoff, clock.timestamp() - (args.days + 1) * 86400)
    prune(tmp, cutoff, cutoff, max(cutoff, clock.cutoff(HOUR_DAYS)))
    entry = provider_entry(
        tmp, "opencode", SOURCES["opencode"], 0, reason != NO_DATA, args.days, clock
    )
    return tmp["days"], tmp["sessions"], opencode_entry(entry, tmp, reason)


def opencode_fill(tmp: dict, db: Path, cutoff: str, min_epoch: float) -> str | None:
    """Feed the database's assistant rows into `tmp`; the reason it could not, else None."""
    if not db.is_file():
        return NO_DATA
    try:
        scan = Scan(tmp, cutoff)
        for r in opencode_query(db, min_epoch):
            scan.opencode_reply(r)
    except sqlite3.Error as e:
        return f"unreadable: {str(e).splitlines()[0] if str(e) else type(e).__name__}"
    except ValueError as e:
        return str(e)
    return None


def opencode_entry(entry: dict, tmp: dict, reason: str | None) -> dict:
    """The providers entry with its reason, file count and cost origin (native, estimate or mixed) filled in."""
    if reason:
        entry = {**entry, "status": "n/a", "reason": reason}
    elif entry["status"] == "ok":
        entry["files"] = 1
    froms = {session_from(se) for se in tmp["sessions"].values()}
    if froms:
        entry["cost"] = froms.pop() if len(froms) == 1 else "mixed"
    return entry


OC_TS = "coalesce(m.time_created, json_extract(m.data, '$.time.created'))"
# Per schema: SELECT (message id, session id, time ms, model, tokens, cost, title, directory, cwd fallback, session
# created) ... then `{floor}` (the oldest time wanted, an int we compute) and, for legacy, `{skip}` (a constant).
OC_V2 = (
    "SELECT m.id, m.session_id, {ts}, json_extract(m.data, '$.model.id'), json_extract(m.data, '$.tokens'),"
    " json_extract(m.data, '$.cost'), {title}, {directory}, NULL, {created}"
    " FROM session_message m LEFT JOIN session_v2 s ON s.id = m.session_id"
    " WHERE m.type = 'assistant' AND {ts} >= {floor}"
)
OC_LEGACY = (
    "SELECT m.id, m.session_id, {ts}, json_extract(m.data, '$.modelID'), json_extract(m.data, '$.tokens'),"
    " json_extract(m.data, '$.cost'), {title}, {directory}, json_extract(m.data, '$.path.cwd'), {created}"
    " FROM message m LEFT JOIN session s ON s.id = m.session_id"
    " WHERE json_extract(m.data, '$.role') = 'assistant' AND {ts} >= {floor} {skip}"
)


def opencode_query(db: Path, min_epoch: float) -> list[tuple]:
    """Assistant rows (message id, session id, time ms, model, tokens JSON, cost, title, directory, cwd fallback,
    session created) of either schema, oldest first; a session in both schemas is read from v2 only.

    Raises ValueError("unknown opencode.db schema") when neither schema is complete.
    """
    con = sqlite3.connect(f"{db.as_uri()}?mode=ro", uri=True, timeout=1)
    try:
        con.execute("PRAGMA busy_timeout = 1000")
        tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        v2 = {"session_v2", "session_message"} <= tables
        legacy = {"session", "message"} <= tables
        if not (v2 or legacy):
            raise ValueError("unknown opencode.db schema")
        floor = int(min_epoch * 1000)
        parts = []
        if v2:
            parts.append(opencode_sql(con, OC_V2, "session_v2", floor, ""))
        if legacy:
            skip = "AND m.session_id NOT IN (SELECT id FROM session_v2)" if v2 else ""
            parts.append(opencode_sql(con, OC_LEGACY, "session", floor, skip))
        rows = con.execute(" UNION ALL ".join(parts)).fetchall()
    finally:
        con.close()
    # A reply stamped before its session was created is a copy of another session's history: left out.
    rows = [r for r in rows if r[9] is None or (isinstance(r[2], (int, float)) and r[2] >= r[9])]
    return sorted(rows, key=lambda r: (r[2] or 0, str(r[0])))


def opencode_sql(con: sqlite3.Connection, template: str, table: str, floor: int, skip: str) -> str:
    """One schema's query: columns the session table lacks become NULL. `table` is one of two constants."""
    cols = {r[1] for r in con.execute(f"PRAGMA table_info('{table}')")}

    def col(c: str) -> str:
        return f"s.{c}" if c in cols else "NULL"

    return template.format(
        ts=OC_TS, title=col("title"), directory=col("directory"), created=col("time_created"), floor=floor, skip=skip
    )


def provider_entry(
    state: dict,
    name: str,
    source: str,
    files: int,
    found: bool,
    days: int,
    clock: Clock,
    notes: list[str] | None = None,
) -> dict:
    """ok when the source holds files modified in the kept days; n/a with the reason otherwise.

    `notes` are the reader's own; a model priced as another one (ALIASES) adds one line each.
    """
    cutoff = clock.cutoff(days)
    rows = [
        v
        for d, ms in state["days"].items()
        if d >= cutoff
        for v in ms.values()
        if v["provider"] == name
    ]
    entry: dict = {"status": "ok"}
    if not found:
        entry = {"status": "n/a", "reason": "no data on this machine"}
    elif not files and not rows:
        entry = {"status": "n/a", "reason": f"no activity in the last {days} days"}
    rep = state["reports"].get(name, {})
    unpriced = {
        v["model"]
        for v in rows
        if v["cost"] is None
        and (v["in"] or v["out"] or v["cacheRead"] or v["cacheWrite"])
    }
    return {
        **entry,
        "source": source,
        "files": files,
        "reports": {
            "reasoning": bool(rep.get("reasoning")),
            "cacheWrite": bool(rep.get("cacheWrite")),
        },
        "cost": "estimate",
        "unpriced": sorted(unpriced),
        "notes": [*(notes or []), *alias_notes({v["model"] for v in rows})],
    }


def alias_notes(models: set[str]) -> list[str]:
    """`<model> priced as <public model>` for every model that has no price of its own but an alias."""
    out = []
    for m in sorted(models):
        key = model_key(m)
        base = EFFORT_SUFFIX.sub("", key)
        target = ALIASES.get(key) or (ALIASES.get(base) if base not in PRICES else None)
        if key not in PRICES and target:
            out.append(f"{m} priced as {target}")
    return out


def scan_claude(state: dict, projects: Path, cutoff: str, min_mtime: float) -> None:
    """Read every recent .jsonl under `projects` from its stored offset; forget files that are gone or old."""
    scan = Scan(state, cutoff)
    alive: set[str] = set()
    for dirpath, _dirs, files in os.walk(projects):
        for f in files:
            if not f.endswith(".jsonl"):
                continue
            path = Path(dirpath) / f
            try:
                st = path.stat()
            except OSError:
                continue
            if st.st_mtime < min_mtime:
                continue
            alive.add(str(path))
            scan.file(path, st)
    state["files"] = {p: v for p, v in state["files"].items() if p in alive}


def scan_codex(state: dict, roots: list[Path], cutoff: str, min_mtime: float) -> None:
    """Read every recent Codex session file from its stored offset (state.codexFiles); forget files gone or old.

    Files are read in path order (their names start with the date), so a parent thread's events come before the
    copies a forked thread makes of them.
    """
    scan = Scan(state, cutoff)
    paths = sorted(
        {
            p
            for r in roots
            if r.is_dir()
            for p in (r.rglob("*.jsonl") if r.name == "sessions" else r.glob("*.jsonl"))
        }
    )
    alive: set[str] = set()
    for path in paths:
        try:
            st = path.stat()
        except OSError:
            continue
        if st.st_mtime < min_mtime:
            continue
        alive.add(str(path))
        scan.codex_file(path, st)
    state["codexFiles"] = {p: v for p, v in state["codexFiles"].items() if p in alive}


def scan_agy(state: dict, brain: Path, cutoff: str, min_mtime: float) -> None:
    """Read every recent Antigravity transcript from its stored offset (state.agyFiles); forget files gone or old."""
    scan = Scan(state, cutoff)
    alive: set[str] = set()
    for path in sorted(brain.glob("*/.system_generated/logs/transcript.jsonl")):
        try:
            st = path.stat()
        except OSError:
            continue
        if st.st_mtime < min_mtime:
            continue
        alive.add(str(path))
        scan.agy_file(path, st)
    state["agyFiles"] = {p: v for p, v in state["agyFiles"].items() if p in alive}


def agy_meta(agy: Path) -> dict[str, dict]:
    """conversation id -> {title, cwd}: from conversation_summaries.db, the workspace also from history.jsonl."""
    meta = agy_summaries(agy / "conversation_summaries.db")
    agy_history(agy / "history.jsonl", meta)
    return meta


def agy_summaries(db: Path) -> dict[str, dict]:
    """{conversation id: {title, cwd}} from the summaries database; empty on a missing file, a lock or another schema."""
    if not db.is_file():
        return {}
    try:
        con = sqlite3.connect(f"{db.as_uri()}?mode=ro", uri=True, timeout=1)
        try:
            rows = con.execute(
                "SELECT conversation_id, title, workspace_uris FROM conversation_summaries"
            ).fetchall()
        finally:
            con.close()
    except sqlite3.Error:
        return {}
    meta = {}
    for cid, title, uris in rows:
        t = title.strip()[:200] if isinstance(title, str) else ""
        meta[cid] = {"title": t or None, "cwd": first_workspace(uris)}
    return meta


def first_workspace(uris: object) -> str | None:
    """The first workspace folder of a JSON list of file:// URIs."""
    try:
        dirs = json.loads(uris)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    if not isinstance(dirs, list):
        return None
    return next((c for c in map(agy_uri_to_path, dirs) if c), None)


def agy_history(history: Path, meta: dict[str, dict]) -> None:
    """Fill the workspace of conversations the database did not give one from history.jsonl lines."""
    if not history.is_file():
        return
    try:
        for raw, _end in complete_lines(history, 0):
            if b'"conversationId"' in raw:
                agy_history_line(raw, meta)
    except OSError:
        return


def agy_history_line(raw: bytes, meta: dict[str, dict]) -> None:
    """One history.jsonl line: its workspace, unless the conversation already has one."""
    try:
        o = json.loads(raw)
    except ValueError:
        return
    cid = o.get("conversationId") if isinstance(o, dict) else None
    cwd = agy_uri_to_path(o.get("workspace")) if isinstance(cid, str) else None
    if cwd:
        cur = meta.setdefault(cid, {"title": None, "cwd": None})
        cur["cwd"] = cur["cwd"] or cwd


def agy_uri_to_path(uri: object) -> str | None:
    """file:///tmp/agy%20demo -> /tmp/agy demo; a plain path stays as it is."""
    if not isinstance(uri, str) or not uri:
        return None
    if uri.startswith("file://"):
        u = urlparse(uri)
        return (("//" + u.netloc) if u.netloc else "") + unquote(u.path)
    return uri


def name_agy_sessions(state: dict, meta: dict[str, dict]) -> None:
    """Give each Antigravity session its conversation's title and workspace folder."""
    for sid, se in state["sessions"].items():
        m = meta.get(sid.removeprefix("antigravity:")) if sid.startswith("antigravity:") else None
        if m:
            se["title"] = m["title"] or se["title"]
            se["cwd"] = m["cwd"] or se["cwd"]


class Tokens:
    """One reply's tokens. `out` includes `reasoning`; `cw1h` is the part of `cw` written for one hour."""

    def __init__(
        self,
        inp: float,
        out: float,
        reasoning: float,
        cr: float,
        cw: float,
        cw1h: float = 0,
        native: float = 0,
    ) -> None:
        self.inp, self.out, self.reasoning, self.cr, self.cw, self.cw1h = (
            inp,
            out,
            reasoning,
            cr,
            cw,
            cw1h,
        )
        self.native = native  # the agent's own cost for the reply (OpenCode); used when above 0


class Scan:
    """Adds log lines into the scan state (aggregates plus the seen-sets and pending skill loads)."""

    def __init__(self, state: dict, cutoff: str) -> None:
        self.s = state
        self.cutoff = cutoff

    def file(self, path: Path, st: os.stat_result) -> None:
        """Read the complete lines added since the stored offset; a trailing partial line waits for a later run."""
        prev = self.s["files"].get(str(path))
        size, mtime = st.st_size, int(st.st_mtime)
        offset = 0
        if prev:
            if prev[0] == size and prev[1] == mtime:
                return
            offset = (
                prev[2] if size >= prev[2] else 0
            )  # shrunk or rewritten: the seen-sets stop doubles
        try:
            with path.open("rb") as fh:
                fh.seek(offset)
                # Line by line, so a huge log is never held whole in memory; a last line without its newline waits.
                for raw in fh:
                    if not raw.endswith(b"\n"):
                        break
                    offset += len(raw)
                    raw = raw.strip(b"\n")
                    if raw and any(w in raw for w in WANTED):
                        self.line(raw)
        except OSError:
            return
        self.s["files"][str(path)] = [size, mtime, offset]

    def line(self, raw: bytes) -> None:
        """One log line; a bad line is skipped."""
        try:
            o = json.loads(raw)
        except ValueError:
            return
        if not isinstance(o, dict):
            return
        msg = o.get("message") if isinstance(o.get("message"), dict) else {}
        if o.get("type") == "assistant":
            self.assistant(o, msg)
        elif o.get("type") == "user":
            self.user(o, msg)

    def assistant(self, o: dict, msg: dict) -> None:
        model = text_or_none(msg.get("model"))
        if not model or model == "<synthetic>":
            return
        sid = text_or_none(o.get("sessionId"))
        if sid:
            self.s["sessionModel"][sid] = model
            for pk in self.s.get("parkedLoads", {}).pop(sid, []):
                self.add_load_size(
                    pk["skill"], pk["day"], model, pk["chars"], tokens=False
                )
        ts = text_or_none(o.get("timestamp"))
        day = local_day(ts)
        if day is None or day < self.cutoff:
            return
        for b in msg.get("content") if isinstance(msg.get("content"), list) else []:
            self.skill_tool_use(b, day, ts, model)
        usage, mid = msg.get("usage"), msg.get("id")
        if (
            isinstance(usage, dict)
            and isinstance(mid, str)
            and mid not in self.s["seen"]
        ):
            self.s["seen"][mid] = day
            self.add_tokens(
                Row(day, ts, sid, text_or_none(o.get("cwd")), model),
                self.claude_tokens(usage),
            )

    def claude_tokens(self, usage: dict) -> Tokens:
        """A Claude message.usage; notes in the sticky reports which optional fields the format carries."""
        cw = num(usage.get("cache_creation_input_tokens"))
        cc = (
            usage.get("cache_creation")
            if isinstance(usage.get("cache_creation"), dict)
            else {}
        )
        details = (
            usage.get("output_tokens_details")
            if isinstance(usage.get("output_tokens_details"), dict)
            else {}
        )
        self.report("claude", "reasoning", "thinking_tokens" in details)
        self.report("claude", "cacheWrite", "cache_creation_input_tokens" in usage)
        return Tokens(
            num(usage.get("input_tokens")),
            num(usage.get("output_tokens")),
            num(details.get("thinking_tokens")),
            num(usage.get("cache_read_input_tokens")),
            cw,
            min(cw, num(cc.get("ephemeral_1h_input_tokens"))),
        )

    def report(self, provider: str, field: str, present: bool) -> None:
        """Sticky: once a record carried the field (even as 0), the provider reports it."""
        if present:
            self.s["reports"].setdefault(provider, {})[field] = True

    def skill_tool_use(self, b: object, day: str, ts: str | None, model: str) -> None:
        if not (
            isinstance(b, dict)
            and b.get("type") == "tool_use"
            and b.get("name") == "Skill"
        ):
            return
        tid = b.get("id")
        skill = b["input"].get("skill") if isinstance(b.get("input"), dict) else None
        if (
            not isinstance(tid, str)
            or not isinstance(skill, str)
            or not skill
            or tid in self.s["loadSeen"]
        ):
            return
        self.s["loadSeen"][tid] = day
        self.add_load(skill, day, ts)
        self.s["pendingTools"][tid] = {"skill": skill, "day": day, "model": model}

    def user(self, o: dict, msg: dict) -> None:
        content = msg.get("content")
        if o.get("isMeta"):
            self.skill_body(o, content)
        elif isinstance(content, str) and "<command-name>" in content:
            self.slash_command(o, content)

    def skill_body(self, o: dict, content: object) -> None:
        """The isMeta line holding a skill's text: sized against its Skill tool_use or its slash command."""
        src = o.get("sourceToolUseID")
        if isinstance(src, str):
            p = self.s["pendingTools"].pop(src, None)
            if p:
                self.add_load_size(
                    p["skill"], p["day"], p["model"], text_chars(content)
                )
            return
        parent = o.get("parentUuid")
        p = self.s["pendingCmds"].pop(parent, None) if isinstance(parent, str) else None
        if p:
            self.add_load(p["skill"], p["day"], p["ts"])
            chars = text_chars(content)
            sid = p.get("sid")
            if p["model"] is None and sid:
                # A command that opens a session: the model is only known at its first assistant line, so the size is priced then.
                self.s.setdefault("parkedLoads", {}).setdefault(sid, []).append(
                    {"skill": p["skill"], "day": p["day"], "chars": chars}
                )
            self.add_load_size(p["skill"], p["day"], p["model"], chars)

    def slash_command(self, o: dict, content: str) -> None:
        m = CMD_RE.search(content)
        uid = o.get("uuid")
        ts = text_or_none(o.get("timestamp"))
        day = local_day(ts)
        if (
            not m
            or not isinstance(uid, str)
            or uid in self.s["loadSeen"]
            or day is None
            or day < self.cutoff
        ):
            return
        self.s["loadSeen"][uid] = day
        sid = text_or_none(o.get("sessionId"))
        model = self.s["sessionModel"].get(sid) if sid else None
        self.s["pendingCmds"][uid] = {
            "skill": m.group(1).strip(),
            "day": day,
            "ts": ts,
            "model": model,
            "sid": sid,
        }

    def codex_file(self, path: Path, st: os.stat_result) -> None:
        """Read a Codex session file from its stored offset (state.codexFiles[path] = [size, mtime, offset, meta]).

        A file smaller than the stored offset, or whose mtime moved backwards, is read again from the start; the
        seen keys stop doubles.
        """
        prev = self.s["codexFiles"].get(str(path))
        size, mtime = st.st_size, int(st.st_mtime)
        offset = 0
        meta = {
            "sid": None,
            "cwd": None,
            "model": None,
            "prevTotal": None,
            "meta": False,
            "lastRl": None,
            "pend": None,
        }
        if prev:
            if prev[0] == size and prev[1] == mtime:
                return
            if size >= prev[2] and mtime >= prev[1]:
                offset, meta = prev[2], prev[3]
        sid_default = path.stem
        try:
            for raw, end in complete_lines(path, offset):
                offset = end
                if any(w in raw for w in CODEX_WANTED):
                    self.codex_line(meta, raw, sid_default)
        except OSError:
            return
        self.offer_limits(meta.get("pend"))
        self.s["codexFiles"][str(path)] = [size, mtime, offset, meta]

    def codex_line(self, meta: dict, raw: bytes, sid_default: str) -> None:
        """One Codex line (upstream collect.mjs codexLine); a bad line is skipped."""
        try:
            o = json.loads(raw)
        except ValueError:
            return
        p = o.get("payload") if isinstance(o, dict) else None
        if not isinstance(p, dict):
            return
        kind = o.get("type")
        if kind in ("session_meta", "turn_context"):
            codex_context(meta, kind, p)
            return
        if kind != "event_msg" or p.get("type") != "token_count":
            return
        ts = text_or_none(o.get("timestamp"))
        at = epoch_of(ts)
        if ts is None or at is None:
            return
        if isinstance(p.get("rate_limits"), dict):
            self.codex_rate_limits(meta, p["rate_limits"], ts, at)
        usage = codex_new_usage(meta, p.get("info"))
        day = local_day(ts)
        if usage is None or day is None or day < self.cutoff:
            return
        last, total = usage
        # Upstream's fingerprint ([total, last], no time): a forked thread replays its parent's events stamped at its
        # own start, and the running total already tells a thread's events apart.
        key = "codex|" + json.dumps([total, last], sort_keys=True, separators=(",", ":"))
        if key in self.s["seen"]:
            return
        self.s["seen"][key] = day
        self.report("codex", "reasoning", "reasoning_output_tokens" in last)
        self.report("codex", "cacheWrite", "cache_write_input_tokens" in last)
        sid = "codex:" + (meta["sid"] or sid_default)
        row = Row(day, ts, sid, meta["cwd"], meta["model"] or "unknown", "codex")
        self.add_tokens(row, codex_tokens(last))

    def codex_rate_limits(self, meta: dict, rl: dict, ts: str, at: float) -> None:
        """A rate_limits reading. A model's own limit (a limit_name, or a limit_id other than codex) is not the
        account's; readings within CODEX_BURST_S of a neighbour in the same file are a copy of another thread's
        history. The previous reading waits in meta.pend until this one says whether it was such a neighbour."""
        near = meta["lastRl"] is not None and abs(at - meta["lastRl"]) <= CODEX_BURST_S
        meta["lastRl"] = at
        if not near:
            self.offer_limits(meta["pend"])
        own = (isinstance(rl.get("limit_name"), str) and rl["limit_name"] != "") or (
            isinstance(rl.get("limit_id"), str) and rl["limit_id"] != "codex"
        )
        meta["pend"] = None if near or own else {"at": at, "ts": ts, "rl": rl}

    def offer_limits(self, reading: dict | None) -> None:
        """Keeps the newest Codex rate_limits reading of the kept days in state.codexLimits."""
        day = local_day(reading["ts"]) if reading else None
        if day is None or day < self.cutoff:
            return
        cur = self.s.get("codexLimits")
        if not cur or reading["at"] > cur["at"]:
            self.s["codexLimits"] = {**reading, "day": day}

    def agy_file(self, path: Path, st: os.stat_result) -> None:
        """Read an Antigravity transcript from its stored offset (state.agyFiles[path] = [size, mtime, offset, meta]);
        a file that shrank or moved back in time is read again from the start, the seen keys stop doubles."""
        prev = self.s["agyFiles"].get(str(path))
        size, mtime = st.st_size, int(st.st_mtime)
        offset = 0
        meta: dict = {"model": None}
        if prev:
            if prev[0] == size and prev[1] == mtime:
                return
            if size >= prev[2] and mtime >= prev[1]:
                offset, meta = prev[2], prev[3]
        cid = path.parents[2].name
        try:
            for raw, end in complete_lines(path, offset):
                offset = end
                if any(w in raw for w in AGY_WANTED):
                    self.agy_line(meta, raw, cid)
        except OSError:
            return
        self.s["agyFiles"][str(path)] = [size, mtime, offset, meta]

    def agy_line(self, meta: dict, raw: bytes, cid: str) -> None:
        """One PLANNER_RESPONSE line (upstream collect.mjs agySteps); a bad line is skipped."""
        try:
            o = json.loads(raw)
        except ValueError:
            return
        if not isinstance(o, dict) or o.get("type") != "PLANNER_RESPONSE":
            return
        ts = text_or_none(o.get("created_at"))
        day = local_day(ts)
        if day is None:
            return
        model = text_or_none(o.get("model"))
        if model:
            meta["model"] = model
        model = model or meta["model"] or "unknown"
        self.report("antigravity", "reasoning", "thinking_tokens" in o)
        self.report("antigravity", "cacheWrite", "cache_creation_tokens" in o)
        thinking = max(num(o.get("thinking_tokens")), 0)
        t = Tokens(
            max(num(o.get("input_tokens")), 0),
            max(num(o.get("output_tokens")), 0) + thinking,
            thinking,
            max(num(o.get("cache_read_tokens")), 0),
            max(num(o.get("cache_creation_tokens")), 0),
        )
        if day < self.cutoff or not (t.inp or t.out or t.cr or t.cw):
            return
        step = o.get("step_index")
        if isinstance(step, int) and not isinstance(step, bool):
            # Difference from upstream (which keeps the last reply of a step): the first reply of a step wins, so
            # a repeat never changes a total already shown.
            key = f"agy|{cid}|{step}"
            if key in self.s["seen"]:
                return
            self.s["seen"][key] = day
        self.add_tokens(Row(day, ts, f"antigravity:{cid}", None, model, "antigravity"), t)

    def opencode_reply(self, r: tuple) -> None:
        """One assistant row of opencode_query; a row whose JSON has no tokens object counts nothing."""
        mid, sid, ms, model, tokens, cost, title, directory, cwd, _created = r
        try:
            tok = json.loads(tokens) if isinstance(tokens, str) else None
        except ValueError:
            tok = None
        if not isinstance(tok, dict) or not isinstance(ms, (int, float)) or mid in self.s["seen"]:
            return
        ts = iso_utc(ms / 1000)
        day = local_day(ts)
        if day is None or day < self.cutoff:
            return
        cache = tok.get("cache") if isinstance(tok.get("cache"), dict) else {}
        self.report("opencode", "reasoning", "reasoning" in tok)
        self.report("opencode", "cacheWrite", "write" in cache)
        reasoning = max(num(tok.get("reasoning")), 0)
        t = Tokens(
            max(num(tok.get("input")), 0),
            max(num(tok.get("output")), 0) + reasoning,
            reasoning,
            max(num(cache.get("read")), 0),
            max(num(cache.get("write")), 0),
            native=max(num(cost), 0),
        )
        if not (t.inp or t.out or t.cr or t.cw):
            return
        self.s["seen"][mid] = day
        row = Row(day, ts, f"opencode:{sid}", text_or_none(directory) or text_or_none(cwd), text_or_none(model) or "unknown", "opencode")
        self.add_tokens(row, t)
        se = self.s["sessions"][row.sid]
        se["title"] = text_or_none(title) or se["title"]

    def add_tokens(self, row: "Row", t: Tokens) -> None:
        """Adds one reply's tokens to its day row, its session's day and hour, priced from PRICES."""
        p = price_of(row.model, t.inp + t.cr + t.cw, row.day, epoch_of(row.ts))
        cost = (
            (
                t.inp * p[0]
                + t.out * p[1]
                + t.cr * p[2]
                + (t.cw - t.cw1h) * p[3]
                + t.cw1h * p[4]
            )
            / 1e6
            if p
            else None
        )
        if t.native > 0:
            cost = t.native
        mk = model_key(row.model)
        key = mk if row.provider == "claude" else f"{row.provider}:{mk}"
        day_row = (
            self.s["days"]
            .setdefault(row.day, {})
            .setdefault(key, {"provider": row.provider, "model": mk, **zero()})
        )
        bump(day_row, t.inp, t.out, t.cr, t.cw, cost, t.reasoning)
        if row.sid:
            se = self.session(row, mk)
            bump(
                se["byDay"].setdefault(row.day, zero()),
                t.inp,
                t.out,
                t.cr,
                t.cw,
                cost,
                t.reasoning,
            )
            hour = local_hour(row.ts)
            if hour:
                bump(
                    se["byHour"].setdefault(hour, zero()),
                    t.inp,
                    t.out,
                    t.cr,
                    t.cw,
                    cost,
                    t.reasoning,
                )
            if cost is None and (t.inp or t.out or t.cr or t.cw):
                se["unpriced"] = True
            if t.native > 0:
                se["native"] = True
            elif row.provider == "opencode":
                se["est"] = True

    def session(self, row: "Row", mk: str) -> dict:
        se = self.s["sessions"].setdefault(
            row.sid,
            {
                "provider": row.provider,
                "cwd": None,
                "title": None,
                "first": row.ts,
                "last": row.ts,
                "model": mk,
                "costFrom": "estimate",
                "byDay": {},
                "byHour": {},
            },
        )
        if row.cwd:
            se["cwd"] = row.cwd
        if row.ts and (not se["first"] or row.ts < se["first"]):
            se["first"] = row.ts
        if row.ts and (not se["last"] or row.ts >= se["last"]):
            se["last"], se["model"] = row.ts, mk
        return se

    def add_load(self, name: str, day: str, ts: str | None) -> None:
        sk = self.s["skills"].setdefault(
            name,
            {
                "provider": "claude",
                "last": None,
                "byDay": {},
                "tokensByDay": {},
                "costByDay": {},
            },
        )
        sk["byDay"][day] = sk["byDay"].get(day, 0) + 1
        if ts and (not sk["last"] or ts > sk["last"]):
            sk["last"] = ts

    def add_load_size(
        self, name: str, day: str, model: str | None, chars: int, tokens: bool = True
    ) -> None:
        """Adds a skill load's size; `tokens=False` only prices a size whose tokens were already counted."""
        sk = self.s["skills"].get(name)
        if not sk:
            return
        tokens_n = round(chars / 4)
        if tokens:
            sk["tokensByDay"][day] = sk["tokensByDay"].get(day, 0) + tokens_n
        p = price_of(model) if model else None
        if p:
            sk["costByDay"][day] = sk["costByDay"].get(day, 0) + tokens_n * p[0] / 1e6


def codex_context(meta: dict, kind: str, p: dict) -> None:
    """session_meta (the first one wins) gives the session and cwd; turn_context the model in use from then on."""
    if kind == "turn_context":
        meta["model"] = text_or_none(p.get("model")) or meta["model"]
        return
    if meta["meta"]:
        return
    meta["meta"] = True
    meta["sid"] = text_or_none(p.get("session_id")) or text_or_none(p.get("id"))
    meta["cwd"] = text_or_none(p.get("cwd"))
    meta["model"] = meta["model"] or text_or_none(p.get("model"))


def codex_new_usage(meta: dict, info: object) -> tuple[dict, dict | None] | None:
    """(last_token_usage, total_token_usage) of a token_count event, or None when it has none or repeats the
    previous event of the file (same total_tokens)."""
    if not isinstance(info, dict) or not isinstance(info.get("last_token_usage"), dict):
        return None
    total = (
        info.get("total_token_usage")
        if isinstance(info.get("total_token_usage"), dict)
        else None
    )
    total_n = total.get("total_tokens") if total else None
    if total_n is not None and total_n == meta["prevTotal"]:
        return None
    if total_n is not None:
        meta["prevTotal"] = total_n
    return info["last_token_usage"], total


def codex_tokens(last: dict) -> Tokens:
    """Codex's input_tokens includes the cached input (split out as cache read); output_tokens includes reasoning."""
    inp = num(last.get("input_tokens"))
    cached = min(inp, num(last.get("cached_input_tokens")))
    return Tokens(
        inp - cached,
        num(last.get("output_tokens")),
        num(last.get("reasoning_output_tokens")),
        cached,
        num(last.get("cache_write_input_tokens")),
    )


class Row:
    """Where one reply's tokens go."""

    def __init__(
        self,
        day: str,
        ts: str | None,
        sid: str | None,
        cwd: str | None,
        model: str,
        provider: str = "claude",
    ) -> None:
        self.day, self.ts, self.sid, self.cwd, self.model = day, ts, sid, cwd, model
        self.provider = provider


READERS: dict[str, Callable[[argparse.Namespace, dict, Clock], dict]] = {
    "claude": read_claude,
    "codex": read_codex,
    "antigravity": read_agy,
}


def fresh_state() -> dict:
    """An empty scan state (kept in the cache next to the ledger)."""
    return {
        "files": {},  # Claude: path -> [size, mtime, offset]
        "agyFiles": {},  # Antigravity: path -> [size, mtime, offset, {model}]
        "codexFiles": {},  # path -> [size, mtime, offset, {sid, cwd, model, prevTotal, ...}]
        "seen": {},  # message.id, or a provider's seen key -> day
        "loadSeen": {},  # Skill tool_use id or slash command uuid -> day
        "pendingTools": {},  # tool_use id -> {skill, day, model}
        "pendingCmds": {},  # command line uuid -> {skill, day, ts, model}
        "sessionModel": {},  # sessionId -> last model seen
        "reports": {},  # provider -> {reasoning?, cacheWrite?}: sticky, set on first sight
        "codexLimits": None,  # the newest account rate_limits reading: {at, ts, rl, day}
        "days": {},
        "sessions": {},
        "skills": {},
    }


def prune(s: dict, cutoff: str, pending_cutoff: str, hour_cutoff: str) -> None:
    """Drop everything older than the kept days (hours: older than hour_cutoff), and skill loads whose body never came."""
    s["days"] = {d: v for d, v in s["days"].items() if d >= cutoff}
    for key in ("seen", "loadSeen"):
        s[key] = {k: d for k, d in s[key].items() if d >= cutoff}
    oldest_pending = max(cutoff, pending_cutoff)
    for key in ("pendingTools", "pendingCmds"):
        s[key] = {k: v for k, v in s[key].items() if v.get("day", "") >= oldest_pending}
    for sid in list(s["sessions"]):
        se = s["sessions"][sid]
        se["byDay"] = {d: v for d, v in se["byDay"].items() if d >= cutoff}
        se["byHour"] = {
            h: v for h, v in se.get("byHour", {}).items() if h[:10] >= hour_cutoff
        }
        if not se["byDay"]:
            del s["sessions"][sid]
    s["sessionModel"] = {
        sid: m for sid, m in s.get("sessionModel", {}).items() if sid in s["sessions"]
    }
    s["parkedLoads"] = {
        sid: kept
        for sid, lst in s.get("parkedLoads", {}).items()
        if (kept := [x for x in lst if x["day"] >= cutoff])
    }
    for name in list(s["skills"]):
        sk = s["skills"][name]
        for key in ("byDay", "tokensByDay", "costByDay"):
            sk[key] = {d: v for d, v in sk[key].items() if d >= cutoff}
        if not sk["byDay"]:
            del s["skills"][name]


def ledger_of(
    s: dict, providers: dict, limits: dict, clock: Clock, extra: tuple | None = None
) -> dict:
    """The printed ledger, built from the scan state plus `extra` = (days, sessions, ...) read afresh (OpenCode)."""
    all_days = {d: dict(ms) for d, ms in s["days"].items()}
    all_sessions = dict(s["sessions"])
    if extra:
        for d, ms in extra[0].items():
            all_days.setdefault(d, {}).update(ms)
        all_sessions.update(extra[1])
    days = {
        d: {m: {**v, "cost": r6(v["cost"])} for m, v in ms.items()}
        for d, ms in sorted(all_days.items())
    }
    return {
        "version": 1,
        "generatedAt": clock.now.isoformat(timespec="seconds"),
        "days": days,
        "sessions": {sid: session_out(se) for sid, se in all_sessions.items()},
        "skills": {name: skill_out(sk) for name, sk in s["skills"].items()},
        "providers": providers,
        "limits": limits,
    }


def session_out(se: dict) -> dict:
    tot = zero()
    for v in se["byDay"].values():
        bump(
            tot,
            v["in"],
            v["out"],
            v["cacheRead"],
            v["cacheWrite"],
            v["cost"],
            v["reasoning"],
        )
    out = {
        "provider": se["provider"],
        "cwd": se.get("cwd"),
        "title": se.get("title"),
        "first": se.get("first"),
        "last": se.get("last"),
        "model": se.get("model"),
        **tot,
        "cost": r6(tot["cost"]),
        "costFrom": session_from(se),
        "byDay": {
            d: {**v, "cost": r6(v["cost"])} for d, v in sorted(se["byDay"].items())
        },
        "byHour": {
            h: {**v, "cost": r6(v["cost"])}
            for h, v in sorted(se.get("byHour", {}).items())
        },
    }
    if se.get("unpriced"):
        out["unpriced"] = True
    return out


def session_from(se: dict) -> str:
    """Where a session's cost comes from: the agent's own (native), the price table (estimate) or both (mixed)."""
    if se.get("native"):
        return "mixed" if se.get("est") else "native"
    return "estimate"


def skill_out(sk: dict) -> dict:
    return {
        "provider": sk["provider"],
        "loads": sum(sk["byDay"].values()),
        "tokensEst": sum(sk["tokensByDay"].values()),
        "costEst": r6(sum(sk["costByDay"].values())) if sk["costByDay"] else None,
        "last": sk["last"],
        "byDay": dict(sorted(sk["byDay"].items())),
        "tokensByDay": dict(sorted(sk["tokensByDay"].items())),
        "costByDay": {d: r6(v) for d, v in sorted(sk["costByDay"].items())},
    }


def codex_limits(reading: dict | None) -> dict | None:
    """ledger.limits.codex from the newest rate_limits reading (upstream limits.js codexLine): one window per
    primary and secondary entry, named by its length (5h, weekly, else <n>m)."""
    if not reading:
        return None
    rl = reading["rl"]
    windows = []
    for w in (rl.get("primary"), rl.get("secondary")):
        if not isinstance(w, dict):
            continue
        minutes = num(w.get("window_minutes"))
        if minutes <= 0:
            continue
        if num(w.get("resets_at")):
            resets: float | None = num(w["resets_at"])
        elif isinstance(w.get("resets_in_seconds"), (int, float)):
            resets = reading["at"] + num(w["resets_in_seconds"])
        else:
            resets = None
        pct = w.get("used_percent")
        windows.append(
            {
                "window": CODEX_WINDOWS.get(int(minutes), f"{minutes:g}m"),
                "minutes": minutes,
                "pct": num(pct) if isinstance(pct, (int, float)) else None,
                "resetsAt": iso_utc(resets) if resets is not None else None,
            }
        )
    return {
        "at": iso_utc(reading["at"]),
        "plan": text_or_none(rl.get("plan_type")),
        "windows": windows,
    }


def fresh_ledger(cache: dict | None, clock: Clock, max_age: float) -> dict | None:
    """The cached ledger when it is younger than max_age seconds, else None."""
    if not cache or max_age <= 0 or not isinstance(cache.get("ledger"), dict):
        return None
    try:
        age = (
            clock.timestamp()
            - parse_iso(cache["ledger"]["generatedAt"]).timestamp()
        )
    except (KeyError, ValueError, TypeError):
        return None
    return cache["ledger"] if 0 <= age < max_age else None


def load_cache(path: Path, key: dict) -> dict | None:
    """The cache when it is readable and made with the same projects, providers and days."""
    try:
        c = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    ok = (
        isinstance(c, dict)
        and c.get("version") == CACHE_VERSION
        and c.get("key") == key
    )
    return c if ok and isinstance(c.get("state"), dict) else None


def write_cache(path: Path, cache: dict) -> None:
    """Write through a temporary file in the same folder, then rename: a reader never sees half a file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".ledger-", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(cache, fh, separators=(",", ":"))
        Path(tmp).replace(path)
    except BaseException:
        with contextlib.suppress(OSError):
            Path(tmp).unlink()
        raise


def emit(ledger: dict) -> None:
    sys.stdout.write(json.dumps(ledger, separators=(",", ":")))


def complete_lines(path: Path, offset: int) -> Iterator[tuple[bytes, int]]:
    """The complete lines of a file from `offset`, each with the offset after it; a last line without its newline
    waits for a later run. Line by line, so a huge log is never held whole in memory."""
    with path.open("rb") as fh:
        fh.seek(offset)
        for raw in fh:
            if not raw.endswith(b"\n"):
                break
            offset += len(raw)
            raw = raw.strip(b"\n")
            if raw:
                yield raw, offset


def model_key(model: str | None) -> str:
    """claude-sonnet-4-5-20250929 -> claude-sonnet-4-5; claude-opus-5-5[1m] -> claude-opus-5-5; openai/gpt-5.5 -> gpt-5.5."""
    m = str(model or "").split("[")[0].strip().rsplit("/", 1)[-1]
    return DATE_SUFFIX.sub("", m)


def price_key(model: str | None) -> str | None:
    """The PRICES key a model is priced as: its own name, an alias, or the name without its effort or tier suffix
    (then an alias of that); None when it has no price."""
    key = model_key(model)
    if key in PRICES:
        return key
    if key in ALIASES:
        return ALIASES[key]
    base = EFFORT_SUFFIX.sub("", key)
    if base in PRICES:
        return base
    return ALIASES.get(base)


def price_of(
    model: str | None,
    prompt_tokens: float = 0,
    day: str | None = None,
    ts: float | None = None,
) -> Price | None:
    """The price tuple of a model for one record: `day` its local date (dated changes), `prompt_tokens` its
    input + cache read + cache write (long prompts), `ts` its UTC epoch seconds (DeepSeek off-peak)."""
    key = price_key(model)
    if key is None:
        return None
    p = PRICES[key]
    dated = PRICE_FROM.get(key)
    if dated and day and day >= dated[0]:
        p = dated[1]
    long = LONG_PROMPT.get(key)
    if long and prompt_tokens > long[0]:
        p = long[1]
    if key in OFF_PEAK and ts is not None and off_peak(ts):
        p = (p[0] / 2, p[1] / 2, p[2] / 2, p[3] / 2, p[4] / 2)
    return p


def off_peak(ts: float) -> bool:
    """DeepSeek's off-peak hours, in UTC: weekends all day, weekdays outside PEAK_HOURS."""
    t = datetime.fromtimestamp(ts, UTC)
    return t.weekday() >= 5 or not any(a <= t.hour < b for a, b in PEAK_HOURS)


def local_day(ts: str | None) -> str | None:
    if not ts:
        return None
    try:
        return parse_iso(ts).astimezone().date().isoformat()
    except ValueError:
        return None


def local_hour(ts: str | None) -> str | None:
    """2026-12-01T10:00:05Z -> 2026-12-01T10 in the local time zone."""
    if not ts:
        return None
    try:
        return parse_iso(ts).astimezone().strftime("%Y-%m-%dT%H")
    except ValueError:
        return None


def epoch_of(ts: str | None) -> float | None:
    if not ts:
        return None
    try:
        return parse_iso(ts).timestamp()
    except ValueError:
        return None


def iso_utc(epoch: float) -> str:
    return datetime.fromtimestamp(epoch, UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def tilde(path: Path) -> str:
    """A path under the home folder written with ~."""
    try:
        return "~/" + path.relative_to(Path.home()).as_posix()
    except ValueError:
        return str(path)


def text_chars(content: object) -> int:
    """Characters of text in a message content (a string or a list of blocks)."""
    if isinstance(content, str):
        return len(content)
    if not isinstance(content, list):
        return 0
    n = 0
    for b in content:
        if isinstance(b, str):
            n += len(b)
        elif isinstance(b, dict) and isinstance(b.get("text"), str):
            n += len(b["text"])
        elif isinstance(b, dict):
            n += text_chars(b.get("content"))
    return n


def text_or_none(v: object) -> str | None:
    return v if isinstance(v, str) and v else None


def num(v: object) -> int | float:
    # json.loads accepts NaN and Infinity; json.dumps would write them back as invalid JSON
    return (
        v
        if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
        else 0
    )


def zero() -> dict:
    return {
        "in": 0,
        "out": 0,
        "reasoning": 0,
        "cacheRead": 0,
        "cacheWrite": 0,
        "cost": None,
    }


def bump(
    d: dict,
    inp: float,
    out: float,
    cr: float,
    cw: float,
    cost: float | None,
    reasoning: float = 0,
) -> None:
    d["in"] += inp
    d["out"] += out
    d["reasoning"] += reasoning
    d["cacheRead"] += cr
    d["cacheWrite"] += cw
    if cost is not None:
        d["cost"] = (d["cost"] or 0) + cost


def r6(x: float | None) -> float | None:
    return None if x is None else round(x, 6)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="usage-scan: %(message)s")
    t0 = time.monotonic()
    code = main()
    if os.environ.get("USAGE_SCAN_TIME"):
        logger.info("%.2f s", time.monotonic() - t0)
    sys.exit(code)
