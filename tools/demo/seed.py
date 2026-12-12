"""seed.py: invented demo data for the fake home that tools/demo/setup.sh builds (standard library only).

  seed.py <fake home>              Claude Code session logs for the three demo projects (last 14 days, three models),
                                   for dg-usage; dg-session-restore settings with auto-resume off.
  hc ls --all --json | seed.py <fake home> --restore
                                   dg-session-restore snapshot: every live idle shell of a demo project ran a Claude
                                   session before an invented restart, so the mod shows its card. Terminal addresses
                                   exist only once the window runs, hence a second step (tools/demo/shoot.sh).

Formats copied from dg-usage/tests/fixtures/projects (log lines) and dg-session-restore/tests/restore.test.mjs
(snapshot). Nothing is read from the real home.
"""

import json
import logging
import random
import sys
import time
import uuid
from datetime import UTC, datetime
from pathlib import Path

logger = logging.getLogger("seed")

PROJECTS = {
    "acme-api": 3,
    "web-app": 2,
    "docs-site": 1,
}  # name -> most sessions per day
PROMPTS = {
    "acme-api": (
        "Add a bye() endpoint next to greet()",
        "Why does /health time out under load?",
        "Write tests for the greeting routes",
    ),
    "web-app": (
        "Make the settings form keyboard friendly",
        "Fix the flaky login test",
        "Split the dashboard bundle",
    ),
    "docs-site": (
        "Draft the 0.2 release notes",
        "Fix the broken links in the guide",
        "Add a page for the /greet route",
    ),
}
MODELS = ("claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5")
SKILLS = ("release-notes", "db-migrate")
DAYS = 14
RESTORE_SID = "5e551011-0000-4000-8000-000000000001"
SHELLS = ("zsh", "bash", "sh", "fish")


def main(argv: list[str]) -> int:
    """Seed the logs (one argument) or the restore snapshot (`--restore`, `hc ls --all --json` on stdin)."""
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    if len(argv) not in (1, 2) or (len(argv) == 2 and argv[1] != "--restore"):
        logger.error(__doc__)
        return 2
    fh, now = Path(argv[0]), time.time()
    if not fh.is_dir():
        logger.error("no fake home at %s", fh)
        return 1
    if len(argv) == 2:
        n = seed_snapshot(fh, json.load(sys.stdin), now)
        logger.info("session-restore snapshot: %d shell(s)", n)
        return 0 if n else 1
    logger.info("claude logs: %d sessions", seed_logs(fh, now))
    seed_restore_settings(fh)
    return 0


def seed_logs(fh: Path, now: float) -> int:
    """Write one .jsonl per invented session under <fh>/.claude/projects/<project dir>/; returns the count.

    Args:
        fh: the fake home.
        now: epoch seconds; every timestamp is before it.
    """
    rng = random.Random(7)  # noqa: S311 - invented demo data, reproducible
    n = 0
    for p, most in PROJECTS.items():
        cwd = str(fh / p)
        folder = fh / ".claude" / "projects" / _project_dir(cwd)
        folder.mkdir(parents=True, exist_ok=True)
        for day in range(DAYS):
            for _ in range(rng.randint(0, most) + (day < 3)):
                start = now - day * 86400 - rng.uniform(1800, 9 * 3600)
                model = rng.choices(MODELS, weights=(5, 3, 1))[0]
                skill = (
                    rng.choice(SKILLS)
                    if p == "acme-api" and rng.random() < 0.35
                    else None
                )
                sid = str(uuid.UUID(int=rng.getrandbits(128), version=4))
                _write_session(
                    folder,
                    _session_lines(
                        rng, sid, cwd, start, model, rng.choice(PROMPTS[p]), skill
                    ),
                )
                n += 1
    cwd = str(fh / "acme-api")
    lines = _session_lines(
        rng, RESTORE_SID, cwd, now - 1200, MODELS[0], PROMPTS["acme-api"][0], None
    )
    _write_session(fh / ".claude" / "projects" / _project_dir(cwd), lines)
    return n + 1


def seed_restore_settings(fh: Path) -> None:
    """Auto-resume off, so the card stays on screen (on, it types `claude --resume` at once and hides)."""
    d = _restore_dir(fh)
    d.mkdir(parents=True, exist_ok=True)
    (d / "settings.json").write_text(json.dumps({"autoResume": False}, indent=2) + "\n")


def seed_snapshot(fh: Path, ls: dict, now: float) -> int:
    """Write a snapshot entry for each live idle shell in a demo folder; an old boot id makes each one lost.

    Args:
        fh: the fake home.
        ls: the `hc ls --all --json` object of the demo session.
        now: epoch seconds.
    """
    sessions = {}
    for t in ls.get("terminals", []):
        cwd = t.get("cwd") or ""
        if (
            t.get("state") != "live"
            or t.get("agent") not in SHELLS
            or Path(cwd).name not in PROJECTS
        ):
            continue
        sessions[t["address"]] = {
            "sessionId": RESTORE_SID,
            "cwd": cwd,
            "shellPid": 1,
            "bootId": "demo-previous-boot",
            "where": t.get("where") or t["address"],
            "savedAt": int(now * 1000) - 600000,
        }
    d = _restore_dir(fh)
    d.mkdir(parents=True, exist_ok=True)
    (d / "snapshot.json").write_text(
        json.dumps({"version": 1, "sessions": sessions}, indent=2) + "\n"
    )
    return len(sessions)


def _session_lines(
    rng: random.Random,
    sid: str,
    cwd: str,
    start: float,
    model: str,
    prompt: str,
    skill: str | None,
) -> list[dict]:
    """One session: a prompt, then 6-22 assistant turns with usage; with `skill`, turn 2 loads it."""
    base = {"sessionId": sid, "cwd": cwd, "version": "2.1.0", "gitBranch": "main"}
    ts, parent = start, _uid(rng)
    out = [
        {
            **base,
            "type": "user",
            "uuid": parent,
            "parentUuid": None,
            "timestamp": _iso(ts),
            "message": {"role": "user", "content": prompt},
        }
    ]
    for i in range(rng.randint(6, 22)):
        ts += rng.uniform(8, 90)
        tid = f"toolu_demo_{_uid(rng)[:8]}" if skill and i == 1 else None
        content = (
            [
                {
                    "type": "tool_use",
                    "id": tid,
                    "name": "Skill",
                    "input": {"skill": skill},
                }
            ]
            if tid
            else [{"type": "text", "text": "Done."}]
        )
        u = _uid(rng)
        out.append(
            {
                **base,
                "type": "assistant",
                "uuid": u,
                "parentUuid": parent,
                "timestamp": _iso(ts),
                "requestId": f"req_demo_{_uid(rng)[:8]}",
                "message": {
                    "id": f"msg_demo_{_uid(rng).replace('-', '')}",
                    "model": model,
                    "role": "assistant",
                    "content": content,
                    "usage": _usage(rng),
                },
            }
        )
        parent = u
        if tid:
            out += _skill_load(rng, base, parent, tid, skill, ts + 1)
            parent = out[-1]["uuid"]
    return out


def _skill_load(
    rng: random.Random, base: dict, parent: str, tid: str, skill: str, ts: float
) -> list[dict]:
    """The tool_result line and the isMeta line holding the skill body, as Claude Code writes them."""
    r, m = _uid(rng), _uid(rng)
    body = (
        f"# {skill}\n"
        + "Step: check the input and write the result.\n" * rng.randint(60, 220)
    )
    return [
        {
            **base,
            "type": "user",
            "uuid": r,
            "parentUuid": parent,
            "timestamp": _iso(ts),
            "message": {
                "role": "user",
                "content": [
                    {
                        "type": "tool_result",
                        "tool_use_id": tid,
                        "content": f"Launching skill: {skill}",
                    }
                ],
            },
        },
        {
            **base,
            "type": "user",
            "uuid": m,
            "parentUuid": r,
            "isMeta": True,
            "sourceToolUseID": tid,
            "timestamp": _iso(ts),
            "message": {"role": "user", "content": [{"type": "text", "text": body}]},
        },
    ]


def _usage(rng: random.Random) -> dict:
    cw = rng.randint(800, 12000)
    return {
        "input_tokens": rng.randint(4, 60),
        "output_tokens": rng.randint(150, 2600),
        "cache_read_input_tokens": rng.randint(15000, 140000),
        "cache_creation_input_tokens": cw,
        "cache_creation": {
            "ephemeral_5m_input_tokens": cw,
            "ephemeral_1h_input_tokens": 0,
        },
    }


def _write_session(folder: Path, lines: list[dict]) -> None:
    (folder / f"{lines[0]['sessionId']}.jsonl").write_text(
        "".join(json.dumps(x) + "\n" for x in lines)
    )


def _uid(rng: random.Random) -> str:
    return str(uuid.UUID(int=rng.getrandbits(128), version=4))


def _iso(ts: float) -> str:
    return (
        datetime.fromtimestamp(ts, UTC).strftime("%Y-%m-%dT%H:%M:%S.")
        + f"{int(ts * 1000) % 1000:03d}Z"
    )


def _project_dir(cwd: str) -> str:
    """Claude's folder name for a cwd (dg-session-restore's projectDir): every non-alphanumeric becomes '-'."""
    return "".join(c if c.isascii() and c.isalnum() else "-" for c in cwd)


def _restore_dir(fh: Path) -> Path:
    return fh / ".config" / "herdr-app" / "data" / "dg-session-restore"


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
