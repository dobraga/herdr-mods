"""usage-scan.py: token usage and estimated cost from local agent logs, as one ledger JSON on stdout.

Standard library only (it runs with `python3 -I`). Read-only on the logs; the only file it writes is the cache
(--cache), through a temporary file in the same folder and a rename.

Providers (--providers claude,codex,opencode,antigravity, default all). A provider gets a reader only when its
token data was confirmed readable (docs/research/usage-data.md, 2026-12-11): today only Claude. The others are
reported under "providers" as n/a with the reason, and add no rows.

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

Ledger: {version, generatedAt, days: {date: {model: {provider, in, out, cacheRead, cacheWrite, cost}}},
         sessions: {id: {provider, cwd, first, last, model, in, out, cacheRead, cacheWrite, cost, byDay}},
         skills: {name: {provider, loads, tokensEst, costEst, last, byDay, tokensByDay, costByDay}},
         providers: {name: {status: "ok" | "n/a", reason?}},
         source: {projects, files, scanner}}
Dates are local (YYYY-MM-DD). Costs are estimates in USD; null when the model is not in PRICES.
"""

import argparse
import contextlib
import hashlib
import json
import math
import logging
import os
import re
import sys
import tempfile
import time
from datetime import datetime, timedelta
from pathlib import Path

logger = logging.getLogger("usage-scan")

# USD per million tokens: (input, output, cache read, cache write 5 min, cache write 1 h).
# Copied 2026-12-11 from the claude-api skill (pricing table cached 2026-11-03, plus its per-model cache notes:
# cache writes 1.25x input for 5 minutes and 2x for 1 hour; cache reads as listed per model).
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
}
# Claude Haiku 5.5 has a second rate card for prompts over 100K tokens (input + cache read + cache write).
LONG_PROMPT = {"claude-haiku-5-5": (100_000, (0.50, 2.50, 0.05, 0.625, 1.0))}

PROVIDERS = ("claude", "codex", "opencode", "antigravity")
# Where each provider without a reader would keep its data (relative to --home), for the n/a reason only.
NO_READER = {
    "codex": ".codex/sessions",
    "opencode": ".local/share/opencode/opencode.db",
    "antigravity": ".gemini/antigravity/conversations",
}
CACHE_VERSION = 2
# A changed scanner (new fields, new rules) rereads the logs from the start: its hash is part of the cache key.
SCANNER_ID = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()[:12]
PENDING_DAYS = 2  # a skill load whose body line never came is dropped after this
CMD_RE = re.compile(r"<command-name>/?([^<]+)</command-name>")
DATE_SUFFIX = re.compile(r"-\d{8}$")
WANTED = (b'"usage"', b'"Skill"', b"isMeta", b"<command-name>")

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
    cutoff = clock.cutoff(args.days)
    if "claude" in providers and args.projects.is_dir():
        scan_claude(state, args.projects, cutoff, clock.timestamp() - args.days * 86400)
    prune(state, cutoff, clock.cutoff(PENDING_DAYS))
    ledger = ledger_of(state, {p: provider_status(p, args) for p in providers}, clock)
    ledger["source"] = {"projects": str(args.projects), "files": len(state["files"]), "scanner": SCANNER_ID}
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
            datetime.fromisoformat(iso).astimezone()
            if iso
            else datetime.now().astimezone()
        )

    def timestamp(self) -> float:
        return self.now.timestamp()

    def cutoff(self, days: int) -> str:
        """The oldest local date kept when keeping `days` days, today included."""
        return (self.now.date() - timedelta(days=max(1, days) - 1)).isoformat()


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


class Scan:
    """Adds Claude log lines into the scan state (aggregates plus the seen-sets and pending skill loads)."""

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
                self.add_load_size(pk["skill"], pk["day"], model, pk["chars"], tokens=False)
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
            self.add_tokens(Row(day, ts, sid, text_or_none(o.get("cwd")), model), usage)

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

    def add_tokens(self, row: "Row", usage: dict) -> None:
        inp, out = num(usage.get("input_tokens")), num(usage.get("output_tokens"))
        cr, cw = (
            num(usage.get("cache_read_input_tokens")),
            num(usage.get("cache_creation_input_tokens")),
        )
        cc = (
            usage.get("cache_creation")
            if isinstance(usage.get("cache_creation"), dict)
            else {}
        )
        cw1h = min(cw, num(cc.get("ephemeral_1h_input_tokens")))
        p = price_of(row.model, inp + cr + cw)
        cost = (
            (inp * p[0] + out * p[1] + cr * p[2] + (cw - cw1h) * p[3] + cw1h * p[4])
            / 1e6
            if p
            else None
        )
        mk = model_key(row.model)
        day_row = (
            self.s["days"]
            .setdefault(row.day, {})
            .setdefault(mk, {"provider": "claude", **zero()})
        )
        bump(day_row, inp, out, cr, cw, cost)
        if row.sid:
            se = self.session(row, mk)
            bump(se["byDay"].setdefault(row.day, zero()), inp, out, cr, cw, cost)
            if cost is None and (inp or out or cr or cw):
                se["unpriced"] = True

    def session(self, row: "Row", mk: str) -> dict:
        se = self.s["sessions"].setdefault(
            row.sid,
            {
                "provider": "claude",
                "cwd": None,
                "first": row.ts,
                "last": row.ts,
                "model": mk,
                "byDay": {},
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


class Row:
    """Where one assistant message's tokens go."""

    def __init__(
        self, day: str, ts: str | None, sid: str | None, cwd: str | None, model: str
    ) -> None:
        self.day, self.ts, self.sid, self.cwd, self.model = day, ts, sid, cwd, model


def fresh_state() -> dict:
    """An empty scan state (kept in the cache next to the ledger)."""
    return {
        "files": {},  # path -> [size, mtime, offset]
        "seen": {},  # message.id -> day
        "loadSeen": {},  # Skill tool_use id or slash command uuid -> day
        "pendingTools": {},  # tool_use id -> {skill, day, model}
        "pendingCmds": {},  # command line uuid -> {skill, day, ts, model}
        "sessionModel": {},  # sessionId -> last model seen
        "days": {},
        "sessions": {},
        "skills": {},
    }


def prune(s: dict, cutoff: str, pending_cutoff: str) -> None:
    """Drop everything older than the kept days, and skill loads whose body never came."""
    s["days"] = {d: v for d, v in s["days"].items() if d >= cutoff}
    for key in ("seen", "loadSeen"):
        s[key] = {k: d for k, d in s[key].items() if d >= cutoff}
    oldest_pending = max(cutoff, pending_cutoff)
    for key in ("pendingTools", "pendingCmds"):
        s[key] = {k: v for k, v in s[key].items() if v.get("day", "") >= oldest_pending}
    for sid in list(s["sessions"]):
        se = s["sessions"][sid]
        se["byDay"] = {d: v for d, v in se["byDay"].items() if d >= cutoff}
        if not se["byDay"]:
            del s["sessions"][sid]
    s["sessionModel"] = {sid: m for sid, m in s.get("sessionModel", {}).items() if sid in s["sessions"]}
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


def ledger_of(s: dict, providers: dict, clock: Clock) -> dict:
    """The printed ledger, built from the scan state."""
    days = {
        d: {m: {**v, "cost": r6(v["cost"])} for m, v in ms.items()}
        for d, ms in sorted(s["days"].items())
    }
    return {
        "version": 1,
        "generatedAt": clock.now.isoformat(timespec="seconds"),
        "days": days,
        "sessions": {sid: session_out(se) for sid, se in s["sessions"].items()},
        "skills": {name: skill_out(sk) for name, sk in s["skills"].items()},
        "providers": providers,
    }


def session_out(se: dict) -> dict:
    tot = zero()
    for v in se["byDay"].values():
        bump(tot, v["in"], v["out"], v["cacheRead"], v["cacheWrite"], v["cost"])
    out = {
        "provider": se["provider"],
        "cwd": se.get("cwd"),
        "first": se.get("first"),
        "last": se.get("last"),
        "model": se.get("model"),
        **tot,
        "cost": r6(tot["cost"]),
        "byDay": {
            d: {**v, "cost": r6(v["cost"])} for d, v in sorted(se["byDay"].items())
        },
    }
    if se.get("unpriced"):
        out["unpriced"] = True
    return out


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


def provider_status(name: str, args: argparse.Namespace) -> dict:
    """ok for a provider with a reader and data; n/a with the reason otherwise."""
    if name == "claude":
        return (
            {"status": "ok"}
            if args.projects.is_dir()
            else {"status": "n/a", "reason": "no data on this machine"}
        )
    found = (args.home / NO_READER[name]).exists()
    return {
        "status": "n/a",
        "reason": "no readable token data" if found else "no data on this machine",
    }


def fresh_ledger(cache: dict | None, clock: Clock, max_age: float) -> dict | None:
    """The cached ledger when it is younger than max_age seconds, else None."""
    if not cache or max_age <= 0 or not isinstance(cache.get("ledger"), dict):
        return None
    try:
        age = (
            clock.timestamp()
            - datetime.fromisoformat(cache["ledger"]["generatedAt"]).timestamp()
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


def model_key(model: str | None) -> str:
    """claude-sonnet-4-5-20250929 -> claude-sonnet-4-5; claude-opus-5-5[1m] -> claude-opus-5-5."""
    m = str(model or "").split("[")[0].strip()
    return DATE_SUFFIX.sub("", m)


def price_of(model: str | None, prompt_tokens: int = 0) -> Price | None:
    key = model_key(model)
    long = LONG_PROMPT.get(key)
    if long and prompt_tokens > long[0]:
        return long[1]
    return PRICES.get(key)


def local_day(ts: str | None) -> str | None:
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts).astimezone().date().isoformat()
    except ValueError:
        return None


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
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) else 0


def zero() -> dict:
    return {"in": 0, "out": 0, "cacheRead": 0, "cacheWrite": 0, "cost": None}


def bump(
    d: dict, inp: float, out: float, cr: float, cw: float, cost: float | None
) -> None:
    d["in"] += inp
    d["out"] += out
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
