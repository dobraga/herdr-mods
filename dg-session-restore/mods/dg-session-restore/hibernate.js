// Pure logic of the optional "hibernate idle Claude sessions" feature (no herdr / gpui-kit
// imports, runnable under node). Rules: see "Eligibility rules" in
// docs/tasks/plan-session-hibernate.spec.md.

import { isClaude } from "./restore.js";

const IDLE_CHOICES = [10, 20, 30, 60];
const SHELL_MARK = "/shell-snapshots/snapshot-";

/** Parse settings.json text into {enabled, idleMinutes}. Anything unexpected means off / 30. */
export function parseSettings(text) {
  let o = null;
  try {
    o = text ? JSON.parse(text) : null;
  } catch {
    o = null;
  }
  const h = o && typeof o === "object" ? o.hibernate : null;
  const enabled = !!h && typeof h === "object" && h.enabled === true;
  const m = h && typeof h === "object" ? h.idleMinutes : undefined;
  return { enabled, idleMinutes: IDLE_CHOICES.includes(m) ? m : 30 };
}

/** Restart auto-resume: on unless settings.json says `"autoResume": false`. */
export function parseAutoResume(text) {
  try {
    const o = text ? JSON.parse(text) : null;
    return !(o && typeof o === "object" && o.autoResume === false);
  } catch {
    return true;
  }
}

/** Parse a ~/.claude/sessions/<pid>.json text into {pid, sessionId, status, statusUpdatedAt} or null. */
export function parseActivity(text) {
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (!o || typeof o !== "object") return null;
  if (typeof o.sessionId !== "string" || !o.sessionId) return null;
  if (typeof o.pid !== "number" || typeof o.status !== "string") return null;
  if (typeof o.statusUpdatedAt !== "number" || !Number.isFinite(o.statusUpdatedAt)) return null;
  return { pid: o.pid, sessionId: o.sessionId, status: o.status, statusUpdatedAt: o.statusUpdatedAt };
}

/** True when `ps` output (one args line per child) shows a Bash/Monitor shell of Claude. */
export function childBlocks(psText) {
  return String(psText || "").split("\n").some((l) => l.includes(SHELL_MARK));
}

/** Parse hibernated.json text into {version: 1, entries}; empty on any error. */
export function parseHibernated(text) {
  const empty = { version: 1, entries: {} };
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    return empty;
  }
  if (!o || o.version !== 1 || !o.entries || typeof o.entries !== "object" || Array.isArray(o.entries)) return empty;
  const entries = {};
  for (const [a, e] of Object.entries(o.entries)) {
    if (e && typeof e === "object" && typeof e.sessionId === "string" && e.sessionId) entries[a] = e;
  }
  return { version: 1, entries };
}

/** Addresses of hibernated entries that belong to `tab`. */
export function wakeTargets(hib, tab) {
  if (!tab) return [];
  const entries = (hib && hib.entries) || {};
  return Object.keys(entries).filter((a) => entries[a] && entries[a].tab === tab);
}

/**
 * First reason a session must not be hibernated, or null when it may.
 * input = {settings, row, info, session, focusedTab, lastFocusedAt, now, children, subagentRecent}
 * `session` merges parseSession (cwd) with parseActivity (pid, sessionId, status, statusUpdatedAt).
 */
export function blocker(input) {
  const { settings, row, info, session, focusedTab, lastFocusedAt, now, children, subagentRecent } = input || {};
  if (!settings || settings.enabled !== true) return "off";
  if (!isClaude(info) || info.foreground.pid === info.pid) return "not-claude";
  const labels = info.labels || {};
  if (!labels["herdr.tab"] || !labels["herdr.space"]) return "no-tab";
  if (focusedTab == null || labels["herdr.tab"] === focusedTab) return "focused";
  const idleMs = settings.idleMinutes * 60000;
  if (now - lastFocusedAt < idleMs) return "recently-focused";
  if (!row || row.status !== "idle") return "not-idle";
  if (
    !session ||
    !session.cwd ||
    session.status !== "idle" ||
    session.pid !== info.foreground.pid ||
    !(now - session.statusUpdatedAt >= idleMs)
  ) {
    return "busy";
  }
  if (children === null || children === undefined || childBlocks(children)) return "running-shell";
  if (subagentRecent !== false) return "subagent";
  return null;
}
