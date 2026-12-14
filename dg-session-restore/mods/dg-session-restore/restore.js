// Pure logic of dg-session-restore (no herdr / gpui-kit imports, runnable under node).
// Shapes: see "Data contract" in docs/tasks/plan-session-restore.md.

const CLAUDE_AGENTS = ["claude", "claude-code"];

/** Parse a ~/.claude/sessions/<pid>.json text. Returns {sessionId, cwd} or null. */
export function parseSession(text) {
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (!o || typeof o !== "object" || typeof o.sessionId !== "string" || !o.sessionId) return null;
  return { sessionId: o.sessionId, cwd: typeof o.cwd === "string" && o.cwd ? o.cwd : null };
}

/** True when the foreground program of an `hc get` result is the Claude TUI (not herdr-chat's node host). */
export function isClaude(info) {
  const fg = info && info.foreground;
  if (!fg) return false;
  if (fg.name === "claude") return true;
  const a0 = Array.isArray(fg.argv) && typeof fg.argv[0] === "string" ? fg.argv[0] : "";
  return a0.split("/").pop() === "claude";
}

/** Directory name under ~/.claude/projects for a cwd. */
export function projectDir(cwd) {
  return String(cwd).replace(/[^A-Za-z0-9]/g, "-");
}

/** POSIX single-quote escaping. */
export function shellQuote(s) {
  return "'" + String(s).replace(/'/g, "'\\''") + "'";
}

/** Nushell: single quotes are raw, so use a raw string with more `#` than any run in s. */
export function nuQuote(s) {
  const str = String(s);
  const runs = str.match(/'#*/g) || [];
  const n = Math.max(0, ...runs.map((r) => r.length));
  const h = "#".repeat(n);
  return `r${h}'${str}'${h}`;
}

/** True when the idle shell is nushell (`info.foreground.name` is the shell then). */
export function isNu(info) {
  return /^nu(\.exe)?$/.test(String((info && info.foreground && info.foreground.name) || ""));
}

/** Line typed into the restored shell; `shell` is "nu" for nushell, else POSIX. */
export function resumeLine(entry, shell) {
  if (shell === "nu") {
    const id = /^[A-Za-z0-9._-]+$/.test(entry.sessionId) ? entry.sessionId : nuQuote(entry.sessionId);
    return `cd ${nuQuote(entry.cwd)}; claude --resume ${id}`;
  }
  const id = /^[A-Za-z0-9._-]+$/.test(entry.sessionId) ? entry.sessionId : shellQuote(entry.sessionId);
  return `cd ${shellQuote(entry.cwd)} && command claude --resume ${id}`;
}

/** True when an `hc get` result is a live terminal at an idle shell (safe to type into). */
export function canSend(info) {
  return !!(info && info.state === "live" && info.foreground && info.foreground.pid === info.pid);
}

/**
 * Addresses to inspect: every snapshot address plus live Claude-agent rows that have a
 * `herdr.space` label. Without `gets` the label rule cannot be checked, so every live
 * Claude row is returned (a superset, used to decide which terminals to `hc get`).
 */
export function candidates(rows, snapshot, gets) {
  const out = new Set(Object.keys((snapshot && snapshot.sessions) || {}));
  for (const r of rows || []) {
    if (r.state !== "live" || !CLAUDE_AGENTS.includes(r.agent)) continue;
    if (gets === undefined) out.add(r.address);
    else {
      const info = gets[r.address];
      if (info && info.labels && info.labels["herdr.space"]) out.add(r.address);
    }
  }
  return [...out];
}

/**
 * One tick. prev = previous snapshot ({version, sessions}) or null.
 * Returns {snapshot, lost}.
 *
 * Terminal state: real data only has `live` and `finished`. A terminal that is `finished`
 * or absent from `rows` is dropped; any other non-`live` state (e.g. a restart pending)
 * is kept in the snapshot and never reported lost, so it is not lost by mistake.
 */
export function next(prev, { rows, gets, sessions }, bootId, now) {
  const old = (prev && prev.sessions) || {};
  const byAddr = new Map((rows || []).map((r) => [r.address, r]));
  const addrs = new Set(candidates(rows, prev, gets));
  const out = {};
  const lost = [];
  for (const addr of [...addrs].sort()) {
    const p = old[addr];
    const row = byAddr.get(addr);
    if (!row || row.state === "finished") continue;
    if (row.state !== "live") {
      if (p) out[addr] = p;
      continue;
    }
    const info = gets && gets[addr];
    if (!info) {
      if (p) out[addr] = p;
      continue;
    }
    const fg = info.foreground || {};
    if (isClaude(info) && fg.pid !== info.pid) {
      const s = sessions && sessions[String(fg.pid)];
      if (!s || !s.sessionId) {
        if (p) out[addr] = p;
        continue;
      }
      const e = {
        sessionId: s.sessionId,
        cwd: s.cwd || row.cwd,
        shellPid: info.pid,
        bootId: bootId ?? null,
        where: (info.labels && info.labels.where) || row.where,
        savedAt: now,
      };
      if (p && ["sessionId", "cwd", "shellPid", "bootId", "where"].every((k) => p[k] === e[k])) e.savedAt = p.savedAt;
      out[addr] = e;
      continue;
    }
    if (!p) continue;
    const bootChanged = bootId != null && p.bootId != null && bootId !== p.bootId;
    const changed = bootChanged || info.pid !== p.shellPid;
    if (!changed) continue; // the person quit Claude in the same shell: never resume it
    out[addr] = p;
    if (fg.pid === info.pid) {
      lost.push({ address: addr, sessionId: p.sessionId, cwd: p.cwd, where: p.where });
    }
  }
  return { snapshot: { version: 1, sessions: out }, lost };
}
