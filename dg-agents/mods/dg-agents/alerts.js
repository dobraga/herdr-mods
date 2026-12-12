// alerts.js: alert cards from the status bar's shared("status.signals") plus the agent list. Pure.
// Kinds: usage (a window at level critical), disk (low / full), waiting, idle, long run.

const MIN = 60000;
const GB = 2 ** 30;
export const MAX_CARDS = 3;
export const WAITING_MS = 10 * MIN;
export const IDLE_MS = 180 * MIN;
export const IDLE_MAX_MS = 24 * 60 * MIN; // an idle card older than this expires: it was forgotten, not waiting
export const LONG_RUN_MS = 45 * MIN;

export function diskState(disk) {
  if (!disk || !(disk.total > 0) || !Number.isFinite(disk.free)) return null;
  if (disk.free < Math.min(0.02 * disk.total, 1 * GB)) return "full";
  if (disk.free < Math.min(0.1 * disk.total, 5 * GB)) return "low";
  return null;
}

// A card's identity: a dismissal holds until it changes (an agent's state-since, a usage window's reset).
export const alertKey = (c) => `${c.kind}:${c.id}:${c.since ?? ""}`;

export function fmtDur(ms) {
  const m = Math.floor(ms / MIN);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

const fmtGb = (b) => `${(b / GB).toFixed(1)} GB`;

/** The agents needing you: `blocked` (status blocked or error), `done` (finished, not yet looked at), `count` = both. `rows`: [{status}]. */
export function attentionOf(rows) {
  let blocked = 0;
  let done = 0;
  for (const r of rows ?? []) {
    if (r.status === "blocked" || r.status === "error") blocked++;
    else if (r.status === "done") done++;
  }
  return { blocked, done, count: blocked + done };
}

/** Every alert, most urgent first, dismissed or not. `agents`: [{address, name, status, since}] (since in ms, 0 = unknown). */
export function allAlerts(signals, agents, now) {
  const out = [];
  for (const u of signals?.usage ?? []) {
    if (u.level !== "critical") continue;
    out.push({ kind: "usage", id: u.label, since: u.reset ?? "", text: `${u.label} at ${u.pct}%${u.pace != null ? ` (pace ${u.pace}%)` : ""}`, sub: "usage critical", go: "usage" });
  }
  const ds = diskState(signals?.disk);
  if (ds) out.push({ kind: "disk", id: ds, since: "", text: `Disk ${ds === "full" ? "full" : "low"}: ${fmtGb(signals.disk.free)} free of ${fmtGb(signals.disk.total)}`, sub: "disk", go: null });
  const rows = [];
  for (const a of agents ?? []) {
    if (!a.since) continue;
    const age = now - a.since;
    if (a.status === "blocked" && age >= WAITING_MS) rows.push({ rank: 0, kind: "waiting", text: `${a.name} is waiting for you`, state: "blocked", age, a });
    else if ((a.status === "idle" || a.status === "done") && age >= IDLE_MS && age < IDLE_MAX_MS) rows.push({ rank: 1, kind: "idle", text: `${a.name} finished`, state: a.status, age, a });
    else if (a.status === "working" && age >= LONG_RUN_MS) rows.push({ rank: 2, kind: "long run", text: `${a.name} still working`, state: "working", age, a });
  }
  rows.sort((x, y) => x.rank - y.rank || y.age - x.age);
  for (const r of rows) out.push({ kind: r.kind, id: r.a.address, since: r.a.since, text: r.text, sub: `${r.kind} · ${r.state} ${fmtDur(r.age)}`, go: "terminals", terminal: r.a.address });
  return out;
}

/** The cards to draw: at most 3, the rest counted in `more`. `dismissed`: a list or Set of alertKey strings. */
export function buildAlerts(signals, agents, now, dismissed) {
  const hidden = dismissed instanceof Set ? dismissed : new Set(dismissed ?? []);
  const live = allAlerts(signals, agents, now).filter((c) => !hidden.has(alertKey(c)));
  return { cards: live.slice(0, MAX_CARDS).map((c) => ({ ...c, key: alertKey(c) })), more: Math.max(0, live.length - MAX_CARDS) };
}

/**
 * Every undismissed card, uncapped, as the cards dg-agents publishes in shared("agents.alerts"): `{id, kind, text, sub, action}`,
 * `id` = alertKey, `action` = `{go, terminal}` (both null when a click does nothing). `kept` is `dismissed` without the keys
 * that no longer match an alert (a card that went away takes its dismissal with it), for the caller to save.
 */
export function liveAlerts(signals, agents, now, dismissed) {
  const hidden = dismissed instanceof Set ? dismissed : new Set(dismissed ?? []);
  const all = allAlerts(signals, agents, now);
  const present = new Set(all.map(alertKey));
  const cards = all.filter((c) => !hidden.has(alertKey(c))).map((c) => ({ id: alertKey(c), kind: c.kind, text: c.text, sub: c.sub, action: { go: c.go ?? null, terminal: c.terminal ?? null } }));
  // A source that is missing right now (no signals yet, another machine picked, no agents listed) must not erase its dismissals.
  const noUsage = !signals, noAgents = !(agents ?? []).length;
  const unknown = (k) => (noUsage && (k.startsWith("usage:") || k.startsWith("disk:"))) || (noAgents && !k.startsWith("usage:") && !k.startsWith("disk:"));
  return { cards, kept: [...hidden].filter((k) => present.has(k) || unknown(k)) };
}
